<script>
  import { tr, intlTag, trn } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { nbaToday, loadNbaToday, hasLiveGames, pollLive } from '$lib/stores/nba-today.js';
  import { totalLineFor } from '$lib/product/teams.js';
  import { featuredGame } from '$lib/product/duel.js';
  import GameDuel from './GameDuel.svelte';
  import GameRail from './GameRail.svelte';

  /** Visitors are sent to sign in instead of the app. */
  export let cta = { href: '/sports/nba', label: tr('Ver todos los partidos') };

  // Today's real NBA slate with consensus total lines; never filled with samples.
  let chosen = null;
  onMount(() => { loadNbaToday(); return pollLive(() => hasLiveGames($nbaToday.games), () => loadNbaToday({ force: true, quiet: true })); });
  const timeFormat = new Intl.DateTimeFormat(intlTag(), { hour: '2-digit', minute: '2-digit' });
  $: ({ state, games, fetchedAt, lines } = $nbaToday);
  $: busy = state === 'loading' || state === 'idle';
  $: featured = games.find(g => g.id === chosen) || featuredGame(games);
</script>

<section class="board" aria-labelledby="board-title" aria-busy={busy}>
  <div class="board-head">
    <h2 id="board-title" class="slash">{tr('Hoy en la NBA')}</h2>
    {#if state === 'ready'}<span>{trn(games.length, '{n} partido', '{n} partidos')}{#if hasLiveGames(games)}<em>{tr(', se actualiza cada minuto')}</em>{/if}</span>{/if}
  </div>

  {#if busy}
    <div class="skeleton rail-wait" aria-hidden="true"></div><div class="skeleton duel-wait" role="status" aria-label={tr('Cargando partidos')}></div>
  {:else if state === 'ready' && featured}
    {#if games.length > 1}<GameRail {games} {lines} selectedId={featured.id} onSelect={id => (chosen = id)} />{/if}
    <GameDuel game={featured} line={totalLineFor(featured, lines)} label={chosen ? tr('NBA hoy') : tr('Partido destacado')} level={3}>
      <a class="cta" href={cta.href}>{cta.label}</a>
    </GameDuel>
  {:else if state === 'empty'}
    <p class="state">{tr('No hay partidos programados hoy según el proveedor.')}</p>
  {:else}
    <div class="state"><p>{tr('No pudimos confirmar los partidos ahora mismo. No mostramos datos sin fuente.')}</p><button type="button" on:click={() => loadNbaToday({ force: true })}>{tr('Reintentar')}</button></div>
  {/if}

  <p class="source">
    {#if fetchedAt && state !== 'unavailable'}{tr('Partidos: balldontlie · consultado {fetchedAt} · hora local', { fetchedAt: timeFormat.format(fetchedAt) })}{:else}{tr('Partidos: balldontlie')}{/if}.
    {#if state === 'ready'}{#if lines}{tr('Líneas de total: {source} · mediana entre casas · actualizadas {v}.', { source: lines.source, v: timeFormat.format(new Date(lines.fetchedAt)) })}{:else}{tr('Líneas de total no disponibles ahora mismo.')}{/if}{/if}
  </p>
</section>

<style>
  .board { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; font-variant-numeric: tabular-nums; }
  .board-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .board-head span { font-size: 14px; color: var(--nio-muted); }
  h2 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 26px; line-height: 1; margin: 0; }
  .board-head em { font-style: normal; }
  .cta { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 18px; border-radius: 12px; background: #f5c04a; color: #111317; font-weight: 700; font-size: 14px; text-align: center; text-decoration: none; transition: background-color .18s; }
  .cta:hover { background: #ffd77a; }
  .skeleton { background: linear-gradient(100deg, var(--nio-surface) 30%, var(--nio-raised) 50%, var(--nio-surface) 70%) 0 0 / 220% 100%; animation: shimmer 1.4s linear infinite; }
  .rail-wait { height: 92px; border-radius: 14px; } .duel-wait { height: 420px; border-radius: 24px; }
  @keyframes shimmer { from { background-position: 110% 0; } to { background-position: -110% 0; } }
  .state { margin: 0; padding: 34px 28px; border: 1px solid var(--nio-border); border-radius: 24px; background: var(--nio-surface); color: var(--nio-muted); font-size: 15px; }
  .state p { margin: 0 0 14px; }
  .state button { min-height: 46px; padding: 0 18px; border-radius: 12px; border: 1px solid var(--nio-border); background: none; color: var(--nio-ink); font: 600 14px/1 var(--font-sans); cursor: pointer; }
  .source { margin: 0; font-size: 13px; line-height: 1.6; color: var(--nio-muted); }
  .cta:focus-visible, button:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; }
  @media (max-width: 640px) { .board-head em { display: none; } .cta { width: 100%; } .duel-wait { height: 470px; } }
  @media (prefers-reduced-motion: reduce) { .skeleton { animation: none; } }
</style>
