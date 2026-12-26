// Settles everybody's saved bets after the night's games (Vercel cron, Bearer
// CRON_SECRET), so the balance is right even if nobody opens the page. First it
// stores the finished games: final scores and, with the ALL-STAR plan, players.
import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { requireJobSecret } from '$lib/server/job-secret.js';
import { adminDatabase } from '$lib/server/entitlements.js';
import { dayFor } from '$lib/server/nba-props.js';
import { syncBoxScores } from '$lib/server/nba-box.js';
import { syncNbaResults } from '$lib/server/nba-results.js';
import { settlePicks } from '$lib/server/bets.js';

export async function GET({ request }) {
  requireJobSecret(request);
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const db = adminDatabase(), day = { today: dayFor(0), apiKey: env.BALLDONTLIE_API_KEY };
    // One request each on the free plan (5 a minute): the schedule needs the rest.
    await syncNbaResults(db, { ...day, maxRequests: 1 }).catch(() => {});
    const box = await syncBoxScores(db, day);
    const { settled, pending } = await settlePicks(db, env);
    return json({ settled, pending, box: { status: box.status, games: box.games } }, { headers });
  } catch { return json({ error: 'unavailable' }, { status: 502, headers }); }
}
