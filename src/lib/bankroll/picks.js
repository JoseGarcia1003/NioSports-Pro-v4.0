// What a saved bet backs, and how it is settled from a final result. Pure
// functions shared by the server (which settles) and the pages (which describe).
//   player: { market:'player', playerId, name, team, stat, side, line }
//   total:  { market:'total', period, side, line }        both teams' points
//   team:   { market:'team', team, period, side, line }   one team's points
//   winner: { market:'winner', team }                     overtime included
//   spread: { market:'spread', team, line }               line added to the team's score
// Every pick also carries { gameId, day, tipoff, home, visitor, source, late }.
import { msg, tr, num } from '$lib/i18n';
import { STATS } from '$lib/nba/props.js';
import { PERIODS } from '$lib/nba/team-props.js';

export const MARKETS = { player: msg('Jugador'), total: msg('Total'), team: msg('Puntos de equipo'), winner: msg('Ganador'), spread: msg('Hándicap') };
const PERIOD_IDS = PERIODS.map(([id]) => id);
const halfPoint = (v, limit) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit && Number.isInteger(v * 2);

/** The selection of a request, with only known fields, or null when it is not a valid one. */
export function readSelection(raw) {
  if (!raw || typeof raw !== 'object' || !Object.hasOwn(MARKETS, raw.market)) return null;
  const { market, side, line, team, stat } = raw, period = raw.period ?? 'game';
  if (!Number.isSafeInteger(raw.gameId) || raw.gameId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(raw.day ?? '')) return null;
  const base = { market, gameId: raw.gameId, day: raw.day, source: raw.source === 'signal' ? 'signal' : 'board' };
  const teamOk = typeof team === 'string' && /^[A-Z]{3}$/.test(team);
  if (market === 'winner') return teamOk ? { ...base, team } : null;
  if (market === 'spread') return teamOk && halfPoint(line, 60) ? { ...base, team, line } : null;
  if (!['over', 'under'].includes(side) || !halfPoint(line, 400) || line < 0) return null;
  if (market === 'player') return Number.isSafeInteger(raw.playerId) && raw.playerId > 0 && Object.hasOwn(STATS, stat ?? '') ? { ...base, playerId: raw.playerId, stat, side, line } : null;
  if (!PERIOD_IDS.includes(period) || (market === 'team' && !teamOk)) return null;
  return { ...base, ...(market === 'team' ? { team } : {}), period, side, line };
}

/** Same bet, whatever its price. */
export const samePick = (a, b) => !!a && !!b && ['market', 'gameId', 'playerId', 'stat', 'team', 'period', 'side', 'line']
  .every(k => (a[k] ?? (k === 'period' ? 'game' : null)) === (b[k] ?? (k === 'period' ? 'game' : null)) || (k === 'team' && a.market === 'player'));

const signed = v => (v > 0 ? `+${num(v)}` : v < 0 ? `−${num(-v)}` : '0');
const periodName = p => tr(PERIODS.find(([id]) => id === p)?.[1] ?? '');

/** «Jayson Tatum: más de 25,5 Puntos» in the reader's language. */
export function pickTitle(p) {
  if (p.market === 'winner') return tr('Gana {team}', { team: p.team });
  if (p.market === 'spread') return tr('{team} con hándicap {line}', { team: p.team, line: signed(p.line) });
  const what = { line: num(p.line), stat: p.market === 'player' ? tr(STATS[p.stat].label).toLowerCase() : tr('puntos') };
  const bet = p.side === 'over' ? tr('más de {line} {stat}', what) : tr('menos de {line} {stat}', what);
  return `${p.market === 'player' ? p.name : p.market === 'team' ? p.team : tr('Total')}: ${bet}${p.period && p.period !== 'game' ? ` (${periodName(p.period)})` : ''}`;
}
export const pickGame = p => `${p.visitor} @ ${p.home}`;

const over = (value, pick) => (value === pick.line ? 'push' : (value > pick.line) === (pick.side === 'over') ? 'win' : 'loss');

/** Points of each side in a period from [q1..q4]; null while any of its quarters is missing. */
function periodPoints(quarters, period) {
  const wanted = { h1: [0, 1], h2: [2, 3], q1: [0], q2: [1], q3: [2], q4: [3] }[period].map(i => quarters?.[i]);
  return wanted.every(Number.isInteger) ? wanted.reduce((s, v) => s + v, 0) : null;
}
const teamValue = (pick, home, visitor) => (home == null || visitor == null ? null
  : pick.market === 'total' ? home + visitor : pick.market === 'team' ? (pick.team === pick.home ? home : visitor)
    : (pick.team === pick.home ? home - visitor : visitor - home));

