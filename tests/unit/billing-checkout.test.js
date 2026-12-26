import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('$lib/server/identity.js', () => ({ requireIdentity: vi.fn() }));
const account = { value: null };
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => ({ throwOnError: async () => ({ data: account.value }) }) }) }) }) }) }));
import { requireIdentity } from '$lib/server/identity.js';
import { env } from '$env/dynamic/private';
import { POST } from '../../src/routes/api/billing/checkout/+server.js';
import { POST as portal } from '../../src/routes/api/billing/portal/+server.js';

const request = (body = { interval: 'month' }) => new Request('http://x/api/billing/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const connected = { WHOP_API_KEY: 'key', WHOP_WEBHOOK_SECRET: 'ws_1', WHOP_PLAN_PRO: 'plan_month' };
const ready = { ...connected, BILLING_ENABLED: 'true', PREMIUM_GATING_ENABLED: 'true' };
const base = { VITE_SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'k', OWNER_USER_IDS: 'boss' };
const answer = body => new Response(JSON.stringify(body), { status: 200 });
let before, whop;
const sent = () => JSON.parse(whop.mock.calls[0][1].body);

beforeEach(() => {
  before = { ...env }; Object.assign(env, base); account.value = null;
  requireIdentity.mockResolvedValue({ uid: 'u1', email: 'a@b.c' });
  whop = vi.fn(async () => answer({ purchase_url: 'https://whop.com/checkout/ch_1' })); vi.stubGlobal('fetch', whop);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { for (const k of Object.keys(env)) delete env[k]; Object.assign(env, before); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('checkout while charging is closed', () => {
  it.each(['nothing', ...Object.keys(ready)])('stays closed for members without %s', async key => {
    if (key !== 'nothing') { Object.assign(env, ready); delete env[key]; }
    expect((await POST({ request: request() })).status).toBe(503);
    expect(whop).not.toHaveBeenCalled();
  });
  it('needs exactly "true"', async () => {
    Object.assign(env, ready, { BILLING_ENABLED: '1' });
    expect((await POST({ request: request() })).status).toBe(503);
  });
  it('never lets a member pay with a test card', async () => {
    Object.assign(env, ready, { WHOP_SANDBOX: 'true' });
    expect((await POST({ request: request() })).status).toBe(503);
  });
  it('lets the owner try the payment, in the sandbox when it is on', async () => {
    Object.assign(env, connected, { WHOP_SANDBOX: 'true' });
    requireIdentity.mockResolvedValue({ uid: 'boss' });
    expect((await POST({ request: request() })).status).toBe(200);
    expect(whop.mock.calls[0][0]).toMatch(/^https:\/\/sandbox-api\.whop\.com\//);
  });
  it('still requires a session before anything else', async () => {
    requireIdentity.mockRejectedValue(new Error('unauthorized'));
    await expect(POST({ request: request() })).rejects.toThrow('unauthorized');
  });
});

describe('checkout once everything is in place', () => {
  beforeEach(() => Object.assign(env, ready));
  it('uses the plan chosen by the server and sends only the account id', async () => {
    expect(await (await POST({ request: request({ interval: 'month', variant_id: 'plan_cheap' }) })).json()).toEqual({ url: 'https://whop.com/checkout/ch_1' });
    expect(sent()).toMatchObject({ variant_id: 'plan_month', metadata: { userId: 'u1' } });
    expect(whop.mock.calls[0][1].body).not.toContain('a@b.c');
  });
  it('offers the yearly plan only when it exists', async () => {
    expect((await POST({ request: request({ interval: 'year' }) })).status).toBe(400);
    env.WHOP_PLAN_PRO_YEAR = 'plan_year';
    await POST({ request: request({ interval: 'year' }) });
    expect(sent().variant_id).toBe('plan_year');
  });
  it('rejects unknown intervals', async () => {
    for (const body of [{}, null, { interval: 'week' }]) expect((await POST({ request: request(body ?? {}) })).status).toBe(400);
  });
  it.each(['active', 'trialing', 'past_due'])('never opens a second subscription (%s)', async subscription_status => {
    account.value = { subscription_status };
    expect((await POST({ request: request() })).status).toBe(409);
    expect(whop).not.toHaveBeenCalled();
  });
  it.each([{ purchase_url: 'https://evil.test/whop.com' }, { purchase_url: 'https://notwhop.com/x' }])('only sends people to Whop: %o', async body => {
    whop.mockResolvedValue(answer(body));
    expect((await POST({ request: request() })).status).toBe(502);
  });
  it('reports a failure of the processor without details', async () => {
    whop.mockResolvedValue(new Response('secret detail', { status: 401 }));
    const res = await POST({ request: request() });
    expect([res.status, await res.json()]).toEqual([502, { error: 'billing_error' }]);
  });
  it('opens the page to manage the own subscription only', async () => {
    expect((await portal({ request: request() })).status).toBe(404);
    account.value = { subscription_id: 'mem_1' };
    whop.mockResolvedValue(answer({ manage_url: 'https://whop.com/manage/1' }));
    expect(await (await portal({ request: request() })).json()).toEqual({ url: 'https://whop.com/manage/1' });
    expect(whop.mock.calls[0][0]).toMatch(/\/memberships\/mem_1$/);
  });
});
