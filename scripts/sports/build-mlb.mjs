// Builds the MLB data the site serves, from Retrosheet event files and game logs.
//   git clone --depth 1 https://github.com/chadwickbureau/retrosheet
//   node scripts/sports/build-mlb.mjs <retrosheet>
//   node scripts/sports/train-mlb.mjs <retrosheet>/seasons
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { csv } from './retrosheet.mjs';
import { loadGames } from './train-mlb.mjs';
import { group, kept, mean, rounded, seasonPairs } from './repeatability.mjs';
import { MLB_TEAMS, clubCode } from '../../src/lib/sports/mlb/teams.js';

const DETAIL_FROM = 2024;         // seasons with player lines
const MIN_PA = 120, MIN_STARTS = 8; // to be listed in the last season
const dir = process.argv[2];
const games = loadGames(join(dir, 'seasons')), last = Number(games.at(-1).info.date.slice(0, 4));
const people = new Map(readFileSync(join(dir, 'reference/biofile0.csv'), 'latin1').split(/\r?\n/).slice(1).filter(Boolean).map(csv).map(r => [r[0], { name: `${r[2]} ${r[1]}`, bats: r[27], throws: r[28] }]));
const parks = new Map(readFileSync(join(dir, 'reference/ballparks.csv'), 'latin1').split(/\r?\n/).slice(1).filter(Boolean).map(csv).map(r => [r[0], r[1]]));
const out = new URL('../../src/lib/server/sports-data/mlb/', import.meta.url);
const save = (name, value) => writeFileSync(new URL(name, out), JSON.stringify(value));

const starterOf = (g, s) => Object.keys(g.pit[s]).find(id => g.pit[s][id].start);
const nameOf = (id, g) => people.get(id)?.name ?? g?.names[id] ?? id;
const rows = games.map((g, i) => {
  const t = [g.info.visteam, g.info.hometeam].map(clubCode), st = [0, 1].map(s => starterOf(g, s));
  return { i, g, season: Number(g.info.date.slice(0, 4)), date: g.info.date.replaceAll('/', '-'), t, st };
});

// Player lines, one per game started or with a plate appearance.
const bat = new Map(), arm = new Map(), team = new Map();
const push = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
for (const r of rows) for (const s of [0, 1]) {
  const o = 1 - s, base = { i: r.i, season: r.season, date: r.date, home: s === 1, team: r.t[s], opp: r.t[o], hand: people.get(r.st[o])?.throws };
  for (const [id, b] of Object.entries(r.g.bat[s])) push(bat, id, { ...base, ...b, started: r.g.lineup[s].includes(id) });
  push(arm, r.st[s], { ...base, ...r.g.pit[s][r.st[s]] });
  push(team, r.t[s], { ...base, margin: r.g.runs[s] - r.g.runs[o], line: r.g.lineup[s] });
}
const regular = l => l.filter(g => g.started && g.pa >= 3);

