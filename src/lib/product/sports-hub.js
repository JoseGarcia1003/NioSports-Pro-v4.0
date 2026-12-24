import { msg } from '$lib/i18n';
export const STATE_LABEL = {
  live: msg('Conectado'), stale: msg('Atrasado'), unverified: msg('En verificación'), awaiting_credentials: msg('Pendiente de credenciales'), no_provider: msg('Sin proveedor elegido'),
  complete: msg('Completo'), partial: msg('Parcial'), not_connected: msg('Sin datos todavía')
};
export const KIND_LABEL = { schedule: msg('Calendario'), results: msg('Resultados'), boxscores: msg('Estadísticas'), odds: msg('Líneas de mercado'), injuries: msg('Lesiones'), lineups: msg('Alineaciones') };
export const SPORT_HREF = { nba: '/sports/nba', tennis: '/tennis', football: '/deportes/futbol', mlb: '/deportes/mlb' };
export const SLUG = { futbol: 'football', mlb: 'mlb' };
