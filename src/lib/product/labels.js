// Human labels for internal identifiers. Users never see raw ids such as
// "nba-points@1.0.0" or "nba:points"; the exact id stays available as a title.
import { msg, tr } from '$lib/i18n';
const MODELS = { 'nba-points': msg('Modelo de puntos NBA'), 'nba-props': msg('Modelo de props NBA'), 'nba-games': msg('Modelo de partidos NBA'), 'football-goals': msg('Modelo de goles de fútbol'), reading: msg('Lectura por reglas') };
const MARKETS = { points: msg('Puntos de jugador'), rebounds: msg('Rebotes'), assists: msg('Asistencias'), pra: msg('Puntos + rebotes + asistencias'), team_points: msg('Puntos de equipo'),
  game_total: msg('Total del partido'), match_result: msg('Resultado') };
// Football: one edition sealed on 25 Dec 2026, before the site was NBA only. The chain keeps it for good.
const SPORTS = { nba: 'NBA', football: msg('Fútbol') };

/** "nba-points@1.0.0" → "Modelo de puntos NBA · v1.0.0"; "reading@reading-v1" → "Lectura por reglas · v1". */
export function modelLabel(id) {
  if (!id) return '—';
  const [name, version = ''] = String(id).split('@');
  // Editions chosen by the rules and confirmed by the model: "reading-model-v2".
  const both = name === 'reading' && version.startsWith('reading-model-');
  const v = version.replace(/^reading-(model-)?/, '');
  return `${both ? tr('Lectura por reglas confirmada por el modelo') : tr(MODELS[name] ?? name)}${v ? ` · ${v.startsWith('v') ? v : `v${v}`}` : ''}`;
}
const INJURY = { out: msg('Baja'), doubtful: msg('Improbable'), questionable: msg('En duda'), probable: msg('Probable') };
/** The provider's own word stays when it is none of the usual ones. */
export const injuryLabel = i => tr(INJURY[i.kind] ?? i.status);
export const marketLabel = m => tr(MARKETS[m] ?? m);
export const sportLabel = s => tr(SPORTS[s] ?? s);
/** Group keys from the track record: "nba:points" or a model id. */
export function groupLabel(key) {
  if (/^[a-z]+:[a-z_]+$/.test(key)) { const [s, m] = key.split(':'); return `${sportLabel(s)} · ${marketLabel(m)}`; }
  if (key.includes('@')) return modelLabel(key);
  return key;
}
