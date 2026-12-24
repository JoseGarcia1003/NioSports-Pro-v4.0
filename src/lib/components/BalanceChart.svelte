<script>
  import { tr } from '$lib/i18n';
  // Balance after each movement, as steps: money changes at once, it does not drift.
  /** [{ value (cents), label }] oldest first; at least two. */
  export let points = [];
  export let height = 180;
  export let format = v => String(v);
  export let label = tr('Evolución del saldo disponible');
  let width = 600, active = null, svg;
  const pad = { t: 14, b: 8, r: 8 };
  $: values = points.map(p => p.value);
  $: lo = Math.min(...values); $: hi = Math.max(...values);
  $: span = Math.max(1, hi - lo);
  $: x = i => (i * (width - pad.r)) / Math.max(1, points.length - 1);
  $: y = v => pad.t + (1 - (v - lo + span * .12) / (span * 1.24)) * (height - pad.t - pad.b);
  $: line = points.map((p, i) => (i ? `H${x(i).toFixed(1)}V${y(p.value).toFixed(1)}` : `M0 ${y(p.value).toFixed(1)}`)).join('');
  $: shown = active ?? points.length - 1;
  $: point = points[shown];
  function pick(e) { const r = svg.getBoundingClientRect(); active = Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - r.left) / r.width) * (points.length - 1)))); }
  function key(e) {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault(); active = Math.max(0, Math.min(points.length - 1, shown + (e.key === 'ArrowRight' ? 1 : -1)));
  }
</script>

{#if points.length > 1}
<div class="chart" bind:clientWidth={width}>
  <!-- svelte-ignore a11y-no-noninteractive-tabindex a11y-no-noninteractive-element-interactions -->
  <svg bind:this={svg} viewBox={`0 0 ${width} ${height}`} {height} width="100%" role="img" tabindex="0" aria-label={tr('{label}: de {v} a {v2} en {length} movimientos. Usa las flechas para recorrerlos.', { label, v: format(values[0]), v2: format(values.at(-1)), length: points.length })}
    on:pointermove={pick} on:pointerdown={pick} on:pointerleave={() => (active = null)} on:blur={() => (active = null)} on:keydown={key}>
    <path class="area" d={`${line}V${height}H0Z`} />
    <path class="line" d={line} pathLength="1" />
    {#if active != null}<line class="cross" x1={x(shown)} x2={x(shown)} y1="0" y2={height} />{/if}
    <circle cx={x(shown)} cy={y(point.value)} r="5" />
  </svg>
  <p class="read" aria-live="polite"><b>{format(point.value)}</b> <span>{point.label}</span></p>
</div>
{/if}

<style>
  .chart { min-width: 0; }
  svg { display: block; overflow: visible; touch-action: pan-y; }
  svg:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 4px; border-radius: 8px; }
  .area { fill: var(--nio-gold); opacity: .1; }
  .line { fill: none; stroke: var(--nio-gold); stroke-width: 2; stroke-linejoin: round; stroke-dasharray: 1; animation: draw .9s var(--ease-out) both; vector-effect: non-scaling-stroke; }
  @keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
  .cross { stroke: var(--nio-muted); stroke-width: 1; opacity: .6; }
  circle { fill: var(--nio-gold); stroke: var(--nio-surface); stroke-width: 2; }
  .read { display: flex; flex-wrap: wrap; gap: 2px 8px; margin: 10px 0 0; font-size: 13px; color: var(--nio-muted); min-height: 20px; }
  .read b { color: var(--nio-ink); font-variant-numeric: tabular-nums; }
  @media (prefers-reduced-motion: reduce) { .line { animation: none; } }
</style>
