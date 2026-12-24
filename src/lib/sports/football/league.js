// Everything a league page needs, computed from its results: ratings replayed
// match by match, table, meetings and splits. Pure functions.
import { createFootballState, ensureSeason, applyFootballMatch, predictFootball, expectedGoals } from '../../models/football-goals.js';

const iso = n => { const s = String(n); return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`; };
/** Unpacks the stored file: clubs, played matches and calendar. */
export function unpack(file) {
  const [ids, names] = [file.clubs.map(c => c[0]), Object.fromEntries(file.clubs)];
  const matches = file.matches.map(([d, h, a, hg, ag, hh, ha, season], i) => ({ i, date: iso(d), h: ids[h], a: ids[a], hg, ag, half: hh == null ? null : [hh, ha], season }));
  const fixtures = file.fixtures.map(([d, time, h, a, round]) => ({ date: d ? iso(d) : null, time, h: ids[h], a: ids[a], round, season: file.season }));
  return { ...file, names, matches, fixtures };
}

/**
 * Adds newer results of the current season to the stored calendar. The results
 * grid has no dates: each match keeps the day it was scheduled for, and never
 * a day later than the grid itself.
 */
export function withResults(data, fresh) {
  if (!fresh?.results?.length || fresh.season !== data.season) return data;
  // A finished season says «complete» instead of a date: its calendar gives the last day.
  const last = fresh.update === 'complete' ? data.fixtures.reduce((d, f) => (f.date > d ? f.date : d), data.asOf) : fresh.update;
  const pair = m => `${m.h}|${m.a}`, score = new Map(fresh.results.map(([h, a, hg, ag]) => [`${h}|${a}`, [hg, ag]]));
  const known = new Set(data.matches.filter(m => m.season === data.season).map(pair)), added = [];
  const fixtures = data.fixtures.filter(f => {
    const s = score.get(pair(f)); if (!s || known.has(pair(f))) return !s;
    known.add(pair(f)); added.push({ date: f.date < last ? f.date : last, h: f.h, a: f.a, hg: s[0], ag: s[1], half: null, season: data.season });
    return false;
  });
  const matches = [...data.matches, ...added].sort((x, y) => x.date.localeCompare(y.date)).map((m, i) => ({ ...m, i }));
  return { ...data, matches, fixtures, scorers: fresh.scorers ?? data.scorers, asOf: last, source: 'Wikipedia', fetchedAt: fresh.fetchedAt ?? null, unmatched: score.size - fresh.results.filter(([h, a]) => known.has(`${h}|${a}`)).length };
}

/** Ratings after the last match; each match keeps what was expected before it. */
export function replay({ matches, fixtures = [], season }) {
  const state = createFootballState(), clubs = new Map();
  const add = m => { if (!clubs.has(m.season)) clubs.set(m.season, new Set()); clubs.get(m.season).add(m.h).add(m.a); };
  matches.forEach(add); fixtures.forEach(add);
  const list = s => ({ season: s, clubs: [...clubs.get(s)] });
  const seen = matches.map(m => {
    ensureSeason(state, list(m.season));
    const [eh, ea] = expectedGoals(state, m.h, m.a);
    applyFootballMatch(state, m);
    return { ...m, eh, ea };
  });
  if (clubs.has(season)) ensureSeason(state, list(season));
  return { state, matches: seen };
}

/** League table by points, goal difference and goals scored. */
export function table(matches, season, clubs = null) {
  const rows = new Map(), row = id => rows.get(id) ?? rows.set(id, { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, home: [0, 0, 0], away: [0, 0, 0], form: [] }).get(id);
  for (const id of clubs ?? []) row(id);
  for (const m of matches) if (m.season === season) for (const [id, f, c, side] of [[m.h, m.hg, m.ag, 'home'], [m.a, m.ag, m.hg, 'away']]) {
    const r = row(id), k = f > c ? 0 : f === c ? 1 : 2;
    r.p++; r[['w', 'd', 'l'][k]]++; r[side][k]++; r.gf += f; r.ga += c; r.pts += [3, 1, 0][k]; r.form.push(['w', 'd', 'l'][k]);
  }
  return [...rows.values()].map(r => ({ ...r, gd: r.gf - r.ga, form: r.form.slice(-5) })).sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.id.localeCompare(b.id)).map((r, i) => ({ ...r, rank: i + 1 }));
}

/** One club's matches, newest first, from its own point of view. */
export function clubMatches(matches, id) {
  return matches.filter(m => m.h === id || m.a === id).map(m => {
    const home = m.h === id, gf = home ? m.hg : m.ag, ga = home ? m.ag : m.hg;
    return { i: m.i, date: m.date, season: m.season, home, opponent: home ? m.a : m.h, gf, ga, margin: gf - ga, fair: gf - ga - (home ? m.eh - m.ea : m.ea - m.eh), won: gf > ga ? 1 : 0, points: gf > ga ? 3 : gf === ga ? 1 : 0, total: gf + ga, score: `${gf}-${ga}`, both: gf && ga ? 1 : 0 };
  }).reverse();
}
export { predictFootball };
