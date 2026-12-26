// Daily check of the stored data (SQL function nba_data_audit): each box score
// against the final result of the other provider and against its own arithmetic.
// It only reports: nothing is corrected or hidden here.
import { recordRun } from './ingest-runs.js';

/** @returns {Promise<{ status: string, games?: number, issues?: { check: string, n: number, sample: string[] }[], error?: string }>} */
export async function auditData(db, { season, trigger = 'cron' }) {
  const run = { sport: 'nba', kind: 'audit', provider: 'nio-audit', trigger, started_at: new Date().toISOString() };
  const { data, error } = await db.rpc('nba_data_audit', { p_season: season });
  if (error || !Array.isArray(data?.issues)) {
    await recordRun(db, { ...run, status: 'failed', error_code: 'database_read' });
    return { status: 'failed', error: 'database_read' };
  }
  const { games, through, issues } = data;
  const status = issues.length ? 'partial' : games ? 'ok' : 'skipped';
  const found = Math.min(games, issues.reduce((s, i) => s + i.n, 0));
  await recordRun(db, { ...run, status, records_in: games, records_valid: games - found, records_rejected: found, data_as_of: through,
    error_code: issues.length ? 'data_mismatch' : null, details: { issues } });
  return { status, games, issues };
}
