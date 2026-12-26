import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { requireIdentity } from '$lib/server/identity.js';
import { adminDatabase } from '$lib/server/entitlements.js';
import { whop, whopPage } from '$lib/server/whop.js';

// Where the person changes the card or cancels: a page of the processor.
export async function POST({ request }) {
  const { uid } = await requireIdentity(request);
  if (!env.WHOP_API_KEY) return json({ error: 'billing_disabled' }, { status: 503 });
  try {
    const { data } = await adminDatabase().from('billing_accounts').select('subscription_id').eq('user_id', uid).maybeSingle().throwOnError();
    if (!data?.subscription_id) return json({ error: 'no_subscription' }, { status: 404 });
    const membership = await whop(env, `/memberships/${encodeURIComponent(data.subscription_id)}`);
    return json({ url: whopPage(membership.manage_url || '/orders', env) });
  } catch (err) {
    console.error('[Billing portal]', err.message);
    return json({ error: 'billing_error' }, { status: 502 });
  }
}
