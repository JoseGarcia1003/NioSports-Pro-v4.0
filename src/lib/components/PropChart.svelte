<script>
  import { day, num, tr } from '$lib/i18n';
  import { STATS, statValue } from '$lib/nba/props.js';
  // Game by game against the line, oldest on the left. Pointing at a bar reads that game.
  /** Newest first, from toGame(). */
  export let games = [];
  export let stat = 'pts';
  export let line = 0;
  export let side = 'over';
  export let height = 200;

  let active = null;
  $: list = [...games].reverse();
  $: if (active != null && active >= list.length) active = null;
  $: shown = list[active ?? list.length - 1];
  $: max = Math.max(line * 1.6, ...list.map(g => statValue(g, stat)), 1);
  $: every = Math.max(1, Math.ceil(list.length / 10));
  const good = (v, l, s) => (s === 'under' ? v < l : v > l);
  const bad = (v, l, s) => (s === 'under' ? v > l : v < l);
</script>

{#if shown}
  <p class="read"><b>{num(statValue(shown, stat))} {tr(STATS[stat].label).toLowerCase()}</b> {shown.home ? 'vs' : '@'} {shown.opponent} · {day(shown.date)} · {num(shown.minutes, 0)} min</p>
{/if}
<div class="chart" class:dense={list.length > 24} style={`height:${height}px`} role="img" aria-label={tr('Últimos {length} partidos frente a la línea {line}', { length: list.length, line: num(line) })} on:pointerleave={() => (active = null)}>
  <em class="ref" style={`bottom:${(line / max) * 100}%`}><span>{num(line)}</span></em>
  {#each list as g, i}
    {@const v = statValue(g, stat)}
    <div class="col" role="presentation" class:active={active === i} on:pointerenter={() => (active = i)}>
      <span class="val">{v}</span>
      <i class:over={good(v, line, side)} class:under={bad(v, line, side)} style={`height:${Math.max(3, (v / max) * 100)}%`}></i>
      {#if (list.length - 1 - i) % every === 0}<small>{g.home ? '' : '@'}{g.opponent}</small>{/if}
    </div>
  {/each}
</div>

<style>
  .read { margin: 0 0 4px; font-size: 13px; color: var(--nio-muted); font-variant-numeric: tabular-nums; }
  .read b { color: var(--nio-ink); font-weight: 600; }
  .chart { position: relative; display: flex; align-items: flex-end; gap: 4px; padding-top: 18px; margin-bottom: 26px; }
  .dense { gap: 2px; }
  .col { position: relative; flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; }
  i { width: 100%; max-width: 46px; border-radius: 4px 4px 0 0; background: var(--nio-border); transition: height .3s var(--ease-out); }
  .over { background: var(--nio-hit); }
  .under { background: var(--nio-miss); }
  .chart:has(.active) .col:not(.active) i { opacity: .45; }
  .val { font-size: 11px; font-weight: 700; margin-bottom: 2px; }
  .dense .val { visibility: hidden; } .dense .active .val { visibility: visible; }
  small { position: absolute; bottom: -20px; font-size: 11px; color: var(--nio-muted); white-space: nowrap; }
  .ref { position: absolute; left: 0; right: 0; border-top: 2px dashed var(--nio-accent); z-index: 1; pointer-events: none; }
  .ref span { position: absolute; right: 0; top: -18px; font-size: 11px; font-weight: 700; font-style: normal; color: var(--nio-accent); background: var(--nio-surface); padding: 0 4px; border-radius: 4px; }
  @media (prefers-reduced-motion: reduce) { i { transition: none; } }
</style>
