<script>
  import { ArrowRight } from 'lucide-svelte';
  import { clock, day, link, num, pct, tr, trn } from '$lib/i18n';
  import { SPORT_BASE } from '$lib/product/sport-sections.js';
  import SportShell from '../SportShell.svelte';
  import Versus from '../Versus.svelte';
  import FixtureCard from '../FixtureCard.svelte';
  import Meetings from '../Meetings.svelte';
  import MlbSource from './MlbSource.svelte';
  export let data;
  const team = id => data.teams[id], record = id => data.records[id].join('-');
  const trends = g => `${link(`${SPORT_BASE.mlb}/tendencias`)}?away=${g.v}&home=${g.h}`;
  const chances = (g, short) => [{ p: 1 - g.p.homeWin, label: short ? team(g.v).abbr : team(g.v).name, side: 'v' }, { p: g.p.homeWin, label: short ? team(g.h).abbr : team(g.h).name, side: 'h' }];
  const note = g => tr('{v}–{h} carreras esperadas · más de {line}: {over}', { v: num(g.p.runs[0], 1, 1), h: num(g.p.runs[1], 1, 1), line: num(g.p.line, 1, 1), over: pct(g.p.over, 0) });
  $: live = data.today.length > 0;
  $: games = live ? data.today : data.trial;
  $: lead = [...games].sort((a, b) => Math.abs(a.p.homeWin - .5) - Math.abs(b.p.homeWin - .5))[0];
</script>

<SportShell sport="mlb" title={tr('Partidos')} lead={live ? tr('Quién es favorito, cuántas carreras esperamos y por qué.') : tr('No hay partidos: la temporada regular {season} terminó el {date}. Mientras tanto puedes enfrentar a dos equipos y ver qué esperaría el modelo.', { season: data.season, date: day(data.asOf, { day: 'numeric', month: 'long' }) })}>
  <Versus left={{ ...team(lead.v), detail: `${tr('Visitante')} · ${record(lead.v)}` }} right={{ ...team(lead.h), detail: `${tr('Local')} · ${record(lead.h)}` }} label={live ? tr('El cruce más parejo de hoy') : tr('Cruce de prueba entre los mejores balances')} center={live ? clock(lead.startsAt) : ''} chances={chances(lead)} chancesLabel={tr('Probabilidad de victoria')}>
    <a class="go" href={trends(lead)}>{tr('Ver tendencias')} <ArrowRight size={16} aria-hidden="true" /></a>
  </Versus>
  <section aria-labelledby="next"><h2 id="next" class="slash">{live ? tr('Próximos partidos') : tr('Si jugaran hoy')}</h2>
    {#if !live}<p class="sp-muted">{tr('Los ocho mejores balances de {season}, con su abridor más utilizado. No son partidos programados.', { season: data.season })}</p>{/if}
    <div class="cards">{#each games.filter(g => g !== lead) as g (g.v + g.h + (g.startsAt ?? ''))}<FixtureCard href={trends(g)} left={{ ...team(g.v), score: g.score?.[0] }} right={{ ...team(g.h), score: g.score?.[1] }} when={live ? `${day(g.startsAt, { weekday: 'short', day: 'numeric', month: 'short' })} · ${clock(g.startsAt)}` : tr('Cruce de prueba')} chances={chances(g, true)} note={note(g)} />{/each}</div>
  </section>
  <section aria-labelledby="done"><h2 id="done" class="slash">{tr('Última jornada')}</h2>
    <Meetings wide list={data.results.map(g => ({ date: g.date, left: team(g.v).name, right: team(g.h).name, score: g.score, note: g.innings > 9 ? trn(g.innings, '{n} entrada', '{n} entradas') : '' }))} />
  </section>
  <MlbSource slot="source" {data}><p>{tr('Estimación de un modelo propio probado con partidos que no había visto. No usa alineaciones, lesiones ni cuotas, y no la hemos comparado con las casas de apuestas.')}</p></MlbSource>
</SportShell>
<style>
  .go { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 18px; border-radius: 12px; background: #f5c04a; color: #14161a; font-weight: 700; font-size: 14px; text-decoration: none; } .go:hover { background: #ffd77a; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 14px; }
</style>
