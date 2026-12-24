<script>
  import { badgeStyle } from '$lib/sports/core/duel-colors.js';
  /** Row of games to choose from: [{ id, when, left, right, on, open }]. */
  export let games;
  export let label = '';
</script>
<div class="sp-chips pills" role="group" aria-label={label}>{#each games as g (g.id)}<button type="button" aria-pressed={g.on} aria-label={`${g.left.name} – ${g.right.name}, ${g.when}`} on:click={g.open}><span><small>{g.when}</small><i class="sp-badge" style={badgeStyle(g.left.color)}>{g.left.abbr}</i><i class="sp-badge" style={badgeStyle(g.right.color)}>{g.right.abbr}</i></span></button>{/each}</div>
<style>
  .pills { margin-bottom: 18px; } .pills button { min-height: 60px; padding: 8px 12px; } .pills small { margin: 0 0 6px; } .pills small::first-letter { text-transform: uppercase; } .pills i + i { margin-left: 4px; }
</style>
