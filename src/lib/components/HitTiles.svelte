<script>
  import { pct, tr } from '$lib/i18n';
  // How often the chosen side of a line was hit in several samples.
  /** [{ id?, label, h }]; h comes from sided() in nba/props.js. */
  export let tiles = [];
  /** With onSelect each tile is a button and `selected` is the active id. */
  export let selected = null;
  export let onSelect = null;
  export let label = '';
  /** Smaller figures, aligned to the left. */
  export let compact = false;

  const tone = h => (h.rate == null ? '' : h.rate >= 0.6 ? 'hit' : h.rate <= 0.4 ? 'miss' : '');
</script>

<div class="tiles" class:compact style={`--cols:${tiles.length}`} role={label ? 'group' : undefined} aria-label={label || undefined}>
  {#each tiles as t}
    <svelte:element this={onSelect ? 'button' : 'div'} type={onSelect ? 'button' : undefined} role={onSelect ? 'button' : undefined} class={`tile ${tone(t.h)}`} class:on={onSelect && selected === t.id} aria-pressed={onSelect ? selected === t.id : undefined} on:click={() => onSelect?.(t.id)}>
      <span>{t.label}</span><b>{pct(t.h.rate, 0)}</b><small>{t.h.n ? tr('{hits} de {v}', { hits: t.h.hits, v: t.h.over + t.h.under }) : tr('sin partidos')}</small>
    </svelte:element>
  {/each}
</div>

<style>
  .tiles { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 8px; font-variant-numeric: tabular-nums; }
  .tile { display: grid; justify-items: center; align-content: center; min-width: 0; padding: 10px 4px; border: 0; border-radius: 12px; background: var(--nio-raised); color: var(--nio-ink); font: inherit; }
  span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; color: var(--nio-muted); }
  b { font-family: var(--font-display); font-size: 30px; line-height: 1.1; }
  small { font-size: 12px; color: var(--nio-muted); }
  .hit { background: color-mix(in srgb, var(--nio-hit) 11%, transparent); } .hit b { color: var(--nio-hit); }
  .miss { background: color-mix(in srgb, var(--nio-miss) 11%, transparent); } .miss b { color: var(--nio-miss); }
  button { min-height: 84px; cursor: pointer; transition: box-shadow .18s; }
  button:hover { box-shadow: inset 0 0 0 1px var(--nio-border); }
  button.on { box-shadow: inset 0 0 0 2px var(--nio-gold); }
  .compact .tile { justify-items: start; padding: 9px 10px; }
  .compact b { font-size: 24px; line-height: 1.15; }
  @media (max-width: 860px) { .compact { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (prefers-reduced-motion: reduce) { button { transition: none; } }
</style>
