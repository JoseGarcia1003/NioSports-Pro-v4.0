// Runs model for MLB games. Each side's expected runs come from the batting of
// one team against the starter and the bullpen of the other, the park and home
// advantage. The same functions run in training, evaluation and production.
import { countPmf } from '../stats/distributions.js';
import { applyPlatt } from '../stats/calibration.js';

export const MLB_MODEL = 'mlb-runs@1.0.0';

// Linear weights by plate-appearance result (public sabermetric values, rounded).
const WEIGHT = { bb: 0.69, single: 0.88, extra: 1.35, hr: 2.03 };
export const MLB_SPEC = Object.freeze({
  offence: { halfLife: 60, prior: 40 },   // games
  bullpen: { halfLife: 120, prior: 60 },
  starter: { halfLife: 35, prior: 25 },   // starts
  park: { halfLife: 243, prior: 162 },
  carry: 0.7,                             // share of the evidence kept between seasons
  dispersion: 3.6                         // negative binomial size of a team's runs
});

const cell = () => ({ x: 0, w: 0 });
const add = (c, value, halfLife) => { const d = 0.5 ** (1 / halfLife); c.x = c.x * d + value; c.w = c.w * d + 1; };
/** Mean pulled towards the league (0) with `prior` games of weight. */
const mean = (c, prior) => (c ? c.x / (c.w + prior) : 0);

export function createMlbState() { return { season: null, league: { woba: 0.31, kwera: 0, runs: 4.5, n: 0 }, bat: {}, pen: {}, arm: {}, park: {} }; }

export const battingValue = l => (l.pa ? (WEIGHT.bb * l.bb + WEIGHT.single * (l.h - l.xb - l.hr) + WEIGHT.extra * l.xb + WEIGHT.hr * l.hr) / l.pa : 0);
/** Runs per plate appearance a pitcher controls: home runs, walks and strikeouts. */
export const pitchingValue = l => (l.bf ? (13 * l.hr + 3 * l.bb - 2 * l.k) / l.bf : 0);

/** Adds one finished game to the state. `game` is the compact record of build-mlb. */
export function applyMlbGame(state, game, spec = MLB_SPEC) {
  if (state.season !== null && game.season !== state.season) {
    for (const group of ['bat', 'pen', 'arm']) for (const c of Object.values(state[group])) { c.x *= spec.carry; c.w *= spec.carry; }
  }
  state.season = game.season;
  const L = state.league, rate = L.n < 2000 ? 1 / (L.n + 50) : 1 / 2050;
  for (const s of [0, 1]) {
    const own = game.sides[s], team = game.teams[s], arms = own.arms;
    add((state.bat[team] ??= cell()), battingValue(own.bat) - L.woba, spec.offence.halfLife);
    add((state.arm[own.starter] ??= cell()), Math.max(-1.5, Math.min(2.5, pitchingValue(arms.starter) - L.kwera)) * Math.min(1, arms.starter.bf / 22), spec.starter.halfLife);
    if (arms.pen.bf) add((state.pen[team] ??= cell()), Math.max(-1.5, Math.min(2.5, pitchingValue(arms.pen) - L.kwera)), spec.bullpen.halfLife);
    L.woba += rate * (battingValue(own.bat) - L.woba);
    const all = { bf: arms.starter.bf + arms.pen.bf, hr: arms.starter.hr + arms.pen.hr, bb: arms.starter.bb + arms.pen.bb, k: arms.starter.k + arms.pen.k };
    L.kwera += rate * (pitchingValue(all) - L.kwera);
    L.runs += rate * (own.runs - L.runs);
  }
  L.n++;
  add((state.park[game.park] ??= cell()), Math.log((game.sides[0].runs + game.sides[1].runs + 1) / (2 * L.runs + 1)), spec.park.halfLife);
}

/** Inputs of one side's runs: [1, home, batting, rival starter, rival bullpen, park, league level]. */
export function mlbInputs(state, { teams, starters, park }, side, spec = MLB_SPEC) {
  const o = 1 - side;
  return [1, side, mean(state.bat[teams[side]], spec.offence.prior) * 10, mean(state.arm[starters?.[o]], spec.starter.prior),
    mean(state.pen[teams[o]], spec.bullpen.prior), mean(state.park[park], spec.park.prior), Math.log(state.league.runs / 4.5)];
}

const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
/**
 * @param {{ teams: [string, string], starters?: [string, string], park: string }} game visitor first
 * @param {{ runs: number[], win: { a: number, b: number }|null }} coefficients
 */
export function predictMlb(state, game, coefficients, spec = MLB_SPEC) {
  const mu = [0, 1].map(s => Math.exp(dot(mlbInputs(state, game, s, spec), coefficients.runs)));
  const [v, h] = mu.map(m => countPmf(m, m + m * m / spec.dispersion, 30));
  let home = 0, away = 0; const total = Array(61).fill(0);
  for (let i = 0; i <= 30; i++) for (let j = 0; j <= 30; j++) {
    const p = v[i] * h[j]; total[i + j] += p;
    if (j > i) home += p; else if (i > j) away += p;
  }
  const raw = home / (home + away); // a tie after nine goes to extra innings, shared in proportion
  return { model: MLB_MODEL, expected: { visitor: mu[0], home: mu[1], total: mu[0] + mu[1] }, homeWin: applyPlatt(raw, coefficients.win), total };
}

export const overProbability = (total, line) => total.reduce((s, p, k) => s + (k > line ? p : 0), 0);

/** Logarithm of what each input adds to one side's runs: [batting, rival starter, rival bullpen, park]. */
export const mlbWeights = (state, game, side, coefficients, spec = MLB_SPEC) => { const x = mlbInputs(state, game, side, spec); return [2, 3, 4, 5].map(i => coefficients.runs[i] * x[i]); };
