import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { requireIdentity } from '$lib/server/identity.js';
import { adminDatabase, getEntitlements } from '$lib/server/entitlements.js';
import { billingSetup, billingState, gatingEnabled } from '$lib/server/access.js';
import { isOwner } from '$lib/server/telemetry.js';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET({ request }) {
  const { uid } = await requireIdentity(request);
  const owner = isOwner(uid, env.OWNER_USER_IDS);
  // Only whether each setting exists, never its value, and only for the owner.
  return json({ ...(await getEntitlements(uid)), owner, beta: !gatingEnabled(env), billing: { open: billingState(env).open }, ...(owner ? { setup: billingSetup(env) } : {}) }, { headers: NO_STORE });
}

const RECENT_SECONDS = 5 * 60;
/** Erases everything stored about the person. Needs a sign-in from the last five
 *  minutes; the browser then removes the login itself from Firebase. */
export async function DELETE({ request }) {
  const { uid, authTime } = await requireIdentity(request);
  if (!(Date.now() / 1000 - authTime < RECENT_SECONDS)) return json({ error: 'recent_login_required' }, { status: 401, headers: NO_STORE });
  const { error } = await adminDatabase().rpc('account_erase', { p_user: uid });
  if (error) {
    const active = /Active subscription/.test(error.message || '');
    return json({ error: active ? 'active_subscription' : 'unavailable' }, { status: active ? 409 : 503, headers: NO_STORE });
  }
  return json({ erased: true }, { headers: NO_STORE });
}
