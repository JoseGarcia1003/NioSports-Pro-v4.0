// Final results (one row per game, with points per period) turned into the
// team-game rows, trends and match previews the app shows. Pure functions.
import { TEAMS } from './season.js';

export const seasonLabel = start => `${start}-${String((Number(start) + 1) % 100).padStart(2, '0')}`;
const REGULAR_SEASON_GAMES = 82;
const points = v => Number.isInteger(v) && v >= 0 && v <= 250;

/**
 * Provider game → stored row, or null when it is not a trustworthy final result.
 * Periods are kept only when they add up to the final score; otherwise the game
 * is stored without them instead of publishing a wrong half or quarter.
 */
export function toResult(g) {
  const state = String(g?.status_state || g?.status || '').toLowerCase();
  if (!g || !/^final/.test(state) || g.postponed) return null;
  const home = g.home_team?.abbreviation, visitor = g.visitor_team?.abbreviation;
  const hp = g.home_team_score, vp = g.visitor_team_score;
  if (!Number.isSafeInteger(g.id) || !TEAMS[home] || !TEAMS[visitor] || home === visitor) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(g.date).slice(0, 10)) || !Number.isInteger(g.season)) return null;
  if (!points(hp) || !points(vp) || !hp || !vp || hp === vp) return null;
  const q = side => [1, 2, 3, 4].map(n => g[`${side}_q${n}`]);
  const ot = side => [1, 2, 3].map(n => g[`${side}_ot${n}`]).filter(Number.isInteger);
  const hq = q('home'), vq = q('visitor'), ho = ot('home'), vo = ot('visitor');
  const sum = a => a.reduce((s, x) => s + x, 0);
  const overtime = ho.length > 0 || Number(g.period) > 4;
  // Beyond a third overtime the provider has no column: regulation must still tie.
  const adds = (quarters, extra, total) => sum(quarters) + sum(extra) === total || (g.period > 7 && sum(quarters) < total);
  const valid = [...hq, ...vq].every(points) && adds(hq, ho, hp) && adds(vq, vo, vp) && (!overtime || sum(hq) === sum(vq));
  return {
    game_id: g.id, season: seasonLabel(g.season), game_date: String(g.date).slice(0, 10),
    tipoff: Number.isFinite(Date.parse(g.datetime)) ? new Date(g.datetime).toISOString() : null,
    home, visitor, home_pts: hp, visitor_pts: vp,
    home_periods: valid ? hq : null, visitor_periods: valid ? vq : null, overtime,
    counts: !g.postseason && g.ist_stage !== 'Championship'
  };
}

/** One result → the same shape as a stored team box score, from both sides. */
export function teamGames(results) {
  return (results || []).flatMap(r => [
    { team: r.home, opponent: r.visitor, is_home: true, pts: r.home_pts, opp_pts: r.visitor_pts, own: r.home_periods, opp: r.visitor_periods },
    { team: r.visitor, opponent: r.home, is_home: false, pts: r.visitor_pts, opp_pts: r.home_pts, own: r.visitor_periods, opp: r.home_periods }
  ].map(t => ({ ...t, game_id: r.game_id, game_date: r.game_date, season: r.season, counts: r.counts, overtime: r.overtime })));
}

const byDateDesc = (a, b) => String(b.game_date).localeCompare(String(a.game_date));

/** Rows that count for the standings: a team's first 82 counting games (play-in excluded). */
export function standingRows(results) {
  const seen = new Map();
  return teamGames(results).filter(g => g.counts).sort((a, b) => byDateDesc(b, a)).filter(g => {
    const n = (seen.get(g.team) || 0) + 1;
    seen.set(g.team, n);
    return n <= REGULAR_SEASON_GAMES;
  });
}

const half = p => (p ? p[0] + p[1] : null);
/** Compact tuple for the board: [date, opp, home, for, against, season, q1For, q1Against, h1For, h1Against, q2For, q2Against, q3For, q3Against, q4For, q4Against]. */
export const toTuple = g => [g.game_date, g.opponent, g.is_home, g.pts, g.opp_pts, g.season,
  g.own?.[0] ?? null, g.opp?.[0] ?? null, half(g.own), half(g.opp),
  ...[1, 2, 3].flatMap(i => [g.own?.[i] ?? null, g.opp?.[i] ?? null])];

