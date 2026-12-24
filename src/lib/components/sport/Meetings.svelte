<script>
  import { day } from '$lib/i18n';
  /** Past meetings: [{ date, left, right, score: [l, r], note }] with clubs { abbr, name, color }. */
  export let list;
  /** Two columns when there is room (lists of results). */
  export let wide = false;
  const won = (m, i) => m.score[i] > m.score[1 - i];
</script>

<ul class:wide>
  {#each list as m}
    <li><span class="date">{day(m.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
      <span class="l" class:won={won(m, 0)}>{m.left}</span><b>{m.score[0]}<i>–</i>{m.score[1]}</b><span class:won={won(m, 1)}>{m.right}</span>{#if m.note}<small>{m.note}</small>{/if}</li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0 0 14px; padding: 0; font-size: 15px; }
  li { display: grid; grid-template-columns: 108px minmax(0, 1fr) auto minmax(0, 1fr); gap: 4px 12px; align-items: center; min-height: 42px; padding: 6px 0; border-bottom: 1px solid var(--nio-border); color: var(--nio-muted); }
  .l { text-align: right; } .won { color: var(--nio-ink); font-weight: 700; } .date { font-size: 13px; }
  b { min-width: 52px; text-align: center; font-family: var(--font-display); font-weight: 800; font-size: 22px; color: var(--nio-ink); } i { font-style: normal; color: var(--nio-muted); margin: 0 3px; }
  small { grid-column: 2 / -1; text-align: center; font-size: 12px; }
  .wide { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 500px), 1fr)); gap: 0 48px; }
  @media (max-width: 520px) { li { grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); font-size: 14px; } .date { grid-column: 1 / -1; text-align: center; font-size: 12px; } small { grid-column: 1 / -1; } }
</style>