/**
 * Outcome of a team market from a stored final result (lib/nba/results.js toResult).
 * @returns {{ outcome: string, actual: number } | { review: string }}
 */
export function settleGame(pick, r) {
  if (pick.market === 'winner' || pick.market === 'spread' || pick.period === 'game') {
    const actual = teamValue(pick, r.home_pts, r.visitor_pts);
    if (pick.market === 'winner') return { outcome: actual > 0 ? 'win' : 'loss', actual };
    if (pick.market === 'spread') return { outcome: actual + pick.line === 0 ? 'push' : actual + pick.line > 0 ? 'win' : 'loss', actual };
    return { outcome: over(actual, pick), actual };
  }
  const actual = teamValue(pick, periodPoints(r.home_periods, pick.period), periodPoints(r.visitor_periods, pick.period));
  if (actual == null) return { review: 'no_periods' };
  const outcome = over(actual, pick);
  // Some sportsbooks add overtime to the second half and others do not: settle only when both agree.
  if (pick.period === 'h2' && r.overtime) {
    const extra = (pts, q) => pts - q.reduce((s, v) => s + v, 0);
    const withOvertime = actual + teamValue(pick, extra(r.home_pts, r.home_periods), extra(r.visitor_pts, r.visitor_periods));
    if (over(withOvertime, pick) !== outcome) return { review: 'overtime' };
  }
  return { outcome, actual };
}

/** Outcome of a player market from his official box score; a player who did not take the court voids the bet. */
export function settlePlayer(pick, box) {
  // Minutes come rounded: a 0 in the box score is a player who did take the court for seconds.
  if (box.absent) return { outcome: 'void', actual: null };
  const actual = STATS[pick.stat].value([null, null, null, null, ...['pts', 'reb', 'ast', 'fg3m', 'tov', 'stl', 'blk'].map(k => Number(box[k]))]);
  return Number.isFinite(actual) ? { outcome: over(actual, pick), actual } : { review: 'no_stat' };
}

/** Where a team market stands during the game (provider's raw game); null when it cannot be known yet. */
export function liveValue(pick, g) {
  if (pick.market === 'player') return null;
  if (!pick.period || pick.period === 'game') return teamValue(pick, g.home_team_score, g.visitor_team_score);
  const started = { h1: [1, 2], h2: [3, 4], q1: [1], q2: [2], q3: [3], q4: [4] }[pick.period].filter(n => n <= g.period);
  const points = s => started.reduce((sum, n) => sum + (g[`${s}_q${n}`] || 0), 0);
  return started.length ? teamValue(pick, points('home'), points('visitor')) : null;
}

/**
 * Where a bet stands now. Winner and handicap: 'ahead' | 'behind' | 'level'.
 * Points only ever go up, so a total says nothing until its line is 'passed'.
 */
export function standing(pick, value) {
  if (value == null) return null;
  if (!['winner', 'spread'].includes(pick.market)) return value > pick.line ? 'passed' : null;
  const margin = value + (pick.market === 'spread' ? pick.line : 0);
  return margin > 0 ? 'ahead' : margin < 0 ? 'behind' : 'level';
}

/**
 * The bet slip of a game (component BetSheet): its first selection and the markets the member may switch to.
 * `game` is a board game; `lines` { total, home, visitor } for that period and `spread` the home handicap, when known.
 */
export function gameSlip(game, { day, period = 'game', side = 'over', lines = {}, spread = null }) {
  const sides = [[game.visitor, lines.visitor, spread == null ? null : -spread], [game.home, lines.home, spread]];
  const markets = [
    { id: 'total', label: tr('Total'), pick: { market: 'total', period, line: lines.total } },
    ...sides.map(([team, line]) => ({ id: `pts-${team}`, label: tr('Puntos de {code}', { code: team }), pick: { market: 'team', team, period, line } })),
    // Winner and handicap are full-game markets.
    ...(period === 'game' ? sides.map(([team]) => ({ id: `win-${team}`, label: tr('Gana {team}', { team }), pick: { market: 'winner', team } })) : []),
    ...(period === 'game' ? sides.map(([team, , line]) => ({ id: `hcp-${team}`, label: tr('Hándicap {code}', { code: team }), pick: { market: 'spread', team, line } })) : [])
  ];
  return { markets, draft: { source: 'board', gameId: game.id, day, tipoff: game.datetime, home: game.home, visitor: game.visitor, side, ...markets[0].pick } };
}
