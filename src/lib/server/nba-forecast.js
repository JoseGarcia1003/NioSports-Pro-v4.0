// Forecasts of the players and games of a board. The player model reads every
// complete box score of two seasons, so its result is computed once per board and
// kept in provider_cache; visitors only read it.
import { parseRows, examples, predict, distributionFor, driftsFor, DRIFT_DAYS, MODEL, MODEL_STATS } from '$lib/models/nba-props-model.js';
import coefficients from '$lib/models/nba-props-coefficients.json';
import { fitRatings, forecastGame, toGameRow, MODEL as GAMES_MODEL } from '$lib/models/nba-games-model.js';
import gamesEvaluation from '$lib/models/evaluations/nba-games-1.0.0.json';
import { seasonFor } from '$lib/nba/season.js';
import { seasonResults } from './nba-results.js';
import { supabaseStore } from './odds-cache.js';

// Box scores of the same day can be completed later: look again after a while.
const KEEP_MS = 3 * 3600e3;

const seasonBefore = season => `${Number(season.slice(0, 4)) - 1}-${season.slice(2, 4)}`;
const daysBefore = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86400e3).toISOString().slice(0, 10);

async function computePlayers(db, board, day) {
  const since = `${seasonBefore(seasonFor(Date.parse(`${day}T12:00:00Z`))).slice(0, 4)}-10-01`;
  const { data, error } = await db.rpc('nba_model_rows', { p_since: since, p_before: day });
  if (error || !data) throw new Error('forecast_unavailable');
  const upcoming = board.players.map(p => ({ player: p.id, date: day, team: p.team, opponent: p.opp, home: p.home }));
  const set = examples(parseRows(data), { from: daysBefore(day, DRIFT_DAYS), to: day, upcoming });
  const drift = driftsFor(set, day), out = {};
  for (const e of set) if (e.date === day) out[e.player] = { games: e.prior.length, lastGame: e.prior[0].date, means: Object.fromEntries(MODEL_STATS.map(s => [s, predict(e, s, drift[s]).mean])) };
  return out;
}

const restore = p => Object.fromEntries(MODEL_STATS.map(s => {
  const c = coefficients.stats[s];
  return [s, { ...distributionFor(p.means[s], c.dispersion), calibration: c.calibration ?? null, games: p.games, lastGame: p.lastGame }];
}));

const slate = games => games.map(g => `${g.id}:${g.visitor}-${g.home}`).sort().join(' ');

/** Stored copy while the model, the data and the slate stay the same; otherwise computes it again. */
async function kept(store, key, stamp, now, compute) {
  const copy = await store.get(key).catch(() => null);
  if (copy?.stamp === stamp && now - Date.parse(copy.at) < KEEP_MS) return copy.value;
  const value = await compute();
  await store.put(key, { stamp, at: new Date(now).toISOString(), value }).catch(() => {});
  return value;
}

/**
 * @param {{ players: any[], games: any[], statsThrough?: string|null }} board
 * @param {string} day NBA calendar day of the games; nothing from that day on is used.
 * @returns {Promise<Map<number, Record<string, object>>>} distributions by player id and statistic
 */
export async function loadForecasts(db, board, day, { store = supabaseStore(db), now = Date.now() } = {}) {
  const stamp = [`${MODEL.id}@${MODEL.version}`, board.statsThrough, slate(board.games)].join('|');
  const players = await kept(store, `nba:forecast:players:${day}`, stamp, now, () => computePlayers(db, board, day));
  return new Map(board.players.filter(p => players[p.id]).map(p => [p.id, restore(players[p.id])]));
}

/** What the browser needs to show a projection and price any line (see projectionLine). */
export function publicProjections(forecast) {
  if (!forecast) return null;
  const r = v => Math.round(v * 1000) / 1000;
  return { model: `${MODEL.id}@${MODEL.version}`, stats: Object.fromEntries(Object.entries(forecast).map(([stat, d]) => [stat,
    { mean: r(d.mean), variance: r(d.variance), interval80: d.interval80, calibration: d.calibration && { a: d.calibration.a, b: d.calibration.b } }])) };
}

const rounded = v => (typeof v === 'number' ? Math.round(v * 10000) / 10000 : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rounded(x)])) : v);

/** Markets of each period where the model beat the league average on unseen games. */
const PROVEN = Object.fromEntries(Object.entries(gamesEvaluation.test.markets).map(([period, markets]) => [period,
  Object.fromEntries(Object.entries(markets).map(([id, m]) => [id, m.gainOverLeagueAverage.low > 0]))]));

/** How far the model landed on average in those same games. */
const RECORD = { n: gamesEvaluation.test.n, error: Object.fromEntries(Object.entries(gamesEvaluation.test.markets).map(([period, markets]) => [period,
  Object.fromEntries(Object.entries(markets).map(([id, m]) => [id, m.mae]))])) };

/**
 * Winner, margin, total and team points of each game, by period.
 * @param {{ games: { id: number, home: string, visitor: string }[], teamsThrough?: string|null }} board
 * @returns {Promise<{ model: string, proven: object, record: object, games: Record<number, object> }|null>} null without stored results
 */
export async function loadGameForecasts(db, board, day, { store = supabaseStore(db), now = Date.now(), results = seasonResults } = {}) {
  const model = `${GAMES_MODEL.id}@${GAMES_MODEL.version}`;
  const games = await kept(store, `nba:forecast:games:${day}`, [model, 'parts', board.teamsThrough, slate(board.games)].join('|'), now, async () => {
    const season = seasonFor(Date.parse(`${day}T12:00:00Z`));
    const past = (await Promise.all([season, seasonBefore(season)].map(s => results(db, s)))).flat().map(toGameRow);
    const ratings = fitRatings(past, day, season);
    return ratings && Object.fromEntries(board.games.map(g => [g.id, forecastGame(ratings, g)]).filter(([, f]) => f).map(([id, f]) => [id, rounded(f)]));
  });
  return games && { model, proven: PROVEN, record: RECORD, games };
}
