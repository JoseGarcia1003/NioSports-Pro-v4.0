import { msg } from '$lib/i18n';
export const STATE_LABEL = {
  live: msg('Conectado'), archive: msg('Por temporada'), stale: msg('Atrasado'), unverified: msg('En pruebas'), awaiting_credentials: msg('Aún no disponible'), no_provider: msg('Aún no disponible'),
  complete: msg('Completo'), partial: msg('En parte'), not_connected: msg('Sin datos todavía')
};
export const KIND_LABEL = { schedule: msg('Calendario'), results: msg('Resultados'), boxscores: msg('Estadísticas'), odds: msg('Líneas de mercado'), injuries: msg('Lesiones'), lineups: msg('Alineaciones') };
export const SPORT_HREF = { nba: '/sports/nba', tennis: '/deportes/tenis', football: '/deportes/futbol', mlb: '/deportes/mlb' };
