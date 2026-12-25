// Past seasons of NBA results, a few requests per run (Vercel cron, Bearer
// CRON_SECRET). The daily job alone would need weeks to load them; this one is
// scheduled at several hours and does nothing once the five seasons are stored.
import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { requireJobSecret } from '$lib/server/job-secret.js';
import { adminDatabase } from '$lib/server/entitlements.js';
import { catchUpHistory } from '$lib/server/nba-results.js';
import { dayFor } from '$lib/server/nba-props.js';

export async function GET({ request }) {
  requireJobSecret(request);
  const history = await catchUpHistory(adminDatabase(), { today: dayFor(0), apiKey: env.BALLDONTLIE_API_KEY, maxRequests: 4, timeoutMs: 6000 });
  return json(history, { status: history.failed ? 502 : 200, headers: { 'Cache-Control': 'no-store' } });
}
