// Turns a trend record into a sentence in the visitor's language. The record
// only carries a key and figures; the wording lives in src/lib/i18n.
import { msg, num, tr } from '$lib/i18n';

export const METRICS = { points: msg('puntos'), rebounds: msg('rebotes'), assists: msg('asistencias'), threes: msg('triples'), margin: msg('margen'), win: msg('victorias') };
export const STRENGTH = {
  solid: { label: msg('Firme'), hint: msg('Muestra amplia y muy difícil de explicar por azar.') },
  emerging: { label: msg('En formación'), hint: msg('Apunta a algo real, pero todavía puede ser azar.') },
  anecdotal: { label: msg('Dato histórico'), hint: msg('Ocurrió, pero no es motivo para esperar que se repita.') }
};

/** Last name, keeping suffixes and accents: «Jaren Jackson Jr.» → «Jackson Jr.». */
export function shortName(name) {
  const parts = String(name || '').trim().split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(' ') : parts[0] || '';
}

export function trendText(t) {
  const p = t.params, rising = t.value >= t.baseline.value;
  const base = { subject: t.subject.type === 'player' ? shortName(t.subject.name) : t.subject.name, rival: t.opponent?.name, absent: shortName(p.absent), n: t.sample.n, metric: tr(METRICS[t.metric]), value: num(t.value), usual: num(t.baseline.value) };
  switch (t.textKey) {
    case 'trend.absence_player': return tr(rising ? 'trend.absence_player.up' : 'trend.absence_player.down', base);
    case 'trend.vs_opponent': return tr('trend.vs_opponent', base);
    case 'trend.absence_team': return tr('trend.absence_team', { ...base, record: `${p.wins}-${p.losses}`, recordWith: `${p.winsWith}-${p.lossesWith}` });
    case 'trend.h2h': return tr(p.wins === p.losses ? 'trend.h2h.even' : 'trend.h2h', { ...base, wins: p.wins });
    case 'trend.venue': return tr(t.condition.venue === 'home' ? 'trend.venue.home' : 'trend.venue.away', { ...base, record: `${p.wins}-${p.losses}`, other: `${p.otherWins}-${p.otherLosses}` });
    default: return '';
  }
}
