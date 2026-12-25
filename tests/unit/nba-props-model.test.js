// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { examples as inputs, parseRows, predict, driftsFor, driftFor, probabilityFor, teamContext, features, usableHistory, squadTracker, MODEL, MODEL_STATS } from '../../src/lib/models/nba-props-model.js';
import coefficients from '../../src/lib/models/nba-props-coefficients.json';
import evaluation from '../../src/lib/models/evaluations/nba-props-2.0.0.json';
import { projectionLine } from '../../src/lib/stats/calibration.js';
import { fitPoisson, fitDispersion, examples, train, score, summary, referenceLine, marketComparison } from '../../scripts/lib/nba-props-backtest.mjs';
import { loadForecasts, publicProjections } from '../../src/lib/server/nba-forecast.js';

const day = i => new Date(Date.UTC(2026, 0, 1) + i * 86400e3).toISOString().slice(0, 10);
const row = (i, extra = {}) => ({ player: 1, date: day(i), team: 'BOS', opponent: 'ORL', home: true, minutes: 32, pts: 18 + (i % 5), reb: 6, ast: 4, fg3m: 2, fga: 15, fg3a: 6, fta: 4, oreb: 1, tov: 2, stl: 1, blk: 1, ...extra });
const history = (n = 30, extra) => Array.from({ length: n }, (_, i) => row(i, extra));
const next = { player: 1, date: day(30), team: 'BOS', opponent: 'ORL', home: true };
const forecast = (rows, stat = 'pts') => { const set = inputs(rows, { from: day(16), to: day(30), upcoming: [next] }), e = set.find(x => x.date === day(30) && x.row === next); return e ? predict(e, stat, driftsFor(set, day(30))[stat]) : null; };

