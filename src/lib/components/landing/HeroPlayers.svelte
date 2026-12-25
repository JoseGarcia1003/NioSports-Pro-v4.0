<script>
  import { num, tr } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { nbaToday, loadNbaToday } from '$lib/stores/nba-today.js';
  import { nbaSeason, loadNbaSeason } from '$lib/stores/nba-season.js';
  import { featuredGame, teamBright } from '$lib/product/duel.js';
  import { backdrop, topScorer } from '$lib/product/uniforms.js';
  import PlayerFigure from '$lib/components/PlayerFigure.svelte';

  // The two leading scorers of today's featured game; on days without games,
  // the two best scorers of the season from different teams.
  onMount(() => { loadNbaToday(); loadNbaSeason(); });

  function pair(players, game) {
    if (!players?.length) return [];
    const today = game ? [topScorer(players, game.visitor_team.abbreviation), topScorer(players, game.home_team.abbreviation)] : [];
    if (today.length === 2 && today.every(Boolean)) return today;
    const best = [...new Set(players.map(p => p.team))].map(t => topScorer(players, t)).filter(Boolean).sort((a, b) => b.pts - a.pts);
    return best.slice(0, 2);
  }
  $: settled = !['idle', 'loading'].includes($nbaToday.state) && $nbaSeason.state === 'ready';
  $: game = featuredGame($nbaToday.games);
  $: players = settled ? pair($nbaSeason.data.players, game) : [];
</script>

<div class="stage">
  {#each players as p, i (p.id)}
    <figure class={i ? 'right' : 'left'} style={`--team:${backdrop(p.team)};--bright:${teamBright(p.team)}`}>
      <div class="player"><PlayerFigure name={p.name} team={p.team} /></div>
      <figcaption><b>{num(p.pts, 1, 1)}</b><span>{tr('puntos por partido')}</span></figcaption>
    </figure>
  {/each}
  <i class="seam" aria-hidden="true"></i>
</div>

<style>
  .stage { position: absolute; inset: 0; background: #0a0c10; }
  figure { position: absolute; inset: 0; margin: 0; overflow: hidden; color: #fff; }
  .left { background: radial-gradient(60% 70% at 34% 44%, color-mix(in srgb, var(--team) 88%, #fff), color-mix(in srgb, var(--team) 38%, #0a0c10) 78%); clip-path: polygon(var(--edge, 22%) 0, 62% 0, 46% 100%, 0 100%); animation: from-left .7s var(--ease-out) both; }
  .right { background: radial-gradient(60% 70% at 76% 44%, color-mix(in srgb, var(--team) 88%, #fff), color-mix(in srgb, var(--team) 38%, #0a0c10) 78%); clip-path: polygon(62% 0, 100% 0, 100% 100%, 46% 100%); animation: from-right .7s var(--ease-out) both; }
  @keyframes from-left { from { opacity: 0; transform: translateX(-6%); } }
  @keyframes from-right { from { opacity: 0; transform: translateX(6%); } }
  .seam { position: absolute; inset: 0; background: linear-gradient(180deg, #f5c04a, #fff3cf 50%, #f5c04a); clip-path: polygon(calc(62% - 2px) 0, calc(62% + 2px) 0, calc(46% + 2px) 100%, calc(46% - 2px) 100%); }
  .player { position: absolute; bottom: -4%; width: 72%; }
  .left .player { left: -5%; } .right .player { right: -9%; }
  figcaption { position: absolute; top: 28px; display: flex; align-items: baseline; gap: 8px; padding: 8px 14px; border-radius: 12px; background: rgba(10, 12, 16, .86); font-size: 13px; font-weight: 600; }
  .left figcaption { left: 24%; } .right figcaption { right: 24px; }
  figcaption b { font: 800 30px/1 var(--font-display); }
  @media (max-width: 900px) { figcaption { top: auto; bottom: 12px; padding: 6px 10px; font-size: 12px; } figcaption b { font-size: 24px; } figcaption span { max-width: 74px; line-height: 1.15; } .left figcaption { left: 12px; } .right figcaption { right: 12px; } .player { width: 82%; bottom: 40px; } .left .player { left: -16%; } .right .player { right: -20%; } }
  @media (prefers-reduced-motion: reduce) { figure { animation: none; } }
</style>
