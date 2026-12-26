// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { loadGame, storedGame } from '../../src/lib/server/nba-game.js';
import { dayFor } from '../../src/lib/server/nba-props.js';

const NOW = Date.parse('2026-12-25T18:00:00Z');
const team = code => ({ abbreviation: code, full_name: code, name: code });
const game = (id, o = {}) => ({ id, datetime: '2026-12-26T01:00:00Z', status: 'x', status_state: 'scheduled', home_team: team('MIN'), visitor_team: team('OKC'), ...o });
const result = { game_id: 55, game_date: '2026-11-25', tipoff: null, home: 'OKC', visitor: 'MIN', home_pts: 106, visitor_pts: 113, home_periods: [20, 30, 26, 30], visitor_periods: [30, 30, 26, 27], overtime: false };
const player = (id, side, minutes) => ({ player_id: id, player_name: `P${id}`, team: side, game_date: '2026-11-25', minutes, pts: 10, plus_minus: -4 });

/** Tables answered from memory; `down` names the ones that fail; `cache` adds provider copies by key. */
function db(schedules, tables = {}, down = [], cache = {}) {
  return { from: table => {
    let rows = table === 'provider_cache' ? Object.entries(schedules).map(([day, games]) => ({ key: `nba:schedule:${day}`, payload: { games, fetchedAt: new Date(NOW).toISOString() } })).concat(Object.entries(cache).map(([key, payload]) => ({ key, payload: { fetchedAt: new Date(NOW).toISOString(), ...payload } }))) : tables[table] || [];
    const answer = one => (down.includes(table) ? { data: null, error: { message: 'down' } } : { data: one ? rows[0] ?? null : rows, error: null });
    const q = { select: () => q, order: () => q, limit: () => q, eq: (k, v) => { rows = rows.filter(r => r[k] === v); return q; }, in: (k, v) => { rows = rows.filter(r => v.includes(r[k])); return q; }, maybeSingle: async () => answer(true), then: (r, e) => Promise.resolve(answer(false)).then(r, e) };
    return q;
  } };
}
const days = (today = [], tomorrow = [], yesterday = []) => ({ [dayFor(0, NOW)]: today, [dayFor(1, NOW)]: tomorrow, [dayFor(-1, NOW)]: yesterday });

describe('one game by id', () => {
  it('finds it in the schedule and says which day it is', async () => {
    const found = await loadGame(db(days([game(1)], [game(2)])), '', 2, NOW);
    expect(found).toMatchObject({ offset: 1, day: '2026-12-26', box: null, game: { id: 2 } });
  });
  it('rebuilds an older game from the stored result, with its box score', async () => {
    const found = await loadGame(db(days(), { nba_results: [result], nba_complete_player_games: [player(1, 'OKC', 30), player(2, 'MIN', '34.5')] }), '', 55, NOW);
    expect(found).toMatchObject({ offset: null, day: '2026-11-25', game: { home_team_score: 106, visitor_team_score: 113, home_q1: 20, visitor_q4: 27, period: 4, home_team: { full_name: 'Oklahoma City Thunder' } } });
    expect(found.box.visitor).toEqual([expect.objectContaining({ id: 2, name: 'P2', min: 34.5, pm: -4 })]);
  });
  it('brings the live box score of a game being played and the injuries of one that has not finished', async () => {
    const line = (id, side, pts) => ({ player_id: id, name: `P${id}`, team: side, minutes: 20, pts, reb: 1, ast: 1 });
    const cache = { 'nba:box:1': { lines: [line(1, 'MIN', 12), line(2, 'OKC', 9), line(null, 'OKC', 15)], final: false }, 'nba:injuries': { players: [{ id: 5, bdlId: 50, name: 'P5', team: 'OKC', status: 'Out', kind: 'out', returnDay: null }, { id: 6, bdlId: 60, name: 'P6', team: 'LAL', status: 'Out', kind: 'out' }] } };
    const live = await loadGame(db(days([game(1, { status_state: 'in_progress', period: 2 })]), {}, [], cache), 'k', 1, NOW);
    expect(live.box).toMatchObject({ source: 'balldontlie', home: [{ id: 1, pts: 12 }], visitor: [{ id: null, pts: 15 }, { id: 2 }] });
    expect(live.injuries.teams).toEqual({ OKC: [{ id: 5, name: 'P5', team: 'OKC', status: 'Out', kind: 'out', returnDay: null }], MIN: [] });
    expect((await loadGame(db(days([game(1)])), '', 1, NOW)).injuries).toBeNull();
  });
  it('shows no box score when only one team has arrived', async () => {
    const found = await loadGame(db(days(), { nba_results: [result], nba_complete_player_games: [player(1, 'OKC', 30)] }), '', 55, NOW);
    expect(found.box).toBeNull();
  });
  it('tells an unknown game from a source that does not answer', async () => {
    expect(await loadGame(db(days()), '', 99, NOW)).toBeNull();
    await expect(loadGame(db({}), '', 99, NOW)).rejects.toThrow('game_unavailable');
    await expect(loadGame(db(days(), {}, ['nba_results']), '', 99, NOW)).rejects.toThrow('game_unavailable');
  });
  it('marks overtime and never invents missing quarters', () => {
    const g = storedGame({ ...result, overtime: true, home_periods: null, visitor_periods: null });
    expect(g.period).toBe(5); expect(g).not.toHaveProperty('home_q1');
  });
});
