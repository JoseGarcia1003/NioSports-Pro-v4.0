import { json } from '@sveltejs/kit';
import { publicTrackRecord } from '$lib/server/transparency.js';
import evaluation from '$lib/models/evaluations/nba-props-1.1.0.json';
import { MODEL } from '$lib/models/nba-props-model.js';

export async function GET() {
  try {
    const record = await publicTrackRecord();
    return json({ record, models: [{ id: MODEL.id, version: MODEL.version, trainedAt: MODEL.trainedAt, trainedThrough: MODEL.trainedThrough, changelog: MODEL.changelog, backtest: evaluation }] },
      { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
  } catch { return json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
