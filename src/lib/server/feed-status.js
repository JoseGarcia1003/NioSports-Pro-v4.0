// Readiness of every feed as the public pages state it: configuration plus, for
// feeds that are pushed to us, how old the last delivery is. A connected feed
// that stopped delivering must not be announced as working.
import { allReadiness } from '$lib/sports/registry.js';
import { SPORTS_CONFIG } from '$lib/sports/config.js';
import { freshness } from '$lib/sports/core/freshness.js';
import { adminDatabase } from './entitlements.js';
import { dayFor } from './nba-props.js';
import { withDeadline } from './deadline.js';

const TTL_MS = 5 * 60 * 1000;
let cached = null;
export function clearFeedCache() { cached = null; }

async function boxScoresThrough(now) {
  if (cached && now - cached.at < TTL_MS) return cached.through;
  const { data, error } = await adminDatabase().from('nba_player_games').select('game_date').order('game_date', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  cached = { at: now, through: data?.game_date ?? null };
  return cached.through;
}

const WIKIPEDIA_DAYS = 3;
/** Sports whose daily Wikipedia copy was stored in the last days. */
async function wikipediaRuns(now) {
  const { data, error } = await adminDatabase().from('ingest_runs').select('sport').eq('provider', 'wikipedia').in('status', ['ok', 'partial']).gte('started_at', new Date(now - WIKIPEDIA_DAYS * 86400e3).toISOString()).limit(20);
  if (error) throw error;
  return new Set((data ?? []).map(r => r.sport));
}
/** A feed read by the daily job is connected only while that job is storing it. */
export function withRuns(sports, stored) {
  return sports.map(s => (!stored.has(s.sport) ? s : { ...s, kinds: s.kinds.map(k => {
    if (!k.providers.some(p => p.id === 'wikipedia')) return k;
    return { ...k, state: 'live', providers: k.providers.map(p => (p.id === 'wikipedia' ? { ...p, state: 'live', label: 'Conectado y verificado' } : p)) };
  }) }));
}

/** Applies the last delivery to the NBA box score feed. through: date, null (never) or undefined (unknown). */
export function withDeliveries(sports, through, day) {
  const fresh = through !== undefined && freshness(SPORTS_CONFIG.nba.freshness.boxScores, through, day).usable;
  return sports.map(s => (s.sport !== 'nba' || fresh ? s : { ...s, kinds: s.kinds.map(k => {
    if (k.kind !== 'boxscores' || k.state !== 'live') return k;
    const state = through === undefined ? 'unverified' : 'stale';
    const label = through ? `Atrasado: último partido recibido ${through}` : 'Entrega sin confirmar';
    return { ...k, state, through: through ?? null, providers: k.providers.map(p => ({ ...p, state, label })) };
  }) }));
}

export async function feedStatus(env, now = Date.now()) {
  const [through, stored] = await Promise.all([
    withDeadline(Promise.resolve().then(() => boxScoresThrough(now)), 1500, undefined).catch(() => undefined),
    withDeadline(Promise.resolve().then(() => wikipediaRuns(now)), 1500, new Set()).catch(() => new Set())
  ]);
  return withRuns(withDeliveries(allReadiness(env), through, dayFor(0, now)), stored);
}
