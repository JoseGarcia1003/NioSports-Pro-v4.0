<script>
  import { day, link, num, tr } from '$lib/i18n';
  import { nbaSeason } from '$lib/stores/nba-season.js';
  import { backdrop, leaders } from '$lib/product/uniforms.js';
  import PlayerFigure from '$lib/components/PlayerFigure.svelte';

  // Leader of each main statistic this season. The hero already asked for the
  // season; without it this section stays out of the page.
  const UNIT = { pts: tr('puntos por partido'), reb: tr('rebotes por partido'), ast: tr('asistencias por partido'), fg3m: tr('triples por partido') };
  $: busy = ['idle', 'loading'].includes($nbaSeason.state);
  $: cards = $nbaSeason.state === 'ready' ? leaders($nbaSeason.data.players, Object.keys(UNIT)) : [];
</script>

{#if busy || cards.length}
  <section class="leaders" aria-labelledby="leaders-title" aria-busy={busy}>
    <div class="head"><h2 id="leaders-title">{tr('Los que mandan esta temporada')}</h2><a href={link('/sports/nba/estadisticas')}>{tr('Ver todas las estadísticas')}</a></div>
    <ul>
      {#each busy ? Object.keys(UNIT).map(key => ({ key })) : cards as { key, player } (key)}
        <li class:wait={!player} style={player ? `--team:${backdrop(player.team)}` : ''}>
          {#if player}
            <div class="fig"><PlayerFigure name={player.name} team={player.team} decorative /></div>
            <p><b>{num(player[key], 1, 1)}</b><span>{UNIT[key]}</span><strong>{player.name}</strong></p>
          {/if}
        </li>
      {/each}
    </ul>
    {#if !busy && $nbaSeason.data.through}<p class="source">{tr('Fase regular {season}, hasta el {date}. Entre quienes jugaron al menos la mitad de los partidos.', { season: $nbaSeason.data.season, date: day($nbaSeason.data.through, { day: 'numeric', month: 'long' }) })}</p>{/if}
  </section>
{/if}

<style>
  .leaders { padding-bottom: 72px; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 10px 24px; margin-bottom: 24px; }
  h2 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(36px, 4.6vw, 64px); line-height: .95; margin: 0; text-wrap: balance; }
  .head a { display: inline-flex; align-items: center; min-height: var(--tap, 44px); color: var(--nio-accent); font-weight: 600; font-size: 15px; text-underline-offset: 4px; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
  li { position: relative; isolation: isolate; overflow: hidden; display: flex; align-items: flex-end; height: 440px; padding: 20px; border-radius: 22px; color: #fff; background: radial-gradient(90% 60% at 50% 36%, color-mix(in srgb, var(--team) 88%, #fff), color-mix(in srgb, var(--team) 40%, #0a0c10) 76%, color-mix(in srgb, var(--team) 22%, #0a0c10)); }
  li.wait { background: var(--nio-surface); }
  li::before { content: ''; position: absolute; z-index: -1; inset: 0; background: linear-gradient(0deg, rgba(10, 12, 16, .95) 24%, transparent 50%); }
  li.wait::before { content: none; }
  .fig { position: absolute; z-index: -2; left: 50%; top: 22px; width: min(276px, 96%); transform: translateX(-50%); transition: transform .5s var(--ease-out); }
  li:hover .fig { transform: translateX(-50%) scale(1.04); }
  li p { display: grid; margin: 0; }
  b { font: 800 64px/.85 var(--font-display); }
  li span { margin-top: 8px; font-size: 13px; color: rgba(255, 255, 255, .84); }
  strong { margin-top: 4px; font-size: 17px; font-weight: 600; }
  .source { margin: 14px 0 0; font-size: 13px; color: var(--nio-muted); }
  @media (max-width: 1000px) { ul { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 640px) { .leaders { padding-bottom: 48px; } ul { gap: 10px; } li { height: 300px; padding: 14px; border-radius: 18px; } .fig { top: 14px; width: 104%; } b { font-size: 46px; } strong { font-size: 15px; } }
  @media (prefers-reduced-motion: reduce) { .fig, li:hover .fig { transition: none; transform: translateX(-50%); } }
</style>
