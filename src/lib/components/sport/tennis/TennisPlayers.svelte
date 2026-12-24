<script>
  import { link, num, pct, tr } from '$lib/i18n';
  import { SPORT_BASE } from '$lib/product/sport-sections.js';
  import { badgeStyle } from '$lib/sports/core/duel-colors.js';
  import SportShell from '../SportShell.svelte';
  import DataTable from '../DataTable.svelte';
  import TourPicker from './TourPicker.svelte';
  import TennisSource from './TennisSource.svelte';
  export let data;
  let find = '';
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // A share of few matches is not ordered above one of many.
  const on = (key, label, title) => ({ key, label, title, show: r => (r[key][1] ? `${pct(r[key][0], 0)} (${r[key][1]})` : '–'), value: r => (r[key][1] >= 5 ? r[key][0] : null) });
  $: rows = data.rows.filter(r => !find || plain(data.faces[r.id].name).includes(plain(find)));
  $: columns = [
    { key: 'titles', label: tr('TÍTULOS'), title: tr('Torneos ganados'), show: r => r.titles, strong: true }, { key: 'won', label: tr('GANADOS'), title: tr('Partidos ganados'), show: r => r.won }, { key: 'n', label: tr('PJ'), title: tr('Partidos jugados'), show: r => r.n },
    { key: 'win', label: tr('% GAN.'), title: tr('Porcentaje de partidos ganados'), show: r => pct(r.win, 0) }, { key: 'sets', label: tr('% SETS'), title: tr('Porcentaje de sets ganados'), show: r => pct(r.sets, 0) },
    on('hard', tr('DURA'), tr('Ganados en pista dura (partidos)')), on('clay', tr('ARCILLA'), tr('Ganados en arcilla (partidos)')), on('grass', tr('HIERBA'), tr('Ganados en hierba (partidos)')),
    { key: 'level', label: tr('NIVEL'), title: tr('Nivel según nuestro modelo'), show: r => num(r.level, 0) }];
</script>
<SportShell sport="tennis" title={tr('Jugadores')} lead={tr('Últimos doce meses en los cuadros principales del circuito {tour}. Toca una columna para ordenar.', { tour: data.tour.name })} query={`?tour=${data.tour.id}`}>
  <div slot="tools" class="sp-pick"><TourPicker {data} /><label>{tr('Buscar jugador')}<input type="search" bind:value={find} autocomplete="off" /></label></div>
  {#key data.tour.id}<DataTable {columns} {rows} limit={30} label={tr('Jugadores')} first={tr('Jugador')} let:row>{@const f = data.faces[row.id]}<a class="who" href={`${link(`${SPORT_BASE.tennis}/tendencias`)}?tour=${data.tour.id}&a=${row.id}&b=${data.rows.find(r => r.rank === (row.rank === 1 ? 2 : 1))?.id ?? data.rows[row === data.rows[0] ? 1 : 0].id}`}><i class="sp-badge" style={badgeStyle(f.color)}>{f.flag ?? '–'}</i><span>{f.name}</span></a></DataTable>{/key}
  <TennisSource slot="source" {data}><p>{tr('Jugadores con {n} partidos o más. No cuenta torneos Challenger, ITF, copas por equipos ni fases previas.', { n: data.min })}</p></TennisSource>
</SportShell>
<style>.who { display: inline-flex; align-items: center; gap: 10px; min-height: var(--tap, 44px); color: inherit; text-decoration: none; } .who:hover span { color: var(--nio-accent); }</style>
