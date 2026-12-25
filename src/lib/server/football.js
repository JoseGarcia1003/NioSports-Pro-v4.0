// Football pages: the stored history of each league, brought up to date with the
// copy the daily job keeps, and the views built from it.
import { LEAGUES, leagueById } from '$lib/sports/football/leagues.js';
import { clubColor } from '$lib/sports/football/colors.js';
import { unpack, withResults, replay, table, clubMatches, predictFootball } from '$lib/sports/football/league.js';
import { footballMatchup, goalProfile, squadLines } from '$lib/sports/football/board.js';
import { leaguePages } from '$lib/sports/football/wikipedia.js';
import { pageUrl } from '$lib/sports/core/wikipedia-api.js';
import { zonedInstant } from '$lib/sports/core/zoned.js';
import { brief } from '$lib/sports/trend-record.js';
import { provenance } from '$lib/sports/core/contracts.js';
import evidence from '$lib/sports/football/trend-evidence.json';
import evaluation from '$lib/models/evaluations/football-goals-1.0.0.json';
import { freshCopy } from './sport-cache.js';

const files = import.meta.glob('./sports-data/football/*.json', { import: 'default' });
const file = name => files[`./sports-data/football/${name}.json`]?.() ?? null;
export const FOOTBALL_KEY = id => `football:season:${id}`;
/** The history shipped with the site, without the daily copy. */
export const storedLeague = async id => unpack(await file(id));
const ready = new Map();

async function league(id) {
  const fresh = await freshCopy(FOOTBALL_KEY(id)), stamp = fresh?.fetchedAt ?? 'shipped';
  if (ready.get(id)?.stamp === stamp) return ready.get(id);
  const stored = unpack(await file(id)), base = fresh && String(fresh.update) >= stored.asOf ? withResults(stored, fresh) : stored;
  const data = { ...base, codes: { ...stored.codes, ...fresh?.codes } }, run = replay(data);
  const built = { stamp, data, ...run, clubs: [...new Set([...run.matches.filter(m => m.season === data.season).flatMap(m => [m.h, m.a]), ...data.fixtures.flatMap(f => [f.h, f.a])])] };
  ready.set(id, built);
  return built;
}
const squads = async id => (await file(`squads-${id}`)) ?? null;

const known = id => leagueById(id) ?? LEAGUES[0];
/** What every football page needs to know about the league it shows. */
function frame(meta, { data, clubs }) {
  const club = id => ({ id, name: data.names[id] ?? id, abbr: data.codes?.[id] ?? (data.names[id] ?? id).replace(/[^\p{L}]/gu, '').slice(0, 3).toUpperCase(), color: clubColor(id) });
  return { league: { id: meta.id, name: meta.name, country: meta.country }, leagues: LEAGUES.map(l => ({ id: l.id, name: l.name, country: l.country })), season: data.season, singleYear: meta.id === 'bra1', asOf: data.asOf,
    page: pageUrl(leaguePages(meta.id, data.season).page), clubs: Object.fromEntries([...new Set([...clubs])].map(id => [id, club(id)])), club };
}
const DAY = 86400e3, iso = t => new Date(t).toISOString().slice(0, 10);
const estimate = (state, h, a) => { const p = predictFootball(state, h, a); return p && { ...p.result, over25: p.over25, bothScore: p.bothScore, score: [p.likelyScore.home, p.likelyScore.away], expected: [p.expected.home, p.expected.away] }; };

export async function footballGames(id, now = Date.now()) {
  const meta = known(id), l = await league(meta.id), { club, ...page } = frame(meta, l), today = iso(now);
  const next = l.data.fixtures.filter(f => f.date >= today).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '')), first = next[0]?.date;
  // One round: what is played within a week of the next match.
  const upcoming = next.filter(f => Date.parse(f.date) - Date.parse(first) < 5 * DAY).slice(0, 24).map(f => ({ h: f.h, a: f.a, date: f.date, startsAt: zonedInstant(f.date, f.time, meta.zone), p: estimate(l.state, f.h, f.a) }));
  const results = l.matches.filter(m => m.season === l.data.season).slice(-12).reverse().map(m => ({ h: m.h, a: m.a, date: m.date, score: [m.hg, m.ag] }));
  return { ...page, upcoming, results, pending: l.data.fixtures.filter(f => f.date && f.date < l.data.asOf).length };
}

