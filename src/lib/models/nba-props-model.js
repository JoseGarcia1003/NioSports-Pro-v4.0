// NBA player props model (points, rebounds, assists, threes): a predictive count
// distribution for one player's next game, from games strictly before that day.
//
//   1. Exponentially weighted averages (half-lives of 3, 8, 20 and 60 games) of
//      the statistic, the minutes and, for points and threes, the shot volume.
//   2. Context: what the opponent allows and the pace of both teams, relative to
//      the league and shrunk towards it; home or away.
//   3. A ridge Poisson regression turns those inputs into an expected value.
//   4. A negative binomial with variance mean·(1 + a + b·mean) gives P(over),
//      P(under), P(push) and the 80 % interval for any line.
//   5. A Platt recalibration, fitted on forecasts of games the regression had not
//      seen, corrects the overconfidence of the extreme probabilities.
//
// The same functions build the training rows (scripts/lib/nba-props-backtest.mjs)
// and the live forecast, so what is evaluated is what is published. Coefficients
// live in nba-props-coefficients.json; changing them requires a new version and
// a new evaluation file.
import { countPmf, quantile } from '../stats/distributions.js';
import { calibratedLine } from '../stats/calibration.js';
import coefficients from './nba-props-coefficients.json' with { type: 'json' };

export const MODEL = Object.freeze({
  id: 'nba-props',
  version: coefficients.version,
  trainedAt: coefficients.trainedAt,
  trainedThrough: coefficients.trainedThrough,
  changelog: Object.freeze([
    '1.1.0 (2026-12-24): mismo método, reentrenado con los partidos hasta el 23/12/2026 para corregir un exceso de «más de». Primera comparación con las casas: sus líneas fueron más precisas.',
    '1.0.0 (2026-12-24): sustituye a nba-points@1.0.0. Añade minutos, volumen de tiro, ritmo y defensa del rival; cubre puntos, rebotes, asistencias y triples.'
  ])
});

export const MODEL_STATS = Object.freeze(['pts', 'reb', 'ast', 'fg3m']);
export const HALF_LIVES = Object.freeze([3, 8, 20, 60]);
export const HISTORY_LIMIT = 82;
export const TEAM_LIMIT = 60;
export const MIN_GAMES = 10;
export const MIN_MINUTES_L5 = 12;
const TEAM_HALF_LIFE = 25;
const TEAM_PRIOR_GAMES = 10;
const VOLUME = { pts: ['fga', 'fta', 'fg3a'], reb: [], ast: [], fg3m: ['fg3a'] };
const VOLUME_HALF_LIVES = [8, 20];
const MAX_COUNT = 100;

const byNewest = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
const log = v => Math.log(v + 0.3);

function weightedMean(rows, key, halfLife) {
  let sw = 0, sum = 0;
  rows.forEach((r, i) => { const w = 0.5 ** (i / halfLife); sw += w; sum += w * r[key]; });
  return sum / sw;
}

/**
 * Pace and what each team allows before `day`, as log ratios to the league.
 * @param {{team:string, opp:string, date:string, pts:number, reb:number, ast:number, fg3m:number, poss:number}[]} teamGames
 */
export function teamContext(teamGames, day) {
  const own = new Map(), allowed = new Map();
  const push = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  for (const g of teamGames) if (g.date < day) { push(own, g.team, g); push(allowed, g.opp, g); }
  const window = [];
  for (const map of [own, allowed]) for (const [k, list] of map) map.set(k, list.sort(byNewest).slice(0, TEAM_LIMIT));
  for (const list of own.values()) window.push(...list);
  const league = key => window.reduce((s, g) => s + g[key], 0) / window.length;
  const ratio = (rows, key, mean) => {
    if (!rows?.length) return 0;
    let sw = 0, sum = 0;
    rows.forEach((r, i) => { const w = 0.5 ** (i / TEAM_HALF_LIFE); sw += w; sum += w * r[key]; });
    return Math.log((sum + TEAM_PRIOR_GAMES * mean) / (sw + TEAM_PRIOR_GAMES) / mean);
  };
  const out = {};
  if (!window.length) return out;
  const means = Object.fromEntries([...MODEL_STATS, 'poss'].map(k => [k, league(k)]));
  for (const team of new Set([...own.keys(), ...allowed.keys()])) {
    out[team] = { pace: ratio(own.get(team), 'poss', means.poss), allowedPace: ratio(allowed.get(team), 'poss', means.poss),
      allowed: Object.fromEntries(MODEL_STATS.map(s => [s, ratio(allowed.get(team), s, means[s])])) };
  }
  return out;
}

/** Games the forecast may use: strictly before `day`, actually played, newest first. */
export function usableHistory(history, day) {
  return history.filter(g => g.date < day && Number(g.minutes) > 0 && Number.isFinite(g.pts)).sort(byNewest).slice(0, HISTORY_LIMIT);
}

/** Enough recent, regular minutes to be the kind of player the model was evaluated on. */
export function eligible(prior) {
  return prior.length >= MIN_GAMES && prior.slice(0, 5).reduce((s, g) => s + Number(g.minutes), 0) / 5 >= MIN_MINUTES_L5;
}

/** Model inputs, in the fixed order the coefficients expect. `prior` comes from usableHistory. */
export function features(prior, stat, { team, opponent, home, context }) {
  const x = [];
  for (const h of HALF_LIVES) x.push(log(weightedMean(prior, stat, h)), log(weightedMean(prior, 'minutes', h)));
  for (const key of VOLUME[stat]) for (const h of VOLUME_HALF_LIVES) x.push(log(weightedMean(prior, key, h)));
  const rival = context?.[opponent], mine = context?.[team];
  x.push(rival?.allowed[stat] ?? 0, rival?.allowedPace ?? 0, mine?.pace ?? 0, home ? 1 : 0);
  return x;
}

export const expectedValue = (x, c) => Math.exp(x.reduce((s, v, i) => s + v * c.weights[i], c.intercept));

export function distributionFor(mean, dispersion) {
  const variance = mean * (1 + dispersion.a + dispersion.b * mean);
  const pmf = countPmf(mean, variance, MAX_COUNT);
  return { mean, variance, sd: Math.sqrt(variance), pmf, interval80: [quantile(pmf, 0.1), quantile(pmf, 0.9)] };
}

/**
 * @param {object[]} history rows { date, minutes, pts, reb, ast, fg3m, fga, fg3a, fta }, any order; later games are ignored.
 * @param {{ stat: string, day: string, team: string, opponent: string, home: boolean, context: object }} game
 * @returns the distribution, or null when the player has too little recent playing time.
 */
export function predictProp(history, game, model = coefficients.stats) {
  const prior = usableHistory(history, game.day);
  if (!model[game.stat] || !eligible(prior)) return null;
  const c = model[game.stat];
  return { ...distributionFor(expectedValue(features(prior, game.stat, game), c), c.dispersion), calibration: c.calibration ?? null, games: prior.length, lastGame: prior[0].date };
}

/** Probability summary for one line and side, rounded for display and sealing. */
export function probabilityFor(dist, line, side) {
  if (!dist) return null;
  const p = calibratedLine(dist.pmf, line, dist.calibration);
  const r = v => Math.round(v * 10000) / 10000;
  return { p: r(side === 'under' ? p.under : p.over), push: r(p.push), mean: Math.round(dist.mean * 10) / 10, sd: Math.round(dist.sd * 10) / 10,
    interval80: dist.interval80, games: dist.games, model: `${MODEL.id}@${MODEL.version}` };
}
