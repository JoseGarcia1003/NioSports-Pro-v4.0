// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { fitRatings, forecastGame, ratingPoints, scoreLine, handicap, winner, normalCdf, periodPoints, MODEL, PERIOD_KEYS } from '../../src/lib/models/nba-games-model.js';
import evaluation from '../../src/lib/models/evaluations/nba-games-1.0.0.json';
import { loadGameForecasts } from '../../src/lib/server/nba-forecast.js';

const day = i => new Date(Date.UTC(2026, 9, 20) + i * 86400e3).toISOString().slice(0, 10);
const TEAMS = ['BOS', 'ORL', 'MIA', 'NYK'];
const quarters = total => [30, 28, 27, total - 85];
// Boston scores and concedes better than anyone; the rest are level.
const points = team => (team === 'BOS' ? 124 : 110);
const game = (i, home, visitor, extra = {}) => ({ game_date: day(i), season: '2026-27', home, visitor, home_pts: points(home), visitor_pts: points(visitor), home_periods: quarters(points(home)), visitor_periods: quarters(points(visitor)), counts: true, ...extra });
const results = Array.from({ length: 24 }, (_, i) => game(i, TEAMS[i % 4], TEAMS[(i + 1 + (i % 3)) % 4])).filter(g => g.home !== g.visitor);
const rows = list => list.map(r => ({ date: r.game_date, season: r.season, home: r.home, visitor: r.visitor, homePts: r.home_pts, visitorPts: r.visitor_pts, homePeriods: r.home_periods, visitorPeriods: r.visitor_periods }));
const rate = (list = results) => fitRatings(rows(list), day(26), '2026-27');

describe('nba-games model', () => {
  it('rates the better team higher and makes it the favourite, at home or away', () => {
    const r = rate();
    expect(r.teams.BOS.attack).toBeGreaterThan(r.teams.ORL.attack);
    const home = forecastGame(r, { home: 'BOS', visitor: 'ORL' }).periods.game, away = forecastGame(r, { home: 'ORL', visitor: 'BOS' }).periods.game;
    expect(home.win.home).toBeGreaterThan(0.7);
    expect(away.win.visitor).toBeGreaterThan(0.5);
    expect(home.margin.mean).toBeGreaterThan(-away.margin.mean); // home advantage
  });

  it('never uses the day it forecasts or later games', () => {
    const late = [...results, game(26, 'ORL', 'BOS', { home_pts: 180, home_periods: [45, 45, 45, 45] }), game(30, 'ORL', 'BOS', { home_pts: 180, home_periods: [45, 45, 45, 45] })];
    expect(ratingPoints(rate(late), { home: 'BOS', visitor: 'ORL' })).toEqual(ratingPoints(rate(), { home: 'BOS', visitor: 'ORL' }));
  });

  it('abstains without results or with too few games of a team this season', () => {
    expect(fitRatings([], day(5), '2026-27')).toBeNull();
    const old = rows(results).map(g => ({ ...g, season: '2025-26' }));
    expect(forecastGame(fitRatings(old, day(26), '2026-27'), { home: 'BOS', visitor: 'ORL' })).toBeNull();
    expect(forecastGame(rate(), { home: 'BOS', visitor: 'LAL' })).toBeNull();
  });

  it('keeps every market of a period consistent', () => {
    const f = forecastGame(rate(), { home: 'BOS', visitor: 'ORL' }).periods;
    expect(Object.keys(f)).toEqual([...PERIOD_KEYS]);
    for (const k of PERIOD_KEYS) {
      expect(f[k].home.mean + f[k].visitor.mean).toBeCloseTo(f[k].total.mean, 9);
      expect(f[k].home.mean - f[k].visitor.mean).toBeCloseTo(f[k].margin.mean, 9);
      expect(f[k].win.home + f[k].win.draw + f[k].win.visitor).toBeCloseTo(1, 6);
    }
    expect(f.game.win.draw).toBe(0); expect(f.q1.win.draw).toBeGreaterThan(0);
  });

  it('prices lines, pushes and handicaps', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6); expect(normalCdf(1.96)).toBeCloseTo(0.975, 4);
    const half = scoreLine({ mean: 220, sd: 18 }, 220.5), whole = scoreLine({ mean: 220, sd: 18 }, 220);
    expect(half.push).toBe(0); expect(half.over + half.under).toBeCloseTo(1, 9);
    expect(whole.push).toBeGreaterThan(0.02); expect(whole.over).toBeCloseTo(whole.under, 6);
    expect(handicap({ mean: 5, sd: 12 }, -5.5).home).toBeLessThan(0.5);
    expect(handicap({ mean: 5, sd: 12 }, -4.5).home).toBeGreaterThan(0.5);
    expect(winner({ mean: 0, sd: 7 }, 'q1').draw).toBeGreaterThan(0.04);
  });

  it('counts overtime only in the full game', () => {
    const g = { homePts: 120, homePeriods: [25, 30, 25, 30, 10] };
    expect(['game', 'h1', 'q4'].map(k => periodPoints(g, 'home', k))).toEqual([120, 55, 30]);
    expect(periodPoints({ homePts: 100, homePeriods: null }, 'home', 'h1')).toBeNull();
  });

  it('ships an evaluation of the same version, on games after its coefficients', () => {
    expect(evaluation.model).toBe(`${MODEL.id}@${MODEL.version}`);
    expect(evaluation.test.from >= evaluation.cuts[0]).toBe(true);
    expect(evaluation.test.winner.gainOverHomeRate.low).toBeGreaterThan(0);
  });
});

it('serves the forecasts of a board once and says which markets are proven', async () => {
  const m = new Map(), store = { get: async k => m.get(k) ?? null, put: async (k, v) => void m.set(k, v) };
  let reads = 0;
  const load = async (db, season) => { reads++; return season === '2026-27' ? results : []; };
  const board = { teamsThrough: day(23), games: [{ id: 9, home: 'BOS', visitor: 'ORL' }, { id: 10, home: 'LAL', visitor: 'ORL' }] };
  const out = await loadGameForecasts({}, board, day(26), { store, results: load });
  await loadGameForecasts({}, board, day(26), { store, results: load });
  expect(reads).toBe(2); // two seasons, one computation
  expect(out.model).toBe('nba-games@1.0.0');
  expect(Object.keys(out.games)).toEqual(['9']);
  expect(out.proven.game).toEqual({ margin: true, total: false, home: false, visitor: true });
  expect(await loadGameForecasts({}, { ...board, teamsThrough: null }, day(26), { store, results: async () => [] })).toBeNull();
});
