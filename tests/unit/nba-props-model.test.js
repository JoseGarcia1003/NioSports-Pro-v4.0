// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { predictProp, probabilityFor, teamContext, features, usableHistory, MODEL, MODEL_STATS } from '../../src/lib/models/nba-props-model.js';
import coefficients from '../../src/lib/models/nba-props-coefficients.json';
import evaluation from '../../src/lib/models/evaluations/nba-props-1.1.0.json';
import { projectionLine } from '../../src/lib/stats/calibration.js';
import { fitPoisson, fitDispersion, examples, train, score, summary, referenceLine, marketComparison } from '../../scripts/lib/nba-props-backtest.mjs';
import { loadForecasts, publicProjections } from '../../src/lib/server/nba-forecast.js';

const day = i => new Date(Date.UTC(2026, 0, 1) + i * 86400e3).toISOString().slice(0, 10);
const row = (i, extra = {}) => ({ date: day(i), minutes: 32, pts: 18 + (i % 5), reb: 6, ast: 4, fg3m: 2, fga: 15, fg3a: 6, fta: 4, ...extra });
const history = (n = 30, extra) => Array.from({ length: n }, (_, i) => row(i, extra));
const game = { stat: 'pts', day: day(30), team: 'BOS', opponent: 'ORL', home: true, context: {} };

describe('nba-props model', () => {
  it('never uses the day it predicts or any later game', () => {
    const base = predictProp(history(), game);
    const leaked = predictProp([...history(), row(30, { pts: 80 }), row(45, { pts: 80 })], game);
    expect(leaked.mean).toBe(base.mean);
    const teams = [{ team: 'BOS', opp: 'ORL', date: day(5), pts: 110, reb: 44, ast: 25, fg3m: 12, poss: 100 }, { team: 'ORL', opp: 'BOS', date: day(5), pts: 100, reb: 40, ast: 22, fg3m: 10, poss: 98 }];
    expect(teamContext([...teams, { ...teams[0], date: day(30), pts: 200 }], day(30))).toEqual(teamContext(teams, day(30)));
  });

  it('gives sensible projections near the recent level for every statistic', () => {
    for (const [stat, level] of [['pts', 20], ['reb', 6], ['ast', 4], ['fg3m', 2]]) {
      const d = predictProp(history(), { ...game, stat });
      expect(d.mean).toBeGreaterThan(level * 0.75); expect(d.mean).toBeLessThan(level * 1.25);
      expect(d.interval80[0]).toBeLessThan(d.mean); expect(d.interval80[1]).toBeGreaterThan(d.mean);
    }
  });

  it('abstains without enough games or regular minutes', () => {
    expect(predictProp(history(9), game)).toBeNull();
    expect(predictProp(history(30, { minutes: 6 }), game)).toBeNull();
    expect(usableHistory([...history(3), row(4, { minutes: 0 })], day(30))).toHaveLength(3);
  });

  it('expects more against a team that allows more', () => {
    const rival = pts => ({ ORL: { pace: 0, allowedPace: 0, allowed: { pts, reb: 0, ast: 0, fg3m: 0 } } });
    expect(predictProp(history(), { ...game, context: rival(0.05) }).mean).toBeGreaterThan(predictProp(history(), { ...game, context: rival(-0.05) }).mean);
  });

  it('prices both sides consistently, with pushes on whole lines', () => {
    const d = predictProp(history(), game);
    const over = probabilityFor(d, 19.5, 'over'), under = probabilityFor(d, 19.5, 'under');
    expect(over.p + under.p).toBeCloseTo(1, 3); expect(over.push).toBe(0);
    const o = probabilityFor(d, 20, 'over'), u = probabilityFor(d, 20, 'under');
    expect(o.push).toBeGreaterThan(0); expect(o.p + u.p + o.push).toBeCloseTo(1, 3);
    expect(over.model).toBe(`${MODEL.id}@${MODEL.version}`);
  });

  it('ships one weight per input and an evaluation of the same version', () => {
    for (const s of MODEL_STATS) expect(coefficients.stats[s].weights).toHaveLength(features(usableHistory(history(), day(30)), s, game).length);
    expect(evaluation.model).toBe(`${MODEL.id}@${MODEL.version}`);
    expect(evaluation.test.from >= evaluation.cuts[0]).toBe(true);
    for (const s of MODEL_STATS) expect(evaluation.test.stats[s].gainOverL10.low).toBeGreaterThan(0);
    expect(evaluation.test.stats.pts.gainOverPrevious.low).toBeGreaterThan(0);
  });
});

