<script>
  import { jerseyNumber, uniform } from '$lib/product/uniforms.js';

  // Small shirt with the player's number, for lists. Always beside the name,
  // so it stays out of the accessibility tree.
  export let name;
  export let team;
  export let size = 40;
  $: number = jerseyNumber(name, team);
  $: ({ shirt, trim } = uniform(team));
</script>

<svg class="jersey" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
  <path fill={shirt} d="M15 3c2 5 5 7 9 7s7-2 9-7l5 2c0 8 2 12 6 15l-2 25H6L4 20c4-3 6-7 6-15Z" />
  <path class="edge" d="M15 3c2 5 5 7 9 7s7-2 9-7l5 2c0 8 2 12 6 15l-2 25H6L4 20c4-3 6-7 6-15Z" />
  <path fill="none" stroke={trim} stroke-width="2.4" d="M15 3c2 5 5 7 9 7s7-2 9-7M10 5c0 8-2 12-6 15M38 5c0 8 2 12 6 15" />
  {#if number}<text x="24" y="38" fill={trim}>{number}</text>{/if}
</svg>

<style>
  .jersey { flex: none; display: block; }
  .edge { fill: none; stroke: rgba(255, 255, 255, .22); stroke-width: 1; }
  :global([data-theme='light']) .edge { stroke: rgba(0, 0, 0, .18); }
  text { font-family: var(--font-display); font-weight: 800; font-size: 24px; text-anchor: middle; }
</style>
