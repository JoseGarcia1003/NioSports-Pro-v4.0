<script>
  import { tr } from '$lib/i18n';
  /**
   * Table with a fixed first column and sorting by header.
   * columns: [{ key, label, title, show: row => text, tone: row => 'up'|'down'|'', strong, value: row => number, low: true (less is better) }]
   */
  export let columns;
  export let rows;
  export let id = r => r.id;
  export let label = '';
  /** Header of the first column; its cell is the slot. */
  export let first = '';
  export let sortable = true;
  export let limit = 0;
  /** Class of a row, for cut lines. */
  export let mark = () => '';
  export let ranked = true;

  let by = null, down = true, all = false;
  const number = (c, r) => (c.value ? c.value(r) : r[c.key]);
  function sort(c) { if (by === c.key) down = !down; else { by = c.key; down = !c.low; } }
  $: column = columns.find(c => c.key === by);
  $: ordered = column ? [...rows].sort((a, b) => { const x = number(column, a), y = number(column, b); return x == null ? 1 : y == null ? -1 : (down ? y - x : x - y); }) : rows;
  $: shown = limit && !all ? ordered.slice(0, limit) : ordered;
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="scroller" tabindex="0" role="region" aria-label={label}>
  <table>
    <thead><tr>{#if ranked}<th class="rk" scope="col">#</th>{/if}<th class="name" class:solo={!ranked} scope="col">{first}</th>
      {#each columns as c (c.key)}<th scope="col" title={c.title} aria-sort={by === c.key ? (down ? 'descending' : 'ascending') : undefined}>{#if sortable}<button type="button" class:on={by === c.key} on:click={() => sort(c)}>{c.label}</button>{:else}{c.label}{/if}</th>{/each}</tr></thead>
    <tbody>
      {#each shown as r, i (id(r))}
        <tr class={mark(r)}>{#if ranked}<td class="rk">{i + 1}</td>{/if}<th class="name" class:solo={!ranked} scope="row"><slot row={r} /></th>
          {#each columns as c (c.key)}<td class={c.tone?.(r) ?? ''} class:strong={c.strong || by === c.key}>{c.show(r)}</td>{/each}</tr>
      {/each}
    </tbody>
  </table>
</div>
{#if limit && rows.length > limit}<button class="sp-more" type="button" on:click={() => (all = !all)}>{all ? tr('Ver menos') : tr('Ver los {n}', { n: rows.length })}</button>{/if}

<style>
  .scroller { overflow-x: auto; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); }
  .scroller:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 14px; }
  th, td { padding: 10px 9px; text-align: right; white-space: nowrap; border-bottom: 1px solid var(--nio-border); }
  thead th { background: var(--nio-raised); color: var(--nio-muted); font-size: 12px; font-weight: 600; padding-block: 0; height: 44px; }
  thead button { min-height: 44px; padding: 0 4px; margin: 0 -4px; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
  thead button:hover, thead button.on { color: var(--nio-ink); } thead button.on { box-shadow: inset 0 -3px var(--nio-gold); }
  tbody tr:last-child > * { border-bottom: 0; }
  .rk { position: sticky; left: 0; z-index: 1; width: 34px; text-align: center; color: var(--nio-muted); background: var(--nio-surface); }
  .name { position: sticky; left: 34px; z-index: 1; text-align: left; font-weight: 600; min-width: 190px; background: var(--nio-surface); box-shadow: 1px 0 var(--nio-border); }
  .name.solo { left: 0; padding-left: 14px; }
  thead .rk, thead .name { background: var(--nio-raised); z-index: 2; }
  .strong { font-weight: 700; } td.up { color: var(--nio-hit); font-weight: 700; } td.down { color: var(--nio-miss); font-weight: 700; }
  tr:global(.cut) > * { border-bottom: 2px solid var(--nio-gold); }
  tbody tr:hover > * { background: var(--nio-raised); }
  @media (max-width: 640px) { .name { min-width: 128px; max-width: 168px; white-space: normal; } th, td { padding: 9px 7px; } thead th { padding-block: 0; } }
</style>