describe('nba-props model', () => {
  it('never uses the day it predicts or any later game', () => {
    const base = forecast(history());
    const leaked = forecast([...history(), row(30, { player: 2, pts: 80 }), row(45, { pts: 80 })]);
    expect(leaked.mean).toBe(base.mean);
    const teams = [{ team: 'BOS', opp: 'ORL', date: day(5), poss: 100 }, { team: 'ORL', opp: 'BOS', date: day(5), poss: 98 }].map(t => ({ ...Object.fromEntries(MODEL_STATS.map((s, i) => [s, 40 + i])), ...t }));
    expect(teamContext([...teams, { ...teams[0], date: day(30), pts: 200 }], day(30))).toEqual(teamContext(teams, day(30)));
  });

  it('gives sensible projections near the recent level for every statistic', () => {
    for (const [stat, level] of [['pts', 20], ['reb', 6], ['ast', 4], ['fg3m', 2], ['tov', 2], ['stl', 1], ['blk', 1], ['pra', 30], ['pr', 26], ['pa', 24], ['ra', 10]]) {
      const d = forecast(history(), stat);
      expect(d.mean).toBeGreaterThan(level * 0.7); expect(d.mean).toBeLessThan(level * 1.3);
      expect(d.interval80[0]).toBeLessThanOrEqual(d.mean); expect(d.interval80[1]).toBeGreaterThan(d.mean);
    }
  });

  it('abstains without enough games or regular minutes', () => {
    expect(forecast(history(9))).toBeNull();
    expect(forecast(history(30, { minutes: 6 }))).toBeNull();
    expect(usableHistory([...history(3), row(4, { minutes: 0 })], day(30))).toHaveLength(3);
  });

  it('expects more against a team that allows more', () => {
    const c = coefficients.stats.pts, prior = usableHistory(history(), day(30));
    const x = pts => features(prior, 'pts', { ...next, context: { ORL: { pace: 0, allowedPace: 0, allowed: { pts } } } });
    const value = v => v.reduce((s, y, i) => s + y * c.weights[i], c.intercept);
    expect(value(x(0.05))).toBeGreaterThan(value(x(-0.05)));
  });

  it('knows which regular missed the last game, and only from games already played', () => {
    const t = squadTracker();
    for (let i = 0; i < 6; i++) t.advance(day(i), [row(i), row(i, { player: 2, pts: 25 })]);
    expect(t.expected('BOS', day(6)).total.pts).toBe(0);
    t.advance(day(6), [row(6)]);
    const e = t.expected('BOS', day(7));
    expect([...e.out.keys()]).toEqual([2]);
    expect(e.total.pts).toBeCloseTo(25, 6);
    expect(coefficients.stats.pts.weights.at(-1)).toBeGreaterThan(0); // the others take over his shots
  });

  it('corrects with the last two weeks only, and gently on little evidence', () => {
    const c = { intercept: Math.log(10), weights: [0], mean: 10 };
    const cases = (n, age, pts) => Array.from({ length: n }, () => ({ date: day(30 - age), row: { pts }, x: { pts: [0] } }));
    expect(driftFor(cases(500, 3, 12), 'pts', c, day(30))).toBeCloseTo(1.1, 6);
    expect(driftFor(cases(5, 3, 12), 'pts', c, day(30))).toBeLessThan(1.003);
    expect(driftFor([...cases(500, 15, 12), ...cases(500, 0, 12)], 'pts', c, day(30))).toBe(1);
  });

  it('prices both sides consistently, with pushes on whole lines', () => {
    const d = forecast(history());
    const over = probabilityFor(d, 19.5, 'over'), under = probabilityFor(d, 19.5, 'under');
    expect(over.p + under.p).toBeCloseTo(1, 3); expect(over.push).toBe(0);
    const o = probabilityFor(d, 20, 'over'), u = probabilityFor(d, 20, 'under');
    expect(o.push).toBeGreaterThan(0); expect(o.p + u.p + o.push).toBeCloseTo(1, 3);
    expect(over.model).toBe(`${MODEL.id}@${MODEL.version}`);
  });

  it('ships one weight per input and an evaluation of the same version', () => {
    for (const s of MODEL_STATS) expect(coefficients.stats[s].weights).toHaveLength(features(usableHistory(history(), day(30)), s, next).length);
    expect(evaluation.model).toBe(`${MODEL.id}@${MODEL.version}`);
    expect(evaluation.test.from >= evaluation.cuts[0]).toBe(true);
    // Every published market beats the plain last-10 rule on unseen games.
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
      rows.push({ game: `g${g}`, player: (team === 'BOS' ? 100 : 200) + p, date: day(g), team, opponent, home: team === 'BOS', minutes: 25 + p, pts: poisson(8 + 2 * p), reb: poisson(5), ast: poisson(3), fg3m: poisson(1.5), fga: 12, fg3a: 5, fta: 3, oreb: 1, tov: poisson(2), stl: poisson(1), blk: poisson(1) });
    const set = examples(rows), m = train(set.filter(e => e.date < day(35)));
    const s = summary(score(set.filter(e => e.date >= day(35)), 'pts', m));
    expect(s.n).toBe(160); expect(s.brier).toBeLessThan(0.3); expect(s.coverage80).toBeGreaterThan(0.65);
    const changed = examples(rows.map(r => (r.date === day(44) ? { ...r, pts: 60, fga: 40 } : r)));
    expect(changed.filter(e => e.date <= day(44)).map(e => e.x)).toEqual(set.map(e => e.x));
  });

  it('scores the model against the books without their margin, ignoring alternate lines', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(i));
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
  const board = { statsThrough: day(29), games: [{ id: 5, home: 'BOS', visitor: 'ORL' }], players: [{ id: 1, team: 'BOS', opp: 'ORL', home: true }, { id: 2, team: 'ORL', opp: 'BOS', home: false }] };
  const KEYS = ['player', 'date', 'team', 'opponent', 'home', 'minutes', 'pts', 'reb', 'ast', 'fg3m', 'fga', 'fg3a', 'fta', 'oreb', 'tov', 'stl', 'blk'];
  const csv = history().map(r => KEYS.map(k => (k === 'home' ? +r[k] : r[k])).join(',')).join('\n');
  const memory = () => { const m = new Map(); return { get: async k => m.get(k) ?? null, put: async (k, v) => void m.set(k, JSON.parse(JSON.stringify(v))) }; };
  const database = (error = null) => { const calls = []; return { calls, rpc: async (name, args) => { calls.push([name, args]); return { error, data: error ? null : csv }; } }; };

  it('reads back exactly the rows the model was given', () => expect(parseRows(csv)).toEqual(history()));

  it('matches a direct prediction and lets the browser price a line', async () => {
    const db = database(), out = await loadForecasts(db, board, day(30), { store: memory() });
    expect(db.calls).toEqual([['nba_model_rows', { p_since: '2024-10-01', p_before: day(30) }]]);
    expect([...out.keys()]).toEqual([1]);
    expect(out.get(1).pts.mean).toBeCloseTo(forecast(history()).mean, 10);
    const pub = publicProjections(out.get(1));
    expect(Object.keys(pub.stats)).toEqual([...MODEL_STATS]);
    expect(projectionLine(pub.stats.pts, 19.5).over).toBeCloseTo(probabilityFor(out.get(1).pts, 19.5, 'over').p, 3);
    expect(publicProjections(undefined)).toBeNull();
  });

  it('computes once per board, again with new box scores or after three hours', async () => {
    const db = database(), store = memory(), at = Date.parse('2026-01-31T15:00:00Z');
    const load = (extra, now = at) => loadForecasts(db, { ...board, ...extra }, day(30), { store, now });
    const first = await load(), second = await load({}, at + 3600e3);
    expect(db.calls).toHaveLength(1);
    expect(second.get(1).pts.mean).toBe(first.get(1).pts.mean);
    await load({ statsThrough: day(28) }); await load({ statsThrough: day(28) }, at + 4 * 3600e3);
    expect(db.calls).toHaveLength(3);
  });

  it('fails loudly when the database cannot provide the inputs', async () => {
    await expect(loadForecasts(database({ message: 'x' }), board, day(30), { store: memory() })).rejects.toThrow('forecast_unavailable');
  });
});
