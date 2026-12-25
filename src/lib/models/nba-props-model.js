// NBA player props model: a predictive count distribution of eleven markets for
// one player's next game, from games strictly before that day.
//
//   1. Exponentially weighted averages (half-lives of 3, 8, 20 and 60 games) of
//      the statistic, the minutes and, for points and threes, the shot volume.
//   2. Context: what the opponent allows and the pace of both teams, relative to
//      the league and shrunk towards it; home or away.
//   3. Team-mates missing: the regular production absent from the team's last game
//      against what was absent when the player built his averages. It is not an
//      injury report: a return or a late scratch is unknown.
//   4. A ridge Poisson regression turns those inputs into an expected value.
//   5. A negative binomial with variance mean·(1 + a + b·mean) gives P(over),
//      P(under), P(push) and the 80 % interval for any line.
//   6. Drift: the expected value is scaled by how the forecasts of the last 14 days
//      compared with what happened (roles change at the start and end of a season).
//   7. A Platt recalibration, fitted on forecasts of games the regression had not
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
    '2.0.0 (2026-12-25): tiene en cuenta a los compañeros ausentes en el último partido y corrige con el ritmo de los últimos 14 días. Cubre once mercados: añade combinados, pérdidas, robos y tapones. Entrenado solo con partidos completos.',
    '1.1.0 (2026-12-24): mismo método, reentrenado con los partidos hasta el 23/12/2026 para corregir un exceso de «más de». Primera comparación con las casas: sus líneas fueron más precisas.',
    '1.0.0 (2026-12-24): sustituye a nba-points@1.0.0. Añade minutos, volumen de tiro, ritmo y defensa del rival; cubre puntos, rebotes, asistencias y triples.'
  ])
});

/** Combined markets and the statistics they add up. */
export const COMBINED = Object.freeze({ pra: ['pts', 'reb', 'ast'], pr: ['pts', 'reb'], pa: ['pts', 'ast'], ra: ['reb', 'ast'] });
export const MODEL_STATS = Object.freeze(['pts', 'reb', 'ast', 'fg3m', 'tov', 'stl', 'blk', ...Object.keys(COMBINED)]);
export const HALF_LIVES = Object.freeze([3, 8, 20, 60]);
export const HISTORY_LIMIT = 82;
export const TEAM_LIMIT = 60;
export const MIN_GAMES = 10;
export const MIN_MINUTES_L5 = 12;
const TEAM_HALF_LIFE = 25;
const TEAM_PRIOR_GAMES = 10;
const SHOTS = ['fga', 'fta', 'fg3a'];
const VOLUME = { pts: SHOTS, pra: SHOTS, pr: SHOTS, pa: SHOTS, fg3m: ['fg3a'] };
const VOLUME_HALF_LIVES = [8, 20];
const MAX_COUNT = 140;
// Squad regulars: enough games this season and a real share of the minutes.
const REGULAR_GAMES = 5;
const REGULAR_MINUTES = 14;
const REGULAR_DECAY = 0.96;
const OUT_DAYS = 45;
const ABSENCE_GAMES = 40;
const ABSENCE_HALF_LIFE = 20;
/** Typical team totals per game, only to put missing production on one scale. */
const TEAM_LEVEL = withCombined({ pts: 114, reb: 44, ast: 27, fg3m: 13, tov: 14.5, stl: 8, blk: 5 });
export const DRIFT_DAYS = 14;
const DRIFT_PRIOR_CASES = 500;

const byNewest = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
const log = v => Math.log(v + 0.3);
const dayNumber = date => Date.parse(`${date}T00:00:00Z`) / 86400e3;
export const seasonOf = date => { const y = Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 9 ? 1 : 0); return `${y}-${String(y + 1).slice(2)}`; };

/** The same row with its combined statistics. */
export function withCombined(row) { return ({ ...row, ...Object.fromEntries(Object.entries(COMBINED).map(([k, parts]) => [k, parts.reduce((s, p) => s + row[p], 0)])) }); }

function weightedMean(rows, key, halfLife) {
  let sw = 0, sum = 0;
  rows.forEach((r, i) => { const w = 0.5 ** (i / halfLife); sw += w; sum += w * r[key]; });
  return sum / sw;
}

