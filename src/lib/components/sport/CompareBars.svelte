<script>
  import { lifted } from '$lib/sports/core/duel-colors.js';
  /** Two sides, one figure per row: [{ label, a, b, show: v => text, max, low }]. */
  export let left;
  export let right;
  export let rows;
  const width = (v, r) => `${Math.max(2, 100 * Math.min(1, (v ?? 0) / (r.max ?? Math.max(r.a, r.b, 1e-9))))}%`;
  const best = (x, y, r) => x != null && y != null && x !== y && (r.low ? x < y : x > y);
</script>
<div class="table" role="table" style={`--a:${lifted(left.color)};--b:${lifted(right.color)}`}>
  <div class="row head" role="row"><span role="columnheader">{left.name}</span><span role="columnheader" class="sp-sr">·</span><span role="columnheader">{right.name}</span></div>
  {#each rows as r}
    <div class="row" role="row"><span class="v" role="cell" class:best={best(r.a, r.b, r)}><b>{r.show(r.a)}</b><i style={`width:${width(r.a, r)}`}></i></span><span class="label" role="rowheader">{r.label}</span><span class="v r" role="cell" class:best={best(r.b, r.a, r)}><i style={`width:${width(r.b, r)}`}></i><b>{r.show(r.b)}</b></span></div>
  {/each}
</div>
<style>
  .row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(110px, 200px) minmax(0, 1fr); gap: 14px; align-items: center; min-height: 48px; border-bottom: 1px solid var(--nio-border); }
  .head { font-weight: 700; font-size: 15px; min-height: 36px; } .head span:last-child { grid-column: 3; text-align: right; }
  .label { text-align: center; font-size: 14px; color: var(--nio-muted); line-height: 1.3; }
  .v { display: grid; grid-template-columns: 62px minmax(0, 1fr); align-items: center; gap: 10px; } .v.r { grid-template-columns: minmax(0, 1fr) 62px; }
  b { font: 800 24px/1 var(--font-display); color: var(--nio-muted); } .best b { color: var(--nio-ink); } .r b { text-align: right; }
  .v i { justify-self: end; height: 7px; border-radius: 4px; background: var(--a); opacity: .45; } .v.r i { justify-self: start; background: var(--b); } .best i { opacity: 1; }
  @media (max-width: 640px) { .row { grid-template-columns: minmax(0, 1fr) minmax(92px, 1.2fr) minmax(0, 1fr); gap: 8px; } .v, .v.r { grid-template-columns: 1fr; gap: 5px; } .v.r b { grid-row: 1; } .v i { justify-self: start; } .v.r i { justify-self: end; } }
</style>
