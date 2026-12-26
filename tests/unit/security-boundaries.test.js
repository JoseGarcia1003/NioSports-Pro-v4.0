// Deterministic fixtures only: no provider requests or real writes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';

const state = vi.hoisted(() => ({ env: {}, createClient: vi.fn(), sendWelcomeEmail: vi.fn() }));
vi.mock('$env/dynamic/private', () => ({ env: state.env }));
vi.mock('$env/dynamic/public', () => ({ env: { PUBLIC_FIREBASE_PROJECT_ID: 'fixture-project' } }));
vi.mock('@supabase/supabase-js', () => ({ createClient: state.createClient }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  for (const key of Object.keys(state.env)) delete state.env[key];
  Object.assign(state.env, { WHOP_API_KEY: 'key_fixture', WHOP_WEBHOOK_SECRET: 'ws_fixture', WHOP_PLAN_PRO: 'plan_month' });
});

const routes = import.meta.glob('../../src/routes/api/**/+server.js');

// Every scheduled-job endpoint must reject callers without the exact job secret
// before touching the database or any provider.
const endpoints = [['cron/daily', 'GET'], ['cron/nba-history', 'GET'], ['cron/settle', 'GET'], ['ingest/nba-player-games', 'POST'], ['ingest/nba-players', 'POST']];
const statusOf = async promise => { try { return (await promise).status; } catch (e) { return e?.status; } };

describe.each(endpoints)('%s authorization', (path, method) => {
  it.each([undefined, '', 'undefined', 'wrong'])('rejects missing configuration and header %s', async (token) => {
    const route = await routes[`../../src/routes/api/${path}/+server.js`]();
    const headers = token === undefined ? {} : { authorization: `Bearer ${token}` };
    expect(await statusOf(route[method]({ request: new Request('https://fixture.test', { method, headers, body: method === 'POST' ? '{}' : undefined }) }))).toBe(401);
    expect(state.createClient).not.toHaveBeenCalled();
  });
  it('rejects a wrong token when configured', async () => {
    state.env.CRON_SECRET = 'configured-secret-configured-secret';
    state.env.INGEST_SECRET = 'configured-secret-configured-secret';
    const route = await routes[`../../src/routes/api/${path}/+server.js`]();
    expect(await statusOf(route[method]({ request: new Request('https://fixture.test', { method, headers: { authorization: 'Bearer wrong' }, body: method === 'POST' ? '{}' : undefined }) }))).toBe(401);
    expect(state.createClient).not.toHaveBeenCalled();
  });
});

describe('owner-only operations', () => {
  it('refuses the on-demand sync without a verified identity', async () => {
    const route = await routes['../../src/routes/api/ops/sync/+server.js']();
    expect(await statusOf(route.POST({ request: new Request('https://fixture.test', { method: 'POST' }) }))).toBe(401);
    expect(state.createClient).not.toHaveBeenCalled();
  });
});

describe('payment webhook boundary', () => {
  const now = () => String(Math.floor(Date.now() / 1000));
  const sign = (body, { at = now(), secret = 'ws_fixture' } = {}) => ({ 'webhook-id': 'msg_1', 'webhook-timestamp': at,
    'webhook-signature': `v1,${createHmac('sha256', secret).update(`msg_1.${at}.${body}`).digest('base64')}` });
  async function invoke(body, headers = {}) {
    const { POST } = await import('../../src/routes/api/billing/webhook/+server.js');
    return POST({ request: new Request('https://fixture.test', { method: 'POST', body, headers }) });
  }
  const notice = JSON.stringify({ type: 'membership.activated', data: { id: 'mem_1', status: 'active' } });
  const membership = { id: 'mem_1', status: 'active', variant_id: 'plan_month', user_id: 'user_1', metadata: { userId: 'u1' }, current_period_end: '2099-01-01T00:00:00Z', updated_at: '2026-12-26T00:00:00Z' };
  const rpc = vi.fn();
  function connect(current) {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(current))));
    Object.assign(state.env, { VITE_SUPABASE_URL: 'https://fixture.test', SUPABASE_SERVICE_ROLE_KEY: 'fixture' });
    rpc.mockResolvedValue({ error: null }); state.createClient.mockReturnValue({ rpc });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  }
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('rejects unsigned, altered, old or foreign notices', async () => {
    const old = String(Number(now()) - 3600);
    for (const headers of [{}, sign(`${notice} `), sign(notice, { at: old }), sign(notice, { at: 'x' }), sign(notice, { secret: 'other' }), { ...sign(notice), 'webhook-signature': 'v1,' }]) expect((await invoke(notice, headers)).status).toBe(400);
    expect(state.createClient).not.toHaveBeenCalled();
  });
  it('fails closed without a webhook secret', async () => {
    delete state.env.WHOP_WEBHOOK_SECRET;
    expect((await invoke(notice, sign(notice, { secret: '' }))).status).toBe(503);
  });
  it('gives Pro from the current state at the processor, not from the notice', async () => {
    connect(membership);
    expect((await invoke(notice, sign(notice))).status).toBe(200);
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_event: 'msg_1', p_user: 'u1', p_membership: 'mem_1', p_plan: 'pro', p_status: 'active', p_end: membership.current_period_end });
  });
  it.each([['canceling', 'pro', 'active'], ['trialing', 'pro', 'trialing'], ['past_due', 'free', 'past_due'], ['canceled', 'free', 'canceled'], ['expired', 'free', 'expired']])('reads the state %s as %s', async (status, plan, stored) => {
    connect({ ...membership, status });
    await invoke(notice, sign(notice));
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_plan: plan, p_status: stored });
  });
  it.each([{ variant_id: 'plan_other' }, { metadata: {} }])('gives nothing for another product or an unknown account: %o', async change => {
    connect({ ...membership, ...change });
    expect(await (await invoke(notice, sign(notice))).json()).toEqual({ received: true, ignored: true });
    expect(rpc).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });
  it('returns 500 for failed database writes so that the notice is sent again', async () => {
    connect(membership); rpc.mockResolvedValue({ error: new Error('fixture failure') });
    expect((await invoke(notice, sign(notice))).status).toBe(500);
  });
});