/**
 * Pace and what each team allows before `day`, as log ratios to the league.
 * @param {object[]} teamGames { team, opp, date, poss } plus every model statistic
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

const ROW_KEYS = ['player', 'date', 'team', 'opponent', 'home', 'minutes', 'pts', 'reb', 'ast', 'fg3m', 'fga', 'fg3a', 'fta', 'oreb', 'tov', 'stl', 'blk'];
const TEXT_KEYS = new Set(['date', 'team', 'opponent']);
/** Rows from the text of public.nba_model_rows: one player-game per line. */
export function parseRows(csv) {
  return (csv || '').split('\n').filter(Boolean).map(line => {
    const cells = line.split(',');
    const row = Object.fromEntries(ROW_KEYS.map((k, i) => [k, TEXT_KEYS.has(k) ? cells[i] : Number(cells[i])]));
    return { ...row, home: row.home === 1 };
  });
}

/** Games the forecast may use: strictly before `day`, actually played, newest first. */
export function usableHistory(history, day) {
  return history.filter(g => g.date < day && Number(g.minutes) > 0 && Number.isFinite(g.pts)).sort(byNewest).slice(0, HISTORY_LIMIT);
}

/** Enough recent, regular minutes to be the kind of player the model was evaluated on. */
export function eligible(prior) {
  return prior.length >= MIN_GAMES && prior.slice(0, 5).reduce((s, g) => s + Number(g.minutes), 0) / 5 >= MIN_MINUTES_L5;
}

/** Team totals per game from player rows (possessions: FGA + 0.44·FTA − OREB + TOV). */
export function teamGames(rows) {
  const map = new Map();
  for (const r of rows) {
    const k = `${r.date}|${r.team}`;
    let t = map.get(k);
    if (!t) map.set(k, t = { team: r.team, opp: r.opponent, date: r.date, poss: 0, ...Object.fromEntries(MODEL_STATS.map(s => [s, 0])) });
    for (const s of MODEL_STATS) t[s] += r[s];
    t.poss += r.fga + 0.44 * r.fta - r.oreb + r.tov;
  }
  return [...map.values()];
}

/**
 * Regular production each team was missing. `advance` takes one day of games at a
 * time, in order; `expected` says what a team is missing before a new game, taking
 * the absences of its last one as still standing.
 */
export function squadTracker() {
  const players = new Map(), last = new Map(), missing = new Map();
  const regulars = (team, day) => [...players].filter(([, p]) => p.team === team && p.season === seasonOf(day) && p.games >= REGULAR_GAMES
    && p.minutes / p.weight >= REGULAR_MINUTES && dayNumber(day) - dayNumber(p.last) < OUT_DAYS);
  const add = (total, p) => { for (const s of MODEL_STATS) total[s] += p.sum[s] / p.weight; };
  const zero = () => Object.fromEntries(MODEL_STATS.map(s => [s, 0]));
  return {
    missing,
    expected(team, day) {
      const total = zero(), out = new Map(), present = last.get(team);
      if (present) for (const [id, p] of regulars(team, day)) if (!present.has(id)) { add(total, p); out.set(id, Object.fromEntries(MODEL_STATS.map(s => [s, p.sum[s] / p.weight]))); }
      return { total, out };
    },
    advance(day, rows) {
      const present = new Map();
      for (const r of rows) { const l = present.get(r.team); if (l) l.add(r.player); else present.set(r.team, new Set([r.player])); }
      for (const [team, ids] of present) {
        const total = zero();
        for (const [id, p] of regulars(team, day)) if (!ids.has(id)) add(total, p);
        missing.set(`${team}|${day}`, total); last.set(team, ids);
      }
      for (const r of rows) {
        let p = players.get(r.player);
        if (!p || p.season !== seasonOf(day)) players.set(r.player, p = { season: seasonOf(day), weight: 0, games: 0, minutes: 0, sum: zero() });
        p.weight = p.weight * REGULAR_DECAY + 1; p.minutes = p.minutes * REGULAR_DECAY + r.minutes; p.games++;
        for (const s of MODEL_STATS) p.sum[s] = p.sum[s] * REGULAR_DECAY + r[s];
        p.team = r.team; p.last = day;
      }
    }
  };
}

/** Production missing now minus what was missing in the games behind the player's averages, per statistic. */
export function absenceShift(prior, player, expected, missing) {
  const own = expected.out.get(player);
  return Object.fromEntries(MODEL_STATS.map(stat => {
    let sw = 0, sum = 0;
    prior.slice(0, ABSENCE_GAMES).forEach((g, i) => { const then = missing.get(`${g.team}|${g.date}`); if (!then) return; const w = 0.5 ** (i / ABSENCE_HALF_LIFE); sw += w; sum += w * then[stat]; });
    return [stat, sw ? (expected.total[stat] - (own?.[stat] ?? 0) - sum / sw) / TEAM_LEVEL[stat] : 0];
  }));
}

