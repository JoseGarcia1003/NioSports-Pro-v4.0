// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { liveValue, pickTitle, readSelection, samePick, settleGame, settlePlayer, standing, gameSlip } from '../../src/lib/bankroll/picks.js';

const game = { gameId: 9, day: '2026-12-25', home: 'BOS', visitor: 'MIA' };
// BOS 118 (30 28 25 25 + 10 OT), MIA 112 (28 26 27 27 + 4 OT)
const overtime = { home_pts: 118, visitor_pts: 112, home_periods: [30, 28, 25, 25], visitor_periods: [28, 26, 27, 27], overtime: true };
const regular = { home_pts: 100, visitor_pts: 95, home_periods: [30, 20, 25, 25], visitor_periods: [20, 25, 25, 25], overtime: false };

describe('reading a selection', () => {
  it('keeps only known fields and rejects impossible bets', () => {
    expect(readSelection({ ...game, market: 'total', side: 'over', line: 210.5, evil: 1, name: 'x' })).toEqual({ market: 'total', gameId: 9, day: '2026-12-25', source: 'board', period: 'game', side: 'over', line: 210.5 });
    for (const bad of [null, {}, { ...game, market: 'constructor' }, { ...game, market: 'total', side: 'over', line: 210.3 }, { ...game, market: 'total', side: 'up', line: 210 }, { ...game, market: 'total', side: 'over', line: null },
      { ...game, market: 'total', side: 'over', line: 210, period: 'q9' }, { ...game, market: 'player', playerId: 1, stat: 'toString', side: 'over', line: 1.5 }, { ...game, market: 'spread', team: 'BOS' }, { ...game, gameId: '9', market: 'winner', team: 'BOS' }]) expect(readSelection(bad)).toBeNull();
  });
  it('recognises the same bet whatever its price', () => {
    const p = { ...game, market: 'player', playerId: 7, stat: 'pts', side: 'over', line: 25.5 };
    expect(samePick({ ...p, name: 'A', team: 'BOS' }, p)).toBe(true);
    expect(samePick(p, { ...p, line: 26.5 })).toBe(false);
    expect(samePick({ ...game, market: 'winner', team: 'BOS' }, { ...game, market: 'winner', team: 'MIA' })).toBe(false);
  });
});

describe('settling team markets', () => {
  const bet = (p, r) => settleGame({ ...game, period: 'game', ...p }, r);
  it.each([
    [{ market: 'winner', team: 'BOS' }, overtime, 'win'], [{ market: 'winner', team: 'MIA' }, overtime, 'loss'],
    [{ market: 'spread', team: 'BOS', line: -5.5 }, regular, 'loss'], [{ market: 'spread', team: 'BOS', line: -5 }, regular, 'push'], [{ market: 'spread', team: 'MIA', line: 5.5 }, regular, 'win'],
    [{ market: 'total', side: 'over', line: 229.5 }, overtime, 'win'], [{ market: 'total', side: 'under', line: 195 }, regular, 'push'],
    [{ market: 'team', team: 'MIA', side: 'under', line: 95.5 }, regular, 'win'],
    [{ market: 'total', period: 'h1', side: 'over', line: 94.5 }, regular, 'win'], [{ market: 'team', team: 'BOS', period: 'q1', side: 'over', line: 30 }, regular, 'push'],
    [{ market: 'total', period: 'q4', side: 'over', line: 52.5 }, overtime, 'loss']
  ])('%j', (p, r, outcome) => expect(bet(p, r).outcome).toBe(outcome));
  it('leaves the second half to the member only when overtime changes the result', () => {
    // 104 without overtime, 118 with it.
    expect(bet({ market: 'total', period: 'h2', side: 'over', line: 110.5 }, overtime)).toEqual({ review: 'overtime' });
    expect(bet({ market: 'total', period: 'h2', side: 'over', line: 100.5 }, overtime)).toEqual({ outcome: 'win', actual: 104 });
  });
  it('never settles a period without its quarters', () => {
    expect(bet({ market: 'total', period: 'q1', side: 'over', line: 50 }, { ...regular, home_periods: null, visitor_periods: null })).toEqual({ review: 'no_periods' });
  });
});

