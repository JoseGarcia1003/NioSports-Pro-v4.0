import { calendarDays } from '$lib/nba/days.js';
import { recentByTeam } from '$lib/nba/results.js';
import { seasonFor } from '$lib/nba/season.js';
import { boxScoresFresh } from '$lib/nba/freshness.js';
import { boxSource } from './nba-box.js';
import { injuryById, loadInjuries } from './nba-injuries.js';
import { seasonResults } from './nba-results.js';
import { nbaSchedule } from './nba-schedule.js';

// Builds today's (or tomorrow's) props board: cached provider schedule + ingested box scores.

export const MIN_MINUTES_L5 = 12;
/** Games per player on the board: these, or the whole season when it is longer. */
const MIN_GAMES = 20;

const toGame = g => ({ id: g.id, datetime: g.datetime, status: g.status_state || g.status, home: g.home_team.abbreviation, visitor: g.visitor_team.abbreviation, homeName: g.home_team.full_name, visitorName: g.visitor_team.full_name });

/** Keeps rotation players of the current season and attaches tonight's opponent. */
export function selectPlayers(rows, games) {
  const opponent = new Map();
  for (const g of games) { opponent.set(g.home, { opp: g.visitor, home: true, gameId: g.id }); opponent.set(g.visitor, { opp: g.home, home: false, gameId: g.id }); }
  const season = rows.reduce((max, r) => { const s = r.games?.[0]?.[8]; return s && (!max || s > max) ? s : max; }, null);
  return rows
    .filter(r => Array.isArray(r.games) && r.games.length && r.games[0][8] === season && opponent.has(r.team))
    .map(r => {
      const l5 = r.games.slice(0, 5);
      const minutes = l5.reduce((s, g) => s + Number(g[3]), 0) / l5.length;
      return { id: r.player_id, name: r.player_name, team: r.team, ...opponent.get(r.team), minutesL5: Math.round(minutes * 10) / 10, games: r.games.filter((g, i) => i < MIN_GAMES || g[8] === season) };
    })
    .filter(p => p.minutesL5 >= MIN_MINUTES_L5)
    .sort((a, b) => b.minutesL5 - a.minutesL5);
}

/** NBA calendar day: 0 = today, 1 = tomorrow, -1 = yesterday (New York). */
export function dayFor(offset, now = Date.now()) {
  const [today, tomorrow] = calendarDays(now, 'America/New_York');
  if (offset === -1) return new Date(Date.parse(`${today}T12:00:00Z`) - 86400e3).toISOString().slice(0, 10);
  return [today, tomorrow][offset];
}

/**
 * Today's (or tomorrow's) board: schedule, rotation players with recent games and
 * what each team allows. Throws Error('schedule_unavailable' | 'stats_unavailable').
 */
