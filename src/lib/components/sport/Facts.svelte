<script>
  /** Row of figures: [{ label, value, hint }]. */
  export let items;
</script>
<dl>{#each items as i}<div><dt>{i.label}</dt><dd>{i.value}</dd>{#if i.hint}<dd class="hint">{i.hint}</dd>{/if}</div>{/each}</dl>
<style>
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 20px 32px; margin: 0; }
  div { display: grid; align-content: start; grid-template-rows: auto auto 1fr; } dt { grid-row: 2; font-size: 14px; color: var(--nio-ink); font-weight: 600; margin-top: 6px; } dd { grid-row: 1; margin: 0; font: 800 44px/1 var(--font-display); font-variant-numeric: tabular-nums; } .hint { grid-row: 3; font: 400 13px/1.45 var(--font-sans); color: var(--nio-muted); margin-top: 3px; }
  @media (max-width: 520px) { dl { grid-template-columns: 1fr 1fr; gap: 18px 20px; } dd:not(.hint) { font-size: 36px; } }
</style>
