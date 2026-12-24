<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { num, tr } from '$lib/i18n';
  import { badgeStyle } from '$lib/sports/core/duel-colors.js';
  import SportShell from '../SportShell.svelte';
  import DataTable from '../DataTable.svelte';
  import LeaguePicker from './LeaguePicker.svelte';
  import FootballSource from './FootballSource.svelte';
  export let data;
  $: label = y => (data.singleYear ? String(y) : `${y}-${String(y + 1).slice(2)}`);
  const r3 = r => r.join('-');
  $: columns = [
    { key: 'p', label: tr('PJ'), title: tr('Partidos jugados'), show: r => r.p }, { key: 'w', label: tr('G||ganados'), title: tr('Ganados'), show: r => r.w }, { key: 'd', label: tr('E||empatados'), title: tr('Empatados'), show: r => r.d }, { key: 'l', label: tr('P||perdidos'), title: tr('Perdidos'), show: r => r.l, low: true },
    { key: 'gf', label: tr('GF'), title: tr('Goles a favor'), show: r => r.gf }, { key: 'ga', label: tr('GC'), title: tr('Goles en contra'), show: r => r.ga, low: true }, { key: 'gd', label: tr('DG'), title: tr('Diferencia de goles'), show: r => (r.gd > 0 ? '+' : '') + num(r.gd), tone: r => (r.gd > 0 ? 'up' : r.gd < 0 ? 'down' : '') },
    { key: 'pts', label: tr('PTS'), title: tr('Puntos'), show: r => r.pts, strong: true },
    { key: 'home', label: tr('CASA'), title: tr('Balance como local: ganados, empatados y perdidos'), show: r => r3(r.home), value: r => 3 * r.home[0] + r.home[1] }, { key: 'away', label: tr('FUERA'), title: tr('Balance como visitante: ganados, empatados y perdidos'), show: r => r3(r.away), value: r => 3 * r.away[0] + r.away[1] },
    { key: 'form', label: tr('ÚLT. 5'), title: tr('Últimos cinco partidos, el más reciente a la derecha'), show: r => r.form.map(f => ({ w: tr('G||ganados'), d: tr('E||empatados'), l: tr('P||perdidos') })[f]).join(' '), value: r => r.form.reduce((s, f) => s + { w: 3, d: 1, l: 0 }[f], 0) }];
</script>
<SportShell sport="football" title={tr('Clasificación')} lead={tr('{league}, temporada {season}. Calculada con los resultados de cada partido.', { league: data.league.name, season: label(data.shown) })} query={`?league=${data.league.id}`}>
  <div slot="tools" class="sp-pick"><LeaguePicker {data} /><label>{tr('Temporada')}<select value={data.shown} on:change={e => goto(`${$page.url.pathname}?league=${data.league.id}&season=${e.currentTarget.value}`, { noScroll: true, keepFocus: true })}>{#each data.seasons as s}<option value={s}>{label(s)}</option>{/each}</select></label></div>
  <DataTable {columns} rows={data.rows} label={tr('Clasificación')} first={tr('Equipo')} let:row><span class="club"><i class="sp-badge" style={badgeStyle(data.clubs[row.id].color)}>{data.clubs[row.id].abbr}</i>{data.clubs[row.id].name}</span></DataTable>
  <FootballSource slot="source" {data}><p>{tr('Orden por puntos, diferencia de goles y goles a favor. Algunas ligas desempatan antes por los partidos entre sí, y no descontamos sanciones de puntos: ante un empate puede haber una diferencia con la tabla oficial.')}</p></FootballSource>
</SportShell>
<style>.club { display: inline-flex; align-items: center; gap: 10px; }</style>
