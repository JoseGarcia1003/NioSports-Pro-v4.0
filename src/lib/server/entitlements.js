import { createClient } from '@supabase/supabase-js';
import { error } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { gatingEnabled, isPaid } from './access.js';
import { isOwner } from './telemetry.js';

export function adminDatabase() {
  if (!env.VITE_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) error(503, 'Database unavailable');
  return createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
}

// The renewal is charged when the period ends and its notice takes a while: a
// paying member must not lose access in between.
const RENEWAL_GRACE = 24 * 3600 * 1000;
export function effectivePlan(account, now = Date.now()) {
  if (!account || !['active', 'trialing'].includes(account.subscription_status) ||
      !['pro', 'elite'].includes(account.plan) ||
      !(Date.parse(account.current_period_end) + RENEWAL_GRACE > now)) return 'free';
  return account.plan;
}

export async function getEntitlements(uid) {
  const { data, error: failure } = await adminDatabase().from('billing_accounts')
    .select('plan,subscription_status,current_period_end').eq('user_id', uid).maybeSingle();
  if (failure) error(503, 'Subscription verification unavailable');
  return { plan: effectivePlan(data), status: data?.subscription_status || 'none',
    currentPeriodEnd: data?.current_period_end || null };
}

/** Plan used to decide access: the owner always has everything. */
export async function planFor(uid, config = env) {
  return isOwner(uid, config.OWNER_USER_IDS) ? 'owner' : (await getEntitlements(uid)).plan;
}
/** Everything open? True for everyone during the beta; no database call then. */
export async function fullAccess(uid, config = env) {
  return !gatingEnabled(config) || isPaid(await planFor(uid, config));
}
