// Sentences of the football, baseball and tennis trends. Uses the shared ones
// where they fit; records are written as each sport writes them.
import { msg, num, pct, tr } from '$lib/i18n';
export const SPORT_METRICS = { goals: msg('goles por partido'), points_per_match: msg('puntos por partido'), hits: msg('hits'), bases: msg('bases'), strikeouts: msg('ponches'), win: msg('victorias'), margin: msg('margen') };
const ON_SURFACE = { hard: msg('{subject} va {record} en pista dura; en el resto, {other}'), clay: msg('{subject} va {record} en arcilla; en el resto, {other}'), grass: msg('{subject} va {record} en hierba; en el resto, {other}') };
export function sportTrendText(t) {
  const p = t.params, subject = t.subject.name, rival = t.opponent?.name, n = t.sample.n;
  switch (t.kind) {
    case 'h2h': return tr((p.even ?? 2 * p.wins === n) ? 'trend.h2h.even' : 'trend.h2h', { subject, rival, n, wins: p.wins });
    case 'venue': return tr(t.condition.venue === 'home' ? 'trend.venue.home' : 'trend.venue.away', { subject, record: p.record, other: p.other });
    case 'surface': return tr(ON_SURFACE[t.condition.surface], { subject, record: p.record, other: p.other });
    case 'decider': return tr('{subject} va {record} en partidos que llegan al último set; en el resto, {other}', { subject, record: p.record, other: p.other });
    case 'tiebreak': return tr('{subject} va {record} en desempates (tie-breaks); en los demás sets, {other}', { subject, record: p.record, other: p.other });
    case 'form': return tr('{subject} va {record} en sus últimos {n}; antes, {other}', { subject, n, record: p.record, other: p.other });
    case 'absence_team': return tr('trend.absence_team', { subject, absent: p.absent, record: p.record, recordWith: p.recordWith });
    case 'absence_player': return tr(t.value >= t.baseline.value ? 'trend.absence_player.up' : 'trend.absence_player.down', { subject, absent: p.absent, usual: num(t.baseline.value, 2), value: num(t.value, 2), metric: tr(SPORT_METRICS[t.metric]) });
    default: return tr('{subject} gana el {value} de estos partidos y el {usual} del resto', { subject, value: pct(t.value, 0), usual: pct(t.baseline.value, 0) });
  }
}