describe('settling player markets', () => {
  const p = { ...game, market: 'player', playerId: 7, name: 'Jayson Tatum', team: 'BOS', stat: 'pra', side: 'over', line: 40 };
  const box = { minutes: 36, pts: 28, reb: 8, ast: 4, fg3m: 3, tov: 2, stl: 1, blk: 5 };
  it.each([['pra', 40, 'push'], ['pts', 27.5, 'win'], ['reb', 8.5, 'loss'], ['fg3m', 2.5, 'win'], ['tov', 2.5, 'loss'], ['stl', 0.5, 'win'], ['blk', 5.5, 'loss']])('%s over %s: %s', (stat, line, outcome) => expect(settlePlayer({ ...p, stat, line }, box).outcome).toBe(outcome));
  it('voids the bet of a player who did not play', () => {
    expect(settlePlayer(p, { absent: true }).outcome).toBe('void');
    // Minutes are rounded: 0 with a box score is someone who played a few seconds, so the bet stands.
    expect(settlePlayer(p, { ...box, minutes: 0 }).outcome).toBe('push');
  });
});

it('follows a live game without claiming what it cannot know', () => {
  const g = { period: 3, home_team_score: 80, visitor_team_score: 75, home_q1: 30, home_q2: 28, home_q3: 22, visitor_q1: 25, visitor_q2: 25, visitor_q3: 25 };
  expect(liveValue({ ...game, market: 'total', period: 'game' }, g)).toBe(155);
  expect(liveValue({ ...game, market: 'team', team: 'MIA', period: 'h1' }, g)).toBe(50);
  expect(liveValue({ ...game, market: 'total', period: 'q4' }, g)).toBeNull();
  expect(liveValue({ ...game, market: 'player' }, g)).toBeNull();
  expect(standing({ ...game, market: 'spread', team: 'BOS', line: -6.5 }, 5)).toBe('behind');
  // An over that has not got there yet is not losing.
  expect(standing({ ...game, market: 'total', side: 'over', line: 210.5 }, 155)).toBeNull();
  expect(standing({ ...game, market: 'total', side: 'under', line: 150.5 }, 155)).toBe('passed');
});

it('describes each bet in plain words', () => {
  expect(pickTitle({ ...game, market: 'player', name: 'Jayson Tatum', stat: 'pts', side: 'over', line: 25.5 })).toBe('Jayson Tatum: más de 25,5 puntos');
  expect(pickTitle({ ...game, market: 'total', period: 'h1', side: 'under', line: 110.5 })).toBe('Total: menos de 110,5 puntos (1.ª mitad)');
  expect(pickTitle({ ...game, market: 'spread', team: 'BOS', line: -4.5 })).toBe('BOS con hándicap −4,5');
});

describe('bet slip of a game', () => {
  const game = { id: 9, home: 'MIN', visitor: 'OKC', datetime: '2026-12-26T01:00:00Z' };
  it('offers every market with its line, and the handicap signed for each team', () => {
    const { draft, markets } = gameSlip(game, { day: '2026-12-25', lines: { total: 225.5, home: 113.5, visitor: 111.5 }, spread: -2.5 });
    expect(draft).toMatchObject({ gameId: 9, market: 'total', line: 225.5, side: 'over', period: 'game' });
    expect(markets.map(m => m.pick.line)).toEqual([225.5, 111.5, 113.5, undefined, undefined, 2.5, -2.5]);
  });
  it('keeps winner and handicap out of halves and quarters', () => {
    expect(gameSlip(game, { day: '2026-12-25', period: 'q1' }).markets.map(m => m.pick.market)).toEqual(['total', 'team', 'team']);
  });
});