// ── How much of each kind of trend lasted ──
const rivals = l => [...new Set(l.map(g => g.opp))].map(o => g => g.opp === o);
const measure = (map, conditions, value, options, pick = l => l) => kept([...map].flatMap(([id, l]) => { const own = pick(l); return conditions(own).flatMap(f => seasonPairs(id, own, f, value, options)); }));
const form = kept([...team].flatMap(([id, l]) => [...group(l, g => g.season).values()].flatMap(x => {
  const won = g => (g.margin > 0 ? 1 : 0), pairs = [];
  for (let i = 40; i + 50 < x.length; i += 20) pairs.push({ cluster: id, n: 10, nFirst: 10, first: mean(x.slice(i - 10, i).map(won)) - mean(x.slice(0, i - 10).map(won)), later: mean(x.slice(i, i + 10).map(won)) - mean(x.slice(i + 10).map(won)) });
  return pairs;
})));
const absence = kept([...team].flatMap(([t, l]) => [...group(l, g => g.season)].flatMap(([season, x]) => {
  const starts = new Map(); for (const g of x) for (const id of g.line) push(starts, id, g);
  const top = [...starts].filter(([, v]) => v.length >= 70).map(([id]) => [id, mean(bat.get(id).filter(g => g.season === season).map(g => g.tb))]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return top.flatMap(([id]) => {
    const y = x.slice(x.findIndex(g => g.line.includes(id))), without = y.filter(g => !g.line.includes(id)), withHim = y.filter(g => g.line.includes(id)), cut = without.length >> 1;
    if (cut < 4) return [];
    const m = q => mean(q.map(g => g.margin));
    return [{ cluster: t, nFirst: cut, n: without.length - cut, first: m(without.slice(0, cut)) - m(withHim.filter((_, i) => i % 2 === 0)), later: m(without.slice(cut)) - m(withHim.filter((_, i) => i % 2)) }];
  });
})));
// What the other two best hitters do while one of them is out.
const absencePlayer = kept([...team].flatMap(([t, l]) => [...group(l, g => g.season)].flatMap(([season, x]) => {
  const starts = new Map(); for (const g of x) for (const id of g.line) push(starts, id, g);
  const lines = id => new Map(bat.get(id).filter(g => g.season === season && g.started).map(g => [g.i, g.tb]));
  const top = [...starts].filter(([, v]) => v.length >= 70).map(([id]) => [id, lines(id)]).sort((a, b) => mean([...b[1].values()]) - mean([...a[1].values()])).slice(0, 3);
  return top.flatMap(([id]) => top.filter(([m]) => m !== id).flatMap(([, own]) => {
    const y = x.slice(x.findIndex(g => g.line.includes(id))).filter(g => own.has(g.i)), without = y.filter(g => !g.line.includes(id)), withHim = y.filter(g => g.line.includes(id)), cut = without.length >> 1;
    if (cut < 4 || withHim.length < 20) return [];
    const m = q => mean(q.map(g => own.get(g.i)));
    return [{ cluster: t, nFirst: cut, n: without.length - cut, first: m(without.slice(0, cut)) - m(withHim.filter((_, i) => i % 2 === 0)), later: m(without.slice(cut)) - m(withHim.filter((_, i) => i % 2)) }];
  }));
})));
// The left/right effect is a property of the group: measured per side of the bat.
const METRICS = { hits: 'h', bases: 'tb', strikeouts: 'k' };
const sides = Object.fromEntries(['L', 'R', 'B'].map(side => {
  const own = [...bat].filter(([id]) => people.get(id)?.bats === side).map(([, l]) => regular(l));
  return [side, Object.fromEntries(Object.entries(METRICS).map(([metric, key]) => {
    const bySeason = [...new Set(rows.map(r => r.season))].map(season => {
      let gap = 0, weight = 0;
      for (const l of own) { const x = l.filter(g => g.season === season), a = x.filter(g => g.hand === 'L'), b = x.filter(g => g.hand === 'R'); if (a.length >= 8 && b.length >= 20) { gap += a.length * (mean(a.map(g => g[key])) - mean(b.map(g => g[key]))); weight += a.length; } }
      return { season, gap: gap / weight, games: weight };
    });
    const gap = bySeason.reduce((s, x) => s + x.gap * x.games, 0) / bySeason.reduce((s, x) => s + x.games, 0);
    return [metric, { gap, repeats: bySeason.every(x => Math.sign(x.gap) === Math.sign(gap)), bySeason }];
  }))];
}));
const parkRuns = kept([...group(rows, r => r.t[1])].flatMap(([t]) => {
  const own = team.get(t).map(g => ({ ...g, total: rows[g.i].g.runs[0] + rows[g.i].g.runs[1] }));
  return seasonPairs(t, own, g => g.home, g => g.total, { min: 60, reference: 60 });
}));
const evidence = {
  measuredAt: new Date().toISOString().slice(0, 10), from: rows[0].date, to: rows.at(-1).date, games: rows.length, seasons: [...new Set(rows.map(r => r.season))],
  kinds: {
    vs_opponent: measure(bat, rivals, g => g.tb, {}, regular), vs_opponent_pitcher: measure(arm, rivals, g => g.k, { min: 2 }),
    venue_player: measure(bat, () => [g => g.home], g => g.tb, { min: 15, reference: 15 }, regular),
    split: measure(bat, () => [g => g.hand === 'L'], g => g.tb, { min: 12, reference: 20 }, regular),
    h2h: measure(team, rivals, g => g.margin, { min: 3, reference: 40 }), venue: measure(team, () => [g => g.home], g => g.margin, { min: 30, reference: 30 }),
    form, absence_team: absence, absence_player: absencePlayer, park: parkRuns
  }, sides
};
writeFileSync(new URL('../../src/lib/sports/mlb/trend-evidence.json', import.meta.url), `${JSON.stringify(rounded(evidence), null, 1)}\n`);

// ── Data served ──
rmSync(new URL('players/', out), { recursive: true, force: true }); mkdirSync(new URL('players/', out), { recursive: true });
const armIds = [...arm.keys()], armIndex = new Map(armIds.map((id, i) => [id, i])), parkIds = [...new Set(rows.map(r => r.g.info.site))], codes = Object.keys(MLB_TEAMS);
save('games.json', { asOf: rows.at(-1).date, source: 'Retrosheet', starters: armIds.map(id => [id, nameOf(id), people.get(id)?.throws ?? null]), parks: parkIds.map(id => [id, parks.get(id) ?? id]), teams: codes,
  // [day (YYYYMMDD), visitor, home, runs v, runs h, starter v, starter h, park, innings]
  games: rows.map(r => [Number(r.date.replaceAll('-', '')), ...r.t.map(x => codes.indexOf(x)), ...r.g.runs, ...r.st.map(x => armIndex.get(x)), parkIds.indexOf(r.g.info.site), Math.max(...Object.keys(r.g.outs).map(k => Number(k.split(':')[0])))]) });

const add = (l, keys) => Object.fromEntries(keys.map(k => [k, l.reduce((s, g) => s + g[k], 0)]));
const leaders = { bat: [], arm: [] }, listed = new Set();
const pitchers = [...arm].map(([id, l]) => ({ id, now: l.filter(g => g.season === last), l })).filter(p => p.now.length >= MIN_STARTS);
for (const p of pitchers) {
  listed.add(p.id); const s = add(p.now, ['bf', 'outs', 'h', 'hr', 'bb', 'k', 'er']);
  leaders.arm.push({ id: p.id, name: nameOf(p.id), team: p.l.at(-1).team, throws: people.get(p.id)?.throws, starts: p.now.length, ...s });
}
const files = Object.fromEntries(codes.map(c => [c, { batters: [], pitchers: [] }]));
for (const p of pitchers) files[p.l.at(-1).team].pitchers.push({ id: p.id, name: nameOf(p.id), throws: people.get(p.id)?.throws, g: p.l.filter(g => g.season >= DETAIL_FROM).map(g => [g.i, g.bf, g.outs, g.h, g.hr, g.bb, g.k, g.er]) });
const duels = new Map();
for (const r of rows) for (const [key, l] of Object.entries(r.g.pairs)) { const [b, p] = key.split('|'); if (!listed.has(p)) continue; const m = duels.get(b) ?? duels.set(b, {}).get(b), c = (m[p] ??= [0, 0, 0, 0, 0, 0, 0]); ['pa', 'ab', 'h', 'hr', 'tb', 'bb', 'k'].forEach((k, i) => { c[i] += l[k]; }); }
for (const [id, l] of bat) {
  const now = l.filter(g => g.season === last), s = add(now, ['pa', 'ab', 'h', 'hr', 'tb', 'bb', 'k']);
  if (s.pa < MIN_PA) continue;
  const t = l.at(-1).team;
  leaders.bat.push({ id, name: nameOf(id), team: t, bats: people.get(id)?.bats, games: now.length, ...s });
  files[t].batters.push({ id, name: nameOf(id), bats: people.get(id)?.bats, g: l.filter(g => g.season >= DETAIL_FROM).map(g => [g.i, g.pa, g.ab, g.h, g.hr, g.tb, g.bb, g.k, g.started ? 1 : 0]), vs: duels.get(id) ?? {} });
}
for (const [c, f] of Object.entries(files)) { f.batters.sort((a, b) => b.g.length - a.g.length); save(`players/${c}.json`, f); }
save('leaders.json', { season: last, minPa: MIN_PA, minStarts: MIN_STARTS, ...leaders });
console.log(Object.entries(evidence.kinds).map(([k, v]) => `${k}: conserva ${(100 * v.share).toFixed(1)} % (${v.repeats ? 'se repite' : 'no se repite'})`).join('\n'), JSON.stringify(rounded(sides), null, 0));
