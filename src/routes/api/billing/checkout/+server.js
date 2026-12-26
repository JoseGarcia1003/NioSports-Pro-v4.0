import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { requireIdentity } from '$lib/server/identity.js';
import { billingState } from '$lib/server/access.js';
import { adminDatabase } from '$lib/server/entitlements.js';
import { isOwner } from '$lib/server/telemetry.js';
import { whop, whopPage } from '$lib/server/whop.js';
import { INTERVALS } from '$lib/product/plans.js';

export async function POST({ request }) {
  const { uid } = await requireIdentity(request);
  // Closed until every setting is in place (see billingSetup). The owner can go
  // through a payment before that, to prove that it works from start to finish.
  const billing = billingState(env);
  if (!billing.open && !(billing.testable && isOwner(uid, env.OWNER_USER_IDS))) return json({ error: 'billing_disabled' }, { status: 503 });
  const { interval } = await request.json().catch(() => ({}));
  // The browser names the interval; the price is always chosen here.
  const variant = INTERVALS.includes(interval) && (interval === 'year' ? env.WHOP_PLAN_PRO_YEAR : env.WHOP_PLAN_PRO);
  if (!variant) return json({ error: 'unknown_interval' }, { status: 400 });
  try {
    const { data } = await adminDatabase().from('billing_accounts').select('subscription_status').eq('user_id', uid).maybeSingle().throwOnError();
    // A second subscription would charge twice.
    if (['active', 'trialing', 'past_due'].includes(data?.subscription_status)) return json({ error: 'already_subscribed' }, { status: 409 });
    const origin = env.APP_ORIGIN || 'https://nio-sports-pro-v4-0.vercel.app';
    const checkout = await whop(env, '/checkout_configurations', { variant_id: variant, metadata: { userId: uid }, redirect_url: `${origin}/account?pago=ok` });
    return json({ url: whopPage(checkout.purchase_url, env) });
  } catch (err) {
    console.error('[Billing checkout]', err.message);
    return json({ error: 'billing_error' }, { status: 502 });
  }
}
