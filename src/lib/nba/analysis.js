// Rule-based reading of a player prop. Every sentence is computed from stored box
// scores; nothing is estimated beyond what the sample shows. It is a structured
// summary of evidence, not a probability and not a recommendation.
import { tr, trn, num, percentSign } from '$lib/i18n';
import { STATS, statValue, hitRate, average, median, sided, seasonGames, defenseFor } from './props.js';

const fmt = n => num(n);
const pct = r => `${Math.round(r * 100)}${percentSign()}`;

/** +1 favours the chosen side, -1 goes against it, 0 is context only. */
function finding(weight, title, text, caution = false) {
  return { weight, title, text, caution };
}

/** Below this share of his usual minutes a game says more about the minutes than about him (injury, ejection, blowout). */
const SHORT_GAME = 0.5;

/**
 * `games` (newest first) must hold every game of the current season: the figures
 * of the season are counted on them, and the page says «esta temporada».
 * @param {{ games: any[], stat: string, side: 'over'|'under', line: number,
 *           opponent: string, home: boolean, defense?: Record<string, any> | null }} input
 */
export function analyseProp({ games, stat, side, line, opponent, home, defense }) {
  const label = tr(STATS[stat].label).toLowerCase();
  const over = side === 'over';
  const towards = side === 'over' ? 1 : -1;
  const season = seasonGames(games);
  const out = [];

  // Games he left early count for the bet, so they stay in every figure; but form
  // and average only weigh when they say the same without them.
  const recent = games.slice(0, 10), usual = median(games.slice(0, 20).map(g => g.minutes)) ?? 0;
  const complete = recent.filter(g => g.minutes >= usual * SHORT_GAME), short = recent.length - complete.length;
  const steady = weigh => { const w = weigh(recent); return !short || weigh(complete) === w ? w : 0; };
  const formWeight = list => { const { rate } = sided(hitRate(list, stat, line), side); return rate >= 0.6 ? 1 : rate != null && rate <= 0.4 ? -1 : 0; };
  const marginWeight = list => { const diff = average(list, stat) - line; return line > 0 && Math.abs(diff) / line < 0.05 ? 0 : Math.sign(diff) === towards ? 1 : -1; };

  // 1. Recent hit rate (L10).
  const l10 = sided(hitRate(games, stat, line, 10), side);
  if (l10.over + l10.under >= 5) {
    out.push(finding(steady(formWeight), tr('Forma reciente'), tr(over ? 'Supera {line} en {hits} de sus últimos {n} partidos ({rate}).' : 'Queda por debajo de {line} en {hits} de sus últimos {n} partidos ({rate}).', { line: fmt(line), hits: l10.hits, n: l10.over + l10.under, rate: pct(l10.rate) })));
  }

  // 2. Margin of the recent average against the line.
  const avg10 = average(games, stat, 10);
  if (avg10 != null && games.length >= 5) {
    const diff = avg10 - line;
    out.push(finding(steady(marginWeight), tr('Promedio frente a la línea'), tr('Promedia {avg10} {label} en L10, {v} {v2} de la línea.', { avg10: fmt(avg10), label, v: fmt(Math.abs(diff)), v2: diff >= 0 ? tr('por encima') : tr('por debajo') })));
  }

  if (short && complete.length >= 5) {
    const h = sided(hitRate(complete, stat, line), side);
    out.push(finding(0, tr('Partidos cortos'), trn(short, over
      ? 'En {n} de sus últimos {total} partidos jugó menos de la mitad de sus minutos habituales. Sin contarlo, promedia {avg} {label} y supera la línea en {hits} de {m}.'
      : 'En {n} de sus últimos {total} partidos jugó menos de la mitad de sus minutos habituales. Sin contarlo, promedia {avg} {label} y queda por debajo de la línea en {hits} de {m}.', over
      ? 'En {n} de sus últimos {total} partidos jugó menos de la mitad de sus minutos habituales. Sin contarlos, promedia {avg} {label} y supera la línea en {hits} de {m}.'
      : 'En {n} de sus últimos {total} partidos jugó menos de la mitad de sus minutos habituales. Sin contarlos, promedia {avg} {label} y queda por debajo de la línea en {hits} de {m}.',
    { total: recent.length, avg: fmt(average(complete, stat)), label, hits: h.hits, m: h.over + h.under }), true));
  }

  // 3. Trend: last 5 against last 20.
  const avg5 = average(games, stat, 5), avg20 = average(games, stat, 20);
  if (avg5 != null && avg20 && games.length >= 10) {
    const ratio = avg5 / avg20;
    if (ratio >= 1.1 || ratio <= 0.9) {
      const up = ratio > 1;
      out.push(finding(up === (side === 'over') ? 1 : -1, up ? tr('Tendencia al alza') : tr('Tendencia a la baja'), tr('Promedia {avg5} en sus últimos 5 frente a {avg20} en los últimos 20.', { avg5: fmt(avg5), avg20: fmt(avg20) })));
    }
  }

  // 4. Tonight's venue, this season.
  const venue = sided(hitRate(season.filter(g => g.home === home), stat, line), side);
  const venueN = venue.over + venue.under;
  if (venueN >= 5) {
    const w = venue.rate >= 0.6 ? 1 : venue.rate <= 0.4 ? -1 : 0;
    out.push(finding(w, home ? tr('Como local') : tr('Como visitante'), tr(over ? 'Supera la línea en {hits} de sus {venueN} partidos {v} esta temporada ({rate}).' : 'Queda por debajo de la línea en {hits} de sus {venueN} partidos {v} esta temporada ({rate}).', { hits: venue.hits, venueN, v: home ? tr('en casa') : tr('fuera'), rate: pct(venue.rate) })));
  }

  // 5. Head-to-head against tonight's opponent, this season.
  const h2h = sided(hitRate(season.filter(g => g.opponent === opponent), stat, line), side);
  const h2hN = h2h.over + h2h.under;
  if (h2hN >= 2) {
    const small = h2hN < 4;
    const w = small ? 0 : h2h.rate >= 0.6 ? 1 : h2h.rate <= 0.4 ? -1 : 0;
    out.push(finding(w, tr('Contra {opponent}', { opponent }), tr(over ? 'Supera la línea en {hits} de {h2hN} enfrentamientos de esta temporada{v}.' : 'Queda por debajo de la línea en {hits} de {h2hN} enfrentamientos de esta temporada{v}.', { hits: h2h.hits, h2hN, v: small ? tr('; muestra demasiado pequeña para pesar') : '' }), small));
  }

  // 6. Opponent defence for this stat.
  const def = defenseFor(defense, opponent, stat);
  if (def) {
    const few = def.games < 8;
    const lenient = def.rank <= 10, strict = def.rank > def.of - 10;
    const w = few ? 0 : lenient ? towards : strict ? -towards : 0;
    out.push(finding(w, tr('Defensa del rival'), tr('{opponent} permite {value} {label} por partido (puesto {rank} de {of}; 1 = el que más permite) en {games} partidos{v}.', { opponent, value: fmt(def.value), label, rank: def.rank, of: def.of, games: def.games, v: few ? tr(', una muestra aún corta') : '' }), few));
  }

  // 7. Minutes trend: fewer minutes undermine overs.
  const min5 = mean(games.slice(0, 5).map(g => g.minutes));
  const minSeason = mean(season.map(g => g.minutes));
  if (min5 != null && minSeason && season.length >= 5) {
    const r = min5 / minSeason;
    if (r <= 0.85 || r >= 1.15) {
      const more = r > 1;
      out.push(finding(more === (side === 'over') ? 1 : -1, more ? tr('Más minutos') : tr('Menos minutos'), tr('Juega {min5} min en sus últimos 5 frente a {minSeason} de media en la temporada.', { min5: fmt(min5), minSeason: fmt(minSeason) })));
    }
  }

  // 8. Volatility (context only).
  const values = games.slice(0, 10).map(g => statValue(g, stat));
  const m = mean(values);
  if (m && values.length >= 8) {
    const cv = Math.sqrt(mean(values.map(v => (v - m) ** 2))) / m;
    if (cv >= 0.4) out.push(finding(0, tr('Rendimiento irregular'), tr('Sus últimos {length} partidos varían mucho (desviación de {v} % sobre su media): cualquier lectura es menos fiable.', { length: values.length, v: Math.round(cv * 100) }), true));
  }

  // 9. Current-season sample size.
  const seasonN = season.length;
  if (seasonN < 5) out.push(finding(0, tr('Temporada corta'), trn(seasonN, 'Solo {n} partido esta temporada; parte de la muestra viene de la anterior, con posibles cambios de equipo o rol.', 'Solo {n} partidos esta temporada; parte de la muestra viene de la anterior, con posibles cambios de equipo o rol.'), true));

  const favour = out.filter(f => f.weight > 0).length;
  const against = out.filter(f => f.weight < 0).length;
  // A clear reading needs breadth (3+ aligned signals) and a margin of 2 over the
  // opposite side; anything less stays 'mixta' rather than overstating thin evidence.
  const reading = favour >= 3 && favour >= against + 2 ? 'favorable' : against >= 3 && against >= favour + 2 ? 'desfavorable' : 'mixta';
  return { findings: out, favour, against, reading };
}

function mean(values) {
  const v = values.filter(Number.isFinite);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
}