export async function footballTrends(id, homeId, awayId, now = Date.now()) {
  const meta = known(id), l = await league(meta.id), { club, ...page } = frame(meta, l), today = iso(now);
  const next = l.data.fixtures.filter(f => f.date >= today).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '')).slice(0, 12).map(f => ({ h: f.h, a: f.a, date: f.date, startsAt: zonedInstant(f.date, f.time, meta.zone) }));
  const valid = l.clubs.includes(homeId) && l.clubs.includes(awayId) && homeId !== awayId;
  const top = table(l.matches, l.data.season, l.clubs), chosen = valid ? [homeId, awayId] : next[0] ? [next[0].h, next[0].a] : [top[0].id, top[1].id];
  const own = await squads(meta.id);
  const view = brief(footballMatchup({ league: l.data, state: l.state, matches: l.matches, home: chosen[0], away: chosen[1], squads: own, evidence, names: l.data.names, meta: { asOf: l.data.asOf, provenance: provenance('openfootball + Wikipedia', now) } }));
  const people = new Set(view.meetings.flatMap(m => [m.home, m.away]).concat(Object.values(view.recent).flat().map(g => g.opponent)).filter(k => !page.clubs[k]));
  for (const k of people) page.clubs[k] = club(k);
  const row = k => top.find(t => t.id === k);
  return { ...page, current: l.clubs, next, ...view, rows: { home: row(chosen[0]), away: row(chosen[1]) }, squadSeason: own?.season ?? null, evidence };
}

export async function footballTable(id, season) {
  const meta = known(id), l = await league(meta.id), { club, ...page } = frame(meta, l);
  const seasons = [...new Set(l.matches.map(m => m.season))].sort((a, b) => b - a), shown = seasons.includes(season) ? season : seasons[0];
  const rows = table(l.matches, shown, shown === l.data.season ? l.clubs : null);
  for (const r of rows) page.clubs[r.id] ??= club(r.id);
  return { ...page, seasons, shown, rows };
}

export async function footballStats(id) {
  const meta = known(id), l = await league(meta.id), { club, ...page } = frame(meta, l);
  const rows = l.clubs.map(k => { const all = clubMatches(l.matches, k), now = all.filter(m => m.season === l.data.season), s = l.state.clubs[k];
    // Strength against an average rival, at a neutral ground.
    return { id: k, ...goalProfile(now), attack: Math.exp(l.state.level + s.a), defence: Math.exp(l.state.level + s.d) }; });
  return { ...page, rows, evaluation: { model: evaluation.model, tests: evaluation.tests, league: evaluation.byLeague.find(x => x.league === meta.id) }, evidence };
}

export async function footballPlayers(id) {
  const meta = known(id), l = await league(meta.id), { club, ...page } = frame(meta, l), own = await squads(meta.id);
  const scorers = (l.data.scorers ?? []).map(s => { const played = l.matches.filter(m => m.season === l.data.season && (m.h === s.club || m.a === s.club)), team = played.reduce((t, m) => t + (m.h === s.club ? m.hg : m.ag), 0); return { ...s, teamGoals: team, share: team ? s.goals / team : null }; });
  const lines = own ? Object.keys(own.squads).flatMap(k => squadLines(own, k)).filter(p => p.minutes >= 900) : [];
  for (const p of [...lines, ...scorers]) page.clubs[p.club] ??= club(p.club);
  return { ...page, scorers, squadSeason: own?.season ?? null, players: lines.map(p => ({ ...p, per90: (90 * p.goals) / p.minutes })).sort((a, b) => b.goals - a.goals || b.per90 - a.per90).slice(0, 150) };
}

/** Matches of every league scheduled inside a window, with their estimate. Without a time, the day itself is the start: never later than the real one. */
export async function footballSlate(from, until, now = Date.now()) {
  const out = [];
  for (const meta of LEAGUES) {
    const l = await league(meta.id), today = iso(now);
    // Matches long past their date and still without result: the copy is behind.
    const late = l.data.fixtures.filter(f => f.date && f.date < iso(now - 5 * DAY)).length;
    for (const f of l.data.fixtures) {
      if (!f.date || f.date < today) continue;
      const startsAt = zonedInstant(f.date, f.time, meta.zone), start = Date.parse(startsAt ?? zonedInstant(f.date, '00:00', meta.zone));
      if (start < from || start >= until) continue;
      const p = predictFootball(l.state, f.h, f.a);
      if (p) out.push({ league: { id: meta.id, name: meta.name }, season: l.data.season, asOf: l.data.asOf, late, date: f.date, startsAt, start, end: startsAt ? start : start + DAY, h: { id: f.h, name: l.data.names[f.h] ?? f.h }, a: { id: f.a, name: l.data.names[f.a] ?? f.a }, p });
    }
  }
  return out.sort((x, y) => x.start - y.start || x.league.id.localeCompare(y.league.id) || x.h.id.localeCompare(y.h.id));
}
/** Final scores of a league and season, by pair of clubs. */
export async function footballScores(id, season) {
  if (!leagueById(id)) return new Map();
  return new Map((await league(id)).matches.filter(m => m.season === season).map(m => [`${m.h}|${m.a}`, [m.hg, m.ag]]));
}
