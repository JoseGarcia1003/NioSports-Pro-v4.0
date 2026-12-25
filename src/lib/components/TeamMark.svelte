<script>
  import { uniform } from '$lib/product/uniforms.js';
  import { teamInk, teamColor } from '$lib/product/teams.js';

  // Our own emblem for each team: a shield in its two colours cut by the
  // NioSports seam. The one place to change if licensed logos ever arrive.
  export let team;
  export let size = 36;
  /** Out of the accessibility tree when the team is already written beside it. */
  export let decorative = false;
  $: base = teamColor(team);
  $: ({ shirt, trim } = uniform(team));
  // The stripes take whichever team colour is not already the shield.
  $: stripe = trim.toLowerCase() === base.toLowerCase() ? shirt : trim;
</script>

<svg class="mark" width={size} height={size} viewBox="0 0 48 48" role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : team} aria-hidden={decorative ? 'true' : undefined}>
  <path fill={base} d="M24 2 44 8v18c0 10-8 16-20 20C12 42 4 36 4 26V8Z" />
  <path class="edge" d="M24 2 44 8v18c0 10-8 16-20 20C12 42 4 36 4 26V8Z" />
  <path fill="none" stroke={stripe} stroke-width="2.2" d="M8 11.3 24 6.5l16 4.8M10.5 34C14 38.5 18.5 41 24 43.2 29.5 41 34 38.5 37.5 34" />
  <text x="24" y="31" fill={teamInk(team)}>{team}</text>
</svg>

<style>
  .mark { flex: none; display: block; }
  .edge { fill: none; stroke: rgba(255, 255, 255, .24); stroke-width: 1.2; }
  :global([data-theme='light']) .edge { stroke: rgba(0, 0, 0, .16); }
  text { font-family: var(--font-display); font-weight: 800; font-size: 19px; text-anchor: middle; }
</style>
