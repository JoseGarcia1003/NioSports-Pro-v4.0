// Settles everybody's saved bets after the night's games (Vercel cron, Bearer
// CRON_SECRET), so the balance is right even if nobody opens the page.
import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { requireJobSecret } from '$lib/server/job-secret.js';
import { adminDatabase } from '$lib/server/entitlements.js';
import { settlePicks } from '$lib/server/bets.js';

export async function GET({ request }) {
  requireJobSecret(request);
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const { settled, pending } = await settlePicks(adminDatabase(), env);
    return json({ settled, pending }, { headers });
  } catch { return json({ error: 'unavailable' }, { status: 502, headers }); }
}
