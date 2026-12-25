<script>
  import { ChevronDown } from 'lucide-svelte';
  import { day, num, pct, tr } from '$lib/i18n';
  import { STRENGTH } from '$lib/trends/text.js';
  import LineStrip from './LineStrip.svelte';

  /** One trend: usual figure, figure inside the condition, and the games behind it. */
  export let trend;
  export let title = '';
  export let detail = '';
  export let usualLabel = '';
  export let valueLabel = '';
  /** False when this kind of trend did not repeat: no expected figure is offered. */
  export let expects = true;

  /** Share of games instead of an average: «58 %». Each game may bring its own `score` text. */
  export let percent = false;

  /** How each game is dated and which side it was played on. */
  export let when = e => day(e.date);
  export let sided = true;

  // Green and red mean «this tends to hold»: a figure without that support, or
  // equal once rounded, stays neutral.
  $: firm = expects && trend.strength !== 'anecdotal' && show(trend.value, signed) !== show(trend.baseline.value, signed);
  $: up = trend.value >= trend.baseline.value;
  $: recent = trend.evidence.slice(0, 12).map(e => e.value).reverse();
  $: listed = trend.evidence.length;
  $: signed = trend.metric === 'margin';
  const show = (v, sign) => percent ? pct(v, 0) : (sign && v > 0 ? '+' : '') + num(v, 1, 1);
</script>

<details class="trend">
  <summary>
    <span class="who"><b>{title}</b>{#if detail}<small>{detail}</small>{/if}</span>
    <span class="figures">
      <span class="usual"><small>{usualLabel}</small><b>{show(trend.baseline.value, signed)}</b></span>
      <span class="now" class:up={firm && up} class:down={firm && !up}><small>{valueLabel}</small><b>{show(trend.value, signed)}</b></span>
      {#if expects}<span class="expected"><small>{tr('Esperable')}</small><b>{show(trend.adjusted, signed)}</b></span>{/if}
    </span>
    <span class="shape"><LineStrip values={recent} line={trend.baseline.value} neutral={!firm} label={tr('Últimos {n} partidos, frente a su cifra habitual', { n: recent.length })} /></span>
    <span class="tag {trend.strength}" title={tr(STRENGTH[trend.strength].hint)}>{tr(STRENGTH[trend.strength].label)}<small>{tr('{n} partidos', { n: trend.sample.n })}</small></span>
    <ChevronDown size={18} aria-hidden="true" />
  </summary>
  <div class="proof">
    <p>{tr('Del {from} al {to}. Quedó por encima de su cifra habitual en {hits} de {n}. Comparado con {m} partidos.', { from: day(trend.sample.from, { day: 'numeric', month: 'short', year: 'numeric' }), to: day(trend.sample.to, { day: 'numeric', month: 'short', year: 'numeric' }), hits: listed < trend.sample.n ? trend.sample.hits : trend.evidence.filter(e => e.value > trend.baseline.value).length, n: trend.sample.n, m: trend.baseline.n })}{#if listed < trend.sample.n}{' '}{tr('Abajo, los {n} más recientes.', { n: listed })}{/if}</p>
    <ul>
      {#each trend.evidence as e}
        <li><span>{when(e)}</span><span>{e.home || !sided ? 'vs' : '@'} {e.opponent}</span>{#if e.minutes != null}<span class="min">{num(e.minutes, 0)} min</span>{/if}<b class:up={firm && e.value > trend.baseline.value} class:down={firm && e.value < trend.baseline.value}>{#if e.score}{e.score}{:else}{signed && e.value > 0 ? '+' : ''}{num(e.value, 0)}{/if}</b></li>
      {/each}
    </ul>
  </div>
</details>

<style>
  /* Reacts to the room it has: full width or half a page. */
  .trend { container-type: inline-size; border-bottom: 1px solid var(--nio-border); font-variant-numeric: tabular-nums; }
  summary { display: grid; grid-template-columns: minmax(150px, 1.2fr) minmax(210px, auto) minmax(110px, 1fr) 118px 18px; align-items: center; gap: 8px 24px; padding: 14px 0; list-style: none; cursor: pointer; }
  summary::-webkit-details-marker { display: none; }
  summary:hover .who b { color: var(--nio-accent); }
  summary:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; border-radius: 8px; }
  summary > :global(svg) { color: var(--nio-muted); transition: transform .2s var(--ease-out); }
  details[open] summary > :global(svg) { transform: rotate(180deg); }
  small { display: block; font-size: 12px; line-height: 1.35; font-weight: 500; color: var(--nio-muted); }
  .who b { font-size: 16px; font-weight: 600; transition: color .18s; }
  .who small { font-size: 13px; }
  .figures { display: flex; gap: 22px; }
  .figures > span { min-width: 56px; }
  .figures b { font-family: var(--font-display); font-weight: 800; font-size: 30px; line-height: 1; }
  .usual b { color: var(--nio-muted); }
  .expected b { color: var(--nio-accent); }
  .up b, b.up { color: var(--nio-hit); } .down b, b.down { color: var(--nio-miss); }
  .tag { font-size: 13px; font-weight: 700; color: var(--nio-muted); }
  .tag.solid { color: var(--nio-accent); }
  .tag.emerging { color: var(--nio-ink); }
  .proof { padding: 0 0 20px; }
  .proof p { margin: 0 0 12px; max-width: 720px; font-size: 14px; line-height: 1.55; color: var(--nio-muted); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); gap: 0 28px; font-size: 14px; }
  li { display: grid; grid-template-columns: 58px 1fr auto 40px; gap: 8px; align-items: center; min-height: 34px; border-top: 1px solid var(--nio-border); }
  li span:first-child, .min { color: var(--nio-muted); }
  li b { grid-column: 4; text-align: right; font-weight: 700; }
  @container (max-width: 800px) {
    summary { grid-template-columns: minmax(0, 1fr) auto 18px; }
    .who { grid-column: 1; } .tag { grid-column: 2; grid-row: 1; text-align: right; } summary > :global(svg) { grid-column: 3; grid-row: 1; }
    .figures { grid-column: 1; grid-row: 2; gap: 14px; } .figures > span { min-width: 0; } .figures b { font-size: 26px; }
    .shape { grid-column: 2 / -1; grid-row: 2; width: 108px; justify-self: end; }
  }
  @media (prefers-reduced-motion: reduce) { summary > :global(svg), .who b { transition: none; } }
</style>
