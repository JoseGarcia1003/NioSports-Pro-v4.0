import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { adminDatabase } from '$lib/server/entitlements.js';
import { loadGame } from '$lib/server/nba-game.js';

// One game with its score and, once finished, the box score. Public and the same
// for everyone. The id travels as ?id= (dynamic /api/ segments collide with the
// legacy root api/ folder on Vercel).
export async function GET({ url }) {
  const id = Number(url.searchParams.get('id'));
  if (!Number.isSafeInteger(id) || id <= 0) return json({ error: 'invalid game' }, { status: 400 });
  try {
    const found = await loadGame(adminDatabase(), env.BALLDONTLIE_API_KEY || '', id);
    if (!found) return json({ error: 'game_not_found' }, { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } });
    return json(found, { headers: { 'Cache-Control': 'public, max-age=30, s-maxage=60' } });
  } catch { return json({ error: 'game_unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
