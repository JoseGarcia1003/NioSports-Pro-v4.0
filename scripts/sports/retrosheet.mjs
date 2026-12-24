// Reader for Retrosheet event files (https://www.retrosheet.org/eventfile.htm).
// Turns the play-by-play into one record per game with the line of every batter
// and pitcher. Pure: text in, objects out.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Splits one CSV line; Retrosheet only quotes names. */
export function csv(line) {
  const out = []; let cur = '', q = false;
  for (const c of line) {
    if (c === '"') q = !q;
    else if (c === ',' && !q) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}

const NO_PA = /^(NP|SB|CS|POCS|PO|WP|PB|BK|DI|OA|FLE)/;
/** A runner thrown out stays out unless the parenthesis records an error. */
const outUnlessError = text => !/\(\d*E\d/.test(text);

function baseRunningOuts(token) {
  return token.split(/[;+]/).filter(t => /^(CS|POCS|PO)/.test(t) && outUnlessError(t)).length;
}

/**
 * Reads one play. `pa` is false for plays that do not end a plate appearance.
 * @returns {{ pa: boolean, ab: boolean, kind: string|null, bases: number, outs: number, runs: number }}
 */
export function readPlay(event) {
  const clean = event.replace(/[!?#]/g, '');
  const dot = clean.indexOf('.');
  const play = dot < 0 ? clean : clean.slice(0, dot);
  const moves = dot < 0 ? [] : clean.slice(dot + 1).split(';');
  const slash = play.search(/\/(?![^(]*\))/);
  const basic = slash < 0 ? play : play.slice(0, slash);
  const mods = slash < 0 ? '' : play.slice(slash);
  const moveOuts = moves.filter(m => /^[B123]X/.test(m) && outUnlessError(m)).length;
  const batterMove = moves.find(m => m[0] === 'B');
  const steals = (basic.match(/SBH/g) || []).length;
  let runs = moves.filter(m => /^[B123]-H/.test(m) || (/^[B123]XH/.test(m) && !outUnlessError(m))).length;
  // A steal of home already listed as an advance is one run, not two.
  if (steals && !moves.some(m => /^3-H/.test(m))) runs += steals;
  const none = { pa: false, ab: false, kind: null, bases: 0, outs: 0, runs };
  if (NO_PA.test(basic)) return { ...none, outs: baseRunningOuts(basic) + moveOuts };
  const res = (kind, ab, bases, outs) => ({ pa: true, ab, kind, bases, outs, runs });
  if (/^K/.test(basic)) {
    const reached = batterMove && (/^B-/.test(batterMove) || !outUnlessError(batterMove));
    const struck = reached || /^BX/.test(batterMove || '') ? 0 : 1;
    return res('K', true, 0, struck + baseRunningOuts(basic.replace(/^K\d*\+?/, '')) + moveOuts);
  }
  if (/^(IW|I(?!\w)|W)/.test(basic)) return res('BB', false, 0, baseRunningOuts(basic.replace(/^(IW|I|W)\+?/, '')) + moveOuts);
  if (/^HP/.test(basic)) return res('HBP', false, 0, moveOuts);
  if (/^C$/.test(basic)) return res('INT', false, 0, moveOuts);
  if (/^HR?\d*$/.test(basic)) return { ...res('H', true, 4, moveOuts), runs: runs + (batterMove ? 0 : 1) };
  if (/^S\d*$/.test(basic)) return res('H', true, 1, moveOuts);
  if (/^D(GR)?\d*$/.test(basic)) return res('H', true, 2, moveOuts);
  if (/^T\d*$/.test(basic)) return res('H', true, 3, moveOuts);
  const sacrifice = /\/(SF|SH)/.test(mods);
  if (/^(FC|E\d|\d+E\d)/.test(basic)) return res('OUT', !sacrifice, 0, moveOuts);
  // Fielded outs: every runner in parentheses, plus the batter when the chain
  // ends on a fielder (64(1)3) or names him (8(B)84(2)).
  const groups = basic.match(/\([B123]\)/g) || [];
  const batterOut = /\d$/.test(basic) && !/^B-/.test(batterMove || '') ? 1 : 0;
  return res('OUT', !sacrifice, 0, groups.length + batterOut + moveOuts);
}

const batter = () => ({ pa: 0, ab: 0, h: 0, hr: 0, tb: 0, bb: 0, k: 0 });
const pitcher = start => ({ start, bf: 0, outs: 0, h: 0, hr: 0, bb: 0, k: 0, r: 0, er: 0 });

/** Every game of an event file. Sides: 0 visitor, 1 home. */
export function readEvents(text) {
  const games = []; let g = null, pitching = null;
  const open = id => { g = { id, info: {}, names: {}, lineup: [[], []], bat: [{}, {}], pit: [{}, {}], pairs: {}, runs: [0, 0], outs: {} }; pitching = [null, null]; games.push(g); };
  for (const raw of text.split(/\r?\n/)) {
    if (!raw) continue;
    const f = csv(raw);
    if (f[0] === 'id') open(f[1]);
    else if (f[0] === 'info') g.info[f[1]] = f[2];
    else if (f[0] === 'start' || f[0] === 'sub') {
      const [, id, name, side, order, pos] = f; const s = Number(side);
      g.names[id] = name;
      if (f[0] === 'start' && Number(order) > 0) g.lineup[s].push(id);
      if (pos === '1') { pitching[s] = id; g.pit[s][id] ??= pitcher(f[0] === 'start'); }
    } else if (f[0] === 'play') {
      const side = Number(f[2]), who = f[3], p = readPlay(f[6]);
      const arm = g.pit[1 - side][pitching[1 - side]];
      const half = `${f[1]}:${side}`;
      g.outs[half] = (g.outs[half] || 0) + p.outs; g.runs[side] += p.runs;
      if (arm) { arm.outs += p.outs; }
      if (!p.pa) continue;
      const b = (g.bat[side][who] ??= batter());
      const key = `${who}|${pitching[1 - side]}`, pair = (g.pairs[key] ??= batter());
      for (const line of [b, pair]) {
        line.pa++; if (p.ab) line.ab++;
        if (p.kind === 'H') { line.h++; line.tb += p.bases; if (p.bases === 4) line.hr++; }
        if (p.kind === 'BB') line.bb++;
        if (p.kind === 'K') line.k++;
      }
      if (arm) { arm.bf++; if (p.kind === 'H') { arm.h++; if (p.bases === 4) arm.hr++; } if (p.kind === 'BB') arm.bb++; if (p.kind === 'K') arm.k++; }
    } else if (f[0] === 'data' && f[1] === 'er') for (const s of [0, 1]) if (g.pit[s][f[2]]) g.pit[s][f[2]].er = Number(f[3]);
  }
  return games;
}

/** Regular-season games of one season folder, in date order. */
export function readSeason(dir, year) {
  return readdirSync(join(dir, String(year))).filter(n => /^\d{4}[A-Z]{3}\.EV[AN]$/.test(n))
    .flatMap(n => readEvents(readFileSync(join(dir, String(year), n), 'latin1')))
    .filter(g => (g.info.gametype ?? 'regular') === 'regular')
    .sort((a, b) => a.info.date.localeCompare(b.info.date) || a.id.localeCompare(b.id));
}

/** Official totals of the game logs, to check the reading of the plays. */
export function readGameLog(dir, year) {
  const name = readdirSync(join(dir, String(year))).find(n => /^gl\d{4}\.txt$/i.test(n));
  return readFileSync(join(dir, String(year), name), 'latin1').split(/\r?\n/).filter(Boolean).map(csv);
}
