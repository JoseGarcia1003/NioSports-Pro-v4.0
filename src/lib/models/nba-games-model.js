// Points model for NBA games: winner, margin, total and each team's points, for
// the whole game, the first half and every quarter. Pure functions, no I/O.
//
// Every team has an attack and a defence rating, estimated together with the home
// advantage and the cost of playing on consecutive days by ridge regression on
// regulation points. Recent games weigh more. A second, fixed step (coefficients
// file) turns those ratings into expected points and typical error per period.
import trained from './nba-games-coefficients.json' with { type: 'json' };

export const MODEL = Object.freeze({ id: 'nba-games', version: trained.version, trainedAt: trained.trainedAt, trainedThrough: trained.trainedThrough, changelog: Object.freeze([
  '1.0.0 (2026-12-25): primera versión. Ganador, margen, total y puntos por equipo, para el partido, la primera mitad y cada cuarto.'
]) });
export const PERIOD_KEYS = Object.freeze(['game', 'h1', 'q1', 'q2', 'q3', 'q4']);
/** Chosen on 4,935 games of 2021-22 to 2024-25; never tuned on the evaluation seasons. */
export const SETTINGS = Object.freeze({ halfLifeDays: 70, ridge: 4 });
/** Stored games each team needs in the current season before it is forecast. */
export const MIN_TEAM_GAMES = 3;

const DAY = 86400e3;
const dayNumber = date => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY);
const sum = v => v.reduce((s, x) => s + x, 0);
const previousDay = date => new Date(Date.parse(`${date}T00:00:00Z`) - DAY).toISOString().slice(0, 10);

/** A row of public.nba_results in the shape this model reads. */
export const toGameRow = r => ({ date: r.game_date, season: r.season, home: r.home, visitor: r.visitor, homePts: r.home_pts, visitorPts: r.visitor_pts, homePeriods: r.home_periods, visitorPeriods: r.visitor_periods });

/** Points of one side in a period; the full game includes overtime. */
export function periodPoints(game, side, period) {
  if (period === 'game') return game[`${side}Pts`];
  const q = game[`${side}Periods`];
  if (!Array.isArray(q) || q.length < 4) return null;
  return period === 'h1' ? q[0] + q[1] : q[Number(period[1]) - 1];
}
const regulation = (game, side) => sum(game[`${side}Periods`].slice(0, 4));

/** Gaussian elimination for a symmetric positive-definite system. */
function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) {
    const f = A[k][i] / A[i][i];
    if (!f) continue;
    for (let j = i; j < n; j++) A[k][j] -= f * A[i][j];
    b[k] -= f * b[i];
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; }
  return x;
}

/**
 * Team ratings known on the morning of `day`.
 * @param {{ date: string, season: string, home: string, visitor: string, homePts: number, visitorPts: number, homePeriods: number[], visitorPeriods: number[] }[]} games
 * @param {string} season season of the games to forecast
 */
export function fitRatings(games, day, season) {
  const today = dayNumber(day);
  const past = games.filter(g => g.date < day && g.homePeriods?.length >= 4 && g.visitorPeriods?.length >= 4);
  if (!past.length) return null;
  const teams = [...new Set(past.flatMap(g => [g.home, g.visitor]))].sort();
  const at = new Map(teams.map((t, i) => [t, i])), n = teams.length;
  // Columns: attack per team, defence per team, league level, home, own and rival back-to-back.
  const LEVEL = 2 * n, HOME = LEVEL + 1, TIRED = LEVEL + 2, RIVAL_TIRED = LEVEL + 3, size = LEVEL + 4;
  const prior = Array(size).fill(0), penalty = Array(size).fill(SETTINGS.ridge);
  prior[LEVEL] = 114; penalty[LEVEL] = 0.01; prior[HOME] = 1.2; penalty[HOME] = 1;
  prior[TIRED] = -1; penalty[TIRED] = 30; prior[RIVAL_TIRED] = 0.8; penalty[RIVAL_TIRED] = 30;
  const A = Array.from({ length: size }, (_, i) => { const r = Array(size).fill(0); r[i] = penalty[i]; return r; });
  const b = prior.map((p, i) => p * penalty[i]);
  const played = playedDays(past), seasonYear = Number(season.slice(0, 4)), current = {};
  const level = Object.fromEntries(['regulation', ...PERIOD_KEYS].map(k => [k, 0]));
  let weight = 0;
  for (const g of past) {
    const w = 0.5 ** ((today - dayNumber(g.date)) / SETTINGS.halfLifeDays);
    if (Number(g.season.slice(0, 4)) === seasonYear) for (const t of [g.home, g.visitor]) current[t] = (current[t] || 0) + 1;
    weight += w;
    level.regulation += w * (regulation(g, 'home') + regulation(g, 'visitor'));
    for (const k of PERIOD_KEYS) level[k] += w * (periodPoints(g, 'home', k) + periodPoints(g, 'visitor', k));
    const tired = { home: played.has(`${g.home}|${previousDay(g.date)}`), visitor: played.has(`${g.visitor}|${previousDay(g.date)}`) };
    for (const [own, rival, sign] of [['home', 'visitor', 1], ['visitor', 'home', -1]]) {
      const row = [[at.get(g[own]), 1], [n + at.get(g[rival]), 1], [LEVEL, 1], [HOME, sign]];
      if (tired[own]) row.push([TIRED, 1]);
      if (tired[rival]) row.push([RIVAL_TIRED, 1]);
      const y = regulation(g, own);
      for (const [i, x] of row) { b[i] += w * x * y; for (const [j, z] of row) A[i][j] += w * x * z; }
    }
  }
  const x = solve(A, b);
  return {
    day, level: x[LEVEL], average: Object.fromEntries(Object.entries(level).map(([k, v]) => [k, v / weight])), home: x[HOME], tired: x[TIRED], rivalTired: x[RIVAL_TIRED], played,
    teams: Object.fromEntries(teams.map((t, i) => [t, { attack: x[i], defence: x[n + i], games: current[t] || 0 }]))
  };
}

