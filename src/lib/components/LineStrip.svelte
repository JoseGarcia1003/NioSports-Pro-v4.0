<script>
  import { tr, num } from '$lib/i18n';
  /** Distance of each game to the line, oldest first: up = above, down = below. */
  export let values = [];
  export let line = 0;
  export let side = 'over';
  export let label = '';
  /** Shows the distance without judging it. */
  export let neutral = false;
  $: reach = Math.max(1, ...values.map(v => Math.abs(v - line)));
  $: good = v => (side === 'under' ? v < line : v > line);
</script>

<span class="strip" role="img" aria-label={`${label}: ${values.join(', ')}`}>
  {#each values as v}
    <i class:up={v > line} class:hit={good(v)} class:even={neutral || v === line} style={`--n:${Math.max(.08, Math.abs(v - line) / reach)}`} title={tr('{v} (línea {line})', { v, line: num(line) })}></i>
  {/each}
</span>

<style>
  .strip { position: relative; display: flex; align-items: stretch; gap: 4px; height: 52px; }
  .strip::after { content: ''; position: absolute; left: 0; right: 0; top: 50%; border-top: 1px solid var(--nio-accent); }
  i { position: relative; flex: 1; min-width: 5px; }
  i::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; height: calc(var(--n) * 48%); border-radius: 0 0 3px 3px; background: var(--nio-miss); transition: height .25s var(--ease-out); }
  .up::before { top: auto; bottom: 50%; border-radius: 3px 3px 0 0; }
  .hit::before { background: var(--nio-hit); }
  .even::before { background: var(--nio-muted); }
  @media (prefers-reduced-motion: reduce) { i::before { transition: none; } }
</style>
