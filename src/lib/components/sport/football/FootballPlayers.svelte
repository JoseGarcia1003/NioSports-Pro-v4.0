<script>
  import { num, pct, tr } from '$lib/i18n';
  import { badgeStyle } from '$lib/sports/core/duel-colors.js';
  import SportShell from '../SportShell.svelte';
  import DataTable from '../DataTable.svelte';
  import LeaguePicker from './LeaguePicker.svelte';
  import FootballSource from './FootballSource.svelte';
  export let data;
  let club = '', find = '';
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  $: clubs = [...new Set(data.players.map(p => p.club))].map(id => data.clubs[id]).sort((a, b) => a.name.localeCompare(b.name));
  $: rows = data.players.filter(p => (!club || p.club === club) && (!find || plain(p.name).includes(plain(find))));
  $: scorers = [{ key: 'goals', label: tr('GOLES'), title: tr('Goles'), show: r => r.goals, strong: true }, { key: 'share', label: tr('% DEL EQUIPO'), title: tr('Parte de los goles de su equipo que marcó él'), show: r => pct(r.share, 0) }, { key: 'teamGoals', label: tr('EQUIPO'), title: tr('Goles del equipo'), show: r => r.teamGoals }];
  $: columns = [{ key: 'goals', label: tr('GOLES'), title: tr('Goles'), show: r => r.goals, strong: true }, { key: 'per90', label: tr('GOLES/90'), title: tr('Goles por cada 90 minutos jugados'), show: r => num(r.per90, 2, 2) }, { key: 'penalties', label: tr('PEN.'), title: tr('Goles de penalti'), show: r => r.penalties }, { key: 'starts', label: tr('TITULAR'), title: tr('Partidos como titular'), show: r => r.starts }, { key: 'games', label: tr('PJ'), title: tr('Partidos jugados'), show: r => r.games }, { key: 'minutes', label: tr('MIN'), title: tr('Minutos jugados'), show: r => num(r.minutes, 0) }];
  $: label = data.squadSeason && `${data.squadSeason}-${String(data.squadSeason + 1).slice(2)}`;
</script>
<SportShell sport="football" title={tr('Jugadores')} lead={tr('Quién marca y qué parte de los goles de su equipo depende de él.')} query={`?league=${data.league.id}`}>
  <div slot="tools" class="sp-pick"><LeaguePicker {data} /></div>
  {#if data.scorers.length}<h2 class="slash">{tr('Goleadores de esta temporada')}</h2>
    <DataTable columns={scorers} rows={data.scorers} id={r => r.name + r.club} label={tr('Goleadores de esta temporada')} first={tr('Jugador')} let:row><span class="who"><i class="sp-badge" style={badgeStyle(data.clubs[row.club].color)}>{data.clubs[row.club].abbr}</i>{row.name}</span></DataTable>{/if}
  {#if data.players.length}
    <section aria-labelledby="full"><h2 id="full" class="slash">{tr('Temporada {season} completa', { season: label })}</h2>
      <p class="sp-muted">{tr('Jugadores con 900 minutos o más. El equipo es el que tenían esa temporada.')}</p>
      <div class="sp-pick filters"><label>{tr('Buscar jugador')}<input type="search" bind:value={find} autocomplete="off" /></label><label>{tr('Equipo')}<select bind:value={club}><option value="">{tr('Todos')}</option>{#each clubs as c}<option value={c.id}>{c.name}</option>{/each}</select></label></div>
      <DataTable {columns} {rows} limit={25} id={r => r.name + r.club} label={tr('Jugadores')} first={tr('Jugador')} let:row><span class="who"><i class="sp-badge" style={badgeStyle(data.clubs[row.club].color)}>{data.clubs[row.club].abbr}</i>{row.name}</span></DataTable>
    </section>
  {:else}<p class="sp-muted gap">{tr('Minutos y alineaciones: por ahora solo Premier League, LaLiga, Serie A, Bundesliga y Ligue 1.')}</p>{/if}
  <FootballSource slot="source" {data} lineups={!!data.players.length} />
</SportShell>
<style>.who { display: inline-flex; align-items: center; gap: 10px; } .filters { margin-bottom: 14px; } .gap { margin-top: 20px; }</style>
