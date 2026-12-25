// Human labels for internal identifiers. Users never see raw ids such as
// "nba-points@1.0.0" or "nba:points"; the exact id stays available as a title.
import { msg, tr } from '$lib/i18n';
const MODELS = { 'nba-points': msg('Modelo de puntos NBA'), 'nba-props': msg('Modelo de props NBA'), 'nba-games': msg('Modelo de partidos NBA'), 'football-goals': msg('Modelo de goles de fútbol'), 'mlb-runs': msg('Modelo de carreras MLB'), 'tennis-elo': msg('Modelo de nivel de tenis'), reading: msg('Lectura por reglas') };
const MARKETS = { points: msg('Puntos de jugador'), rebounds: msg('Rebotes'), assists: msg('Asistencias'), pra: msg('Puntos + rebotes + asistencias'), team_points: msg('Puntos de equipo'),
  game_total: msg('Total del partido'), match_result: msg('Resultado'), total_goals: msg('Total de goles'), both_teams_score: msg('Ambos marcan'), match_winner: msg('Ganador'), total_games: msg('Total de juegos'),
  moneyline: msg('Ganador'), run_total: msg('Total de carreras'), pitcher_strikeouts: msg('Ponches del lanzador') };
const SPORTS = { nba: 'NBA', football: msg('Fútbol'), tennis: msg('Tenis'), mlb: 'MLB' };

/** "nba-points@1.0.0" → "Modelo de puntos NBA · v1.0.0"; "reading@reading-v1" → "Lectura por reglas · v1". */
export function modelLabel(id) {
  if (!id) return '—';
  const [name, version = ''] = String(id).split('@');
  const v = version.replace(/^reading-/, '');
  return `${tr(MODELS[name] ?? name)}${v ? ` · ${v.startsWith('v') ? v : `v${v}`}` : ''}`;
}
export const marketLabel = m => tr(MARKETS[m] ?? m);
export const sportLabel = s => tr(SPORTS[s] ?? s);
/** Group keys from the track record: "nba:points" or a model id. */
export function groupLabel(key) {
  if (/^[a-z]+:[a-z_]+$/.test(key)) { const [s, m] = key.split(':'); return `${sportLabel(s)} · ${marketLabel(m)}`; }
  if (key.includes('@')) return modelLabel(key);
  return key;
}
