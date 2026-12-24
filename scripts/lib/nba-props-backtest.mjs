// Training and walk-forward evaluation of the NBA props model. Every row is built
// with the functions the site uses, and only from games before the day it predicts.
import { MODEL_STATS, teamContext, usableHistory, eligible, features, expectedValue, distributionFor } from '../../src/lib/models/nba-props-model.js';
import { analyseProp } from '../../src/lib/nba/analysis.js';
import { toGame } from '../../src/lib/nba/props.js';
import { MIN_PROBABILITY, MAX_SIGNALS } from '../../src/lib/nba/signal-policy.js';
import { calibratedLine, fitPlatt } from '../../src/lib/stats/calibration.js';
import { pointsDistribution, probabilityFor as pointsV1 } from '../../src/lib/models/nba-points.js';

export const RIDGE = 1e-3;

/** Team totals per game from player rows (possessions: FGA + 0.44·FTA − OREB + TOV). */
export function teamGames(rows) {
  const map = new Map();
  for (const r of rows) {
    const k = `${r.game}|${r.team}`;
    const t = map.get(k) || { team: r.team, opp: r.opponent, date: r.date, pts: 0, reb: 0, ast: 0, fg3m: 0, poss: 0 };
    for (const s of MODEL_STATS) t[s] += r[s];
    t.poss += r.fga + 0.44 * r.fta - r.oreb + r.tov;
    map.set(k, t);
  }
  return [...map.values()];
}

/** The app's reference line: median of the previous 10 games, nudged to ,5. */
export function referenceLine(prior, stat) {
  const v = prior.slice(0, 10).map(g => g[stat]).sort((a, b) => a - b);
  if (v.length < 10) return null;
  return Math.floor((v[4] + v[5]) / 2) + 0.5;
}

/** One example per eligible player-game and statistic, oldest first. */
export function examples(rows) {
  const teams = teamGames(rows);
  const contexts = new Map();
  const players = new Map();
  for (const r of rows) { const l = players.get(r.player); if (l) l.push(r); else players.set(r.player, [r]); }
  const out = [];
  for (const list of players.values()) for (const g of list) {
    if (!(g.minutes > 0)) continue;
    const prior = usableHistory(list, g.date);
    if (!eligible(prior)) continue;
    if (!contexts.has(g.date)) contexts.set(g.date, teamContext(teams, g.date));
    const game = { team: g.team, opponent: g.opponent, home: g.home, context: contexts.get(g.date) };
    const ex = { date: g.date, player: g.player, prior, row: g, x: {}, line: {} };
    for (const s of MODEL_STATS) { ex.x[s] = features(prior, s, game); ex.line[s] = referenceLine(prior, s); }
    out.push(ex);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.player - b.player);
}

function solve(A, b) {
  const n = b.length, m = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(m[k][i]) > Math.abs(m[p][i])) p = k;
    [m[i], m[p]] = [m[p], m[i]];
    for (let k = i + 1; k < n; k++) { const f = m[k][i] / m[i][i]; for (let j = i; j <= n; j++) m[k][j] -= f * m[i][j]; }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) x[i] = (m[i][n] - m[i].slice(i + 1, n).reduce((s, v, j) => s + v * x[i + 1 + j], 0)) / m[i][i];
  return x;
}

