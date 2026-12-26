// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { BREAK_EVEN, EVIDENCE, analyseTeamLine, pastCases } from '../../src/lib/nba/team-analysis.js';
import { impliedLines } from '../../src/lib/nba/team-props.js';
import { teamRanks } from '../../src/lib/nba/results.js';
import { describeGame, explainMarket, PERIOD_KEYS } from '../../src/lib/models/nba-games-model.js';
import { meetingsOf } from '../../src/lib/server/nba-results.js';

const games = (pf, pa, n = 20) => Array.from({ length: n }, (_, i) => ({ pf, pa, total: pf + pa, home: i % 2 === 0 }));
const read = extra => Object.fromEntries(analyseTeamLine({ market: 'team', period: 'game', side: 'over', line: 110.5, team: 'ATL', rival: 'CHA', own: games(120, 100), other: games(100, 104), home: false, ...extra }).findings.map(f => [f.id, f]));

describe('reading of a team line', () => {
  it('counts a fact only when past games like it beat the break-even rate', () => {
    const over = read(), under = read({ side: 'under' });
    // ATL always goes over: 51.6 % of such games did, not enough to pay for the price.
    expect(over.recent.past).toEqual({ n: 3070, rate: 0.516 });
    expect(over.recent.weight).toBe(0);
    // CHA never allows it and ATL is away: both against the over and for the under.
    expect([over.rival.weight, over.court.weight]).toEqual([-1, -1]);
    expect([under.rival.weight, under.court.weight]).toEqual([1, 1]);
    expect(under.rival.past.rate).toBeCloseTo(0.538, 9);
    expect(over.venue.weight).toBe(0);
  });
  it('never counts head to head nor own rest for a team, and keeps rest quiet when unknown', () => {
    const r = read({ meetings: games(130, 100, 6), tired: true, rivalTired: null });
    expect([r.h2h.weight, r.tired.weight]).toEqual([0, 0]);
    expect(r.rest).toBeUndefined();
  });
  it('shows the facts of a quarter without counting what was not measured', () => {
    const r = analyseTeamLine({ market: 'total', period: 'q1', side: 'over', line: 50.5, own: games(30, 28), other: games(29, 29), model: { mean: 58, chance: 0.7, proven: false } });
    expect(r.findings.find(f => f.id === 'recent')).toMatchObject({ weight: 0, past: null });
    expect([r.favour, r.against]).toEqual([1, 0]); // only the model
  });
  it('reads the measured shares by band', () => {
    expect(pastCases('total_l20', 0.6).rate).toBe(EVIDENCE.kinds.total_l20.hi[1]);
    expect(pastCases('total_l20', 0.5).n).toBe(2896);
    expect(pastCases('total_l20', null)).toBeNull();
    expect(BREAK_EVEN).toBeCloseTo(1 / 1.91, 3);
  });
});

it('works out each team line from the total and the handicap of the books', () => {
  expect(impliedLines({ point: 215.5, spread: -5.5 })).toEqual({ home: 110.5, visitor: 105.5 });
  expect(impliedLines({ point: 215.5, spread: null })).toBeNull();
  expect(impliedLines(null)).toBeNull();
});

it('explains a forecast with terms that add up to it in every market and period', () => {
  const parts = { level: 112, court: 1.2, homeAttack: 3, homeDefence: -2, visitorAttack: -4, visitorDefence: 1.5, homeRest: -0.8, visitorRest: 0.6 };
  const average = { regulation: 226, game: 228, h1: 114, q1: 57, q2: 57, q3: 57, q4: 55 };
  const points = { home: 112 + 1.2 + 3 + 1.5 - 0.8, visitor: 112 - 1.2 - 4 - 2 + 0.6, average };
  const f = describeGame(points);
  for (const k of PERIOD_KEYS) for (const m of ['total', 'home', 'visitor']) {
    const why = explainMarket({ average, parts }, k, m);
    expect(why.base + why.effects.reduce((s, e) => s + e.value, 0)).toBeCloseTo(f[k][m].mean, 9);
  }
  expect(explainMarket({ average, parts }, 'game', 'total').effects.find(e => e.id === 'court').value).toBeCloseTo(0, 9);
});

it('ranks what teams score and allow by period, without games that do not count', () => {
  const g = (home, visitor, h, v, counts = true) => ({ game_date: '2026-11-01', season: '2026-27', home, visitor, home_pts: 4 * h, visitor_pts: 4 * v, home_periods: [h, h, h, h], visitor_periods: [v, v, v, v], counts });
  const r = teamRanks([g('ATL', 'CHA', 30, 25), g('BOS', 'ATL', 28, 26), g('CHA', 'BOS', 50, 50, false)]);
  expect(r.of).toBe(3);
  expect(r.teams.ATL.game.for).toEqual({ value: 112, rank: 1 });
  expect(r.teams.CHA.q1).toEqual({ for: { value: 25, rank: 3 }, against: { value: 30, rank: 1 } });
  expect(r.league.h1).toBe(54.5);
});

it('asks for past meetings of valid teams only', async () => {
  expect(await meetingsOf({ from: () => { throw new Error('no'); } }, 'ATL', "x'", '2026-12-26')).toEqual([]);
});
