import { describe, expect, it } from 'vitest';
import { countdown, dayReadings, featuredGame, periodsOf, teamBright } from '../../src/lib/product/duel.js';
import { stakePlan } from '../../src/lib/bankroll/stake-plan.js';

const NOW = Date.parse('2026-12-24T01:00:00Z');
const g = (id, o = {}) => ({ id, status: 'scheduled', status_state: 'scheduled', period: 0, datetime: new Date(NOW + id * 3600e3).toISOString(), home_team: { abbreviation: 'BOS', name: 'Celtics' }, visitor_team: { abbreviation: 'NYK', name: 'Knicks' }, home_team_score: 0, visitor_team_score: 0, ...o });
const live = (id, h, v, period) => g(id, { status_state: 'in_progress', period, home_team_score: h, visitor_team_score: v });
const final = (id, h, v) => g(id, { status_state: 'final', period: 4, home_team_score: h, visitor_team_score: v });

describe('featured game', () => {
  it('prefers the closest live game of the latest period, then the next one, then the closest final', () => {
    expect(featuredGame([g(1), live(2, 90, 70, 4), live(3, 88, 87, 4), live(4, 20, 20, 1)], NOW).id).toBe(3);
    expect(featuredGame([final(1, 100, 99), g(5), g(3)], NOW).id).toBe(3);
    expect(featuredGame([final(1, 120, 99), final(2, 101, 99)], NOW).id).toBe(2);
    expect(featuredGame([g(1, { status_state: 'postponed' }), final(2, 101, 99)], NOW).id).toBe(2);
    expect(featuredGame([], NOW)).toBeNull();
  });
  it('lists only periods the provider sent and counts down only within a day', () => {
    expect(periodsOf({ visitor_q1: 20, home_q1: 25, visitor_q2: null, home_q2: 30, visitor_ot1: 8, home_ot1: 9 })).toEqual([['C1', 20, 25], ['PR1', 8, 9]]);
    expect(countdown(new Date(NOW + 134 * 60e3).toISOString(), NOW)).toBe('en 2 h 14 min');
    expect(countdown(new Date(NOW - 1).toISOString(), NOW)).toBeNull();
    expect(countdown(new Date(NOW + 30 * 3600e3).toISOString(), NOW)).toBeNull();
  });
  it('lifts dark team colours so a thin bar stays visible on graphite', () => {
    for (const t of ['DEN', 'MIN', 'CHA', 'BKN', 'LAL', 'NYK']) {
      const [r, gr, b] = [1, 3, 5].map(i => parseInt(teamBright(t).slice(i, i + 2), 16));
      expect(0.299 * r + 0.587 * gr + 0.114 * b).toBeGreaterThanOrEqual(104);
    }
  });
});

describe('readings of the day', () => {
  const form = (team, o = {}) => ({ team, record: { w: 10, l: 8 }, last10: { w: 5, l: 5 }, streak: { won: true, n: 1 }, restDays: 1, total: 220, ...o });
  it('states streaks, rest and totals against the line, and nothing when there is nothing', () => {
    const lines = { events: [{ home: 'Boston Celtics', away: 'New York Knicks', commenceTime: g(1).datetime, consensus: 220.5, books: [{}, {}] }] };
    const out = dayReadings([g(1)], { 1: { home: form('BOS', { streak: { won: false, n: 6 }, total: 232 }), visitor: form('NYK', { restDays: 0, total: 230 }) } }, lines);
    expect(out.map(r => r.kind)).toEqual(['streak', 'total', 'rest']);
    expect(out[0].title).toBe('BOS llega con 6 derrotas seguidas');
    expect(out[1].value).toBe('+10,5');
    expect(dayReadings([g(1)], { 1: { home: form('BOS'), visitor: form('NYK') } })).toEqual([]);
  });
  it('ignores games that already started and unconfirmed rest', () => {
    const p = { home: form('BOS', { streak: { won: true, n: 9 } }), visitor: form('NYK', { restDays: null }) };
    expect(dayReadings([live(1, 5, 4, 1)], { 1: p })).toEqual([]);
    expect(dayReadings([g(1)], { 1: { home: form('BOS', { restDays: 0 }), visitor: form('NYK', { restDays: null }) } })).toEqual([]);
  });
});

it('a stake plan is plain arithmetic and refuses impossible inputs', () => {
  const p = stakePlan(100000, 2, 1.9);
  expect(p).toMatchObject({ stakeMinor: 2000, profitMinor: 1800 });
  expect(p.breakEven).toBeCloseTo(0.5263, 4);
  expect(p.losingRun[0].balanceMinor).toBe(Math.round(100000 * 0.98 ** 5));
  for (const bad of [[0, 2, 1.9], [1000, 0, 1.9], [1000, 101, 1.9], [1000, 2, 1], [NaN, 2, 2]]) expect(stakePlan(...bad)).toBeNull();
});