/** Ridge Poisson regression (log link) on standardized inputs, by Newton's method. */
export function fitPoisson(X, y, ridge = RIDGE) {
  const n = X.length, p = X[0].length;
  const mean = Array(p).fill(0), sd = Array(p).fill(0);
  for (const r of X) r.forEach((v, j) => { mean[j] += v / n; });
  for (const r of X) r.forEach((v, j) => { sd[j] += (v - mean[j]) ** 2 / n; });
  for (let j = 0; j < p; j++) sd[j] = Math.sqrt(sd[j]) || 1;
  const Z = X.map(r => [1, ...r.map((v, j) => (v - mean[j]) / sd[j])]);
  let w = Array(p + 1).fill(0); w[0] = Math.log(y.reduce((s, v) => s + v, 0) / n);
  for (let it = 0; it < 30; it++) {
    const g = Array(p + 1).fill(0), H = Array.from({ length: p + 1 }, () => Array(p + 1).fill(0));
    for (let i = 0; i < n; i++) {
      const z = Z[i], mu = Math.exp(z.reduce((s, v, j) => s + v * w[j], 0));
      for (let a = 0; a <= p; a++) { g[a] += (mu - y[i]) * z[a] / n; for (let b = 0; b <= a; b++) H[a][b] += mu * z[a] * z[b] / n; }
    }
    for (let a = 0; a <= p; a++) { for (let b = 0; b < a; b++) H[b][a] = H[a][b]; if (a) { g[a] += ridge * w[a]; H[a][a] += ridge; } }
    const step = solve(H, g);
    w = w.map((v, j) => v - step[j]);
    if (Math.max(...step.map(Math.abs)) < 1e-9) break;
  }
  const weights = w.slice(1).map((v, j) => v / sd[j]);
  return { intercept: w[0] - weights.reduce((s, v, j) => s + v * mean[j], 0), weights };
}

/** Dispersion a, b of variance = mean·(1 + a + b·mean): method of moments, never below Poisson. */
export function fitDispersion(mu, y) {
  // Regress (residual² / mean − 1) on [1, mean], weighting each row equally.
  const n = mu.length;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  mu.forEach((m, i) => { const t = (y[i] - m) ** 2 / m - 1; sx += m; sy += t; sxx += m * m; sxy += m * t; });
  const b = Math.max(0, (n * sxy - sx * sy) / (n * sxx - sx * sx));
  return { a: Math.max(0, (sy - b * sx) / n), b };
}

function fitAll(set) {
  return Object.fromEntries(MODEL_STATS.map(s => {
    const X = set.map(e => e.x[s]), y = set.map(e => e.row[s]);
    const c = fitPoisson(X, y);
    return [s, { ...c, dispersion: fitDispersion(X.map(x => expectedValue(x, c)), y), n: set.length }];
  }));
}

/** Dates that split a set into its oldest part and `folds` later blocks of equal size. */
function cuts(set, folds = 4, warmup = 0.4) {
  return Array.from({ length: folds }, (_, i) => set[Math.floor(set.length * (warmup + (1 - warmup) * i / folds))].date);
}

/** Coefficients plus a recalibration fitted only on forecasts of later, unseen games. */
export function train(set) {
  const from = cuts(set);
  const unseen = Object.fromEntries(MODEL_STATS.map(s => [s, []]));
  from.forEach((day, i) => {
    const partial = fitAll(set.filter(e => e.date < day));
    const block = set.filter(e => e.date >= day && (!from[i + 1] || e.date < from[i + 1]));
    for (const s of MODEL_STATS) for (const r of score(block, s, partial)) unseen[s].push({ p: r.p, outcome: r.over ? 'hit' : 'miss' });
  });
  const model = fitAll(set);
  for (const s of MODEL_STATS) model[s].calibration = fitPlatt(unseen[s]);
  return model;
}

// Alternate (long-shot) lines are excluded, as in the site's consensus.
const MIN_MAIN_PRICE = 1.6;
const clip = p => Math.min(0.999, Math.max(0.001, p));
const avg = v => v.reduce((s, x) => s + x, 0) / v.length;

function crps(pmf, y) { let c = 0, s = 0; for (let k = 0; k < pmf.length; k++) { c += pmf[k]; s += (c - (k >= y ? 1 : 0)) ** 2; } return s; }

