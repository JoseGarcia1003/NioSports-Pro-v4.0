<script>
  import '$lib/styles/sport.css';
  import { afterUpdate } from 'svelte';
  import { page } from '$app/stores';
  import { link, tr } from '$lib/i18n';
  import { SPORT_NAME, SPORT_NAV } from '$lib/product/sport-sections.js';

  /** Frame shared by the football, baseball and tennis pages. */
  export let sport;
  export let title;
  export let lead = '';
  /** Query kept when moving between sections, such as «?league=esp1». */
  export let query = '';

  $: path = $page?.url?.pathname ?? '';
  $: items = SPORT_NAV[sport].map(i => ({ ...i, to: link(i.href), on: path === i.href || path === link(i.href) }));
  let list;
  afterUpdate(() => { const a = list?.querySelector('[aria-current]'); if (a && list.scrollWidth > list.clientWidth) list.scrollTo?.({ left: Math.max(0, a.offsetLeft - (list.clientWidth - a.offsetWidth) / 2) }); });
</script>

<svelte:head><title>{title === tr('Partidos') ? tr(SPORT_NAME[sport]) : `${title} · ${tr(SPORT_NAME[sport])}`} · NioSports Pro</title></svelte:head>

<nav class="subnav" aria-label={tr('Secciones de {sport}', { sport: tr(SPORT_NAME[sport]) })}>
  <ul bind:this={list}>{#each items as i}<li><a href={i.to + query} class:active={i.on} aria-current={i.on ? 'page' : undefined}>{tr(i.label)}</a></li>{/each}</ul>
</nav>
<div class="sp">
  <header class="sp-head"><div><h1>{#if title === tr('Partidos')}{tr(SPORT_NAME[sport])}{:else}{title}{/if}</h1>{#if lead}<p>{lead}</p>{/if}</div><slot name="tools" /></header>
  <slot />
  <footer class="sp-foot"><slot name="source" /></footer>
</div>

<style>
  .subnav { max-width: 1320px; margin: 0 auto; padding: 8px 24px 14px; }
  ul { position: relative; list-style: none; display: flex; gap: 28px; margin: 0; padding: 0; border-bottom: 1px solid var(--nio-border); overflow-x: auto; scrollbar-width: none; }
  ul::-webkit-scrollbar { display: none; }
  a { position: relative; display: inline-flex; align-items: center; min-height: 50px; color: var(--nio-muted); font-weight: 600; font-size: 15px; text-decoration: none; white-space: nowrap; transition: color .18s; }
  a:hover, a.active { color: var(--nio-ink); }
  a.active::after { content: ''; position: absolute; inset: auto 0 0; height: 3px; border-radius: 3px 3px 0 0; background: var(--nio-gold); view-transition-name: subnav-seam; }
  a:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: -3px; }
  @media (max-width: 640px) { .subnav { padding: 0 0 12px; } ul { gap: 22px; padding: 0 16px; mask-image: linear-gradient(90deg, #000 calc(100% - 28px), transparent); } ul:has(li:last-child .active) { mask-image: none; } }
  @media (prefers-reduced-motion: reduce) { a { transition: none; } }
</style>
