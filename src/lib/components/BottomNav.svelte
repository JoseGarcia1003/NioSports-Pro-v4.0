<script>
  import { tr, appPath } from '$lib/i18n';
  import { page } from '$app/stores';
  import { PRIMARY_NAV, navActive } from '$lib/product/navigation.js';
  import { Home, Dribbble, Volleyball, Signal, Wallet } from 'lucide-svelte';
  const icons = { Home, Dribbble, Volleyball, Signal, Wallet };
  // Cuenta lives in the avatar at the top, so five destinations get real room.
  const items = PRIMARY_NAV.filter(item => item.href !== '/account');
</script>

<nav class="bottom" aria-label={tr('Navegación móvil')}>
  {#each items as item}
    {@const on = navActive(item, appPath($page.url.pathname))}
    <a href={item.href} class:active={on} aria-current={on ? 'page' : undefined}>
      <svelte:component this={icons[item.icon]} size={22} strokeWidth={on ? 2.4 : 1.9} /><span>{tr(item.label)}</span>
    </a>
  {/each}
</nav>

<style>
  .bottom { display: none; position: fixed; bottom: 0; left: 0; right: 0; z-index: 100; grid-template-columns: repeat(5, minmax(0, 1fr)); padding: 0 6px max(6px, env(safe-area-inset-bottom)); background: color-mix(in srgb, var(--nio-chrome) 88%, transparent); backdrop-filter: blur(18px) saturate(1.4); -webkit-backdrop-filter: blur(18px) saturate(1.4); border-top: 1px solid var(--nio-border); }
  a { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 11px 0 7px; text-decoration: none; color: var(--nio-muted); font-size: 12px; font-weight: 500; border-radius: 12px; transition: color .18s, transform .18s; }
  a:active { transform: scale(.93); }
  .active { color: var(--nio-ink); font-weight: 700; }
  .active :global(svg) { color: var(--nio-accent); }
  .active::before { content: ''; position: absolute; top: -1px; width: 34px; height: 3px; border-radius: 0 0 3px 3px; background: var(--nio-gold); view-transition-name: tab-seam; }
  a:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: -2px; }
  @media (max-width: 768px) { .bottom { display: grid; } }
  @media (prefers-reduced-motion: reduce) { a { transition: none; } a:active { transform: none; } }
</style>
