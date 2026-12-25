<script>
  import { tr, link, appPath } from '$lib/i18n';
  import { page } from '$app/stores';
  import { afterUpdate, onMount } from 'svelte';
  import { NBA_NAV, nbaActive } from '$lib/product/navigation.js';
  // Same sections on every NBA page; scrolls sideways on phones.
  $: path = appPath($page?.url?.pathname ?? '');
  let list;
  // On phones the bar scrolls sideways: keep the current section in view.
  function reveal() {
    const active = list?.querySelector('a.active');
    if (active && list.scrollWidth > list.clientWidth) {
      const left = active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2;
      list.scrollTo({ left: Math.max(0, left) });
    }
  }
  afterUpdate(reveal);
  // The bar gets its real width only when the page becomes visible (session check)
  // and again when the web font arrives.
  onMount(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    if (list.firstElementChild) observer.observe(list.firstElementChild);
    return () => observer.disconnect();
  });
</script>

<nav class="subnav" aria-label={tr('Secciones NBA')}>
  <ul bind:this={list}>
    {#each NBA_NAV as item}
      <li><a href={link(item.href)} class:active={nbaActive(item, path)} aria-current={nbaActive(item, path) ? 'page' : undefined}>{tr(item.label)}</a></li>
    {/each}
  </ul>
</nav>

<style>
  .subnav { max-width: 1320px; margin: 0 auto; padding: 8px 24px 14px; }
  ul { position: relative; list-style: none; display: flex; gap: 28px; margin: 0; padding: 0; border-bottom: 1px solid var(--nio-border); overflow-x: auto; scrollbar-width: none; }
  ul::-webkit-scrollbar { display: none; }
  a { position: relative; display: inline-flex; align-items: center; min-height: 50px; color: var(--nio-muted); font-weight: 600; font-size: 15px; text-decoration: none; white-space: nowrap; transition: color .18s; }
  a:hover { color: var(--nio-ink); }
  a.active { color: var(--nio-ink); }
  a.active::after { content: ''; position: absolute; inset: auto 0 0; height: 3px; border-radius: 3px 3px 0 0; background: var(--nio-gold); view-transition-name: subnav-seam; }
  a:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: -3px; }
  /* On phones the list scrolls sideways: soft edges show there is more. */
  @media (max-width: 640px) { .subnav { padding: 0 0 12px; } ul { gap: 22px; padding: 0 16px; mask-image: linear-gradient(90deg, #000 calc(100% - 28px), transparent); } ul:has(li:last-child .active) { mask-image: none; } }
  @media (prefers-reduced-motion: reduce) { a { transition: none; } }
</style>
