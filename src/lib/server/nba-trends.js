// Trends of one matchup: official box scores of two seasons plus every stored
// final result. Cached per server instance; the data changes once a day.
import { matchupTrends } from '$lib/nba/trends.js';
import evidence from '$lib/nba/trend-evidence.json';
import { previousSeason, seasonFor } from '$lib/nba/season.js';
import { provenance } from '$lib/sports/core/contracts.js';
import { freshness } from '$lib/sports/core/freshness.js';
import { SPORTS_CONFIG } from '$lib/sports/config.js';
import { teamResults } from './nba-results.js';

const TTL_MS = 10 * 60 * 1000, MAX_ENTRIES = 60;
const cache = new Map();
export function clearTrendsCache() { cache.clear(); }

async function cached(key, now, load) {
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.value;
  const value = await load();
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
  cache.set(key, { at: now, value });
  return value;
}

/** @param {{ home: string, visitor: string, day: string, now?: number }} options day = New York day of the game */
export async function loadTrends(db, { home, visitor, day, now = Date.now() }) {
  const season = seasonFor(Date.parse(`${day}T12:00:00Z`)), from = previousSeason(season);
  return cached(`${home}:${visitor}:${day}`, now, async () => {
    const [players, teams, results] = await Promise.all([
      db.rpc('nba_trend_players', { p_teams: [home, visitor], p_from_season: from }),
      cached(`teams:${from}`, now, () => db.rpc('nba_trend_teams', { p_from_season: from }).then(r => { if (r.error) throw new Error('stats_unavailable'); return r.data || []; })),
      teamResults(db, [home, visitor])
    ]);
    if (players.error) throw new Error('stats_unavailable');
    const latest = list => list.reduce((max, d) => (d > max ? d : max), '') || null;
    const through = latest(teams.filter(t => t.team === home || t.team === visitor).map(t => t.games[0]?.[1] ?? ''));
    const resultsThrough = latest(results.map(r => r.game_date));
    const asOf = through ?? resultsThrough ?? day;
    const trends = matchupTrends({ players: players.data || [], teams, results, home, visitor, day, season, evidence,
      meta: { asOf, provenance: provenance('stats.nba.com', now) } });
    for (const t of [trends.h2h, trends.venue.home, trends.venue.visitor]) if (t) { t.asOf = resultsThrough; t.provenance = provenance('balldontlie', now); }
    const policy = SPORTS_CONFIG.nba.freshness.boxScores;
    return { home, visitor, day, season, fromSeason: from, through, resultsThrough, stale: !freshness(policy, through, day).usable,
      evidence: { measuredAt: evidence.measuredAt, from: evidence.from, to: evidence.to, games: evidence.games, kinds: evidence.kinds, clashGames: evidence.clash.n }, ...trends };
  });
}
