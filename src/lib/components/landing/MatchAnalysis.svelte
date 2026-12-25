<script>
  import { ArrowRight } from 'lucide-svelte';
  import { clock, day, link, longDay, num, pct, tr } from '$lib/i18n';
  import { SPORT_BASE } from '$lib/product/sport-sections.js';
  import { pairFaces } from '$lib/sports/tennis/players.js';
  import Versus from '$lib/components/sport/Versus.svelte';
  import { chancesOf } from '$lib/components/sport/football/chances.js';
  import { ROUND, SURFACE } from '$lib/components/sport/tennis/labels.js';

  /** A real upcoming match with its estimate (src/lib/server/featured.js). */
  export let match;
  $: football = match.sport === 'football';
  $: place = s => (s.rank ? tr('{rank}.º con {pts} puntos', { rank: s.rank, pts: s.pts }) : '');
  $: faces = football ? null : pairFaces(match.faces[match.a], match.faces[match.b]);
  $: left = football ? { ...match.home, detail: [tr('Local'), place(match.home)].filter(Boolean).join(' · ') } : { ...faces[0], detail: faces[0].flag };
  $: right = football ? { ...match.away, detail: [tr('Visitante'), place(match.away)].filter(Boolean).join(' · ') } : { ...faces[1], detail: faces[1].flag };
  $: chances = football ? chancesOf(match.result, match.home.name, match.away.name) : [{ p: match.p, label: left.name, side: 'v' }, { p: 1 - match.p, label: right.name, side: 'h' }];
  $: center = football ? (match.startsAt ? `${day(match.startsAt, { weekday: 'short', day: 'numeric', month: 'short' })} · ${clock(match.startsAt)}` : day(match.date, { weekday: 'short', day: 'numeric', month: 'short' })) : tr(SURFACE[match.event.surface]);
  $: href = football ? `${link(`${SPORT_BASE.football}/tendencias`)}?league=${match.league.id}&home=${match.home.id}&away=${match.away.id}`
    : `${link(`${SPORT_BASE.tennis}/tendencias`)}?tour=${match.tour.id}&a=${match.a}&b=${match.b}&surface=${match.event.surface === 'carpet' ? 'hard' : match.event.surface}`;
  $: h2h = football ? match.meetings : null;
  $: reasons = !football ? [] : [
    [tr('Goles esperados'), `${num(match.expected[0], 1, 1)}–${num(match.expected[1], 1, 1)}`, tr('Más de 2,5 goles: {p}', { p: pct(match.over25, 0) })],
    [tr('{team} en casa', { team: match.home.name }), `${num(match.goals[0].gf, 1, 1)}–${num(match.goals[0].ga, 1, 1)}`, tr('Goles a favor y en contra por partido, últimos {n}', { n: match.goals[0].n })],
    [tr('{team} fuera', { team: match.away.name }), `${num(match.goals[1].gf, 1, 1)}–${num(match.goals[1].ga, 1, 1)}`, tr('Goles a favor y en contra por partido, últimos {n}', { n: match.goals[1].n })],
    ...(h2h.n ? [[tr('Entre ellos'), `${h2h.home}-${h2h.n - h2h.home - h2h.away}-${h2h.away}`, tr('Ganados por {home}, empates y ganados por {away}. Es historia: casi nunca se repite.', { home: match.home.name, away: match.away.name })]] : [])];
</script>

<section class="analysis" aria-labelledby="analysis-title">
  <h2 id="analysis-title">{tr('Un análisis real, sin registrarte')}</h2>
  <Versus {left} {right} level={3} label={football ? match.league.name : `${match.event.name} · ${tr(ROUND[match.round])}`} {center} {chances} chancesLabel={football ? tr('Probabilidad de cada resultado') : tr('Probabilidad de ganar')} />
  {#if reasons.length}
    <dl>{#each reasons as [label, value, hint]}<div><dt>{label}</dt><dd class="value">{value}</dd><dd>{hint}</dd></div>{/each}</dl>
  {/if}
  <div class="foot">
    <a class="more" {href}>{tr('Ver el análisis completo')} <ArrowRight size={16} aria-hidden="true" /></a>
    <p>{tr('Estimación de un modelo en prueba con resultados hasta el {date}. No incluye bajas ni cuotas.', { date: longDay(match.asOf) })} <a href={link('/transparencia')}>{tr('Cuánto acertamos')}</a></p>
  </div>
</section>

<style>
  .analysis { padding-bottom: 72px; font-variant-numeric: tabular-nums; }
  h2 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(32px, 4vw, 52px); line-height: .95; margin: 0 0 20px; text-wrap: balance; }
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 24px 36px; margin: 28px 0 0; }
  dl div { display: grid; grid-template-rows: auto auto 1fr; align-content: start; gap: 4px; }
  dt { font-size: 15px; font-weight: 600; }
  dd { margin: 0; font-size: 14px; line-height: 1.5; color: var(--nio-muted); }
  .value { font: 800 42px/1 var(--font-display); color: var(--nio-ink); }
  .foot { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 28px; margin-top: 28px; }
  .foot p { flex: 1 1 320px; margin: 0; font-size: 14px; line-height: 1.55; color: var(--nio-muted); }
  .foot p a { color: var(--nio-accent); }
  .more { display: inline-flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 20px; border: 1px solid var(--nio-border); border-radius: 12px; background: var(--nio-surface); color: var(--nio-ink); font-size: 15px; font-weight: 600; text-decoration: none; }
  .more:hover { border-color: var(--nio-gold); }
  a:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; }
  @media (max-width: 900px) { .analysis { padding-bottom: 52px; } }
  @media (max-width: 520px) { dl { grid-template-columns: 1fr 1fr; gap: 20px; } .value { font-size: 34px; } .more { width: 100%; justify-content: center; } }
</style>
