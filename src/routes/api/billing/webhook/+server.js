import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { adminDatabase } from '$lib/server/entitlements.js';
import { readMembership, signedByWhop, whop } from '$lib/server/whop.js';

// Whop tells us that a membership changed. An error answer makes it try again.
export async function POST({ request }) {
  if (!env.WHOP_API_KEY || !env.WHOP_WEBHOOK_SECRET) return json({ error: 'Webhook unavailable' }, { status: 503 });
  const raw = await request.text();
  if (!signedByWhop(raw, request.headers, env.WHOP_WEBHOOK_SECRET)) return json({ error: 'Invalid signature' }, { status: 400 });
  try {
    const event = JSON.parse(raw);
    if (!event.type?.startsWith('membership.') || !event.data?.id) return json({ received: true });
    // Ask for the current state: a late or repeated notice cannot restore old access.
    const membership = await whop(env, `/memberships/${encodeURIComponent(event.data.id)}`);
    const { user, sold, plan, status, end, updated } = readMembership(membership, env);
    if (!user || !sold) {
      // Someone may have paid without getting access: this must be visible.
      console.error('[Billing webhook] Membership without a known account or plan:', membership.id);
      return json({ received: true, ignored: true });
    }
    const { error } = await adminDatabase().rpc('billing_apply_membership', {
      p_event: request.headers.get('webhook-id'), p_type: event.type, p_user: user, p_customer: membership.user_id,
      p_membership: membership.id, p_plan: plan, p_status: status, p_end: end, p_updated: updated
    });
    if (error) throw error;
    return json({ received: true });
  } catch (error) {
    console.error('[Billing webhook] Processing failed:', error.message);
    return json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
