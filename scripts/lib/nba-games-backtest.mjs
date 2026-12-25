// Training and walk-forward evaluation of the NBA games model. Each day is rated
// only with earlier games, through the functions the site uses.
import { fitRatings, ratingPoints, describeGame, scoreLine, periodPoints, PERIOD_KEYS } from '../../src/lib/models/nba-games-model.js';
import { teamReferenceLine } from '../../src/lib/nba/team-props.js';
import { dayBootstrap } from './nba-props-backtest.mjs';

const avg = v => v.reduce((s, x) => s + x, 0) / v.length;
const VALUES = { total: (h, v) => h + v, margin: (h, v) => h - v, home: h => h, visitor: (h, v) => v };

/** One example per regular-season game whose teams already had enough games. */
export function gameExamples(games) {
  const days = [...new Set(games.map(g => g.date))].sort();
  return days.flatMap(day => {
    const today = games.filter(g => g.date === day && g.counts);
    if (!today.length) return [];
    const ratings = fitRatings(games, day, today[0].season);
    const past = games.filter(g => g.date < day).reverse();
    return today.flatMap(g => { const points = ratings && ratingPoints(ratings, g); return points ? [{ date: day, game: g, points, past }] : []; });
  });
}

function line(x, y) {
  const mx = avg(x), my = avg(y);
  const b = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / x.reduce((s, v) => s + (v - mx) ** 2, 0);
  const a = my - b * mx;
  return { a, b, sd: Math.sqrt(x.reduce((s, v, i) => s + (y[i] - a - b * v) ** 2, 0) / (x.length - 2)) };
}

/** Regression through the origin. */
function slope(x, y) {
  const b = x.reduce((s, v, i) => s + v * y[i], 0) / x.reduce((s, v) => s + v * v, 0);
  return { b, sd: Math.sqrt(x.reduce((s, v, i) => s + (y[i] - b * v) ** 2, 0) / (x.length - 1)) };
}

/** Period coefficients from out-of-sample rating points. */
export function trainGames(set) {
  return Object.fromEntries(PERIOD_KEYS.map(k => {
    const h = set.map(e => periodPoints(e.game, 'home', k)), v = set.map(e => periodPoints(e.game, 'visitor', k));
    const total = slope(set.map(e => e.points.home + e.points.visitor - e.points.average.regulation), h.map((x, i) => x + v[i] - set[i].points.average[k]));
    const margin = line(set.map(e => e.points.home - e.points.visitor), h.map((x, i) => x - v[i]));
    const errors = set.flatMap((e, i) => {
      const t = e.points.average[k] + total.b * (e.points.home + e.points.visitor - e.points.average.regulation), m = margin.a + margin.b * (e.points.home - e.points.visitor);
      return [h[i] - (t + m) / 2, v[i] - (t - m) / 2];
    });
    return [k, { total, margin, team: { sd: Math.sqrt(avg(errors.map(x => x * x))) } }];
  }));
}

/** Scores of one market and period: the model against a naive average and a last-10 share. */
export function scoreMarket(set, period, market, coefficients) {
  return set.flatMap(e => {
    const value = g => VALUES[market](periodPoints(g, 'home', period), periodPoints(g, 'visitor', period));
    const d = describeGame(e.points, coefficients)[period][market], y = value(e.game);
    const { home, visitor } = e.game, season = e.past.filter(g => g.season === e.game.season);
    const of = (team, side) => season.filter(g => g.home === team || g.visitor === team).slice(0, 10).map(g => {
      const own = g.home === team ? 'home' : 'visitor', f = periodPoints(g, own, period), a = periodPoints(g, own === 'home' ? 'visitor' : 'home', period);
      return side === 'total' ? f + a : f;
    });
    const row = { date: e.date, y, error: Math.abs(y - d.mean), inside: Math.abs(y - d.mean) <= 1.2816 * d.sd + 0.5 };
    // Without the model: how the average game of the league has gone so far.
    row.naiveError = Math.abs(y - avg(season.map(value)));
    if (market === 'margin') return [row];
    const recent = market === 'total' ? [...of(home, 'total'), ...of(visitor, 'total')] : of(market === 'home' ? home : visitor, 'own');
    const ref = teamReferenceLine(recent.length > 10 ? recent.sort((a, b) => a - b).slice(Math.floor(recent.length / 2) - 5, Math.floor(recent.length / 2) + 5) : recent);
    const over = y > ref ? 1 : 0, p = scoreLine(d, ref).over, l10 = Math.min(0.97, Math.max(0.03, recent.filter(x => x > ref).length / recent.length));
    return [{ ...row, line: ref, over, p, brier: (p - over) ** 2, l10Brier: (l10 - over) ** 2, recentError: Math.abs(y - avg(recent)) }];
  });
}

export function summariseMarket(rows) {
  const out = { n: rows.length, mae: avg(rows.map(r => r.error)), leagueAverageMae: avg(rows.map(r => r.naiveError)), gainOverLeagueAverage: dayBootstrap(rows, r => r.naiveError - r.error), coverage80: avg(rows.map(r => +r.inside)) };
  if (rows[0].p == null) return out;
  const rate = avg(rows.map(r => r.over)), brier = avg(rows.map(r => r.brier));
  return { ...out, lastTenMae: avg(rows.map(r => r.recentError)), brier, skillVsBaseRate: 1 - brier / (rate * (1 - rate)), lastTenBrier: avg(rows.map(r => r.l10Brier)), overRate: rate, meanP: avg(rows.map(r => r.p)), accuracy: avg(rows.map(r => +((r.p > 0.5) === !!r.over))) };
}

/** Winner of the game against the plain home rate and "the better record wins". */
export function winnerSummary(set, coefficients) {
  const rows = set.map(e => {
    const p = describeGame(e.points, coefficients).game.win.home, y = e.game.homePts > e.game.visitorPts ? 1 : 0;
    const record = team => { const l = e.past.filter(g => g.season === e.game.season && (g.home === team || g.visitor === team)); return avg(l.map(g => +((g.homePts > g.visitorPts) === (g.home === team)))); };
    const h = record(e.game.home), v = record(e.game.visitor);
    return { date: e.date, p, y, brier: (p - y) ** 2, base: (0.55 - y) ** 2, hit: +((p > 0.5) === !!y), recordHit: h === v ? 0.5 : +((h > v) === !!y) };
  });
  const reliability = [];
  for (let b = 0; b < 5; b++) { const bin = rows.filter(r => r.p >= b / 5 && r.p < (b + 1) / 5); if (bin.length) reliability.push({ bin: `${b / 5}-${(b + 1) / 5}`, n: bin.length, meanP: avg(bin.map(r => r.p)), observed: avg(bin.map(r => r.y)) }); }
  return { n: rows.length, accuracy: avg(rows.map(r => r.hit)), betterRecordAccuracy: avg(rows.map(r => r.recordHit)), brier: avg(rows.map(r => r.brier)), homeRateBrier: avg(rows.map(r => r.base)), gainOverHomeRate: dayBootstrap(rows, r => r.base - r.brier), homeWins: avg(rows.map(r => r.y)), meanP: avg(rows.map(r => r.p)), reliability };
}
