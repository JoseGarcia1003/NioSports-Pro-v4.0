<script>
  import { day, num, tr } from '$lib/i18n';
  // Distance of every game to the line, oldest first: the longer the bar, the further it landed.
  /** [{ date, opponent, home, value }] newest first. */
  export let games = [];
  export let line = 0;
  export let side = 'over';
  export let label = '';

  $: list = games.slice(0, 20).reverse();
  $: up = Math.max(0, ...list.map(g => g.value - line));
  $: down = Math.max(0, ...list.map(g => line - g.value));
  $: span = up + down || 1;
  $: good = v => (side === 'under' ? v < line : v > line);
  $: hits = list.filter(g => good(g.value)).length;
</script>

<figure>
  <div class="plot" role="img" aria-label={tr('{label}: {hits} de {n} cumplen. Del más antiguo al más reciente: {values}', { label, hits, n: list.length, values: list.map(g => num(g.value)).join(', ') })} style={`--zero:${(up / span) * 100}%`}>
    <span class="mark">{num(line)}</span>
    {#each list as g, i}
      <span class="col" class:old={i < list.length - 10} title={`${day(g.date)} · ${g.home ? 'vs' : '@'} ${g.opponent} · ${num(g.value)}`}>
        <i class:above={g.value > line} class:hit={good(g.value)} class:even={g.value === line} style={`--n:${(Math.abs(g.value - line) / span) * 100}%`}><b>{num(g.value)}</b></i>
      </span>
    {/each}
  </div>
  <div class="who" aria-hidden="true">{#each list as g, i}<span class:old={i < list.length - 10}><em>{g.home ? 'vs' : '@'}</em>{g.opponent}</span>{/each}</div>
</figure>

<style>
  figure { margin: 0; min-width: 0; font-variant-numeric: tabular-nums; }
  .plot { position: relative; display: flex; gap: 5px; min-height: 148px; margin: 22px 0 24px; padding-left: 44px; }
  .plot::before { content: ''; position: absolute; left: 44px; right: 0; top: var(--zero); border-top: 1.5px solid var(--nio-accent); z-index: 1; }
  .mark { position: absolute; left: 0; top: var(--zero); transform: translateY(-50%); font-size: 13px; font-weight: 700; color: var(--nio-accent); }
  .col { position: relative; flex: 1; min-width: 0; }
  i { position: absolute; left: 0; right: 0; top: var(--zero); height: max(3px, var(--n)); background: var(--nio-miss); border-radius: 0 0 4px 4px; font-style: normal; transition: height .25s var(--ease-out), top .25s var(--ease-out); }
  .above { top: auto; bottom: calc(100% - var(--zero)); border-radius: 4px 4px 0 0; }
  .hit { background: var(--nio-hit); } .even { background: var(--nio-muted); }
  b { position: absolute; left: 50%; top: calc(100% + 4px); transform: translateX(-50%); font-size: 12px; font-weight: 600; line-height: 1; color: var(--nio-ink); }
  .above b { top: auto; bottom: calc(100% + 4px); }
  .who { display: flex; gap: 5px; padding-left: 44px; }
  .who span { flex: 1; min-width: 0; text-align: center; font-size: 12px; line-height: 1.25; color: var(--nio-muted); }
  em { display: block; font-style: normal; }
  @media (max-width: 760px) { .old { display: none; } }
  @media (prefers-reduced-motion: reduce) { i { transition: none; } }
</style>
