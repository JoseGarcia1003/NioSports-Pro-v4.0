// Trains, evaluates and stores the MLB runs model.
//   node scripts/sports/train-mlb.mjs <retrosheet>/seasons
// Settings were chosen on 2024; 2025 and 2026 are only used to measure.
import { writeFileSync } from 'node:fs';
import { readSeason, readGameLog } from './retrosheet.mjs';
import { compact } from './mlb-games.mjs';
import { fitPoisson } from './poisson.mjs';
import { MLB_MODEL, MLB_SPEC, createMlbState, applyMlbGame, mlbInputs, predictMlb, overProbability } from '../../src/lib/models/mlb-runs.js';
import { fitPlatt, scoreForecasts, intervalCoverage } from '../../src/lib/stats/calibration.js';
import { quantile } from '../../src/lib/stats/distributions.js';

export function loadGames(dir, from = 2021, to = 2026) {
  const all = [];
  for (let y = from; y <= to; y++) {
    const official = new Map(readGameLog(dir, y).map(r => [r[6] + r[0] + r[1], r]));
    // Final scores come from the official game log, not from the reading of plays.
    for (const g of readSeason(dir, y)) { const r = official.get(g.id); g.runs = [Number(r[9]), Number(r[10])]; all.push(g); }
  }
  return all;
}
const queryOf = g => ({ teams: g.teams, starters: g.sides.map(s => s.starter), park: g.park });
const homeWon = g => g.sides[1].runs > g.sides[0].runs;

/** Walks the games once: fits on `train`, predicts the games of `test` before seeing them. */
function walk(games, seasons, visit) {
  const state = createMlbState();
  for (const g of games) { if (seasons.includes(g.season)) visit(state, g); applyMlbGame(state, g); }
  return state;
}
function fitRuns(games, seasons) {
  const X = [], y = [];
  walk(games, seasons, (st, g) => { for (const s of [0, 1]) { X.push(mlbInputs(st, queryOf(g), s)); y.push(g.sides[s].runs); } });
  return fitPoisson(X, y);
}
function forecast(games, seasons, coefficients) {
  const out = [];
  walk(games, seasons, (st, g) => out.push({ g, p: predictMlb(st, queryOf(g), coefficients) }));
  return out;
}
const asWin = rows => rows.map(({ g, p }) => ({ p: p.homeWin, outcome: homeWon(g) ? 'hit' : 'miss' }));
const round = v => (v == null ? null : Number(v.toFixed(4)));

export function trainMlb(games) {
  const early = { runs: fitRuns(games, [2022, 2023]), win: null };
  const win = fitPlatt(asWin(forecast(games, [2024], early)));
  const frozen = { runs: fitRuns(games, [2022, 2023, 2024]), win };
  const evaluation = { model: MLB_MODEL, trainedOn: '2022–2024', calibratedOn: '2024', tests: [] };
  const past = games.filter(g => g.season < 2025), base = past.filter(homeWon).length / past.length;
  for (const season of [2025, 2026]) {
    const rows = forecast(games, [season], frozen), win = scoreForecasts(asWin(rows)), reference = scoreForecasts(rows.map(({ g }) => ({ p: base, outcome: homeWon(g) ? 'hit' : 'miss' })));
    const total = g => g.sides[0].runs + g.sides[1].runs, overBase = past.filter(g => total(g) > 8.5).length / past.length;
    const over = scoreForecasts(rows.map(({ g, p }) => ({ p: overProbability(p.total, 8.5), outcome: total(g) > 8.5 ? 'hit' : 'miss' })));
    const overRef = scoreForecasts(rows.map(({ g }) => ({ p: overBase, outcome: total(g) > 8.5 ? 'hit' : 'miss' })));
    const favourite = rows.filter(({ g, p }) => (p.homeWin >= 0.5) === homeWon(g)).length;
    evaluation.tests.push({ season, games: rows.length, winner: { brier: round(win.brier), logLoss: round(win.logLoss), referenceBrier: round(reference.brier), referenceLogLoss: round(reference.logLoss), favouriteWon: round(favourite / rows.length),
      reliability: win.reliability.map(b => ({ meanP: round(b.meanP), observed: round(b.observed), n: b.n })) },
      total85: { brier: round(over.brier), referenceBrier: round(overRef.brier), logLoss: round(over.logLoss), referenceLogLoss: round(overRef.logLoss) },
      totalInterval80: round(intervalCoverage(rows.map(({ g, p }) => ({ actual: total(g), interval: [quantile(p.total, 0.1), quantile(p.total, 0.9)] }))).coverage) });
  }
  // Published version: same settings, every season available.
  const runs = fitRuns(games, [2022, 2023, 2024, 2025, 2026]);
  const state = walk(games, [], () => {});
  return { evaluation, coefficients: { runs, win }, state };
}

const slim = (o, digits = 5) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(digits)) : v)));
if (import.meta.url === `file://${process.argv[1]}`) {
  const games = loadGames(process.argv[2]).map(compact);
  const out = trainMlb(games), last = games.at(-1).date;
  const active = new Set(games.filter(g => g.season === games.at(-1).season).flatMap(g => g.sides.map(s => s.starter)));
  out.state.arm = Object.fromEntries(Object.entries(out.state.arm).filter(([id]) => active.has(id)));
  const root = new URL('../../src/lib/', import.meta.url);
  writeFileSync(new URL('server/sports-data/mlb/model.json', root), JSON.stringify(slim({ model: MLB_MODEL, asOf: last, spec: MLB_SPEC, coefficients: out.coefficients, state: out.state })));
  writeFileSync(new URL('models/evaluations/mlb-runs-1.0.0.json', root), `${JSON.stringify(slim(out.evaluation), null, 1)}\n`);
  console.log(JSON.stringify(out.evaluation, null, 1), out.coefficients);
}
