// Copies refreshed by the daily job (table provider_cache), read at most once
// every few minutes per server. Without database the shipped files are served.
import { adminDatabase } from './entitlements.js';
import { supabaseStore } from './odds-cache.js';
import { withDeadline } from './deadline.js';

const TTL = 10 * 60 * 1000, seen = new Map();
export function clearSportCache() { seen.clear(); }
export async function freshCopy(key, { now = Date.now(), store = null } = {}) {
  const hit = seen.get(key);
  if (hit && now - hit.at < TTL) return hit.value;
  let value = hit?.value ?? null;
  try { value = await withDeadline((store ?? supabaseStore(adminDatabase())).get(key), 1500, value); } catch { /* keeps what it had */ }
  seen.set(key, { at: now, value });
  return value;
}
