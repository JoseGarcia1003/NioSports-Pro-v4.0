import { json } from '@sveltejs/kit';
import { publicTrackRecord } from '$lib/server/transparency.js';
import evaluation from '$lib/models/evaluations/nba-props-2.0.0.json';
import gamesEvaluation from '$lib/models/evaluations/nba-games-1.0.0.json';
import { MODEL } from '$lib/models/nba-props-model.js';
import { MODEL as GAMES_MODEL } from '$lib/models/nba-games-model.js';

const describe = (model, backtest) => ({ id: model.id, version: model.version, trainedAt: model.trainedAt, trainedThrough: model.trainedThrough, changelog: model.changelog, backtest });

export async function GET() {
  try {
    const record = await publicTrackRecord();
    return json({ record, models: [describe(MODEL, evaluation), describe(GAMES_MODEL, gamesEvaluation)] },
      { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
  } catch { return json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
