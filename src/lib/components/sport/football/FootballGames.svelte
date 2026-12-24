<script>
  import { ArrowRight } from 'lucide-svelte';
  import { clock, day, link, num, pct, tr } from '$lib/i18n';
  import { SPORT_BASE } from '$lib/product/sport-sections.js';
  import SportShell from '../SportShell.svelte';
  import Versus from '../Versus.svelte';
  import FixtureCard from '../FixtureCard.svelte';
  import Meetings from '../Meetings.svelte';
  import LeaguePicker from './LeaguePicker.svelte';
  import FootballSource from './FootballSource.svelte';
  import { chancesOf } from './chances.js';

  export let data;
  const club = id => data.clubs[id];
  const when = g => (g.startsAt ? `${day(g.startsAt, { weekday: 'short', day: 'numeric', month: 'short' })} · ${clock(g.startsAt)}` : day(g.date, { weekday: 'short', day: 'numeric', month: 'short' }));
  const trends = g => `${link(`${SPORT_BASE.football}/tendencias`)}?league=${data.league.id}&home=${g.h}&away=${g.a}`;
  // Opens with the most even match of the round.
  $: lead = [...data.upcoming].filter(g => g.p).sort((a, b) => Math.abs(a.p.home - a.p.away) - Math.abs(b.p.home - b.p.away))[0];
  $: rest = data.upcoming.filter(g => g !== lead);
</script>

<SportShell sport="football" title={tr('Partidos')} lead={tr('Probabilidad de cada resultado, goles esperados y de dónde salen.')} query={`?league=${data.league.id}`}>
  <form slot="tools" class="sp-pick"><LeaguePicker {data} /></form>
  {#if lead}
    <Versus left={{ ...club(lead.h), detail: tr('Local') }} right={{ ...club(lead.a), detail: tr('Visitante') }} label={tr('El cruce más parejo de la jornada')} center={when(lead)} chances={chancesOf(lead.p, club(lead.h).name, club(lead.a).name)} chancesLabel={tr('Probabilidad de cada resultado')}>
      <a class="go" href={trends(lead)}>{tr('Ver tendencias')} <ArrowRight size={16} aria-hidden="true" /></a>
    </Versus>
    <section aria-labelledby="next"><h2 id="next" class="slash">{tr('Próximos partidos')}</h2>
      <div class="cards">{#each rest as g (g.h + g.a)}<FixtureCard href={trends(g)} left={club(g.h)} right={club(g.a)} when={when(g)} chances={g.p ? chancesOf(g.p, tr('1||quiniela'), tr('2||quiniela'), true) : []}
        note={g.p ? tr('{h}–{a} goles esperados · más de 2,5: {over}', { h: num(g.p.expected[0], 1, 1), a: num(g.p.expected[1], 1, 1), over: pct(g.p.over25, 0) }) : tr('Sin historial suficiente para estimar')} />{/each}</div>
      <p class="sp-muted after">{tr('Fechas del calendario publicado al inicio de la temporada; la liga puede mover días y horas.')}</p>
    </section>
  {:else}<p class="sp-muted">{tr('{league} no tiene partidos en el calendario publicado. Puedes comparar dos equipos en Tendencias o elegir otra liga.', { league: data.league.name })}</p>{/if}
  <section aria-labelledby="done"><h2 id="done" class="slash">{tr('Últimos resultados')}</h2>
    <Meetings wide list={data.results.map(m => ({ date: m.date, left: club(m.h).name, right: club(m.a).name, score: m.score }))} />
  </section>
  <FootballSource slot="source" {data}><p>{tr('Estimación de un modelo propio probado con partidos que no había visto. No usa alineaciones, lesiones ni cuotas, y no la hemos comparado con las casas de apuestas.')}</p></FootballSource>
</SportShell>

<style>
  .go { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 18px; border-radius: 12px; background: #f5c04a; color: #14161a; font-weight: 700; font-size: 14px; text-decoration: none; }
  .go:hover { background: #ffd77a; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 14px; }
  .after { margin-top: 16px; }
</style>
