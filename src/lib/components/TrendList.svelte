<script>
  import { ChevronDown } from 'lucide-svelte';
  import { trn } from '$lib/i18n';

  /** Trends with support stay in view; the rest waits behind one line. The slot draws each row. */
  export let trends = [];
  /** How many to show when none has support. */
  export let keep = 3;

  $: firm = trends.filter(t => t.strength !== 'anecdotal');
  $: shown = firm.length ? firm : trends.slice(0, keep);
  $: rest = trends.filter(t => !shown.includes(t));
</script>

{#each shown as trend (trend.id)}<slot {trend} />{/each}
{#if rest.length}
  <details class="rest">
    <summary>{firm.length ? trn(rest.length, '{n} diferencia más, sin respaldo suficiente', '{n} diferencias más, sin respaldo suficiente') : trn(rest.length, 'Ver {n} más', 'Ver {n} más')}<ChevronDown size={18} aria-hidden="true" /></summary>
    {#each rest as trend (trend.id)}<slot {trend} />{/each}
  </details>
{/if}

<style>
  summary { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 52px; list-style: none; cursor: pointer; font-size: 14px; font-weight: 600; color: var(--nio-muted); }
  summary::-webkit-details-marker { display: none; }
  summary:hover { color: var(--nio-ink); }
  summary:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; border-radius: 8px; }
  summary > :global(svg) { flex: none; transition: transform .2s var(--ease-out); }
  .rest[open] > summary { border-bottom: 1px solid var(--nio-border); }
  .rest[open] > summary > :global(svg) { transform: rotate(180deg); }
  @media (prefers-reduced-motion: reduce) { summary > :global(svg) { transition: none; } }
</style>
