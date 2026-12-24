// Singles draws, season calendar and rankings read from Wikipedia pages.
import { plain, linkTarget, section, wikiTable, isoDate } from '../core/wikitext.js';

/** Seniority of each round, whatever the bracket calls it. */
const ROUNDS = [[/^finals?$|championship/i, 7], [/semi/i, 6], [/quarter/i, 5], [/round of 16|fourth/i, 4], [/third|round of 32/i, 3], [/second|round of 64/i, 2], [/first|round of 128|round of 96/i, 1]];
const roundOf = name => ROUNDS.find(([re]) => re.test(name))?.[1] ?? null;

/** Every `{{…TeamBracket…}}` of the page, with nested templates kept inside. */
function brackets(source) {
  const out = [];
  for (const m of source.matchAll(/\{\{\s*\d+\s*Team\s*Bracket[^\n|]*/gi)) {
    let depth = 0, i = m.index;
    for (; i < source.length; i++) { const two = source.slice(i, i + 2); if (two === '{{') { depth++; i++; } else if (two === '}}') { depth--; i++; if (!depth) break; } }
    out.push(source.slice(m.index, i));
  }
  return out;
}
const bold = s => /'''/.test(s);
const flag = s => /\{\{\s*flag\w*\s*\|\s*([A-Z]{3})\b/i.exec(s)?.[1]?.toUpperCase() ?? null;
const person = s => { const page = linkTarget(s); return page ? page.replace(/_/g, ' ') : null; };
/** «7<sup>7</sup>» → { games: 7, won: true }; «w/o», «r» → a note. */
function setScore(source) {
  const text = plain(String(source).replace(/<sup>[\s\S]*?<\/sup>/g, '')), n = /^\[?(\d{1,2})\]?/.exec(text);
  return { games: n ? Number(n[1]) : null, retired: /r(?:et)?\.?$/i.test(text) || /<sup>[^<]*\br(?:et)?\b/i.test(source), walkover: /w\s*\/?\s*o/i.test(text) };
}

/**
 * Matches of a singles draw: [{ round, a, b, flags, winner: 0|1, sets: [[6,4],…], status }].
 * Byes, empty lines and matches without a marked winner are left out; with
 * `open`, the ones still to be played come back too, as `scheduled` and winner null.
 */
export function parseDraw(source, { open = false } = {}) {
  const found = new Map(), main = source.replace(section(source, 'Qualifying(?: draw)?') ?? '', ''); // main draw only
  for (const block of brackets(main.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, ''))) {
    const fields = new Map();
    // A field ends where the next `|RD…=` starts, also on the same line.
    for (const m of block.matchAll(/\|\s*(RD\d+(?:-[a-z]+\d+(?:-\d+)?)?)\s*=((?:(?!\|\s*(?:RD\d|team-width|compact|byes|score-width|seed-width|3rd)[\w-]*\s*=)[\s\S])*)/gi)) fields.set(m[1].toLowerCase().replace(/([a-z])0+(\d)/g, '$1$2'), m[2].trim());
    const count = [...fields.keys()].reduce((n, k) => Math.max(n, Number(/^rd(\d+)/.exec(k)[1])), 0);
    for (let r = 1; r <= count; r++) {
      const round = roundOf(plain(fields.get(`rd${r}`) ?? '')), slots = [...fields.keys()].filter(k => k.startsWith(`rd${r}-team`)).map(k => Number(k.slice(`rd${r}-team`.length))).filter(n => n % 2);
      for (const n of slots) {
        const raw = [fields.get(`rd${r}-team${n}`), fields.get(`rd${r}-team${n + 1}`)]; if (!raw[0] || !raw[1]) continue;
        const [a, b] = raw.map(person); if (!a || !b) continue;
        const sets = []; let retired = false, walkover = false;
        for (let s = 1; s <= 5; s++) {
          const pair = [n, n + 1].map(k => setScore(fields.get(`rd${r}-score${k}-${s}`) ?? ''));
          retired ||= pair.some(p => p.retired); walkover ||= pair.some(p => p.walkover);
          if (pair.every(p => p.games !== null)) sets.push(pair.map(p => p.games));
        }
        const won = raw.map(bold), winner = won[0] === won[1] ? null : won[0] ? 0 : 1;
        if (winner === null && (!open || sets.length || walkover)) continue;
        const key = [a, b].sort().join('|');
        if (!found.has(key) || (found.get(key).round ?? 0) < (round ?? 0)) found.set(key, { round, a, b, flags: raw.map(flag), winner, sets, status: winner === null ? 'scheduled' : walkover || !sets.length ? 'walkover' : retired ? 'retired' : 'completed' });
      }
    }
  }
  return [...found.values()];
}

const SURFACE = [[/\bclay\b/i, 'clay'], [/\bgrass\b/i, 'grass'], [/\bhard\b/i, 'hard'], [/\bcarpet\b/i, 'carpet']];
const LEVEL = [[/grand slam/i, 'slam'], [/tour finals|wta finals|atp finals|world tour finals/i, 'finals'], [/masters 1000|(?:atp|wta) 1000|premier mandatory|premier 5/i, '1000'], [/\b500\b|wta premier/i, '500'], [/\b250\b|international/i, '250']];
const MONTH = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/**
 * Draw page → { date, surface, indoor, level, name } from the «2026 ATP Tour» page.
 * With `ahead`, events whose draw is not linked yet come back under their own page.
 */
export function parseSeason(source, season, women, { ahead = false } = {}) {
  const out = new Map(); let date = null;
  for (const cell of source.replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').split(/\|\|(?!\|)|\n\s*\|/)) {
    // «12 Jan» or, in some seasons, «Dec 29 Jan 5» for a two-week event.
    const text = plain(cell), day = text.length < 40 ? /(\d{1,2})\s+([A-Z][a-z]{2})[a-z]*\b/.exec(text.replace(/^[^|]*\|/, '')) : null, first = text.length < 40 ? /^(?:[^|]*\|)?\s*([A-Z][a-z]{2})[a-z]*\s+(\d{1,2})\b/.exec(text) : null;
    const [number, name] = first && MONTH[first[1].toLowerCase()] ? [first[2], first[1]] : day ? [day[1], day[2]] : [];
    const month = MONTH[name?.toLowerCase()];
    if (month) date = `${month === 12 && !out.size ? season - 1 : season}-${String(month).padStart(2, '0')}-${number.padStart(2, '0')}`;
    const surface = SURFACE.find(([re]) => re.test(cell))?.[1]; if (!surface || !date) continue;
    const link = /\[\[(\d{4} [^\]|#]*?[–-] (?:Men's |Women's )?[Ss]ingles)/.exec(cell)?.[1] ?? short(cell, women) ?? (ahead && /\b(?:\d+S\b|(?:ATP|WTA) (?:1000|500|250)|Grand Slam|Tour Finals|WTA Finals)/i.test(text) ? linkTarget(cell) : null);
    if (link && !out.has(link)) out.set(link, { date, surface, indoor: /\(i\)|indoor/i.test(cell), level: LEVEL.find(([re]) => re.test(plain(cell)))?.[1] ?? null, name: plain(/\[\[[^\]]*\]\]/.exec(cell)?.[0]).replace(/^\d{4} /, '') });
  }
  return out;
}
/** «{{dl2|2026 Miami Open|MS=1|…}}» → «2026 Miami Open – Men's singles». */
function short(cell, women) {
  const m = /\{\{\s*dl2?\s*\|([^|{}]+)\|([^{}]*)\}\}/i.exec(cell); if (!m) return null;
  const has = k => new RegExp(`(?:^|\\|)\\s*${k}\\s*=\\s*1`).test(m[2]);
  return has('S') ? `${m[1].trim()} – Singles` : has(women ? '[WL]S' : 'MS') ? `${m[1].trim()} – ${women ? 'Women' : 'Men'}'s singles` : null;
}

/** «Current tennis rankings»: { asOf, rows: [{ rank, player, country, points }] }. */
export function parseRanking(source, women) {
  const m = new RegExp(`<section begin="?${women ? 'WTA' : 'ATP'} singles ranking"?\\s*/>([\\s\\S]*?)<section end`, 'i').exec(source); if (!m) return null;
  const as = /\{\{\s*as of\s*\|(\d{4})\|(\d{1,2})\|(\d{1,2})/i.exec(m[1]);
  const rows = wikiTable(m[1]).flatMap(row => {
    const rank = Number(plain(row[0])), points = Number(plain(row[2]).replace(/\D/g, '')), player = person(row[1] ?? '');
    return Number.isInteger(rank) && rank > 0 && points > 0 && player ? [{ rank, player, country: /\|([A-Z]{3})\s*\}\}/.exec(row[1])?.[1] ?? null, points }] : [];
  });
  return { asOf: as ? `${as[1]}-${as[2].padStart(2, '0')}-${as[3].padStart(2, '0')}` : isoDate(plain(m[1])), rows };
}
/** «Alex de Minaur (tennis)» → «Alex de Minaur». */
export const playerName = page => page.replace(/ \([^)]*\)$/, '');
