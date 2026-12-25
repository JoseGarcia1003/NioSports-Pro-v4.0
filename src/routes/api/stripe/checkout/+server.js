// src/routes/api/stripe/checkout/+server.js
import { json, isHttpError } from '@sveltejs/kit';
import { requireIdentity } from '$lib/server/identity.js';
import { billingState } from '$lib/server/access.js';
import { INTERVALS } from '$lib/product/plans.js';
import { env } from '$env/dynamic/private';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';



function getSupabase() {
  return createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
}

export async function POST({ request }) {
  const identity = await requireIdentity(request);
  // Paid plans stay closed during the open beta. Opening them is an explicit owner
  // decision (see billingSetup) after payments, data and the legal review are validated.
  const billing = billingState(env);
  if (!billing.open) return json({ error: 'billing_disabled' }, { status: 503 });
  const stripe = new Stripe(env.STRIPE_SECRET_KEY);
  try {
    const { interval } = await request.json();
    const userId = identity.uid;
    const userEmail = identity.email;
    // The browser names the interval; the price is always chosen here.
    if (!INTERVALS.includes(interval) || (interval === 'year' && !billing.year)) return json({ error: 'unknown_interval' }, { status: 400 });
    const priceId = interval === 'year' ? env.STRIPE_PRICE_PRO_YEAR : env.STRIPE_PRICE_PRO;

    const supabase = getSupabase();

    // Check if user already has a Stripe customer
    const { data: profile } = await supabase
      .from('billing_accounts')
      .select('stripe_customer_id, subscription_status')
      .eq('user_id', userId)
      .maybeSingle().throwOnError();

    // A second subscription would charge twice: changes go through the portal.
    if (['active', 'trialing', 'past_due'].includes(profile?.subscription_status)) return json({ error: 'already_subscribed' }, { status: 409 });

    let customerId = profile?.stripe_customer_id;

    // Create Stripe customer if needed
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: userEmail,
        metadata: { userId },
      });
      customerId = customer.id;

      // Save customer ID
      await supabase
        .from('billing_accounts')
        .upsert({
          user_id: userId,
          stripe_customer_id: customerId,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' }).throwOnError();
    }

    // Determine success/cancel URLs
    const origin = env.APP_ORIGIN || 'https://nio-sports-pro-v4-0.vercel.app';

    // Create checkout session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${origin}/account?pago=ok`,
      cancel_url: `${origin}/pricing?canceled=true`,
      metadata: { userId },
      subscription_data: {
        metadata: { userId },
      },
    });

    return json({ url: session.url });
  } catch (err) {
    if (isHttpError(err)) throw err;
    console.error('[Stripe Checkout] Error:', err);
    return json({ error: 'billing_error' }, { status: 502 });
  }
}