/** Per-example scores of the model and of the references, for one statistic. */
export function score(set, stat, coefficients) {
  const c = coefficients[stat];
  return set.map(e => {
    const y = e.row[stat], line = e.line[stat], over = y > line ? 1 : 0;
    const d = distributionFor(expectedValue(e.x[stat], c), c.dispersion);
    const p = clip(calibratedLine(d.pmf, line, c.calibration).over);
    // What the site showed before: the share of the last 10 games over the line.
    const l10 = Math.min(0.97, Math.max(0.03, e.prior.slice(0, 10).filter(g => g[stat] > line).length / 10));
    const r = { date: e.date, y, line, over, p, brier: (p - over) ** 2, crps: crps(d.pmf, y), mae: Math.abs(y - d.mean), l10Brier: (l10 - over) ** 2,
      l10Mae: Math.abs(y - avg(e.prior.slice(0, 10).map(g => g[stat]))), inside: y >= d.interval80[0] && y <= d.interval80[1] };
    if (stat === 'pts') {
      const old = pointsDistribution(e.prior, e.date), q = pointsV1(old, line, 'over').p;
      const prod = pointsV1(pointsDistribution(e.prior.slice(0, 20), e.date), line, 'over').p;
      Object.assign(r, { v1P: q, v1Brier: (q - over) ** 2, v1Crps: crps(old.pmf, y), v1Mae: Math.abs(y - old.mean), prodBrier: (prod - over) ** 2 });
    }
    return r;
  });
}

/** 95 % interval of a mean difference, resampling whole days (games of one day are not independent). */
export function dayBootstrap(rows, diff, draws = 2000) {
  const days = new Map();
  for (const r of rows) { const d = days.get(r.date) || [0, 0]; d[0] += diff(r); d[1]++; days.set(r.date, d); }
  const list = [...days.values()];
  let seed = 20261224; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const out = [];
  for (let i = 0; i < draws; i++) { let s = 0, n = 0; for (let k = 0; k < list.length; k++) { const d = list[Math.floor(rnd() * list.length)]; s += d[0]; n += d[1]; } out.push(s / n); }
  out.sort((a, b) => a - b);
  return { mean: avg(rows.map(diff)), low: out[Math.floor(draws * 0.025)], high: out[Math.floor(draws * 0.975)] };
}

export function summary(rows) {
  const rate = avg(rows.map(r => r.over)), brier = avg(rows.map(r => r.brier)), ref = rate * (1 - rate);
  const reliability = [];
  for (let b = 0; b < 10; b++) {
    const bin = rows.filter(r => r.p >= b / 10 && r.p < (b + 1) / 10);
    if (bin.length) reliability.push({ bin: `${(b / 10).toFixed(1)}-${((b + 1) / 10).toFixed(1)}`, n: bin.length, meanP: +avg(bin.map(r => r.p)).toFixed(3), observed: +avg(bin.map(r => r.over)).toFixed(3) });
  }
  return { n: rows.length, brier, skillVsBaseRate: 1 - brier / ref, accuracy: avg(rows.map(r => ((r.p > 0.5) === !!r.over ? 1 : 0))), mae: avg(rows.map(r => r.mae)), crps: avg(rows.map(r => r.crps)),
    coverage80: avg(rows.map(r => (r.inside ? 1 : 0))), meanP: avg(rows.map(r => r.p)), overRate: rate, l10: { brier: avg(rows.map(r => r.l10Brier)), skillVsBaseRate: 1 - avg(rows.map(r => r.l10Brier)) / ref, mae: avg(rows.map(r => r.l10Mae)) },
    ...(rows[0].v1Brier != null && { previous: { model: 'nba-points@1.0.0', brier: avg(rows.map(r => r.v1Brier)), skillVsBaseRate: 1 - avg(rows.map(r => r.v1Brier)) / ref, mae: avg(rows.map(r => r.v1Mae)), crps: avg(rows.map(r => r.v1Crps)), brierWith20Games: avg(rows.map(r => r.prodBrier)) } }),
    gainOverL10: dayBootstrap(rows, r => r.l10Brier - r.brier), ...(rows[0].v1Brier != null && { gainOverPrevious: dayBootstrap(rows, r => r.v1Brier - r.brier) }), reliability };
}

