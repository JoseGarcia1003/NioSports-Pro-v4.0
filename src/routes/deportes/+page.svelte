<script>
  import { tr, link } from '$lib/i18n';
  import { ArrowUpRight } from 'lucide-svelte';
  import { STATE_LABEL, KIND_LABEL, SPORT_HREF } from '$lib/product/sports-hub.js';
  import { modelLabel } from '$lib/product/labels.js';

  // The four disciplines and the honest state of each data feed.
  export let data;
  $: sports = data.sports;
</script>

<svelte:head><title>{tr('Deportes · NioSports Pro')}</title></svelte:head>

<div class="page">
  <header>
    <h1>{tr('Deportes')}</h1>
    <p class="lead">{tr('Qué está conectado hoy en cada deporte. Mostramos solo lo que entrega una fuente real.')}</p>
  </header>
  {#if sports}
    <div class="grid">
      {#each ['nba', 'mlb', 'football', 'tennis'].map(id => sports.find(s => s.sport === id)) as s (s.sport)}
        <section class="card" class:first={s.sport === 'nba'} aria-labelledby={`sport-${s.sport}`}>
          <span class="meter" role="img" aria-label={tr('{length} de {length2} fuentes conectadas', { length: s.kinds.filter(k => k.state === 'live').length, length2: s.kinds.length })}>{#each s.kinds as k}<i data-state={k.state}></i>{/each}</span>
          <div class="top"><h2 id={`sport-${s.sport}`}>{tr(s.name)}</h2><span class="pill" data-state={s.overall}>{tr(STATE_LABEL[s.overall])}</span></div>
          <ul>{#each s.kinds as k}<li><span>{tr(KIND_LABEL[k.kind])}</span><em data-state={k.state}>{tr(STATE_LABEL[k.state])}</em></li>{/each}</ul>
          <p class="muted small">{tr('Modelos publicados: {v}', { v: Object.keys(s.modelled).length ? [...new Set(Object.values(s.modelled))].map(modelLabel).join(', ') : tr('ninguno todavía') })}</p>
          <a href={link(SPORT_HREF[s.sport])}>{tr('Abrir {name}', { name: tr(s.name) })} <ArrowUpRight size={14} aria-hidden="true" /></a>
        </section>
      {/each}
    </div>
  {/if}
</div>

<style>
  .page { max-width: 1320px; margin: 0 auto; padding: 26px 24px 100px; color: var(--nio-ink); }
  h1 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(34px, 4vw, 52px); line-height: .95; margin: 0 0 12px; }
  h2 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 32px; line-height: 1; margin: 0; }
  .lead { color: var(--nio-muted); max-width: 720px; line-height: 1.6; margin: 0 0 24px; }
  .muted { color: var(--nio-muted); margin: 0; }
  .small { font-size: 13px; line-height: 1.5; }
  .meter { display: flex; gap: 5px; }
  .meter i { flex: 1; height: 6px; background: var(--nio-border); transform: skewX(-24deg); border-radius: 1px; }
  .meter i[data-state='live'] { background: var(--nio-gold); }
  .meter i[data-state='archive'] { background: color-mix(in srgb, var(--nio-gold) 45%, var(--nio-border)); }
  .meter i[data-state='stale'] { background: var(--nio-miss); }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
  .card { border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); padding: 26px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; align-content: start; }
  .first { grid-column: 1 / -1; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr); column-gap: 60px; background: radial-gradient(90% 160% at 0 0, color-mix(in srgb, var(--nio-gold) 20%, var(--nio-surface)), var(--nio-surface) 70%); }
  .first h2 { font-size: 52px; } .first .top { grid-row: 1; flex-direction: column; align-items: flex-start; gap: 14px; } .first .meter { grid-column: 2; align-self: start; margin-top: 10px; } .first ul { grid-column: 2; grid-row: 2 / span 2; grid-template-columns: 1fr 1fr; column-gap: 40px; }
  .top { display: flex; justify-content: space-between; gap: 8px; align-items: center; }
  .pill { font-size: 13px; font-weight: 600; padding: 4px 11px; border-radius: 999px; border: 1px solid var(--nio-border); color: var(--nio-muted); white-space: nowrap; }
  .pill[data-state='partial'], .pill[data-state='complete'] { color: var(--nio-accent); border-color: var(--nio-gold-border); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 11px; font-size: 15px; align-content: start; }
  li { display: flex; justify-content: space-between; gap: 8px; }
  em { font-style: normal; text-align: right; color: var(--nio-muted); font-size: 14px; }
  em[data-state='live'] { color: var(--nio-hit); }
  em[data-state='stale'] { color: var(--nio-miss); }
  a { display: inline-flex; gap: 6px; align-items: center; color: var(--nio-accent); font-weight: 700; text-decoration: none; font-size: 14px; }
  a:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; }
  @media (max-width: 1000px) { .grid { grid-template-columns: minmax(0, 1fr); } .first ul { grid-template-columns: 1fr; } }
  @media (max-width: 640px) { .page { padding: 18px 16px 100px; } .card { padding: 20px; } .first { grid-template-columns: minmax(0, 1fr); } .first :is(.top, .meter, ul) { grid-column: 1; grid-row: auto; } .first h2 { font-size: 40px; } }
</style>
