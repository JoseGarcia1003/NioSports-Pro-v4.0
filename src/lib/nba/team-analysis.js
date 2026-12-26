// Reading of a team market (game total or one team's points) against a line.
// Each reason says how often games like it went over a neutral line in four
// seasons (team-line-evidence.json): most trends weigh little, and it shows.
import { tr, num, pct } from '$lib/i18n';
import { mean, rateVs } from './team-props.js';
import { sided } from './props.js';
import measured from './team-line-evidence.json' with { type: 'json' };

export const EVIDENCE = measured;
/** Share of right calls that breaks even at the usual price (1.91). A fact counts for a side only when past games like it landed there more often. */
export const BREAK_EVEN = 0.524;

/** Games like this one: how many, and the share that landed on the chosen side. */
export function pastCases(kind, share, side = 'over') {
  const k = measured.kinds[kind];
  const cell = k && share != null ? (share >= 0.6 ? k.hi : share <= 0.4 ? k.lo : k.mid) : null;
  return cell ? { n: cell[0], rate: side === 'under' ? 1 - cell[1] : cell[1] } : null;
}

/**
 * @param {{ market: 'total'|'team', period: string, side: 'over'|'under', line: number, team?: string, rival?: string,
 *   own: any[], other: any[], season?: any[] | null, home?: boolean, tired?: boolean|null, rivalTired?: boolean|null, meetings?: any[],
 *   model?: { mean: number, chance: number, proven: boolean } | null }} input
 *   own/other: last 20 games of each team newest first; season: all of the team's this season. Already seen through the period (forPeriod).
 * @returns {{ findings: { id: string, weight: number, title: string, text: string, past: {n:number, rate:number}|null }[], favour: number, against: number }}
 */
export function analyseTeamLine({ market, period, side, line, team, rival, own, other, season = null, home, tired = null, rivalTired = null, meetings = [], model = null }) {
  const out = [];
  // Past cases were measured on full games only: by period the facts are shown, not counted.
  const add = (id, kind, share, title, text) => {
    const past = period === 'game' ? pastCases(kind, share, side) : null;
    out.push({ id, weight: !past ? 0 : past.rate > BREAK_EVEN ? 1 : 1 - past.rate > BREAK_EVEN ? -1 : 0, title, text, past });
  };
  const over = side === 'over';
  const count = values => sided(rateVs(values, line), side);
  const shareOver = values => rateVs(values, line).rate;
  const said = h => ({ hits: h.hits, n: h.over + h.under, line: num(line) });

  if (model) out.push({ id: 'model', weight: model.chance >= 0.55 ? 1 : model.chance <= 0.45 ? -1 : 0, title: tr('Modelo'), past: null,
    text: tr(over ? 'Espera {mean} puntos y da {p} a superar {line}.' : 'Espera {mean} puntos y da {p} a quedar por debajo de {line}.', { mean: num(model.mean, 1, 1), p: pct(model.chance, 0), line: num(line) }) + (model.proven ? '' : ` ${tr('En este mercado aún no mejora al promedio de la liga.')}`) });

  if (market === 'total') {
    const recent = [...own.slice(0, 20), ...other.slice(0, 20)].map(g => g.total);
    if (recent.length >= 10) add('recent', 'total_l20', shareOver(recent), tr('Últimos 20 de cada equipo'), tr(over ? '{hits} de {n} partidos superaron {line}.' : '{hits} de {n} partidos quedaron por debajo de {line}.', said(count(recent))));
  } else {
    const scored = own.slice(0, 10).map(g => g.pf), allowed = other.slice(0, 10).map(g => g.pa);
    if (scored.length >= 5) add('recent', 'team_l10', shareOver(scored), tr('Anotación reciente'), tr(over ? '{team} superó {line} en {hits} de sus últimos {n}; promedia {avg}.' : '{team} quedó por debajo de {line} en {hits} de sus últimos {n}; promedia {avg}.', { ...said(count(scored)), team, avg: num(mean(scored), 1, 1) }));
    if (allowed.length >= 5) add('rival', 'team_rival', shareOver(allowed), tr('Defensa del rival'), tr(over ? 'A {rival} le superaron {line} en {hits} de sus últimos {n}; permite {avg}.' : 'A {rival} le anotaron menos de {line} en {hits} de sus últimos {n}; permite {avg}.', { ...said(count(allowed)), rival, avg: num(mean(allowed), 1, 1) }));
    if (home != null) add('court', 'team_home', home ? 1 : 0, home ? tr('Juega en casa') : tr('Juega fuera'), home ? tr('Los equipos locales anotan algo más de lo que promedian.') : tr('Los equipos visitantes anotan algo menos de lo que promedian.'));
    if (rivalTired) add('rest', 'team_rival_tired', 1, tr('Rival sin descanso'), tr('{team} jugó el día anterior.', { team: rival }));
    if (tired) add('tired', 'team_tired', 1, tr('Llega sin descanso'), tr('{team} jugó el día anterior.', { team }));
    const venue = (season?.length ? season : own).filter(g => g.home === home).map(g => g.pf);
    if (venue.length >= 5) add('venue', 'team_venue', shareOver(venue), home ? tr('Sus partidos en casa') : tr('Sus partidos fuera'), tr(over ? 'Superó {line} en {hits} de {n}.' : 'Quedó por debajo de {line} en {hits} de {n}.', said(count(venue))));
  }
  const met = meetings.map(g => (market === 'total' ? g.total : g.pf));
  if (met.length >= 2) {
    add('h2h', market === 'total' ? 'total_h2h' : 'team_h2h', shareOver(met), tr('Entre ellos'), tr(over ? 'Se superó {line} en {hits} de {n} enfrentamientos, de varias temporadas.' : 'No se llegó a {line} en {hits} de {n} enfrentamientos, de varias temporadas.', said(count(met))));
  }
  return { findings: out, favour: out.filter(f => f.weight > 0).length, against: out.filter(f => f.weight < 0).length };
}
