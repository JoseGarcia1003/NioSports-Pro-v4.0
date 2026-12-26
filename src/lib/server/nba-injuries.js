// League injury report from balldontlie (ALL-STAR plan): one shared copy for the
// whole site and a permanent record of what was known each day. Without the plan
// or with an old copy the answer is null, which pages must show as "unknown",
// never as "nobody is out".
import { toInjury } from '$lib/nba/bdl-stats.js';
import { calendarDays } from '$lib/nba/days.js';
import { readPaid } from './bdl.js';
import { recordRun } from './ingest-runs.js';
import { linkPlayers } from './nba-players.js';
import { supabaseStore } from './odds-cache.js';

const KEY = 'nba:injuries';
const FRESH_MS = 20 * 60 * 1000, USABLE_MS = 12 * 3600e3;

async function keepRecord(db, day, players, at) {
  const { data } = await db.from('nba_injury_reports').select('bdl_id, status, first_seen_at').eq('day', day);
  const seen = new Map((data || []).map(r => [`${r.bdl_id}:${r.status}`, r.first_seen_at]));
  const rows = players.map(p => ({ day, bdl_id: p.bdlId, status: p.status, player_id: p.id, player_name: p.name.slice(0, 80), team: p.team, return_date: p.returnText, description: p.description,
    first_seen_at: seen.get(`${p.bdlId}:${p.status}`) ?? at, last_seen_at: at }));
  const { error } = await db.from('nba_injury_reports').upsert(rows, { onConflict: 'day,bdl_id,status' });
  if (error) throw Object.assign(new Error('db'), { code: 'database_write' });
}

/**
 * @param {{ now?: number, refresh?: boolean, trigger?: string, store?: any, fetchImpl?: typeof fetch }} options refresh: ask again and leave a record of it (daily job)
 * @returns {Promise<{ fetchedAt: string, players: any[] } | null>}
 */
export async function loadInjuries(db, apiKey, { now = Date.now(), refresh = false, trigger = 'manual', store = supabaseStore(db), fetchImpl = fetch } = {}) {
  const hit = await store.get(KEY).catch(() => null), age = hit ? now - Date.parse(hit.fetchedAt) : Infinity;
  const usable = age < USABLE_MS ? hit : null;
  if (!refresh && age < FRESH_MS) return hit;
  if (!apiKey) return usable;
  if (!refresh && usable && store.lock && !(await store.lock(`${KEY}:lock`, 20).catch(() => true))) return usable;
  const startedAt = new Date().toISOString();
  const log = (status, more) => recordRun(db, { sport: 'nba', kind: 'injuries', provider: 'balldontlie', trigger, started_at: startedAt, status, ...more });
  try {
    const raw = await readPaid('player_injuries', [], { apiKey, store, now, force: refresh && trigger === 'manual', fetchImpl, timeoutMs: 5000 });
    const [day] = calendarDays(now, 'America/New_York'), read = [...new Map(raw.map(r => toInjury(r, day)).filter(Boolean).map(p => [p.bdlId, p])).values()];
    // The league is never without injuries: an empty list is a failure of the source.
    if (!read.length) throw Object.assign(new Error('empty'), { code: 'empty_payload' });
    const ids = await linkPlayers(db, read);
    const players = read.map(p => ({ ...p, id: ids.get(p.bdlId) ?? null })), fetchedAt = new Date(now).toISOString();
    await store.put(KEY, { fetchedAt, players: players.map(({ description: _, returnText: __, ...p }) => p) });
    let kept = true;
    await keepRecord(db, day, players, fetchedAt).catch(() => { kept = false; });
    if (refresh || !kept) await log(kept ? 'ok' : 'partial', { records_in: raw.length, records_valid: read.length, records_rejected: raw.length - read.length, data_as_of: day, error_code: kept ? null : 'database_write' });
    return { fetchedAt, players };
  } catch (e) {
    const code = String(e?.code || 'error').replace(/[^a-z0-9_:-]/g, '_').slice(0, 80);
    if (refresh && code !== 'plan_required') await log('failed', { error_code: code }).catch(() => {});
    return usable;
  }
}

const shown = ({ id, name, team, status, kind, returnDay }) => ({ id, name, team, status, kind, returnDay });
const ORDER = ['out', 'doubtful', 'questionable', 'other', 'probable'];

/** The report of some teams: { fetchedAt, teams: { BOS: [...] } }; null when the report is unknown. */
export function injuriesOf(report, teams) {
  if (!report) return null;
  return { fetchedAt: report.fetchedAt, teams: Object.fromEntries(teams.map(t => [t, report.players.filter(p => p.team === t).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.name.localeCompare(b.name)).map(shown)])) };
}

/** Injury by our player id. */
export const injuryById = report => new Map((report?.players || []).filter(p => p.id).map(p => [p.id, shown(p)]));

/** Players who will not play as far as the report knows: no signal is built on them. */
export const ruledOut = p => p?.injury?.kind === 'out' || p?.injury?.kind === 'doubtful';