export async function loadBoard(db, apiKey, offset = 0) {
  const day = dayFor(offset);
  if (!apiKey) throw new Error('schedule_unavailable');
  let games;
  try { games = (await nbaSchedule(db, day, apiKey)).games.map(toGame); } catch { throw new Error('schedule_unavailable'); }
  if (!games.length) return { day, games: [], players: [], statsThrough: null, season: null, defense: null };
  const teams = [...new Set(games.flatMap(g => [g.home, g.visitor]))];
  // Every game of the season, because the page shows season figures; at least 20 for
  // the L20. A traded player can have a few more games than any team.
  const injuries = loadInjuries(db, apiKey);
  const results = await seasonResults(db, seasonFor(Date.parse(`${day}T12:00:00Z`)));
  const played = new Map();
  for (const r of results) for (const t of [r.home, r.visitor]) played.set(t, (played.get(t) || 0) + 1);
  const limit = played.size ? Math.min(82, Math.max(MIN_GAMES, Math.max(...played.values()) + 5)) : 82;
  const { data, error } = await db.rpc('nba_recent_player_games', { p_teams: teams, p_limit: limit });
  if (error) throw new Error('stats_unavailable');
  const players = selectPlayers(data || [], games);
  // Who is out or in doubt: optional, and null when there is no report (not "nobody is out").
  const report = await injuries;
  if (report) { const hurt = injuryById(report); for (const p of players) p.injury = hurt.get(p.id) ?? null; }
  const statsThrough = players.reduce((max, p) => (p.games[0][0] > max ? p.games[0][0] : max), '') || null;
  const season = players[0]?.games[0]?.[8] ?? null;
  let defense = null;
  if (season) {
    const allowed = await db.rpc('nba_team_allowed', { p_season: season });
    if (!allowed.error) defense = Object.fromEntries((allowed.data || []).map(r => [r.team, { games: r.games, pts: Number(r.pts), reb: Number(r.reb), ast: Number(r.ast), fg3m: Number(r.fg3m) }]));
  }
  // Official positions and what each team allows by position: optional context,
  // absent (null) until the owner's script has sent positions.
  let defenseByPosition = null;
  if (season && players.length) {
    const pos = await db.from('nba_players').select('player_id, position').in('player_id', players.map(p => p.id));
    if (!pos.error) {
      const byId = new Map((pos.data || []).map(r => [r.player_id, r.position]));
      for (const p of players) p.position = byId.get(p.id) ?? null;
      if (byId.size) {
        const allowed = await db.rpc('nba_team_allowed_by_position', { p_season: season });
        if (!allowed.error) defenseByPosition = groupByPosition(allowed.data);
      }
    }
  }
  // Team points scored/allowed per game (team props); optional like the rest of the context.
  // Final results (with halves and quarters) lead; box-score sums only complete
  // the 20 games early in the season or while results are still loading.
  const recent = await db.rpc('nba_team_recent_games', { p_teams: teams, p_limit: 20 });
  const boxGames = recent.error ? null : Object.fromEntries((recent.data || []).map(r => [r.team, r.games]));
  const resultsThrough = results.reduce((max, r) => (r.game_date > max ? r.game_date : max), '') || null;
  const boxThrough = Object.values(boxGames || {}).reduce((max, g) => (g[0]?.[0] > max ? g[0][0] : max), '') || null;
  const useResults = !!resultsThrough && (!boxThrough || resultsThrough >= boxThrough);
  const teamGames = useResults ? recentByTeam(results, teams, boxGames) : boxGames;
  const teamsThrough = useResults ? resultsThrough : boxThrough;
  return { day, games, players, statsThrough, season, defense, defenseByPosition, teams: teamGames,
    teamsThrough, teamsSource: useResults ? 'balldontlie' : 'stats.nba.com', statsSource: await boxSource(db), injuriesAt: report?.fetchedAt ?? null,
    statsFresh: boxScoresFresh(statsThrough, day), teamsFresh: boxScoresFresh(teamsThrough, day) };
}

/** Rows {team, pos, games, pts, reb, ast, fg3m} → { [team]: { [pos]: {...} } }. */
export function groupByPosition(rows) {
  const out = {};
  for (const r of rows || []) {
    if (!/^[GFC]$/.test(r.pos)) continue;
    (out[r.team] ||= {})[r.pos] = { games: r.games, pts: Number(r.pts), reb: Number(r.reb), ast: Number(r.ast), fg3m: Number(r.fg3m) };
  }
  return out;
}

/**
 * Rotation teammates for a player's current team and season, with the games each
 * one played. rows: box scores of other players of that team in the player's games.
 * @param {Array<{player_id:number, player_name:string, game_id:string, minutes:number|string}>} rows
 * @param {{ team: string, season: string, gameIds: string[] }} scope
 */
export function rotationTeammates(rows, scope, { limit = 8, minMinutes = 15 } = {}) {
  const total = scope.gameIds.length;
  if (!total) return [];
  const inScope = new Set(scope.gameIds);
  const byId = new Map();
  for (const r of rows || []) {
    if (!inScope.has(r.game_id)) continue;
    const m = byId.get(r.player_id) || { id: r.player_id, name: r.player_name, minutes: 0, gameIds: [] };
    m.minutes += Number(r.minutes) || 0;
    m.gameIds.push(r.game_id);
    byId.set(r.player_id, m);
  }
  return [...byId.values()]
    .map(m => ({ ...m, minutes: Math.round((m.minutes / m.gameIds.length) * 10) / 10, team: scope.team, season: scope.season, missed: total - m.gameIds.length }))
    // A regular must have played a fair share: someone who joined late would
    // otherwise look "absent" in games before he was on the roster.
    .filter(m => m.minutes >= minMinutes && m.gameIds.length >= Math.max(2, Math.ceil(total * 0.4)))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, limit);
}
