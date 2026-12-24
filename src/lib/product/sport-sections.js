// The same five sections for every sport, in the same order as NBA.
import { msg } from '$lib/i18n';
export const SPORT_BASE = { football: '/deportes/futbol', mlb: '/deportes/mlb', tennis: '/deportes/tenis' };
export const SPORT_NAME = { football: msg('Fútbol'), mlb: msg('Béisbol'), tennis: msg('Tenis') };
const sections = (base, last = msg('Clasificación')) => [
  { href: base, label: msg('Partidos'), exact: true }, { href: `${base}/tendencias`, label: msg('Tendencias') }, { href: `${base}/jugadores`, label: msg('Jugadores') },
  { href: `${base}/estadisticas`, label: msg('Estadísticas') }, { href: `${base}/clasificacion`, label: last }
];
export const SPORT_NAV = { football: sections(SPORT_BASE.football), mlb: sections(SPORT_BASE.mlb), tennis: sections(SPORT_BASE.tennis, msg('Ranking')) };