const playedDays = games => new Set(games.flatMap(g => [`${g.home}|${g.date}`, `${g.visitor}|${g.date}`]));

/** Regulation points expected by the ratings alone, or null without enough games. */
export function ratingPoints(ratings, { home, visitor }) {
  const h = ratings?.teams[home], v = ratings?.teams[visitor];
  if (!h || !v || h.games < MIN_TEAM_GAMES || v.games < MIN_TEAM_GAMES) return null;
  const eve = previousDay(ratings.day);
  const th = ratings.played.has(`${home}|${eve}`) ? 1 : 0, tv = ratings.played.has(`${visitor}|${eve}`) ? 1 : 0;
  return {
    home: ratings.level + ratings.home + h.attack + v.defence + th * ratings.tired + tv * ratings.rivalTired,
    visitor: ratings.level - ratings.home + v.attack + h.defence + tv * ratings.tired + th * ratings.rivalTired,
    homeTired: !!th, visitorTired: !!tv, average: ratings.average,
    // The same sum, term by term: what explainMarket() turns into points of a market.
    parts: { level: ratings.level, court: ratings.home, homeAttack: h.attack, homeDefence: h.defence, visitorAttack: v.attack, visitorDefence: v.defence,
      homeRest: th * ratings.tired + tv * ratings.rivalTired, visitorRest: tv * ratings.tired + th * ratings.rivalTired }
  };
}

/** Standard normal cumulative distribution (Abramowitz-Stegun 7.1.26, error below 1e-6). */
export function normalCdf(z) {
  const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x);
  const tail = 0.5 * ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z > 0 ? 1 - tail : tail;
}

/** P(over), P(push) and P(under) of a whole-point score against a line. */
export function scoreLine({ mean, sd }, line) {
  const whole = Number.isInteger(line);
  const over = 1 - normalCdf((Math.floor(line) + 0.5 - mean) / sd);
  const push = whole ? normalCdf((line + 0.5 - mean) / sd) - normalCdf((line - 0.5 - mean) / sd) : 0;
  return { over, push, under: Math.max(0, 1 - over - push) };
}

/** Home handicap: `line` as sportsbooks write it (-4.5 = home gives 4.5). */
export function handicap(margin, line) {
  const p = scoreLine(margin, -line);
  return { home: p.over, push: p.push, visitor: p.under };
}

/** Chances of leading at the end of a period; the full game has no draw. */
export function winner(margin, period) {
  const { over, push, under } = scoreLine(margin, 0);
  if (period !== 'game') return { home: over, draw: push, visitor: under };
  const home = 1 - normalCdf(-margin.mean / margin.sd);
  return { home, draw: 0, visitor: 1 - home };
}

/**
 * Expected points and typical error of every market and period from rating points.
 * Totals start from what the league is scoring now in that period, so a season
 * with slower first quarters does not inherit last season's level.
 */
export function describeGame(points, coefficients = trained.periods) {
  const total = points.home + points.visitor, margin = points.home - points.visitor;
  return Object.fromEntries(PERIOD_KEYS.map(k => {
    const c = coefficients[k];
    const t = points.average[k] + c.total.b * (total - points.average.regulation), m = c.margin.a + c.margin.b * margin;
    const market = {
      total: { mean: t, sd: c.total.sd }, margin: { mean: m, sd: c.margin.sd },
      home: { mean: (t + m) / 2, sd: c.team.sd }, visitor: { mean: (t - m) / 2, sd: c.team.sd }
    };
    return [k, { ...market, win: winner(market.margin, k) }];
  }));
}

/** Full forecast of one game, or null when a team has too few stored games. */
export function forecastGame(ratings, game) {
  const points = ratingPoints(ratings, game);
  return points && { homeTired: points.homeTired, visitorTired: points.visitorTired, average: points.average, parts: points.parts, periods: describeGame(points) };
}

/**
 * Why the model expects those points: its forecast of a market as a starting
 * point plus what each fact adds or takes away. The sum is exactly the forecast.
 * @param {{ average: Record<string, number>, parts: Record<string, number> }} forecast
 * @param {'total'|'home'|'visitor'} market
 * @returns {{ base: number, effects: { id: string, value: number }[] }}
 */
export function explainMarket({ average, parts: p }, period, market, coefficients = trained.periods) {
  const c = coefficients[period];
  // Points that a term adding `h` to the home rating and `v` to the visitor's moves in this market.
  const moves = (h, v) => {
    const total = c.total.b * (h + v), margin = c.margin.b * (h - v);
    return market === 'total' ? total : market === 'home' ? (total + margin) / 2 : (total - margin) / 2;
  };
  const start = average[period] - c.total.b * average.regulation, tilt = market === 'total' ? 0 : market === 'home' ? c.margin.a : -c.margin.a;
  return {
    base: (market === 'total' ? start : (start + tilt) / 2) + moves(p.level, p.level),
    effects: [['homeAttack', p.homeAttack, 0], ['visitorDefence', p.visitorDefence, 0], ['visitorAttack', 0, p.visitorAttack], ['homeDefence', 0, p.homeDefence], ['court', p.court, -p.court], ['rest', p.homeRest, p.visitorRest]]
      .map(([id, h, v]) => ({ id, value: moves(h, v) }))
  };
}
