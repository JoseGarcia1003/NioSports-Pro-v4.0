import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { adminDatabase } from '$lib/server/entitlements.js';
import { catchUpResults } from '$lib/server/nba-results.js';
import { loadContext } from '$lib/server/nba-context.js';
import { dayFor } from '$lib/server/nba-props.js';

// Form, rest and season meetings of the teams playing today or tomorrow.
// With ?game=<id>, only that game and its full detail. Public and the same for everyone.
export async function GET({ url }) {
  const db = adminDatabase(), offset = url.searchParams.get('day') === '1' ? 1 : 0;
  const only = url.searchParams.has('game') ? Number(url.searchParams.get('game')) : null;
  if (only != null && (!Number.isSafeInteger(only) || only <= 0)) return json({ error: 'invalid game' }, { status: 400 });
  try {
    await catchUpResults(db, { today: dayFor(0), apiKey: env.BALLDONTLIE_API_KEY });
    return json(await loadContext(db, env.BALLDONTLIE_API_KEY || '', offset, Date.now(), only), { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
  } catch { return json({ error: 'context_unavailable' }, { status: 503 }); }
}
