// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ rpc: vi.fn(), rows: {}, identity: {} }));
vi.mock('$lib/server/identity.js', () => ({ requireIdentity: async () => state.identity }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: state.rpc, from: table => {
  const q = { select: () => q, eq: (_, uid) => { q.uid = uid; return q; }, order: () => q,
    range: async () => (state.rows[table] === 'fail' ? { error: new Error('x') } : { data: (state.rows[table] ?? []).filter(r => (r.user_id ?? r.id) === q.uid), error: null }),
    maybeSingle: async () => ({ data: state.rows[table]?.[0] ?? null, error: null }) };
  return q;
} }) }));
import { env } from '$env/dynamic/private';
import { DELETE, GET } from '../../src/routes/api/account/+server.js';
import { GET as EXPORT } from '../../src/routes/api/account/export/+server.js';
import { GET as PLAYER } from '../../src/routes/api/nba/player/+server.js';

const request = new Request('http://x/api/account'), now = () => Math.floor(Date.now() / 1000);
beforeEach(() => { state.rpc.mockReset().mockResolvedValue({ error: null }); state.rows = {}; state.identity = { uid: 'u1', email: 'a@b.c', authTime: now() }; });
afterEach(() => { for (const k of ['OWNER_USER_IDS', 'PREMIUM_GATING_ENABLED', 'BILLING_ENABLED']) delete env[k]; });

describe('account information', () => {
  it('tells a member the beta state but nothing about the settings', async () => {
    const body = await (await GET({ request })).json();
    expect(body).toMatchObject({ plan: 'free', owner: false, beta: true, billing: { open: false, year: false } });
    expect(body).not.toHaveProperty('setup');
  });
  it('gives the owner yes/no answers, never a secret', async () => {
    env.OWNER_USER_IDS = 'u1';
    const body = await (await GET({ request })).json();
    expect(Object.values(body.setup).every(v => typeof v === 'boolean')).toBe(true);
    expect(JSON.stringify(body)).not.toContain(env.STRIPE_SECRET_KEY);
  });
});

describe('player history by plan', () => {
  const get = async () => (await PLAYER({ request, url: new URL('http://x/api/nba/player?id=7') })).json();
  it('leaves the history out for free accounts once the limits are on', async () => {
    env.PREMIUM_GATING_ENABLED = 'true';
    expect(await get()).toEqual({ id: 7, games: [], teammates: null, locked: true });
  });
});

describe('erasing the account', () => {
  it('erases only the person who asks', async () => {
    expect((await DELETE({ request })).status).toBe(200);
    expect(state.rpc).toHaveBeenCalledWith('account_erase', { p_user: 'u1' });
  });
  it.each([undefined, 0, 1])('needs a recent sign-in (%s)', async authTime => {
    state.identity.authTime = authTime;
    expect((await DELETE({ request })).status).toBe(401);
    expect(state.rpc).not.toHaveBeenCalled();
  });
  it('explains an active subscription', async () => {
    state.rpc.mockResolvedValue({ error: { message: 'Active subscription' } });
    const res = await DELETE({ request });
    expect([res.status, await res.json()]).toEqual([409, { error: 'active_subscription' }]);
  });
});

describe('copy of the data', () => {
  it('holds only the rows of that person', async () => {
    state.rows = { bankroll_tickets: [{ id: 't1', user_id: 'u1' }, { id: 't2', user_id: 'other' }] };
    const body = await (await EXPORT({ request })).json();
    expect(body.tickets).toEqual([{ id: 't1', user_id: 'u1' }]);
    expect(body.account).toEqual({ uid: 'u1', email: 'a@b.c' });
  });
  it('gives no copy rather than an incomplete one', async () => {
    state.rows = { ledger_entries: 'fail' };
    expect((await EXPORT({ request })).status).toBe(503);
  });
});
