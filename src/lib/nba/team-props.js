// Team props from stored box scores: points scored by a team and the combined
// game total, measured against a line. Pure functions; no estimates.
import { msg } from '$lib/i18n';
const r5 = x => Math.round(x * 2) / 2;

/** Periods a team line can refer to. */
export const PERIODS = [['game', msg('Partido')], ['h1', msg('1.ª mitad')], ['h2', msg('2.ª mitad')], ['q1', msg('1.er cuarto')], ['q2', msg('2.º cuarto')], ['q3', msg('3.er cuarto')], ['q4', msg('4.º cuarto')]];

/** [date, opp, home, for, against, season, q1For, q1Against, h1For, h1Against, then q2, q3, q4 for/against]
 *  → object (period fields only when known). The second half adds the last two quarters, without overtime. */
export function toTeamGame(t) {
  const game = { date: t[0], opponent: t[1], home: t[2], pf: Number(t[3]), pa: Number(t[4]), season: t[5], total: Number(t[3]) + Number(t[4]) };
  if (t[6] != null && t[7] != null) game.q1 = { pf: t[6], pa: t[7], total: t[6] + t[7] };
  if (t[8] != null && t[9] != null) game.h1 = { pf: t[8], pa: t[9], total: t[8] + t[9] };
  for (const [key, i] of [['q2', 10], ['q3', 12], ['q4', 14]]) if (t[i] != null && t[i + 1] != null) game[key] = { pf: t[i], pa: t[i + 1], total: t[i] + t[i + 1] };
  if (game.q3 && game.q4) game.h2 = { pf: game.q3.pf + game.q4.pf, pa: game.q3.pa + game.q4.pa, total: game.q3.total + game.q4.total };
  return game;
}

/** Same games seen through one period; games without that detail are left out. */
export function forPeriod(games, period) {
  return period === 'game' ? games : games.filter(g => g[period]).map(g => ({ ...g, ...g[period] }));
}

/** Over/under/push of `values` against a line for the first n (null = all). */
export function rateVs(values, line, n = null) {
  const sample = (n == null ? values : values.slice(0, n)).filter(Number.isFinite);
  let over = 0, under = 0, push = 0;
  for (const v of sample) { if (v > line) over++; else if (v < line) under++; else push++; }
  const decided = over + under;
  return { n: sample.length, over, under, push, rate: decided ? over / decided : null };
}

export function mean(values, n = null) {
  const v = (n == null ? values : values.slice(0, n)).filter(Number.isFinite);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
}

/** Reference line: median of the last 10 values, set on the half point (never a market line). */
export function teamReferenceLine(values) {
  const v = values.slice(0, 10).filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  const median = v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
  const half = r5(median);
  return Number.isInteger(half) ? half + 0.5 : half;
}

/** Last word of a full team name ("Boston Celtics" → "celtics") to pair providers. */
export const nickname = full => String(full || '').trim().split(/\s+/).pop().toLowerCase();

/** Market game total for a board game ({homeName, visitorName, datetime}) from cached totals. */
export function marketTotalFor(game, totals) {
  if (!Array.isArray(totals?.events)) return null;
  const start = Date.parse(game.datetime);
  const hit = totals.events.find(e => String(e.home).toLowerCase().endsWith(nickname(game.homeName)) && String(e.away).toLowerCase().endsWith(nickname(game.visitorName)) && Math.abs(Date.parse(e.commenceTime) - start) < 12 * 3600000);
  return hit && Number.isFinite(hit.consensus) ? { point: hit.consensus, books: hit.books?.length ?? 0, spread: hit.spread ?? null, homeChance: hit.homeChance ?? null } : null;
}

/**
 * Points each team needs for the sportsbooks' total and handicap to hold, on the
 * half point: with 215.5 and home -4.5, 110.5 and 105.5. Worked out, not offered by a book.
 */
export function impliedLines(market) {
  if (!Number.isFinite(market?.point) || !Number.isFinite(market?.spread)) return null;
  const half = v => Math.floor(v) + 0.5;
  return { home: half((market.point - market.spread) / 2), visitor: half((market.point + market.spread) / 2) };
}
