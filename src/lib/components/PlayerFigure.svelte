<script>
  import { tr } from '$lib/i18n';
  import { backName, jerseyNumber, uniform } from '$lib/product/uniforms.js';

  // A player seen from behind in the team's colours. Our own drawing: it shows
  // who and for which team, never a face, a league mark or a club logo.
  export let name;
  export let team;
  /** Hidden from assistive technology when the name is already written beside it. */
  export let decorative = false;

  $: number = jerseyNumber(name, team);
  $: ({ shirt, trim } = uniform(team));
  $: surname = backName(name);
  // Barlow Condensed 800 in capitals is about half an em wide per letter.
  $: size = Math.min(46, Math.round(500 / Math.max(1, surname.length)));
  $: id = `fig-${team}-${number ?? 'x'}`;
  $: label = number ? tr('{name}, dorsal {number} de {team}', { name, number, team }) : tr('{name}, de {team}', { name, team });
</script>

<svg viewBox="0 0 600 640" role={decorative ? undefined : 'img'} aria-hidden={decorative ? 'true' : undefined} aria-label={decorative ? undefined : label}>
  <defs>
    <linearGradient id={`${id}-cloth`} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color={shirt} /><stop offset=".58" stop-color={shirt} /><stop offset="1" stop-color="#0b0b12" /></linearGradient>
    <linearGradient id={`${id}-fade`} x1="0" x2="0" y1="0" y2="1"><stop offset=".76" stop-color="#fff" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></linearGradient>
    <pattern id={`${id}-mesh`} width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" opacity=".26" /></pattern>
    <mask id={`${id}-mask`}><rect width="600" height="640" fill={`url(#${id}-fade)`} /></mask>
  </defs>
  <g mask={`url(#${id}-mask)`}>
    <path fill="#101218" d="M300 28c-50 0-74 36-72 82-10-4-15 6-11 20 3 13 9 20 17 20 2 6 4 11 8 16l8 44c-10 18-34 28-72 38-58 14-92 44-106 104-18 78-34 180-40 288h536c-6-108-22-210-40-288-14-60-48-90-106-104-38-10-62-20-72-38l8-44c4-5 6-10 8-16 8 0 14-7 17-20 4-14-1-24-11-20 2-46-22-82-72-82Z" />
    <path class="rim" d="M326 31c30 9 46 39 46 79 10-4 15 6 11 20-3 13-9 20-17 20-2 6-4 11-8 16l-8 44c10 18 34 28 72 38 58 14 92 44 106 104 18 78 34 180 40 288" />
    <path fill={`url(#${id}-cloth)`} d="M196 243c20 30 58 46 104 46s84-16 104-46l38 12c6 60 22 104 56 138l-12 247H114l-12-247c34-34 50-78 56-138Z" />
    <path fill={`url(#${id}-mesh)`} d="M196 243c20 30 58 46 104 46s84-16 104-46l38 12c6 60 22 104 56 138l-12 247H114l-12-247c34-34 50-78 56-138Z" />
    <path class="fold" d="M150 420c10 60 6 140 2 220M452 420c-14 70-8 150-4 220M226 575c20 25 24 45 26 65" />
    <path class="trim" stroke={trim} d="M196 243c20 30 58 46 104 46s84-16 104-46M158 255c-6 60-22 104-56 138M442 255c6 60 22 104 56 138" />
    <text x="300" y="352" font-size={size} letter-spacing="2" fill={trim}>{surname}</text>
    {#if number}<text x="300" y="556" font-size="226" fill={trim}>{number}</text>{/if}
  </g>
</svg>

<style>
  svg { display: block; width: 100%; height: auto; }
  text { font-family: var(--font-display); font-weight: 800; text-transform: uppercase; text-anchor: middle; }
  .rim { fill: none; stroke: #f5c04a; stroke-width: 4; opacity: .85; }
  .fold { fill: none; stroke: #000; stroke-width: 10; opacity: .18; }
  .trim { fill: none; stroke-width: 13; }
</style>