const seasonOf = date => { const y = Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 9 ? 1 : 0); return `${y}-${String(y + 1).slice(2)}`; };

/** What each team allowed in its season before `day` (same shape as nba_team_allowed). */
function allowedBefore(teams, day) {
  const out = {};
  for (const g of teams) if (g.date < day && seasonOf(g.date) === seasonOf(day)) {
    const t = (out[g.opp] ||= { games: 0, pts: 0, reb: 0, ast: 0, fg3m: 0 });
    t.games++; for (const s of MODEL_STATS) t[s] += g[s];
  }
  for (const t of Object.values(out)) for (const s of MODEL_STATS) t[s] /= t.games;
  return out;
}

/** Daily points signals of one period: the old rule-only choice and the current policy. */
export function selections(rows, set, coefficients) {
  const teams = teamGames(rows), defense = new Map(), days = new Map();
  score(set, 'pts', coefficients).forEach((r, i) => {
    const e = set[i];
    if (!defense.has(e.date)) defense.set(e.date, allowedBefore(teams, e.date));
    const games = e.prior.slice(0, 20).map(g => toGame([g.date, g.opponent, g.home, g.minutes, g.pts, g.reb, g.ast, g.fg3m, seasonOf(g.date), g.team]));
    for (const side of ['over', 'under']) {
      const a = analyseProp({ games, history: games, stat: 'pts', side, line: r.line, opponent: e.row.opponent, home: e.row.home, defense: defense.get(e.date) });
      if (a.reading !== 'favorable') continue;
      const list = days.get(e.date) || days.set(e.date, []).get(e.date);
      list.push({ date: e.date, net: a.favour - a.against, p: side === 'over' ? r.p : 1 - r.p, hit: side === 'over' ? r.over : 1 - r.over });
    }
  });
  const pick = (keep, order) => [...days.values()].flatMap(l => l.filter(keep).sort(order).slice(0, MAX_SIGNALS));
  return { rulesOnly: pick(() => true, (a, b) => b.net - a.net), rulesAndModel: pick(x => x.p >= MIN_PROBABILITY, (a, b) => b.p - a.p) };
}

export function describeSelection(list) {
  const ci = dayBootstrap(list, x => x.hit);
  return { n: list.length, hitRate: avg(list.map(x => x.hit)), ci: { low: ci.low, high: ci.high }, meanP: avg(list.map(x => x.p)) };
}

/**
 * Points forecasts against the sportsbooks' own probabilities (margin removed),
 * on their main lines. One averaged score per player-game.
 * @param {{ player: number, date: string, books: { point: number, over: number, under: number }[] }[]} lines
 */
export function marketComparison(set, lines, coefficients) {
  const games = new Map(set.map(e => [`${e.date}|${e.player}`, e])), c = coefficients.pts, out = [];
  for (const l of lines) {
    const e = games.get(`${l.date}|${l.player}`);
    const main = l.books.filter(b => Math.min(b.over, b.under) >= MIN_MAIN_PRICE && b.point !== e?.row.pts);
    if (!e || !main.length) continue;
    const d = distributionFor(expectedValue(e.x.pts, c), c.dispersion), y = e.row.pts;
    const each = main.map(b => { const over = y > b.point ? 1 : 0; return { book: ((1 / b.over) / (1 / b.over + 1 / b.under) - over) ** 2, model: (calibratedLine(d.pmf, b.point, c.calibration).over - over) ** 2, miss: Math.abs(b.point - y) }; });
    out.push({ date: l.date, book: avg(each.map(x => x.book)), model: avg(each.map(x => x.model)), bookMae: avg(each.map(x => x.miss)), modelMae: Math.abs(d.mean - y) });
  }
  if (!out.length) return null;
  const mean = k => avg(out.map(x => x[k]));
  return { days: new Set(out.map(x => x.date)).size, n: out.length, brierBooks: mean('book'), brierModel: mean('model'), maeBooks: mean('bookMae'), maeModel: mean('modelMae') };
}
