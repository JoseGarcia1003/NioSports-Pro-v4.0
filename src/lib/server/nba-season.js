import { playerRow, teamRows, standings, seasonFor, previousSeason } from '$lib/nba/season.js';
import { standingRows } from '$lib/nba/results.js';
import { boxSource } from './nba-box.js';
import { seasonResults } from './nba-results.js';
import { readAll } from './paged.js';

// Season statistics for the leaders tables and the standings, cached per
// server instance for 10 minutes (the data changes once a day with ingestion).
const TTL_MS = 10 * 60 * 1000;
const cache = new Map();

export function allowedSeasons(now = Date.now()) {
  const current = seasonFor(now);
  return [current, previousSeason(current)];
}

export async function loadSeason(db, season, { now = Date.now(), useCache = true } = {}) {
  const hit = cache.get(season);
  if (useCache && hit && now - hit.at < TTL_MS) return hit.value;
  const args = { p_season: season, p_season_type: 'Regular Season' };
  // A full season has 2,460 team rows: far more than one API answer can carry.
  const [players, games, results] = await Promise.all([
    readAll(() => db.rpc('nba_player_season', args).order('player_id')),
    readAll(() => db.rpc('nba_team_season_games', args).order('team').order('game_date', { ascending: false })),
    seasonResults(db, season)
  ]);
  if (players.error || games.error) throw new Error('stats_unavailable');
  const teamGames = games.data || [];
  const through = teamGames.reduce((max, g) => (String(g.game_date) > max ? String(g.game_date) : max), '') || null;
  // Standings come from the final results when those reach at least as far as the
  // box scores; the detailed statistics always come from the box scores.
  const resultsThrough = results.reduce((max, r) => (r.game_date > max ? r.game_date : max), '') || null;
  const useResults = !!resultsThrough && (!through || resultsThrough >= through);
  const value = {
    season, seasonType: 'Regular Season', through, source: await boxSource(db),
    players: (players.data || []).map(playerRow),
    teams: teamRows(teamGames),
    standings: standings(useResults ? standingRows(results) : teamGames),
    standingsThrough: useResults ? resultsThrough : through,
    standingsSource: useResults ? 'balldontlie' : 'stats.nba.com'
  };
  cache.set(season, { at: now, value });
  return value;
}

export function clearSeasonCache() { cache.clear(); }