describe('training tools', () => {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const poisson = mu => { let k = 0, p = Math.exp(-mu), c = p; const u = rnd(); while (u > c && k < 200) { k++; p *= mu / k; c += p; } return k; };

  it('recovers known Poisson coefficients and no false dispersion', () => {
    const X = Array.from({ length: 6000 }, () => [rnd() * 2 - 1, rnd() * 10]);
    const y = X.map(([a, b]) => poisson(Math.exp(1 + 0.5 * a + 0.08 * b)));
    const c = fitPoisson(X, y, 0);
    expect(c.intercept).toBeCloseTo(1, 1); expect(c.weights[0]).toBeCloseTo(0.5, 1); expect(c.weights[1]).toBeCloseTo(0.08, 1);
    const d = fitDispersion(X.map(([a, b]) => Math.exp(1 + 0.5 * a + 0.08 * b)), y);
    expect(d.a + d.b * 5).toBeLessThan(0.15);
  });

  it('trains and scores end to end; changing a future result does not change earlier inputs', () => {
    const rows = [];
    for (let g = 0; g < 45; g++) for (const [team, opponent] of [['BOS', 'ORL'], ['ORL', 'BOS']]) for (let p = 0; p < 8; p++)
      rows.push({ game: `g${g}`, player: (team === 'BOS' ? 100 : 200) + p, date: day(g), team, opponent, home: team === 'BOS', minutes: 25 + p, pts: poisson(8 + 2 * p), reb: poisson(5), ast: poisson(3), fg3m: poisson(1.5), fga: 12, fg3a: 5, fta: 3, oreb: 1, tov: 2 });
    const set = examples(rows), m = train(set.filter(e => e.date < day(35)));
    const s = summary(score(set.filter(e => e.date >= day(35)), 'pts', m));
    expect(s.n).toBe(160); expect(s.brier).toBeLessThan(0.3); expect(s.coverage80).toBeGreaterThan(0.65);
    const changed = examples(rows.map(r => (r.date === day(44) ? { ...r, pts: 60, fga: 40 } : r)));
    expect(changed.filter(e => e.date <= day(44)).map(e => e.x)).toEqual(set.map(e => e.x));
  });

  it('scores the model against the books without their margin, ignoring alternate lines', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ game: `g${i}`, player: 1, team: 'BOS', opponent: 'ORL', home: true, oreb: 1, tov: 2, ...row(i) }));
    const set = examples(rows), last = set.at(-1), y = last.row.pts;
    const lines = [{ player: 1, date: last.date, books: [{ point: y - 0.5, over: 1.9, under: 1.9 }, { point: y + 9.5, over: 3, under: 1.35 }] }, { player: 99, date: last.date, books: [] }];
    expect(marketComparison(set, lines, coefficients.stats)).toMatchObject({ days: 1, n: 1, brierBooks: 0.25, maeBooks: 0.5 });
    expect(marketComparison(set, [], coefficients.stats)).toBeNull();
  });

  it('reference line mirrors the app (median of 10, nudged to ,5)', () => {
    expect(referenceLine(Array.from({ length: 10 }, (_, i) => ({ pts: i + 1 })), 'pts')).toBe(5.5);
    expect(referenceLine(Array.from({ length: 10 }, () => ({ pts: 12 })), 'pts')).toBe(12.5);
    expect(referenceLine([{ pts: 1 }], 'pts')).toBeNull();
  });
});

describe('live inputs', () => {
  const board = { games: [{ home: 'BOS', visitor: 'ORL' }], players: [{ id: 1, team: 'BOS', opp: 'ORL', home: true }, { id: 2, team: 'ORL', opp: 'BOS', home: false }] };
  const tuple = r => [r.date, r.minutes, r.pts, r.reb, r.ast, r.fg3m, r.fga, r.fg3a, r.fta];
  const db = (error = null) => ({ rpc: async name => ({ error, data: name === 'nba_model_player_history' ? [{ player_id: 1, games: history().map(tuple) }] : [{ team: 'BOS', games: [[day(3), 'ORL', 110, 44, 25, 12, '100.4']] }] }) });

  it('matches a direct prediction and lets the browser price a line', async () => {
    const out = await loadForecasts(db(), board, day(30));
    expect([...out.keys()]).toEqual([1]);
    const context = teamContext([{ team: 'BOS', opp: 'ORL', date: day(3), pts: 110, reb: 44, ast: 25, fg3m: 12, poss: 100.4 }], day(30));
    expect(out.get(1).pts.mean).toBeCloseTo(predictProp(history(), { ...game, context }).mean, 10);
    const pub = publicProjections(out.get(1));
    expect(projectionLine(pub.stats.pts, 19.5).over).toBeCloseTo(probabilityFor(out.get(1).pts, 19.5, 'over').p, 3);
    expect(publicProjections(undefined)).toBeNull();
  });

  it('fails loudly when the database cannot provide the inputs', async () => {
    await expect(loadForecasts(db({ message: 'x' }), board, day(30))).rejects.toThrow('forecast_unavailable');
  });
});
