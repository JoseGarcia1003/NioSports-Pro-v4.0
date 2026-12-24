<script>
  import { pct } from '$lib/i18n';
  import { badgeStyle, pairStyle } from '$lib/sports/core/duel-colors.js';
  /** One match that opens its trends. left/right: { abbr, name, color, score }. */
  export let href;
  export let left;
  export let right;
  export let when = '';
  export let chances = [];
  export let note = '';
</script>
<a {href} style={pairStyle(left.color, right.color)}>
  <span class="when">{when}</span>
  {#each [left, right] as s}<span class="team"><i class="sp-badge" style={badgeStyle(s.color)}>{s.abbr}</i><b>{s.name}</b>{#if s.score != null}<em>{s.score}</em>{/if}</span>{/each}
  {#if chances.length}
    <span class="bar" aria-hidden="true">{#each chances as c}<i class={c.side} style={`flex-grow:${c.p}`}></i>{/each}</span>
    <span class="odds">{#each chances as c}<span><small>{c.label}</small> {pct(c.p, 0)}</span>{/each}</span>
  {/if}
  {#if note}<small class="note">{note}</small>{/if}
</a>
<style>
  a { display: grid; gap: 9px; padding: 16px 18px; border: 1px solid var(--nio-border); border-radius: 18px; background: var(--nio-surface); color: var(--nio-ink); text-decoration: none; transition: border-color .18s, background-color .18s; align-content: start; }
  a:hover { background: var(--nio-raised); border-color: var(--nio-gold-border); }
  .when { font-size: 13px; font-weight: 600; color: var(--nio-muted); } .when::first-letter { text-transform: uppercase; }
  .team { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 10px; align-items: center; font-size: 16px; } .team b { font-weight: 600; line-height: 1.25; }
  em { font: 800 22px/1 var(--font-display); }
  .bar { display: flex; gap: 3px; height: 6px; margin-top: 6px; } .bar i { min-width: 3px; transform: skewX(-24deg); background: var(--nio-muted); border-radius: 1px; } .bar .v { background: var(--vb); } .bar .h { background: var(--hb); }
  .odds { display: flex; justify-content: space-between; font: 800 20px/1 var(--font-display); } small { font: 500 12px/1.4 var(--font-sans); color: var(--nio-muted); }
</style>
