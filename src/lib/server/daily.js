// The daily pipeline, shared by the scheduled job and the owner's "sync now"
// button. Steps are independent: each has its own deadline and its own record
// in ingest_runs, so a provider that hangs can neither stop nor starve the rest.
//   1. Missing OpenTimestamps anchors.
//   2. How fresh the stored box scores are: they arrive from the owner's scheduled
//      script (static/tools/nio_nba_stats.py), never from here.
//   3. Final results with points per period (standings, team points, previews).
//      Then a few requests for past seasons until the head-to-head history is full.
//   4. Saved bets settled with those results and box scores.
//   5. The stored data checked against those results; it only reports.
//   6. Today's signal edition: built, sealed and anchored before tip-off.
import { recordRun } from './ingest-runs.js';
import { syncNbaResults, syncPastResults } from './nba-results.js';
import { ensureEdition } from './signal-edition.js';
import { anchorSeal, unanchored } from './seals.js';
import { settlePicks } from './bets.js';
import { auditData } from './data-audit.js';
import { dayFor } from './nba-props.js';
import { withDeadline } from './deadline.js';
import { boxScoresFresh } from '$lib/nba/freshness.js';
import { seasonFor } from '$lib/nba/season.js';

export { withDeadline };

async function anchorsStep(db, trigger) {
  const startedAt = new Date().toISOString();
  const pending = await unanchored(db, 6);
  let stored = 0;
  for (const hash of pending) stored += (await anchorSeal(db, hash, { timeoutMs: 3000 })).stored;
  await recordRun(db, { sport: 'nba', kind: 'anchors', provider: 'opentimestamps', trigger, status: pending.length && !stored ? 'failed' : 'ok', started_at: startedAt,
    records_in: pending.length, records_valid: Math.min(stored, pending.length), error_code: pending.length && !stored ? 'no_calendar_answered' : null });
  return { pending: pending.length, stored };
}

const CACHE_KEEP_DAYS = 14;
/** Drops cached day schedules nobody can request any more (they are re-fetchable copies). */
export async function pruneSchedules(db, now = Date.now()) {
  const before = new Date(now - CACHE_KEEP_DAYS * 86400e3).toISOString();
  const { error } = await db.from('provider_cache').delete().like('key', 'nba:schedule:%').lt('updated_at', before);
  return { status: error ? 'failed' : 'ok' };
}

async function boxScoreStatus(db, trigger) {
  const startedAt = new Date().toISOString();
  const { data, error } = await db.from('nba_player_games').select('game_date').order('game_date', { ascending: false }).limit(1).maybeSingle();
  if (error) return { status: 'failed', error: 'database_read' };
  const through = data?.game_date ?? null;
  const fresh = boxScoresFresh(through, dayFor(0));
  // Leaves a trace: weeks without a delivery must show up as a problem, not as silence.
  await recordRun(db, { sport: 'nba', kind: 'boxscores', provider: 'nba-stats-ingest', trigger, status: fresh ? 'skipped' : 'failed', started_at: startedAt,
    data_as_of: through, error_code: fresh ? 'awaiting_push' : 'data_stale' });
  return { status: 'skipped', through, fresh };
}

/** @returns {Promise<{ ranAt: string, ms: number, steps: object }>} never throws: each step fails on its own */
export async function runDaily(db, env, { trigger = 'cron', results = syncNbaResults, past = syncPastResults, edition = ensureEdition, bets = settlePicks } = {}) {
  const startedAt = Date.now();
  const TIMED_OUT = { status: 'failed', error: 'deadline_exceeded' };
  const safe = (promise, ms) => withDeadline(promise.catch(() => ({ status: 'failed' })), ms, TIMED_OUT);

  const anchors = safe(anchorsStep(db, trigger), 20000);
  const boxScores = safe(boxScoreStatus(db, trigger), 8000);
  const finals = safe(Promise.resolve().then(() => results(db, { today: dayFor(0), apiKey: env.BALLDONTLIE_API_KEY, trigger })), 22000);
  // Past seasons for the head-to-head trends: a no-op once they are complete.
  const history = safe(finals.then(() => past(db, { today: dayFor(0), apiKey: env.BALLDONTLIE_API_KEY, maxRequests: 2 })), 34000);
  const settled = safe(finals.then(() => bets(db, env)).then(({ settled, pending }) => ({ status: 'ok', settled, pending })), 30000);
  const audited = safe(finals.then(() => auditData(db, { season: seasonFor(Date.parse(`${dayFor(0)}T12:00:00Z`)), trigger })), 30000);
  const pruned = safe(Promise.resolve().then(() => pruneSchedules(db)), 5000);

  const steps = { anchors: await anchors, boxScores: await boxScores, results: await finals, history: await history, bets: await settled, audit: await audited, cache: await pruned };
  // The edition needs the results just stored, so it runs last, with what is left of ~50 s.
  const left = Math.max(4000, 50000 - (Date.now() - startedAt));
  steps.edition = await withDeadline(edition(db, env).then(e => ({ day: e.day, sealed: !!e.edition, created: e.created, entries: e.edition?.entries?.length ?? 0, reason: e.reason }))
    .catch(() => ({ sealed: false, reason: 'unavailable' })), left, { sealed: false, reason: 'deadline_exceeded' });
  return { ranAt: new Date(startedAt).toISOString(), ms: Date.now() - startedAt, steps };
}
