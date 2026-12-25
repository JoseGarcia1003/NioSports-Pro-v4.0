// The match the landing explains to visitors: a real one, the next to be played
// in the first competition with games, with the estimate every page shows.
import { footballSlate, footballTrends } from './football.js';
import { tennisGames } from './tennis.js';
import { LEAGUES } from '$lib/sports/football/leagues.js';

const HOUR = 3600e3, SOON = 72 * HOUR, AHEAD = 14 * 24 * HOUR, TTL = 15 * 60 * 1000;
let kept = null;
export function clearFeatured() { kept = null; }

const evenness = m => Math.abs(m.p.result.home - m.p.result.away);
/** The most even match of the first day, in the best-known league playing that day. */
export function chooseMatch(slate) {
  if (!slate.length) return null;
  const day = slate[0].date, order = LEAGUES.map(l => l.id), today = slate.filter(m => m.date === day);
  const league = today.map(m => m.league.id).sort((a, b) => order.indexOf(a) - order.indexOf(b))[0];
  return today.filter(m => m.league.id === league).sort((a, b) => evenness(a) - evenness(b))[0];
}

async function football(from, until, now) {
  const m = chooseMatch(await footballSlate(from, until, now));
  if (!m) return null;
  const t = await footballTrends(m.league.id, m.h.id, m.a.id, now), [home, away] = [t.clubs[m.h.id], t.clubs[m.a.id]];
  const wins = id => t.meetings.filter(g => (g.score[0] > g.score[1] ? g.home : g.score[0] < g.score[1] ? g.away : null) === id).length;
  const goals = g => ({ n: g.here.n, gf: g.here.gf, ga: g.here.ga });
  return { sport: 'football', league: t.league, date: m.date, startsAt: m.startsAt, home: { ...home, rank: t.rows.home?.rank ?? null, pts: t.rows.home?.pts ?? null }, away: { ...away, rank: t.rows.away?.rank ?? null, pts: t.rows.away?.pts ?? null },
    result: m.p.result, expected: [m.p.expected.home, m.p.expected.away], over25: m.p.over25, goals: t.goals.map(goals), meetings: { n: t.meetings.length, home: wins(m.h.id), away: wins(m.a.id) }, asOf: t.asOf };
}
async function tennis(now) {
  for (const tour of ['atp', 'wta']) {
    const t = await tennisGames(tour, now), m = t.open.filter(x => x.p != null).sort((x, y) => y.round - x.round || Math.abs(x.p - 0.5) - Math.abs(y.p - 0.5))[0];
    if (m) return { sport: 'tennis', tour: t.tour, event: m.event, round: m.round, a: m.a, b: m.b, p: m.p, faces: { [m.a]: t.faces[m.a], [m.b]: t.faces[m.b] }, asOf: t.asOf };
  }
  return null;
}

/** @returns {Promise<object|null>} never throws: the landing stands without it */
export async function featuredMatch(now = Date.now()) {
  if (kept && now - kept.at < TTL) return kept.value;
  let value = null;
  try { value = (await football(now, now + SOON, now)) ?? (await tennis(now)) ?? (await football(now, now + AHEAD, now)); } catch (e) { console.error('[featured]', e?.message); }
  kept = { at: now, value };
  return value;
}
