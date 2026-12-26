// Whop, the payment processor. It only sees the account id of the buyer (in the
// checkout metadata); cards and personal details are typed on Whop's own page.
import { createHmac, timingSafeEqual } from 'node:crypto';

// Fixes the shape of the answers: Whop renames fields between dated versions.
const API_VERSION = '2026-11-13-1';
const sandbox = env => env.WHOP_SANDBOX === 'true';
const apiBase = env => `https://${sandbox(env) ? 'sandbox-api' : 'api'}.whop.com/api/v1`;

export async function whop(env, path, body) {
  const res = await fetch(`${apiBase(env)}${path}`, {
    method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${env.WHOP_API_KEY}`, 'Api-Version-Date': API_VERSION, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  if (!res.ok) throw new Error(`Whop ${res.status}`);
  return res.json();
}

/** Only pages of Whop itself: the browser is sent there with one click. */
export function whopPage(value, env) {
  const url = new URL(value, `https://${sandbox(env) ? 'sandbox.' : ''}whop.com`);
  if (url.protocol !== 'https:' || !/(^|\.)whop\.com$/.test(url.hostname)) throw new Error('Unexpected Whop address');
  return url.href;
}

const TOLERANCE_SECONDS = 5 * 60;
/** Standard Webhooks signature. Whop signs with the literal secret, prefix included. */
export function signedByWhop(raw, headers, secret, now = Date.now()) {
  const id = headers.get('webhook-id'), at = headers.get('webhook-timestamp'), given = headers.get('webhook-signature');
  if (!secret || !id || !at || !given || !(Math.abs(now / 1000 - Number(at)) <= TOLERANCE_SECONDS)) return false;
  const expected = createHmac('sha256', secret).update(`${id}.${at}.${raw}`).digest();
  return given.split(' ').some(part => {
    const [version, value] = part.split(',');
    const received = Buffer.from(value || '', 'base64');
    return version === 'v1' && received.length === expected.length && timingSafeEqual(received, expected);
  });
}

/** What a membership means here. 'canceling' keeps access until the period ends. */
export function readMembership(m, env) {
  const status = m.status === 'canceling' ? 'active' : m.status;
  const sold = [env.WHOP_PLAN_PRO, env.WHOP_PLAN_PRO_YEAR].filter(Boolean).includes(m.variant_id);
  return { user: m.metadata?.userId, sold, status, plan: sold && ['active', 'trialing'].includes(status) ? 'pro' : 'free',
    end: m.current_period_end || m.expires_at || null, updated: Date.parse(m.updated_at) };
}
