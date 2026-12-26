// Server-side access to premium content. While PREMIUM_GATING_ENABLED is not
// 'true' (open beta) everything stays free. When enabled, whatever a plan does
// not include is removed HERE, before the response leaves the server; hiding it
// in the UI is not enough. What belongs to each plan: src/lib/product/plans.js.
export const gatingEnabled = env => env.PREMIUM_GATING_ENABLED === 'true';
export const isPaid = plan => plan === 'pro' || plan === 'elite' || plan === 'owner';

/** Free accounts receive one complete selection per day: the top-ranked one. */
export function gateEdition(edition, { plan, enabled }) {
  if (!edition || !enabled || isPaid(plan)) return { edition, locked: 0 };
  const [free, ...rest] = edition.entries;
  const redacted = rest.map(e => ({ locked: true, team: e.team, opponent: e.opponent, tipoff: e.tipoff, stat: e.stat }));
  return { edition: { ...edition, entries: free ? [{ ...free, freePick: true }, ...redacted] : [] }, locked: redacted.length };
}

/** Which settings are in place. Charging needs all of them, and the plan limits
 *  too: nobody should pay for something everyone already has. */
export function billingSetup(env) {
  return {
    gating: gatingEnabled(env), billing: env.BILLING_ENABLED === 'true',
    secret: !!env.WHOP_API_KEY, webhook: !!env.WHOP_WEBHOOK_SECRET,
    month: !!env.WHOP_PLAN_PRO, year: !!env.WHOP_PLAN_PRO_YEAR, sandbox: env.WHOP_SANDBOX === 'true'
  };
}
/** Can someone subscribe right now, and with which intervals? `testable`: the
 *  processor is connected, so the owner can try it. Test cards pay nothing, so
 *  the sandbox never opens the plans to everyone. */
export function billingState(env) {
  const { gating, billing, secret, webhook, month, year, sandbox } = billingSetup(env);
  const testable = secret && webhook && month, open = testable && gating && billing && !sandbox;
  return { open, year: open && year, testable };
}
