<script>
  import { num, pct, tr } from '$lib/i18n';
  import { badgeStyle } from '$lib/sports/core/duel-colors.js';
  import SportShell from '../SportShell.svelte';
  import DataTable from '../DataTable.svelte';
  import ModelCheck from '../ModelCheck.svelte';
  import MlbSource from './MlbSource.svelte';
  export let data;
  const signed = x => (x > 0 ? '+' : '') + pct(x, 1), tone = (x, low) => (Math.abs(x) < .01 ? '' : x > 0 !== !!low ? 'up' : 'down');
  $: columns = [{ key: 'batting', label: tr('BATEO'), title: tr('Carreras que suma o resta su bateo frente a uno medio'), show: r => signed(r.batting), tone: r => tone(r.batting), strong: true }, { key: 'bullpen', label: tr('RELEVO'), title: tr('Carreras que su relevo permite de más o de menos'), show: r => signed(r.bullpen), tone: r => tone(r.bullpen, true), low: true, strong: true }, { key: 'runs', label: tr('CF/PJ'), title: tr('Carreras a favor por partido'), show: r => num(r.runs, 2, 2) }, { key: 'against', label: tr('CC/PJ'), title: tr('Carreras en contra por partido'), show: r => num(r.against, 2, 2), low: true }, { key: 'over', label: tr('+8,5'), title: tr('Partidos con más de 8,5 carreras'), show: r => pct(r.over, 0) }, { key: 'diff', label: tr('DIF'), title: tr('Diferencia de carreras'), show: r => (r.diff > 0 ? '+' : '') + num(r.diff, 0) }];
  $: parks = [{ key: 'effect', label: tr('EFECTO'), title: tr('Carreras que suma o resta frente a un estadio medio'), show: r => signed(r.effect), strong: true, tone: r => tone(r.effect) }, { key: 'runs', label: tr('CARRERAS'), title: tr('Carreras por partido, los dos equipos, desde 2021'), show: r => num(r.runs, 1, 1) }, { key: 'games', label: tr('PJ'), title: tr('Partidos jugados'), show: r => num(r.games, 0) }];
</script>
<SportShell sport="mlb" title={tr('Estadísticas')} lead={tr('Cuánto suma cada bateo, cada relevo y cada estadio, según nuestro modelo.')}>
  <DataTable {columns} rows={[...data.rows].sort((a, b) => b.batting - a.batting)} label={tr('Estadísticas de equipos')} first={tr('Equipo')} let:row><span class="club"><i class="sp-badge" style={badgeStyle(data.teams[row.id].color)}>{data.teams[row.id].abbr}</i>{data.teams[row.id].name}</span></DataTable>
  <section aria-labelledby="parks"><h2 id="parks" class="slash">{tr('Estadios')}</h2><p class="sp-muted">{tr('Es la tendencia más estable que encontramos en béisbol: de un año al siguiente se mantiene el {p} de la diferencia.', { p: pct(data.evidence.kinds.park.share, 0) })}</p>
    <DataTable columns={parks} rows={data.parks} limit={10} label={tr('Estadios')} first={tr('Estadio')} let:row><span class="club"><i class="sp-badge" style={badgeStyle(data.teams[row.id].color)}>{data.teams[row.id].abbr}</i>{row.name}</span></DataTable></section>
  <ModelCheck model="1.0.0" heads={[tr('Temporada'), tr('Partidos'), tr('Acierta el favorito'), tr('Error del modelo'), tr('Error de la referencia'), tr('Error en +8,5')]} rows={data.evaluation.tests.map(t => [String(t.season), num(t.games, 0), pct(t.winner.favouriteWon, 0), num(t.winner.logLoss, 3, 3), num(t.winner.referenceLogLoss, 3, 3), num(t.total85.logLoss, 3, 3)])}>
    {tr('Lo entrenamos con 2022-2024 y lo probamos con dos temporadas que no había visto. El error es la pérdida logarítmica: cuanto más bajo, mejor. La mejora es pequeña porque en béisbol casi todos los partidos están cerca del 50 %.')}
  </ModelCheck>
  <MlbSource slot="source" {data} />
</SportShell>
<style>.club { display: inline-flex; align-items: center; gap: 10px; }</style>
