<script>
  import { num, pct, tr } from '$lib/i18n';
  import { badgeStyle } from '$lib/sports/core/duel-colors.js';
  import SportShell from '../SportShell.svelte';
  import DataTable from '../DataTable.svelte';
  import ModelCheck from '../ModelCheck.svelte';
  import TourPicker from './TourPicker.svelte';
  import TennisSource from './TennisSource.svelte';
  export let data;
  let view = 'level';
  const level = (key, label, title) => ({ key, label, title, show: r => num(r[key], 0) });
  const rate = (key, label, title) => ({ key, label, title, show: r => (r[key][1] ? `${pct(r[key][0], 0)} (${r[key][1]})` : '–'), value: r => (r[key][1] >= 8 ? r[key][0] : null) });
  $: columns = view === 'level'
    ? [{ ...level('all', tr('NIVEL'), tr('Media de las tres superficies, según su peso en el calendario')), strong: true }, level('hard', tr('DURA'), tr('Nivel en pista dura')), level('clay', tr('ARCILLA'), tr('Nivel en arcilla')), level('grass', tr('HIERBA'), tr('Nivel en hierba')),
      { key: 'spread', label: tr('MEJOR EN'), title: tr('Superficie en la que más supera su media'), show: r => { const [s, gap] = best(r); return gap < 15 ? '–' : `${{ hard: tr('Dura'), clay: tr('Arcilla'), grass: tr('Hierba') }[s]} +${num(gap, 0)}`; }, value: r => best(r)[1] }]
    : [rate('decider', tr('ÚLTIMO SET'), tr('Ganados de los que llegan al último set (partidos)')), rate('tiebreak', tr('DESEMPATES'), tr('Desempates (tie-breaks) ganados (jugados)')), rate('comeback', tr('REMONTADAS'), tr('Ganados tras perder el primer set (partidos)')), { key: 'games', label: tr('% JUEGOS'), title: tr('Porcentaje de juegos ganados'), show: r => pct(r.games, 1), strong: true }];
  const best = r => { const mean = (r.hard + r.clay + r.grass) / 3; return ['hard', 'clay', 'grass'].map(s => [s, r[s] - mean]).sort((a, b) => b[1] - a[1])[0]; };
  const cells = t => [num(t.matches, 0), pct(t.favouriteWon, 1), num(t.logLoss, 3, 3), num(t.referenceLogLoss, 3, 3)];
</script>
<SportShell sport="tennis" title={tr('Estadísticas')} lead={tr('Nivel de cada jugador por superficie y cómo responde cuando el partido se aprieta.')} query={`?tour=${data.tour.id}`}>
  <div slot="tools" class="sp-pick"><TourPicker {data} /></div>
  <div class="sp-segment" role="group" aria-label={tr('Estadísticas')}><button type="button" aria-pressed={view === 'level'} on:click={() => (view = 'level')}>{tr('Nivel por superficie')}</button><button type="button" aria-pressed={view === 'tight'} on:click={() => (view = 'tight')}>{tr('Partidos apretados')}</button></div>
  {#if view === 'tight'}<p class="sp-muted note">{tr('Últimos dos años. Describe lo que pasó: al medirlo, ganar desempates o remontar no se mantiene de una temporada a la siguiente.')}</p>{/if}
  {#key view + data.tour.id}<DataTable {columns} rows={data.rows} limit={30} label={tr('Estadísticas')} first={tr('Jugador')} let:row>{@const f = data.faces[row.id]}<span class="who"><i class="sp-badge" style={badgeStyle(f.color)}>{f.flag ?? '–'}</i>{f.name}</span></DataTable>{/key}
  <ModelCheck model="1.0.0" heads={[tr('Temporada'), tr('Partidos'), tr('Acierta el favorito'), tr('Error del modelo'), tr('Error de la referencia')]} rows={[...data.evaluation.tests.map(t => [String(t.season), ...cells(t)]), [tr('Solo {tour}', { tour: data.tour.name }), ...cells(data.evaluation.own)]]}>
    {tr('Fijamos sus ajustes con 2018-2022 y después lo probamos con partidos que no había visto, de ATP y WTA. El error es la pérdida logarítmica: cuanto más bajo, mejor. La referencia da siempre al favorito la misma probabilidad: la frecuencia con la que ganaban antes de 2023.')}
  </ModelCheck>
  <TennisSource slot="source" {data} />
</SportShell>
<style>.who { display: inline-flex; align-items: center; gap: 10px; } .note { margin-top: 12px; }</style>
