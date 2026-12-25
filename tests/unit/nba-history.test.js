// @vitest-environment node
import { expect, it, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import { catchUpHistory, pastSeasons, syncPastResults } from '../../src/lib/server/nba-results.js';

// Remembers stored rows per season, like the real table.
function memoryDb() {
  const rows = new Map();
  const from = () => { let season; const q = { select: () => q, eq: (_, v) => { season = v; return q; }, order: () => q, limit: () => q,
    maybeSingle: async () => { const last = [...rows.values()].filter(r => r.season === season).map(r => r.game_date).sort().at(-1); return { data: last ? { game_date: last } : null, error: null }; },
    upsert: async list => { list.forEach(r => rows.set(r.game_id, r)); return { error: null }; } }; return q; };
  return { rows, from };
}
const game = (id, date, season) => ({ id, date, season, status_state: 'final', status: 'Final', period: 4, postseason: date.slice(5, 7) === '06', home_team: { abbreviation: 'BOS' }, visitor_team: { abbreviation: 'NYK' }, home_team_score: 110, visitor_team_score: 100 });
// One game on the last day of each window, and none after 12 June.
const provider = asked => async url => {
  const u = new URL(url), from = u.searchParams.get('start_date'), to = u.searchParams.get('end_date');
  asked.push([from, to]);
  const season = Number(from.slice(0, 4)) - (from.slice(5) < '08' ? 1 : 0), day = to.slice(5) === '07-05' ? `${to.slice(0, 4)}-06-12` : to;
  return new Response(JSON.stringify({ data: [game(Number(day.replaceAll('-', '')), day, season)], meta: {} }));
};
const today = '2026-12-24';

it('covers the five seasons before the current one', () => { expect(pastSeasons(today)).toEqual(['2025-26', '2024-25', '2023-24', '2022-23', '2021-22']); });

it('fills past seasons in small steps, closes each with its Finals and then stops asking', async () => {
  const db = memoryDb(), asked = [], options = { today, apiKey: 'k', maxRequests: 2, fetchImpl: provider(asked) };
  expect(await syncPastResults(db, options)).toMatchObject({ complete: false, season: '2025-26', stored: 2 });
  expect(asked).toEqual([['2025-10-15', '2025-10-26'], ['2025-10-27', '2025-11-07']]);
  let runs = 0;
  while (!(await syncPastResults(db, options)).complete && runs++ < 200);
  expect(runs).toBeLessThan(80);
  expect(new Set([...db.rows.values()].map(r => r.season)).size).toBe(5);
  expect(db.rows.get(20260612)).toMatchObject({ season: '2025-26', counts: false });
  const before = asked.length, locks = { lock: vi.fn() };
  expect(await catchUpHistory(db, { ...options, locks })).toEqual({ complete: true, stored: 0 });
  expect(asked).toHaveLength(before); expect(locks.lock).not.toHaveBeenCalled();
});

it('never breaks the page when the provider fails or another visit holds the turn', async () => {
  const db = memoryDb(), bad = async () => new Response('{}', { status: 429 });
  expect(await syncPastResults(db, { today, apiKey: 'k', fetchImpl: bad })).toMatchObject({ complete: false, stored: 0, failed: true });
  expect(await catchUpHistory(db, { today, apiKey: 'k', locks: { lock: async () => false } })).toEqual({ complete: false, stored: 0 });
});

it('lets the scheduled job take a longer turn than a visit', async () => {
  const asked = [], options = { today, apiKey: 'k', locks: { lock: async () => true }, fetchImpl: provider(asked) };
  await catchUpHistory(memoryDb(), options); expect(asked).toHaveLength(2);
  asked.length = 0;
  await catchUpHistory(memoryDb(), { ...options, maxRequests: 4 }); expect(asked).toHaveLength(4);
});
