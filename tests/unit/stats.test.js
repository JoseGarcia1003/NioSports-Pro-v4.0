// @vitest-environment node
import { it, expect } from 'vitest';
import { countPmf, lineProbabilities, quantile, wilson } from '../../src/lib/stats/distributions.js';
import { scoreForecasts, fitPlatt, applyPlatt } from '../../src/lib/stats/calibration.js';

it('count distributions are proper and match known values', () => {
  const pois = countPmf(3, 3, 60);
  expect(pois.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 10);
  expect(pois[2]).toBeCloseTo(Math.exp(-3) * 4.5, 12);
  const nb = countPmf(20, 60, 120);
  expect(nb.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 8);
  const mean = nb.reduce((s, x, k) => s + k * x, 0);
  expect(mean).toBeCloseTo(20, 4);
  expect(nb.reduce((s, x, k) => s + (k - mean) ** 2 * x, 0)).toBeCloseTo(60, 2);
  const lp = lineProbabilities(nb, 20);
  expect(lp.over + lp.under + lp.push).toBeCloseTo(1, 8);
  expect(lineProbabilities(nb, 20.5).push).toBe(0);
  expect(quantile(pois, 0.5)).toBe(3);
});

it('Wilson interval behaves at the edges', () => {
  expect(wilson(0, 0)).toBeNull();
  const w = wilson(50, 100);
  expect(w.low).toBeCloseTo(0.4038, 3); expect(w.high).toBeCloseTo(0.5962, 3);
  expect(wilson(10, 10).high).toBe(1);
});

it('scores forecasts and never treats small samples as conclusive', () => {
  const s = scoreForecasts([{ p: 0.8, outcome: 'hit' }, { p: 0.8, outcome: 'miss' }, { p: 0.5, outcome: 'push' }, { p: 0.6, outcome: 'void' }, { p: 0.6, outcome: 'pending' }]);
  expect(s).toMatchObject({ total: 5, hit: 1, miss: 1, push: 1, void: 1, pending: 1, decided: 2, conclusive: false });
  expect(s.brier).toBeCloseTo((0.04 + 0.64) / 2, 10);
  expect(s.logLoss).toBeCloseTo(-(Math.log(0.8) + Math.log(0.2)) / 2, 10);
  expect(scoreForecasts([]).hitRate).toBeNull();
  // Regression: forecasts without a probability still count for the hit rate.
  const legacy = scoreForecasts([{ p: null, outcome: 'hit' }, { outcome: 'miss' }, { p: 0.7, outcome: 'hit' }]);
  expect(legacy).toMatchObject({ decided: 3, hit: 2, scored: 1 });
  expect(legacy.hitRate).toBeCloseTo(2 / 3, 10); expect(legacy.brier).toBeCloseTo(0.09, 10);
});

it('Platt fitting recovers a known distortion', () => {
  const rows = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 4000; i++) { const t = 0.2 + 0.6 * rnd(); const p = 1 / (1 + Math.exp(-2 * Math.log(t / (1 - t)))); rows.push({ p, outcome: rnd() < t ? 'hit' : 'miss' }); }
  const c = fitPlatt(rows);
  expect(c.b).toBeGreaterThan(0.4); expect(c.b).toBeLessThan(0.6);
  expect(applyPlatt(0.5, null)).toBe(0.5);
});
