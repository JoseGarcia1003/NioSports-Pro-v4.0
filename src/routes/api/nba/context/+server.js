import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { adminDatabase } from '$lib/server/entitlements.js';
import { requireIdentity } from '$lib/server/identity.js';
import { catchUpResults } from '$lib/server/nba-results.js';
import { loadContext } from '$lib/server/nba-context.js';
import { dayFor } from '$lib/server/nba-props.js';

// Form, rest and season meetings of the teams playing today or tomorrow.
export async function GET({ url, request }) {
  await requireIdentity(request);
  const db = adminDatabase(), offset = url.searchParams.get('day') === '1' ? 1 : 0;
  try {
    await catchUpResults(db, { today: dayFor(0), apiKey: env.BALLDONTLIE_API_KEY });
    return json(await loadContext(db, env.BALLDONTLIE_API_KEY || '', offset));
  } catch { return json({ error: 'context_unavailable' }, { status: 503 }); }
}
