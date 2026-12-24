<script>
  import { ArrowRight } from 'lucide-svelte';
  import { day, link, num, pct, tr } from '$lib/i18n';
  import { SPORT_BASE } from '$lib/product/sport-sections.js';
  import { pairFaces } from '$lib/sports/tennis/players.js';
  import SportShell from '../SportShell.svelte';
  import Versus from '../Versus.svelte';
  import FixtureCard from '../FixtureCard.svelte';
  import TourPicker from './TourPicker.svelte';
  import TennisSource from './TennisSource.svelte';
  import { LEVEL, ROUND, SURFACE, month, setsText } from './labels.js';

  export let data;
  $: faces = (a, b) => pairFaces(data.faces[a], data.faces[b]);
  const trends = (m, surface) => `${link(`${SPORT_BASE.tennis}/tendencias`)}?tour=${data.tour.id}&a=${m.a}&b=${m.b}&surface=${surface === 'carpet' ? 'hard' : surface}`;
  $: chances = (m, [l, r], short) => (m.p == null ? [] : [{ p: m.p, label: short ? l.abbr : l.name, side: 'v' }, { p: 1 - m.p, label: short ? r.abbr : r.name, side: 'h' }]);
  // Opens with the most even match still to be played, or with the top two of the ranking.
  $: main = data.open.filter(m => m.p != null).sort((x, y) => y.round - x.round || Math.abs(x.p - .5) - Math.abs(y.p - .5))[0] ?? null;
  $: lead = main ?? data.lead;
  $: pair = lead && faces(lead.a, lead.b);
  $: hit = data.finals.filter(m => m.p > .5).length;
</script>

<SportShell sport="tennis" title={tr('Partidos')} lead={tr('Quién llega mejor a cada cruce según su nivel en esa superficie, y qué dijo el modelo antes de las últimas finales.')} query={`?tour=${data.tour.id}`}>
  <div slot="tools" class="sp-pick"><TourPicker {data} /></div>
  {#if lead}
    <Versus left={{ ...pair[0], detail: main ? pair[0].flag : tr('N.º 1 · {points} puntos', { points: num(data.lead.points[0], 0) }) }} right={{ ...pair[1], detail: main ? pair[1].flag : tr('N.º 2 · {points} puntos', { points: num(data.lead.points[1], 0) }) }}
      label={main ? `${main.event.name} · ${tr(ROUND[main.round])}` : tr('Si el número 1 y el número 2 jugaran hoy')} center={tr(SURFACE[main ? main.event.surface : data.lead.surface])} chances={chances(lead, pair)} chancesLabel={tr('Probabilidad de ganar')}>
      <a class="go" href={trends(lead, main ? main.event.surface : data.lead.surface)}>{tr('Ver tendencias')} <ArrowRight size={16} aria-hidden="true" /></a>
    </Versus>
  {/if}
  {#if data.open.length > (main ? 1 : 0)}
    <section aria-labelledby="next"><h2 id="next" class="slash">{tr('Por jugar')}</h2>
      <div class="cards">{#each data.open.filter(m => m !== main) as m (m.a + m.b)}{@const f = faces(m.a, m.b)}<FixtureCard href={trends(m, m.event.surface)} left={f[0]} right={f[1]} when={`${m.event.name} · ${tr(ROUND[m.round])}`} chances={chances(m, f, true)} note={m.p == null ? tr('Sin historial suficiente para estimar') : tr(SURFACE[m.event.surface])} />{/each}</div>
    </section>
  {/if}
  {#if data.next.length}
    <section aria-labelledby="calendar"><h2 id="calendar" class="slash">{tr('Próximos torneos')}</h2>
      {#if !data.open.length}<p class="sp-muted">{tr('Aún no hay cuadros publicados. Los cruces y sus probabilidades aparecen aquí cuando se sortean.')}</p>{/if}
      <ul class="events">{#each data.next as e}<li><span>{day(e.date, { day: 'numeric', month: 'short' })}</span><b>{e.name}</b><small><i class={e.surface} aria-hidden="true"></i>{tr(SURFACE[e.surface])}{e.indoor ? ` · ${tr('bajo techo')}` : ''}{LEVEL[e.level] ? ` · ${tr(LEVEL[e.level])}` : ''}</small></li>{/each}</ul>
    </section>
  {/if}
  <section aria-labelledby="finals"><h2 id="finals" class="slash">{tr('Últimas finales')}</h2>
    <p class="sp-muted">{tr('La probabilidad es la que daba el modelo antes de cada final, con los resultados previos. El ganador va primero; era el favorito en {hit} de {n}.', { hit, n: data.finals.length })}</p>
    <div class="cards">{#each data.finals as m (m.date + m.a)}{@const f = faces(m.a, m.b)}<FixtureCard href={trends(m, m.event.surface)} left={f[0]} right={f[1]} when={`${m.event.name} · ${month(m.date)}`} chances={chances(m, f, true)} note={`${setsText(m)} · ${tr(SURFACE[m.event.surface])}`} />{/each}</div>
  </section>
  <TennisSource slot="source" {data}><p>{tr('Estimación de un modelo propio probado con partidos que no había visto. No conoce lesiones, cansancio ni cuotas, y no la hemos comparado con las casas de apuestas.')}</p></TennisSource>
</SportShell>

<style>
  .go { display: inline-flex; align-items: center; gap: 8px; min-height: var(--tap, 44px); padding: 0 18px; border-radius: 11px; background: var(--nio-gold); color: #14161a; font: 700 15px/1 var(--font-sans); text-decoration: none; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr)); gap: 14px; }
  .events { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 400px), 1fr)); gap: 0 48px; }
  li { display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; gap: 12px; align-items: baseline; padding: 13px 0; border-bottom: 1px solid var(--nio-border); font-size: 15px; }
  li span, li small { color: var(--nio-muted); font-size: 13px; } li b { font-weight: 600; }
  i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; background: #4d8fd6; } i.clay { background: #c8673b; } i.grass { background: #5aa35a; }
</style>
