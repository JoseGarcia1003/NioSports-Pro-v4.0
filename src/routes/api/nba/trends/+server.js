import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { adminDatabase } from '$lib/server/entitlements.js';
import { requireIdentity } from '$lib/server/identity.js';
import { catchUpHistory, catchUpResults } from '$lib/server/nba-results.js';
import { clearTrendsCache, loadTrends } from '$lib/server/nba-trends.js';
import { dayFor } from '$lib/server/nba-props.js';
import { TEAMS } from '$lib/nba/season.js';

// Trends of one matchup: ?home=LAL&visitor=BOS&day=0|1 (New York day of the game).
export async function GET({ url, request }) {
  await requireIdentity(request);
  const home = url.searchParams.get('home'), visitor = url.searchParams.get('visitor');
  if (!Object.hasOwn(TEAMS, home ?? '') || !Object.hasOwn(TEAMS, visitor ?? '') || home === visitor) return json({ error: 'invalid_matchup' }, { status: 400 });
  const db = adminDatabase(), today = dayFor(0), options = { today, apiKey: env.BALLDONTLIE_API_KEY };
  try {
    const [updated, history] = await Promise.all([catchUpResults(db, options), catchUpHistory(db, options)]);
    if (updated || history?.stored) clearTrendsCache();
    const trends = await loadTrends(db, { home, visitor, day: dayFor(url.searchParams.get('day') === '0' ? 0 : 1) });
    // null: another visit asked less than a minute ago, so its state is unknown here.
    return json({ ...trends, historyComplete: history?.complete ?? null });
  } catch { return json({ error: 'trends_unavailable' }, { status: 503 }); }
}
