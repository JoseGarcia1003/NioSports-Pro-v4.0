import { json } from '@sveltejs/kit';
import { requireIdentity } from '$lib/server/identity.js';
import { adminDatabase } from '$lib/server/entitlements.js';
import { readAll } from '$lib/server/paged.js';

// Everything stored about the person, as a file they can keep. A new table with
// user_id goes here and in the account_erase function.
const TABLES = [
  ['profile', 'user_profiles', 'id', 'id'],
  ['subscription', 'billing_accounts', 'user_id', 'user_id'],
  ['payments', 'billing_events', 'user_id', 'event_id'],
  ['wallet', 'bankroll_wallets', 'user_id', 'user_id'],
  ['tickets', 'bankroll_tickets', 'user_id', 'id'],
  ['movements', 'ledger_entries', 'user_id', 'id'],
  ['limits', 'bankroll_limits', 'user_id', 'user_id'],
  ['limitChanges', 'bankroll_limit_events', 'user_id', 'id'],
  ['earlierPicks', 'picks', 'user_id', 'id'],
  ['earlierMovements', 'bankroll_transactions', 'user_id', 'id']
];

export async function GET({ request }) {
  const { uid, email } = await requireIdentity(request);
  const db = adminDatabase();
  const parts = await Promise.all(TABLES.map(([, table, owner, order]) => readAll(() => db.from(table).select('*').eq(owner, uid).order(order), { maxPages: 50 })));
  // A partial copy would look complete: better none.
  if (parts.some(p => p.error)) return json({ error: 'unavailable' }, { status: 503 });
  const body = { service: 'NioSports Pro', exportedAt: new Date().toISOString(), account: { uid, email: email ?? null }, ...Object.fromEntries(TABLES.map(([name], i) => [name, parts[i].data])) };
  return new Response(JSON.stringify(body, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="niosports-mis-datos.json"', 'Cache-Control': 'no-store' } });
}
