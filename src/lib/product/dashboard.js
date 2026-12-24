// Turns the dashboard data into the short list of things worth the member's
// attention today. Pure and data-driven: every notice states a fact the server
// returned; nothing is promotional and nothing urges a bet.
import { msg, tr, trn, trText, longDay } from '$lib/i18n';
const EDITION_REASON = {
  lines_unavailable: msg('La edición de hoy se sella cuando las casas publiquen líneas.'),
  no_upcoming_games: msg('Hoy no quedan partidos por empezar; no hay edición nueva.'),
  data_stale: msg('Hoy no hay edición: las estadísticas guardadas no están al día y no publicamos con datos antiguos.'),
  unavailable: msg('No pudimos preparar la edición de hoy.')
};
const shortDay = d => longDay(d);

export function dashboardNotices(d, now = Date.now()) {
  const out = [];
  const add = (level, id, text, href = null, action = null) => out.push({ level, id, text, href, action });
  if (d?.limits?.pauseUntil && Date.parse(d.limits.pauseUntil) > now)
    add('warn', 'pause', tr('Tienes una pausa activa hasta el {day}. No se registran tickets nuevos.', { day: shortDay(d.limits.pauseUntil) }), '/bankroll', tr('Ver límites'));
  for (const a of d?.limits?.alerts || []) add(a.level === 'warning' ? 'warn' : 'info', `risk:${a.id}`, trText(a.text), '/bankroll', tr('Revisar bankroll'));
  if (d?.edition?.sealed) add('ok', 'edition', tr('Edición de hoy sellada: {count} {v}.', { count: d.edition.count, v: d.edition.count === 1 ? tr('señal') : tr('señales') }), '/predictions', tr('Ver señales'));
  else if (d?.edition?.reason) add(d.edition.reason === 'data_stale' ? 'warn' : 'info', 'edition', tr(EDITION_REASON[d.edition.reason] || EDITION_REASON.unavailable), '/methodology', tr('Cómo funciona'));
  const last = d?.record?.lastDay;
  if (last && last.decided > 0) add('info', 'results', tr('Resultados del {day}: {hits} de {decided} señales acertadas{v}.', { day: shortDay(last.day), hits: last.hits, decided: last.decided, v: last.voids ? `, ${trn(last.voids, '{n} anulada', '{n} anuladas')}` : '' }), '/predictions#history-title', tr('Ver historial'));
  if (d?.data?.boxScoresThrough && !d.data.fresh) add('warn', 'data', tr('Estadísticas NBA actualizadas hasta el {boxScoresThrough}. Las cifras recientes pueden no incluir los últimos partidos.', { boxScoresThrough: shortDay(d.data.boxScoresThrough) }));
  if (d?.bankroll && d.bankroll.pendingTickets > 0) add('info', 'tickets', trn(d.bankroll.pendingTickets, '{n} ticket pendiente de liquidar en tu bankroll.', '{n} tickets pendientes de liquidar en tu bankroll.'), '/bankroll', tr('Liquidar'));
  return out;
}

/** Hit rate text that never overstates a small sample. */
export function recordLabel(summary, minSample = 100) {
  if (!summary || !summary.decided) return { value: '—', note: tr('Sin señales liquidadas todavía') };
  return { value: `${summary.hits}/${summary.decided}`, note: summary.decided < minSample ? tr('Muestra pequeña ({decided} de {minSample})', { decided: summary.decided, minSample }) : tr('{v} % de acierto', { v: Math.round((summary.hits / summary.decided) * 100) }) };
}