/** Model inputs, in the fixed order the coefficients expect. `prior` comes from usableHistory. */
export function features(prior, stat, { team, opponent, home, context, shift }) {
  const x = [];
  for (const h of HALF_LIVES) x.push(log(weightedMean(prior, stat, h)), log(weightedMean(prior, 'minutes', h)));
  for (const key of VOLUME[stat] || []) for (const h of VOLUME_HALF_LIVES) x.push(log(weightedMean(prior, key, h)));
  const rival = context?.[opponent], mine = context?.[team];
  x.push(rival?.allowed[stat] ?? 0, rival?.allowedPace ?? 0, mine?.pace ?? 0, home ? 1 : 0, shift?.[stat] ?? 0);
  return x;
}

export const expectedValue = (x, c) => Math.exp(x.reduce((s, v, i) => s + v * c.weights[i], c.intercept));

export function distributionFor(mean, dispersion) {
  const variance = mean * (1 + dispersion.a + dispersion.b * mean);
  const pmf = countPmf(mean, variance, MAX_COUNT);
  return { mean, variance, sd: Math.sqrt(variance), pmf, interval80: [quantile(pmf, 0.1), quantile(pmf, 0.9)] };
}

/**
 * Inputs of every eligible player-game between two days (both included), each one
 * built only with earlier games. `upcoming` adds games still to be played.
 * @param {object[]} rows { player, date, team, opponent, home, minutes, fga, fg3a, fta, oreb } plus the base statistics
 */
export function examples(rows, { from = '', to = '9999', upcoming = [] } = {}) {
  const all = rows.filter(r => r.minutes > 0).map(withCombined);
  const teams = teamGames(all), players = new Map(), byDay = new Map();
  for (const r of all) {
    const l = players.get(r.player); if (l) l.push(r); else players.set(r.player, [r]);
    const d = byDay.get(r.date); if (d) d.push(r); else byDay.set(r.date, [r]);
  }
  const next = new Map();
  for (const g of upcoming) { const l = next.get(g.date); if (l) l.push(g); else next.set(g.date, [g]); }
  const tracker = squadTracker(), out = [];
  for (const day of [...new Set([...byDay.keys(), ...next.keys()])].sort()) {
    const played = byDay.get(day) || [], today = [...played, ...(next.get(day) || [])];
    if (day >= from && day <= to) {
      const context = teamContext(teams, day), expected = new Map();
      for (const g of today) {
        const prior = usableHistory(players.get(g.player) || [], day);
        if (!eligible(prior)) continue;
        if (!expected.has(g.team)) expected.set(g.team, tracker.expected(g.team, day));
        const game = { team: g.team, opponent: g.opponent, home: g.home, context, shift: absenceShift(prior, g.player, expected.get(g.team), tracker.missing) };
        out.push({ date: day, player: g.player, prior, row: g, x: Object.fromEntries(MODEL_STATS.map(s => [s, features(prior, s, game)])) });
      }
    }
    tracker.advance(day, played);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.player - b.player);
}

/** Factor for the forecasts of `day`: what happened against what was expected in the last two weeks. */
export function driftFor(set, stat, c, day) {
  let actual = DRIFT_PRIOR_CASES * c.mean, expected = actual;
  for (const e of set) {
    const age = dayNumber(day) - dayNumber(e.date);
    if (age >= 1 && age <= DRIFT_DAYS) { actual += e.row[stat]; expected += expectedValue(e.x[stat], c); }
  }
  return actual / expected;
}

/** Forecast of one example, or null for a statistic without coefficients. */
export function predict(example, stat, drift = 1, model = coefficients.stats) {
  const c = model[stat];
  return c ? { ...distributionFor(expectedValue(example.x[stat], c) * drift, c.dispersion), calibration: c.calibration ?? null, games: example.prior.length, lastGame: example.prior[0].date } : null;
}

/** Drift factor of every published statistic for the games of `day`. */
export const driftsFor = (set, day, model = coefficients.stats) => Object.fromEntries(MODEL_STATS.map(s => [s, driftFor(set, s, model[s], day)]));

/** Probability summary for one line and side, rounded for display and sealing. */
export function probabilityFor(dist, line, side) {
  if (!dist) return null;
  const p = calibratedLine(dist.pmf, line, dist.calibration);
  const r = v => Math.round(v * 10000) / 10000;
  return { p: r(side === 'under' ? p.under : p.over), push: r(p.push), mean: Math.round(dist.mean * 10) / 10, sd: Math.round(dist.sd * 10) / 10,
    interval80: dist.interval80, games: dist.games, model: `${MODEL.id}@${MODEL.version}` };
}
