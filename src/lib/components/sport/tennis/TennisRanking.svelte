<script>
  import { longDay, num, tr } from '$lib/i18n';
  import { badgeStyle } from '$lib/sports/core/duel-colors.js';
  import { countryColor } from '$lib/sports/tennis/players.js';
  import SportShell from '../SportShell.svelte';
  import DataTable from '../DataTable.svelte';
  import TourPicker from './TourPicker.svelte';
  import TennisSource from './TennisSource.svelte';
  export let data;
  $: official = [
    { key: 'points', label: tr('PUNTOS'), title: tr('Puntos del ranking oficial'), show: r => num(r.points, 0), strong: true }, { key: 'model', label: tr('MODELO'), title: tr('Puesto según nuestro modelo'), show: r => (r.model ? tr('{n}.º', { n: r.model }) : '–'), low: true },
    { key: 'gap', label: tr('DIF.'), title: tr('Puestos que gana o pierde en nuestro modelo'), show: r => (r.model == null ? '–' : r.rank === r.model ? '=' : `${r.rank > r.model ? '+' : '−'}${Math.abs(r.rank - r.model)}`), tone: r => (r.model == null || r.rank === r.model ? '' : r.rank > r.model ? 'up' : 'down'), value: r => (r.model == null ? null : r.rank - r.model) },
    { key: 'won', label: tr('G-P {year}', { year: data.year }), title: tr('Ganados y perdidos en la temporada'), show: r => `${r.won}-${r.lost}` }, { key: 'titles', label: tr('TÍTULOS'), title: tr('Torneos ganados'), show: r => r.titles }];
  $: model = [{ key: 'all', label: tr('NIVEL'), title: tr('Media de las tres superficies, según su peso en el calendario'), show: r => num(r.all, 0), strong: true }];
</script>
<SportShell sport="tennis" title={tr('Ranking')} lead={tr('Los veinte primeros del ranking {tour} al {date} y el orden que da nuestro modelo.', { tour: data.tour.name, date: longDay(data.rankedAt) })} query={`?tour=${data.tour.id}`}>
  <div slot="tools" class="sp-pick"><TourPicker {data} /></div>
  <div class="grid">
    <section aria-labelledby="official"><h2 id="official" class="slash">{tr('Ranking oficial')}</h2>
      <DataTable columns={official} rows={data.rows} label={tr('Ranking oficial')} first={tr('Jugador')} let:row><span class="who"><i class="sp-badge" style={badgeStyle(data.faces[row.id]?.color ?? countryColor(row.country))}>{data.faces[row.id]?.flag ?? row.country ?? '–'}</i>{data.faces[row.id]?.name ?? row.player}</span></DataTable>
    </section>
    <section aria-labelledby="model"><h2 id="model" class="slash">{tr('Según el modelo')}</h2>
      <DataTable columns={model} rows={data.model} limit={20} sortable={false} label={tr('Según el modelo')} first={tr('Jugador')} let:row><span class="who"><i class="sp-badge" style={badgeStyle(data.faces[row.id].color)}>{data.faces[row.id].flag ?? '–'}</i>{data.faces[row.id].name}</span></DataTable>
    </section>
  </div>
  <TennisSource slot="source" {data}><p>{tr('El ranking oficial suma puntos de los últimos doce meses. El modelo mide contra quién ganó y perdió cada uno, por eso pueden diferir.')}</p></TennisSource>
</SportShell>
<style>
  .who { display: inline-flex; align-items: center; gap: 10px; }
  .grid { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: 0 56px; } .grid section { margin-top: 12px; }
  @media (max-width: 960px) { .grid { grid-template-columns: minmax(0, 1fr); } .grid section + section { margin-top: 38px; } }
</style>
