// Goals model for league football. Every club has an attack and a defence rating
// that move after each match by the difference between the goals scored and the
// goals expected. Two Poisson counts, with the usual correction for low scores,
// give 1X2, totals and both-teams-to-score. Pure; shared by training and server.
import { countPmf } from '../stats/distributions.js';

export const FOOTBALL_MODEL = 'football-goals@1.0.0';
export const FOOTBALL_SPEC = Object.freeze({ rate: 0.017, levelRate: 0.001, carry: 0.96, newcomer: [-0.18, 0.16], rho: -0.05, max: 12 });

export function createFootballState() { return { season: null, level: Math.log(1.35), home: 0.25, clubs: {}, matches: 0 }; }

/** Opens a season: known clubs move towards the average, newcomers start below it. */
function openSeason(state, season, clubs, spec) {
  if (state.season !== null) for (const c of Object.values(state.clubs)) { c.a *= spec.carry; c.d *= spec.carry; c.n = 0; }
  const first = state.season === null;
  for (const id of clubs) {
    const known = state.clubs[id];
    if (!known || known.last < season - 1) state.clubs[id] = { a: first ? 0 : spec.newcomer[0], d: first ? 0 : spec.newcomer[1], n: 0, last: season };
  }
  state.season = season;
}

/** @param {{ season: number, clubs: string[] }} info clubs of the season, known from its calendar */
export function ensureSeason(state, { season, clubs }, spec = FOOTBALL_SPEC) { if (state.season !== season) openSeason(state, season, clubs, spec); }

export function expectedGoals(state, h, a) {
  const H = state.clubs[h], A = state.clubs[a];
  if (!H || !A) return null;
  return [Math.exp(state.level + state.home / 2 + H.a + A.d), Math.exp(state.level - state.home / 2 + A.a + H.d)];
}

/** d > 0 means a club concedes more than the average. */
export function applyFootballMatch(state, { h, a, hg, ag, season }, spec = FOOTBALL_SPEC) {
  const [eh, ea] = expectedGoals(state, h, a), H = state.clubs[h], A = state.clubs[a];
  // A 7-0 says little more than a 4-0.
  const dh = Math.min(hg, 5) - eh, da = Math.min(ag, 5) - ea;
  H.a += spec.rate * dh; A.d += spec.rate * dh; A.a += spec.rate * da; H.d += spec.rate * da;
  state.level += spec.levelRate * (dh + da) / 2; state.home += spec.levelRate * (dh - da);
  for (const c of [H, A]) { c.n++; c.last = season; }
  state.matches++;
}

export function predictFootball(state, h, a, spec = FOOTBALL_SPEC) {
  const mu = expectedGoals(state, h, a);
  if (!mu) return null;
  const [ph, pa] = mu.map(m => countPmf(m, m, spec.max)), grid = [];
  let sum = 0;
  for (let i = 0; i <= spec.max; i++) for (let j = 0; j <= spec.max; j++) {
    const low = i === 0 && j === 0 ? 1 - mu[0] * mu[1] * spec.rho : i === 0 && j === 1 ? 1 + mu[0] * spec.rho : i === 1 && j === 0 ? 1 + mu[1] * spec.rho : i === 1 && j === 1 ? 1 - spec.rho : 1;
    const p = ph[i] * pa[j] * low; grid.push([i, j, p]); sum += p;
  }
  const chance = test => grid.reduce((s, [i, j, p]) => s + (test(i, j) ? p : 0), 0) / sum;
  const best = grid.reduce((x, y) => (y[2] > x[2] ? y : x));
  return { model: FOOTBALL_MODEL, expected: { home: mu[0], away: mu[1] }, result: { home: chance((i, j) => i > j), draw: chance((i, j) => i === j), away: chance((i, j) => i < j) }, over25: chance((i, j) => i + j > 2.5), bothScore: chance((i, j) => i > 0 && j > 0), likelyScore: { home: best[0], away: best[1], p: best[2] / sum } };
}
