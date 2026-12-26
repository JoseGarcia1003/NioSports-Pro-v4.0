// What each plan includes and costs: the only place to change it. The page, the
// account screen and the server gate (src/lib/server/access.js) follow this split.
import { msg } from '$lib/i18n';

/** US dollars. Both must match the prices created in Whop (WHOP_PLAN_PRO and WHOP_PLAN_PRO_YEAR). */
export const PRO_PRICE = { month: 14.99, year: 119.99 };
export const yearlySaving = () => 1 - PRO_PRICE.year / (PRO_PRICE.month * 12);
export const INTERVALS = ['month', 'year'];

const ALL = msg('Completo');
/** [module, detail, free, pro]; `false` means not included. */
export const COMPARISON = [
  [msg('Partidos, estadísticas y clasificación'), msg('También sin cuenta.'), ALL, ALL],
  [msg('Tendencias con su evidencia'), msg('Cada partido usado, con fecha y fuente.'), ALL, ALL],
  [msg('Historial de aciertos y fallos'), msg('Público y sellado: nunca se cobrará.'), ALL, ALL],
  [msg('Bankroll y límites de juego responsable'), msg('Tu registro y tus límites nunca se cobrarán.'), ALL, ALL],
  [msg('Props de jugadores y equipos frente a la línea'), msg('L5, L10, L20, temporada y defensa del rival.'), ALL, ALL],
  [msg('Señales del día'), msg('Selladas antes del primer partido.'), msg('Una al día'), msg('Todas')],
  [msg('Historial completo del jugador'), msg('Local, visitante, contra el rival y con o sin un compañero.'), false, ALL],
  [msg('Estimación del modelo por jugador'), msg('Once mercados, con su intervalo. Modelo en prueba.'), false, ALL],
  [msg('Estimación del modelo por partido'), msg('Ganador, margen, total, mitades y cuartos. Modelo en prueba.'), false, ALL]
];
