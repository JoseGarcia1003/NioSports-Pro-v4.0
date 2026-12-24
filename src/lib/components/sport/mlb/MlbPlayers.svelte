<script>
  import { msg, num, pct, tr } from '$lib/i18n';
  import { badgeStyle } from '$lib/sports/core/duel-colors.js';
  import SportShell from '../SportShell.svelte';
  import DataTable from '../DataTable.svelte';
  import MlbSource from './MlbSource.svelte';
  export let data;
  const HAND = { L: msg('zurdo'), R: msg('diestro'), B: msg('ambidiestro') };
  let view = 'bat', club = '', find = '';
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), three = x => num(x, 3, 3).replace(/^0(?=[.,])/, '');
  $: rows = data[view].filter(p => (!club || p.team === club) && (!find || plain(p.name).includes(plain(find))));
  $: columns = view === 'bat'
    ? [{ key: 'tb', label: tr('BASES'), title: tr('Bases totales'), show: r => r.tb, strong: true }, { key: 'tbg', label: tr('BASES/PJ'), title: tr('Bases totales por partido'), show: r => num(r.tbg, 2, 2) }, { key: 'avg', label: 'AVG', title: tr('Hits por turno al bate'), show: r => three(r.avg) }, { key: 'slg', label: 'SLG', title: tr('Bases por turno al bate'), show: r => three(r.slg) }, { key: 'hr', label: 'HR', title: tr('Jonrones'), show: r => r.hr }, { key: 'h', label: 'H', title: tr('Hits'), show: r => r.h }, { key: 'bbp', label: '% BB', title: tr('Turnos que terminan en base por bolas'), show: r => pct(r.bbp, 1) }, { key: 'kp', label: '% K', title: tr('Turnos que terminan en ponche'), show: r => pct(r.kp, 1), low: true }, { key: 'games', label: tr('PJ'), title: tr('Partidos jugados'), show: r => r.games }]
    : [{ key: 'era', label: 'ERA', title: tr('Carreras limpias por 9 entradas (ERA)'), show: r => num(r.era, 2, 2), strong: true, low: true }, { key: 'whip', label: 'WHIP', title: tr('Corredores por entrada (WHIP)'), show: r => num(r.whip, 2, 2), low: true }, { key: 'k9', label: 'K/9', title: tr('Ponches por 9 entradas'), show: r => num(r.k9, 1, 1) }, { key: 'bb9', label: 'BB/9', title: tr('Bases por bolas por 9 entradas'), show: r => num(r.bb9, 1, 1), low: true }, { key: 'kStart', label: tr('K/SALIDA'), title: tr('Ponches por salida'), show: r => num(r.kStart, 1, 1) }, { key: 'hr', label: 'HR', title: tr('Jonrones permitidos'), show: r => r.hr, low: true }, { key: 'innings', label: tr('ENT.'), title: tr('Entradas lanzadas como abridor'), show: r => num(r.innings, 0) }, { key: 'starts', label: tr('SALIDAS'), title: tr('Salidas como abridor'), show: r => r.starts }];
</script>
<SportShell sport="mlb" title={tr('Jugadores')} lead={tr('Bateadores y abridores de la temporada {season}. Toca una columna para ordenar.', { season: data.season })}>
  <div class="sp-pick filters"><div class="sp-segment" role="group" aria-label={tr('Jugadores')}><button type="button" aria-pressed={view === 'bat'} on:click={() => (view = 'bat')}>{tr('Bateadores')}</button><button type="button" aria-pressed={view === 'arm'} on:click={() => (view = 'arm')}>{tr('Abridores')}</button></div>
    <label>{tr('Buscar jugador')}<input type="search" bind:value={find} autocomplete="off" /></label><label>{tr('Equipo')}<select bind:value={club}><option value="">{tr('Todos')}</option>{#each Object.values(data.teams).sort((a, b) => a.name.localeCompare(b.name)) as t}<option value={t.id}>{t.name}</option>{/each}</select></label></div>
  {#key view}<DataTable {columns} {rows} limit={30} label={tr('Jugadores')} first={tr('Jugador')} let:row><span class="who"><i class="sp-badge" style={badgeStyle(data.teams[row.team].color)}>{data.teams[row.team].abbr}</i><span>{row.name}<small>{tr(HAND[row.bats ?? row.throws] ?? '')}</small></span></span></DataTable>{/key}
  <MlbSource slot="source" {data}><p>{tr('Bateadores con {pa} turnos o más; lanzadores con {starts} salidas o más, solo lo que hicieron como abridores.', { pa: data.minPa, starts: data.minStarts })}</p></MlbSource>
</SportShell>
<style>.who { display: inline-flex; align-items: center; gap: 10px; } .who small { display: block; font-size: 12px; font-weight: 500; color: var(--nio-muted); } .filters { margin-bottom: 16px; }</style>