/** { [team]: tuples newest first }, completed with older box-score games when the season is short. */
export function recentByTeam(results, teams, older = null, limit = 20) {
  const rows = teamGames(results).sort(byDateDesc);
  const out = {};
  for (const team of teams) {
    const own = rows.filter(g => g.team === team).slice(0, limit).map(toTuple);
    const oldest = own.at(-1)?.[0];
    const previous = (older?.[team] || []).filter(t => !oldest || t[0] < oldest);
    const all = [...own, ...previous].slice(0, limit);
    if (all.length) out[team] = all;
  }
  return out;
}

const avg = list => { const v = list.filter(Number.isFinite); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const wl = list => ({ w: list.filter(g => g.pts > g.opp_pts).length, l: list.filter(g => g.pts < g.opp_pts).length });
const dayDiff = (a, b) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86400e3);

/** Facts about one team before a game on `day`; nothing here is an estimate. */
export function teamForm(rows, team, day, isHome) {
  const list = rows.filter(g => g.team === team && g.game_date < day).sort(byDateDesc);
  if (!list.length) return null;
  const counting = list.filter(g => g.counts), venue = counting.filter(g => g.is_home === isHome), last10 = list.slice(0, 10);
  const won = list[0].pts > list[0].opp_pts;
  const cut = list.findIndex(g => (g.pts > g.opp_pts) !== won);
  // 0 = also played the day before (back-to-back).
  const rest = dayDiff(day, list[0].game_date) - 1;
  return {
    team, record: wl(counting), venue: wl(venue), last10: wl(last10),
    streak: { won, n: cut === -1 ? list.length : cut },
    restDays: rest, gamesLast7: list.filter(g => dayDiff(day, g.game_date) <= 7).length,
    ptsFor: avg(last10.map(g => g.pts)), ptsAgainst: avg(last10.map(g => g.opp_pts)), total: avg(last10.map(g => g.pts + g.opp_pts)),
    firstHalf: avg(last10.map(g => half(g.own))), firstQuarter: avg(last10.map(g => g.own?.[0])),
    recent: list.slice(0, 5).map(g => ({ date: g.game_date, opponent: g.opponent, home: g.is_home, pts: g.pts, oppPts: g.opp_pts }))
  };
}

/** Preview of a game: both teams' form and their meetings this season. */
export function matchPreview(results, { home, visitor, day }) {
  const rows = teamGames(results);
  const meetings = (results || []).filter(r => r.game_date < day && [r.home, r.visitor].includes(home) && [r.home, r.visitor].includes(visitor))
    .sort(byDateDesc).map(r => ({ date: r.game_date, home: r.home, visitor: r.visitor, homePts: r.home_pts, visitorPts: r.visitor_pts, overtime: r.overtime }));
  return { home: teamForm(rows, home, day, true), visitor: teamForm(rows, visitor, day, false), meetings };
}

/**
 * What every team scores and allows per game this season, by period, with its
 * place in the league (1 = most points).
 * @returns {{ of: number, league: Record<string, number>, teams: Record<string, Record<string, { for: { value: number, rank: number }, against: { value: number, rank: number } }>> }}
 */
export function teamRanks(results) {
  const sum = (p, from, to) => (p ? p.slice(from, to).reduce((s, x) => s + x, 0) : null);
  const spans = { h1: [0, 2], h2: [2, 4], q1: [0, 1], q2: [1, 2], q3: [2, 3], q4: [3, 4] };
  const rows = teamGames(results).filter(g => g.counts), names = [...new Set(rows.map(g => g.team))];
  const out = { of: names.length, league: {}, teams: Object.fromEntries(names.map(t => [t, {}])) };
  for (const period of ['game', ...Object.keys(spans)]) {
    const value = (g, own) => (period === 'game' ? (own ? g.pts : g.opp_pts) : sum(own ? g.own : g.opp, ...spans[period]));
    out.league[period] = avg(rows.map(g => value(g, true)));
    for (const [key, own] of [['for', true], ['against', false]]) {
      const list = names.map(team => ({ team, value: avg(rows.filter(g => g.team === team).map(g => value(g, own))) })).filter(x => x.value != null);
      for (const x of list) (out.teams[x.team][period] ||= {})[key] = { value: x.value, rank: 1 + list.filter(y => y.value > x.value).length };
    }
  }
  return out;
}
