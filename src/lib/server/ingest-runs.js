// History of every data load (table ingest_runs), read by the owner's health panel.

/** Best effort: a failure to log a run must never break the ingestion itself. */
export async function recordRun(db, run) {
  try {
    const { error } = await db.from('ingest_runs').insert(run);
    if (error) console.error('[ingest-runs] could not record run', error.message);
  } catch (e) { console.error('[ingest-runs] could not record run', e?.message); }
}
