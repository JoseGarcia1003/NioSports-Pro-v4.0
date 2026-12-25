import { json } from '@sveltejs/kit';
import { adminDatabase } from '$lib/server/entitlements.js';
import { env } from '$env/dynamic/private';
import { allowedSeasons, loadSeason } from '$lib/server/nba-season.js';
import { catchUpResults } from '$lib/server/nba-results.js';
import { dayFor } from '$lib/server/nba-props.js';
import { freshness } from '$lib/sports/core/freshness.js';
import { SPORTS_CONFIG } from '$lib/sports/config.js';

// Season leaders (players and teams) and standings, from official box scores.
// Public and the same for everyone, so the edge answers most visits.
export async function GET({ url }) {
  const seasons = allowedSeasons();
  const season = url.searchParams.get('season') || seasons[0];
  if (!seasons.includes(season)) return json({ error: 'invalid season', seasons }, { status: 400 });
  try {
    const db = adminDatabase(), today = dayFor(0), current = season === seasons[0];
    const updated = current && await catchUpResults(db, { today, apiKey: env.BALLDONTLIE_API_KEY });
    const data = await loadSeason(db, season, { useCache: !updated });
    // A finished season cannot be out of date; the current one can.
    const late = through => current && !!through && !freshness(SPORTS_CONFIG.nba.freshness.boxScores, through, today).usable;
    return json({ ...data, stale: late(data.through), standingsStale: late(data.standingsThrough), seasons }, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=600, stale-while-revalidate=3600' } });
  } catch {
    return json({ error: 'stats_unavailable' }, { status: 503 });
  }
}
