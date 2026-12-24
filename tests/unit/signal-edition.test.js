// @vitest-environment node
import { it, expect, vi, beforeEach } from 'vitest';
const calls = vi.hoisted(() => ({ totals: 0, points: 0, board: null }));
vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('../../src/lib/server/odds-cache.js', () => ({
  supabaseStore: () => ({}),
  getNbaTotals: async () => { calls.totals++; return { ok: true, events: [], quotaRemaining: 300 }; },
  getNbaPlayerPoints: async () => { calls.points++; return { ok: true, players: {} }; }
}));
vi.mock('../../src/lib/server/nba-props.js', () => ({ dayFor: () => '2026-11-28', loadBoard: async () => calls.board }));
vi.mock('../../src/lib/server/nba-forecast.js', () => ({ loadForecasts: async () => { if (calls.forecastFails) throw new Error('forecast_unavailable'); return new Map(); } }));
import { ensureEdition } from '../../src/lib/server/signal-edition.js';

const NOW = Date.parse('2026-11-28T18:00:00Z');
const db = { from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: null }) }; return q; } };
const player = last => ({ id: 1, name: 'A', team: 'BOS', opp: 'ORL', gameId: 9, games: [[last, 'ORL', true, 30, 20, 5, 5, 1, '2026-27', 'BOS']] });
beforeEach(() => { calls.totals = 0; calls.points = 0; calls.forecastFails = false; });

it('does not spend sportsbook credits when the statistics are stale', async () => {
  calls.board = { games: [{ id: 9, datetime: '2026-11-29T00:30:00Z' }], players: [player('2026-10-31')] };
  expect(await ensureEdition(db, {}, { now: NOW })).toMatchObject({ edition: null, reason: 'data_stale' });
  expect(calls).toMatchObject({ totals: 0, points: 0 });
});

it('does not spend credits when no game is left to start', async () => {
  calls.board = { games: [{ id: 9, datetime: '2026-11-28T17:00:00Z' }], players: [player('2026-11-27')] };
  expect(await ensureEdition(db, {}, { now: NOW })).toMatchObject({ reason: 'no_upcoming_games' });
  expect(calls).toMatchObject({ totals: 0, points: 0 });
});

it('asks for lines only once an edition could be published', async () => {
  calls.board = { games: [{ id: 9, datetime: '2026-11-29T00:30:00Z' }], players: [player('2026-11-27')] };
  expect(await ensureEdition(db, {}, { now: NOW })).toMatchObject({ reason: 'lines_unavailable' });
  expect(calls).toMatchObject({ totals: 1, points: 1 });
});

it('does not spend credits when the model has no inputs', async () => {
  calls.board = { games: [{ id: 9, datetime: '2026-11-29T00:30:00Z' }], players: [player('2026-11-27')] };
  calls.forecastFails = true;
  expect(await ensureEdition(db, {}, { now: NOW })).toMatchObject({ edition: null, reason: 'unavailable' });
  expect(calls).toMatchObject({ totals: 0, points: 0 });
});
