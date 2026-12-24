// Columns of the leaders tables. Abbreviations follow the official NBA tables
// (the same ones used by sportsbooks); `title` explains each one in Spanish.
// d = decimals shown; pct = percentage column.
import { msg, intlTag } from '$lib/i18n';
export const PLAYER_COLUMNS = [
  { key: 'gp', label: msg('PJ'), title: msg('Partidos jugados'), d: 0 },
  { key: 'min', label: 'MIN', title: msg('Minutos por partido'), d: 1 },
  { key: 'pts', label: 'PTS', title: msg('Puntos por partido'), d: 1 },
  { key: 'reb', label: 'REB', title: msg('Rebotes por partido'), d: 1 },
  { key: 'ast', label: 'AST', title: msg('Asistencias por partido'), d: 1 },
  { key: 'fg3m', label: '3PM', title: msg('Triples anotados por partido'), d: 1 },
  { key: 'stl', label: 'STL', title: msg('Robos por partido'), d: 1 },
  { key: 'blk', label: 'BLK', title: msg('Tapones por partido'), d: 1 },
  { key: 'fgm', label: 'FGM', title: msg('Tiros de campo anotados'), d: 1 },
  { key: 'fga', label: 'FGA', title: msg('Tiros de campo intentados'), d: 1 },
  { key: 'fgPct', label: 'FG%', title: msg('Porcentaje de tiros de campo'), d: 1, pct: true },
  { key: 'fg3a', label: '3PA', title: msg('Triples intentados'), d: 1 },
  { key: 'fg3Pct', label: '3P%', title: msg('Porcentaje de triples'), d: 1, pct: true },
  { key: 'ftm', label: 'FTM', title: msg('Tiros libres anotados'), d: 1 },
  { key: 'fta', label: 'FTA', title: msg('Tiros libres intentados'), d: 1 },
  { key: 'ftPct', label: 'FT%', title: msg('Porcentaje de tiros libres'), d: 1, pct: true },
  { key: 'oreb', label: 'OREB', title: msg('Rebotes ofensivos'), d: 1 },
  { key: 'dreb', label: 'DREB', title: msg('Rebotes defensivos'), d: 1 },
  { key: 'tov', label: 'TOV', title: msg('Pérdidas por partido'), d: 1 },
  { key: 'pf', label: 'PF', title: msg('Faltas personales'), d: 1 },
  { key: 'pm', label: '+/-', title: msg('Más/menos: diferencia de puntos con el jugador en pista'), d: 1, signed: true }
];

export const TEAM_COLUMNS = [
  { key: 'gp', label: msg('PJ'), title: msg('Partidos jugados'), d: 0 },
  { key: 'w', label: msg('G'), title: msg('Ganados'), d: 0 },
  { key: 'l', label: msg('P'), title: msg('Perdidos'), d: 0 },
  { key: 'winPct', label: msg('%V'), title: msg('Porcentaje de victorias'), d: 3, ratio: true },
  { key: 'pts', label: 'PTS', title: msg('Puntos anotados por partido'), d: 1 },
  { key: 'oppPts', label: msg('RIV'), title: msg('Puntos permitidos por partido'), d: 1 },
  { key: 'diff', label: msg('DIF'), title: msg('Diferencia de puntos por partido'), d: 1, signed: true },
  { key: 'fgPct', label: 'FG%', title: msg('Porcentaje de tiros de campo'), d: 1, pct: true },
  { key: 'fg3m', label: '3PM', title: msg('Triples anotados'), d: 1 },
  { key: 'fg3Pct', label: '3P%', title: msg('Porcentaje de triples'), d: 1, pct: true },
  { key: 'ftPct', label: 'FT%', title: msg('Porcentaje de tiros libres'), d: 1, pct: true },
  { key: 'reb', label: 'REB', title: msg('Rebotes'), d: 1 },
  { key: 'oreb', label: 'OREB', title: msg('Rebotes ofensivos'), d: 1 },
  { key: 'ast', label: 'AST', title: msg('Asistencias'), d: 1 },
  { key: 'tov', label: 'TOV', title: msg('Pérdidas'), d: 1 },
  { key: 'stl', label: 'STL', title: msg('Robos'), d: 1 },
  { key: 'blk', label: 'BLK', title: msg('Tapones'), d: 1 },
  { key: 'pf', label: 'PF', title: msg('Faltas personales'), d: 1 }
];

/** Quick leader shortcuts shown above the players table. */
export const QUICK_STATS = ['pts', 'reb', 'ast', 'fg3m', 'stl', 'blk', 'fgPct', 'fg3Pct', 'ftPct', 'min'];

/** Formats a cell like the official tables (.857 for win %, 48.2 for %, +5.2). */
export function formatStat(col, v) {
  if (v == null || !Number.isFinite(v)) return '—';
  if (col.ratio) return v >= 1 ? '1.000' : v.toFixed(3).replace(/^0/, '');
  const text = v.toLocaleString(intlTag(), { minimumFractionDigits: col.d, maximumFractionDigits: col.d });
  return col.signed && v > 0 ? `+${text}` : text;
}
