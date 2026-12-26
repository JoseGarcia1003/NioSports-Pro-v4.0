import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { adminDatabase, fullAccess } from '$lib/server/entitlements.js';
import { requireIdentity } from '$lib/server/identity.js';
import { loadBoard } from '$lib/server/nba-props.js';
import { loadForecasts, loadGameForecasts, publicProjections } from '$lib/server/nba-forecast.js';

export async function GET({ url, request }) {
  const { uid } = await requireIdentity(request);
  try {
    const full = await fullAccess(uid, env);
    const db = adminDatabase();
    const board = await loadBoard(db, env.BALLDONTLIE_API_KEY, url.searchParams.get('day') === '1' ? 1 : 0);
    // Projections are an extra: never on stale statistics, and the board works without them.
    if (full && board.statsFresh && board.players.length) {
      const forecasts = await loadForecasts(db, board, board.day).catch(() => new Map());
      for (const p of board.players) p.projections = publicProjections(forecasts.get(p.id));
    }
    const gameForecasts = full && board.teamsFresh && board.games.length ? await loadGameForecasts(db, board, board.day).catch(() => null) : null;
    return json({ ...board, gameForecasts, locked: !full, sources: { schedule: 'balldontlie', stats: board.statsSource ?? 'stats.nba.com' } });
  } catch (err) {
    return json({ error: err.message === 'stats_unavailable' ? 'stats_unavailable' : 'schedule_unavailable' }, { status: 503 });
  }
}
