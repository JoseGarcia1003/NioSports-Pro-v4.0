import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('$lib/server/identity.js', () => ({ requireIdentity: vi.fn() }));
const stripeCtor = vi.fn(), createSession = vi.fn(async () => ({ url: 'https://pay.test/s' })), profile = { value: null };
vi.mock('stripe', () => ({ default: function Stripe(...args) { stripeCtor(...args); return { checkout: { sessions: { create: createSession } }, customers: { create: async () => ({ id: 'cus_new' }) } }; } }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ from: () => ({
  select: () => ({ eq: () => ({ maybeSingle: () => ({ throwOnError: async () => ({ data: profile.value }) }) }) }),
  upsert: () => ({ throwOnError: async () => ({}) }) }) }) }));
import { requireIdentity } from '$lib/server/identity.js';
import { env } from '$env/dynamic/private';
import { POST } from '../../src/routes/api/stripe/checkout/+server.js';

const request = (body = { interval: 'month' }) => new Request('http://x/api/stripe/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const ready = { BILLING_ENABLED: 'true', PREMIUM_GATING_ENABLED: 'true', STRIPE_WEBHOOK_SECRET: 'whsec', STRIPE_PRICE_PRO: 'price_month' };

beforeEach(() => { vi.clearAllMocks(); profile.value = null; requireIdentity.mockResolvedValue({ uid: 'u1', email: 'a@b.c' }); });
afterEach(() => { for (const key of [...Object.keys(ready), 'STRIPE_PRICE_PRO_YEAR']) delete env[key]; });

describe('checkout during the open beta', () => {
  it('refuses to create a payment with the default settings', async () => {
    const res = await POST({ request: request() });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'billing_disabled' });
    expect(stripeCtor).not.toHaveBeenCalled();
  });
  it.each(Object.keys(ready))('stays closed when only %s is missing', async key => {
    Object.assign(env, ready); delete env[key];
    expect((await POST({ request: request() })).status).toBe(503);
    expect(stripeCtor).not.toHaveBeenCalled();
  });
  it('needs exactly "true"', async () => {
    Object.assign(env, ready, { BILLING_ENABLED: '1' });
    expect((await POST({ request: request() })).status).toBe(503);
  });
  it('still requires a session before anything else', async () => {
    requireIdentity.mockRejectedValue(Object.assign(new Error('unauthorized'), { status: 401 }));
    await expect(POST({ request: request() })).rejects.toThrow('unauthorized');
  });
});

describe('checkout once everything is in place', () => {
  beforeEach(() => Object.assign(env, ready));
  it('charges the price chosen by the server, never one sent by the browser', async () => {
    expect(await (await POST({ request: request({ interval: 'month', priceId: 'price_cheap' }) })).json()).toEqual({ url: 'https://pay.test/s' });
    expect(createSession.mock.calls[0][0].line_items).toEqual([{ price: 'price_month', quantity: 1 }]);
  });
  it('offers the yearly plan only when its price exists', async () => {
    expect((await POST({ request: request({ interval: 'year' }) })).status).toBe(400);
    env.STRIPE_PRICE_PRO_YEAR = 'price_year';
    await POST({ request: request({ interval: 'year' }) });
    expect(createSession.mock.calls[0][0].line_items[0].price).toBe('price_year');
  });
  it('rejects unknown intervals', async () => {
    for (const body of [{}, { interval: 'week' }]) expect((await POST({ request: request(body) })).status).toBe(400);
  });
  it.each(['active', 'trialing', 'past_due'])('never opens a second subscription (%s)', async subscription_status => {
    profile.value = { stripe_customer_id: 'cus_1', subscription_status };
    expect((await POST({ request: request() })).status).toBe(409);
    expect(createSession).not.toHaveBeenCalled();
  });
});
