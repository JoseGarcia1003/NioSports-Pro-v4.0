// Loads the inputs of the nba-props model and forecasts the players of a board.
import { predictProp, teamContext, MODEL, MODEL_STATS } from '$lib/models/nba-props-model.js';

const PLAYER_KEYS = ['date', 'minutes', 'pts', 'reb', 'ast', 'fg3m', 'fga', 'fg3a', 'fta'];
const TEAM_KEYS = ['date', 'opp', 'pts', 'reb', 'ast', 'fg3m', 'poss'];
const unpack = (keys, tuple) => Object.fromEntries(keys.map((k, i) => [k, k === 'date' || k === 'opp' ? tuple[i] : Number(tuple[i])]));

/**
 * @param {{ players: any[], games: any[] }} board
 * @param {string} day NBA calendar day of the games; nothing from that day on is used.
 * @returns {Promise<Map<number, Record<string, object>>>} distributions by player id and statistic
 */
export async function loadForecasts(db, board, day) {
  const teams = [...new Set(board.games.flatMap(g => [g.home, g.visitor]))];
  const [history, totals] = await Promise.all([
    db.rpc('nba_model_player_history', { p_teams: teams, p_before: day }), db.rpc('nba_model_team_games', { p_before: day })
  ]);
  if (history.error || totals.error) throw new Error('forecast_unavailable');
  const context = teamContext((totals.data || []).flatMap(t => t.games.map(g => ({ team: t.team, ...unpack(TEAM_KEYS, g) }))), day);
  const byPlayer = new Map((history.data || []).map(r => [r.player_id, r.games.map(g => unpack(PLAYER_KEYS, g))]));
  const out = new Map();
  for (const p of board.players) {
    const games = byPlayer.get(p.id);
    if (!games) continue;
    const entries = MODEL_STATS.map(stat => [stat, predictProp(games, { stat, day, team: p.team, opponent: p.opp, home: p.home, context })]).filter(([, d]) => d);
    if (entries.length) out.set(p.id, Object.fromEntries(entries));
  }
  return out;
}

/** What the browser needs to show a projection and price any line (see projectionLine). */
export function publicProjections(forecast) {
  if (!forecast) return null;
  const r = v => Math.round(v * 1000) / 1000;
  return { model: `${MODEL.id}@${MODEL.version}`, stats: Object.fromEntries(Object.entries(forecast).map(([stat, d]) => [stat,
    { mean: r(d.mean), variance: r(d.variance), interval80: d.interval80, calibration: d.calibration && { a: d.calibration.a, b: d.calibration.b } }])) };
}
