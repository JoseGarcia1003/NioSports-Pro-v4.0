// The daily pipeline, shared by the scheduled job and the owner's "sync now"
// button. Steps are independent: each has its own deadline and its own record
// in ingest_runs, so a provider that hangs can neither stop nor starve the rest.
//   1. Schedules of the four sports and missing OpenTimestamps anchors (in parallel).
//   2. Box scores: only when a server-capable provider exists (none today; see
//      nba-boxscore-sync.js). Until then they arrive from the owner's scheduled
//      script, and this step only reports how fresh the stored data is.
//   3. Final results with points per period (standings, team points, previews).
//      Then a few requests for past seasons until the head-to-head history is full.
//   4. Football results and tennis draws and rankings (wikipedia-refresh.js).
//   5. Today's signal edition: built, sealed and anchored before tip-off.
//   6. Football and tennis forecasts of the coming matches, sealed too (match-editions.js).
import { syncSchedule, recordRun } from './sync.js';
import { syncNbaBoxScores } from './nba-boxscore-sync.js';
import { syncNbaResults, syncPastResults } from './nba-results.js';
import { syncWikipedia } from './wikipedia-refresh.js';
import { ensureEdition } from './signal-edition.js';
import { sealMatchEditions } from './match-editions.js';
import { anchorSeal, unanchored } from './seals.js';
import { supabaseStore } from './odds-cache.js';
import { dayFor } from './nba-props.js';
import { withDeadline } from './deadline.js';
import { SPORT_IDS, SPORTS_CONFIG } from '$lib/sports/config.js';
import { freshness } from '$lib/sports/core/freshness.js';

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
  for (const prefix of ['nba:schedule:', 'sched:']) {
    const { error } = await db.from('provider_cache').delete().like('key', `${prefix}%`).lt('updated_at', before);
    if (error) return { status: 'failed' };
  }
  return { status: 'ok' };
}

async function boxScoreStatus(db, trigger) {
  const startedAt = new Date().toISOString();
  const { data, error } = await db.from('nba_player_games').select('game_date').order('game_date', { ascending: false }).limit(1).maybeSingle();
  if (error) return { status: 'failed', error: 'database_read' };
  const through = data?.game_date ?? null;
  const fresh = freshness(SPORTS_CONFIG.nba.freshness.boxScores, through, dayFor(0));
  // Leaves a trace: weeks without a delivery must show up as a problem, not as silence.
  await recordRun(db, { sport: 'nba', kind: 'boxscores', provider: 'nba-stats-ingest', trigger, status: fresh.usable ? 'skipped' : 'failed', started_at: startedAt,
    data_as_of: through, error_code: fresh.usable ? 'awaiting_push' : 'data_stale' });
  return { status: 'skipped', error: 'no_server_provider', through, fresh: fresh.usable };
}

/** @param {{ boxScoreProvider?: object|null }} options a server-capable box score provider, when one is contracted */
export async function runDaily(db, env, { trigger = 'cron', boxScoreProvider = null, boxScoreBudgetMs = 25000, sync = syncNbaBoxScores, results = syncNbaResults, past = syncPastResults, wikipedia = syncWikipedia, edition = ensureEdition, matches = sealMatchEditions } = {}) {
  const startedAt = Date.now();
  const store = supabaseStore(db);
  const utcDay = new Date().toISOString().slice(0, 10);
  const TIMED_OUT = { status: 'failed', error: 'deadline_exceeded' };
  const safe = (promise, ms) => withDeadline(promise.catch(() => ({ status: 'failed' })), ms, TIMED_OUT);

  const schedules = Promise.all(SPORT_IDS.map(async sport => {
    const r = await safe(syncSchedule(db, { sport, day: utcDay, env, store, trigger, timeoutMs: 6000, retries: 1 }).then(x => ({ status: x.status, events: x.events.length })), 16000);
    return [sport, r];
  })).then(Object.fromEntries);
  const anchors = safe(anchorsStep(db, trigger), 20000);
  const boxScores = boxScoreProvider
    ? safe(sync(db, { today: dayFor(0), trigger, budgetMs: boxScoreBudgetMs, provider: boxScoreProvider }).then(r => (
      { status: r.status, rows: r.records_valid ?? 0, games: r.details?.gamesStored ?? 0, through: r.data_as_of ?? null, error: r.error_code ?? null })), boxScoreBudgetMs + 3000)
    : safe(boxScoreStatus(db, trigger), 8000);

  const finals = safe(Promise.resolve().then(() => results(db, { today: dayFor(0), apiKey: env.BALLDONTLIE_API_KEY, trigger })), 22000);
  // Past seasons for the head-to-head trends: a no-op once they are complete.
  const history = safe(finals.then(() => past(db, { today: dayFor(0), apiKey: env.BALLDONTLIE_API_KEY, maxRequests: 2 })), 34000);
  // Football results and tennis draws, from Wikipedia: nothing else depends on them.
  const sports = safe(Promise.resolve().then(() => wikipedia(db, { trigger, budgetMs: 36000 })), 40000);
  const pruned = safe(Promise.resolve().then(() => pruneSchedules(db)), 5000);

  const steps = { schedules: await schedules, anchors: await anchors, boxScores: await boxScores, results: await finals, history: await history, cache: await pruned };
  // The edition needs the freshest box scores, so it runs after them, with what is left of ~50 s.
  const left = Math.max(4000, 50000 - (Date.now() - startedAt));
  steps.edition = await withDeadline(edition(db, env).then(e => ({ day: e.day, sealed: !!e.edition, created: e.created, entries: e.edition?.entries?.length ?? 0, reason: e.reason }))
    .catch(() => ({ sealed: false, reason: 'unavailable' })), left, { sealed: false, reason: 'deadline_exceeded' });
  steps.wikipedia = await sports; // last, so it never holds the edition back
  // With the results just read. Writes the chain after the NBA edition, never at the same time.
  steps.matches = await safe(Promise.resolve().then(() => matches(db)), Math.max(4000, 56000 - (Date.now() - startedAt)));
  return { ranAt: new Date(startedAt).toISOString(), ms: Date.now() - startedAt, steps };
}
