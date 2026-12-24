<script>
  import { tr, intlTag } from '$lib/i18n';
  import { ChevronLeft, ChevronRight } from 'lucide-svelte';
  import { afterUpdate } from 'svelte';
  import { gameStatus, totalLineFor } from '$lib/product/teams.js';
  import { duelStyle } from '$lib/product/duel.js';
  import RollingNumber from './RollingNumber.svelte';

  /** One tap per game: the scores strip shared by Hoy and Partidos. */
  export let games = [];
  export let lines = null;
  export let selectedId = null;
  export let onSelect = () => {};
  export let label = tr('Partidos NBA');

  const clock = new Intl.DateTimeFormat(intlTag(), { hour: '2-digit', minute: '2-digit' });
  const status = g => gameStatus(Number.isFinite(Date.parse(g.datetime)) ? g : { ...g, datetime: g.status }, d => clock.format(d));
  let strip, start = true, end = true, revealed = null;
  function edges() { if (strip) { start = strip.scrollLeft < 8; end = strip.scrollLeft + strip.clientWidth > strip.scrollWidth - 8; } }
  const move = dir => strip.scrollBy({ left: dir * strip.clientWidth * 0.8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  afterUpdate(() => {
    const on = strip?.querySelector('[aria-pressed="true"]');
    if (on && revealed !== selectedId && strip.clientWidth) { revealed = selectedId; strip.scrollTo?.({ left: Math.max(0, on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2) }); }
    edges();
  });
</script>

<svelte:window on:resize={edges} />
<div class="rail" class:more-left={!start} class:more-right={!end}>
  {#if !start}<button class="arrow left" type="button" aria-label={tr('Partidos anteriores')} on:click={() => move(-1)}><ChevronLeft size={20} /></button>{/if}
  <div class="strip" role="group" aria-label={label} bind:this={strip} on:scroll|passive={edges}>
    {#each games as game (game.id)}
      {@const st = status(game)}
      {@const ou = st.score ? null : totalLineFor(game, lines)}
      <button type="button" class="game" style={duelStyle(game)} aria-pressed={selectedId === game.id}
        aria-label={tr('{full_name} en {full_name2}, {label}{v}', { full_name: game.visitor_team.full_name, full_name2: game.home_team.full_name, label: st.label, v: st.score ? `, ${game.visitor_team_score} a ${game.home_team_score}` : '' })} on:click={() => onSelect(game.id)}>
        <span class="state" class:live={st.live}>{st.label}{#if ou}<em>O/U {ou.point.toLocaleString(intlTag(), { maximumFractionDigits: 1 })}</em>{/if}</span>
        <span class="row v" class:dim={st.score && !st.live && game.visitor_team_score < game.home_team_score}><i></i>{game.visitor_team.abbreviation}{#if st.score}<b><RollingNumber value={game.visitor_team_score} /></b>{/if}</span>
        <span class="row h" class:dim={st.score && !st.live && game.home_team_score < game.visitor_team_score}><i></i>{game.home_team.abbreviation}{#if st.score}<b><RollingNumber value={game.home_team_score} /></b>{/if}</span>
      </button>
    {/each}
  </div>
  {#if !end}<button class="arrow right" type="button" aria-label={tr('Más partidos')} on:click={() => move(1)}><ChevronRight size={20} /></button>{/if}
</div>

<style>
  .rail { position: relative; }
  .strip { display: flex; gap: 10px; overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity; padding: 3px; margin: -3px; position: relative; }
  .strip::-webkit-scrollbar { display: none; }
  .more-right .strip { mask-image: linear-gradient(90deg, #000 calc(100% - 56px), transparent); }
  .more-left .strip { mask-image: linear-gradient(90deg, transparent, #000 56px); }
  .more-left.more-right .strip { mask-image: linear-gradient(90deg, transparent, #000 56px, #000 calc(100% - 56px), transparent); }
  .game { flex: 1 0 158px; max-width: 280px; scroll-snap-align: center; display: grid; gap: 5px; padding: 12px 14px; text-align: left; font: inherit; color: var(--nio-ink); background: var(--nio-surface); border: 1px solid var(--nio-border); border-radius: 14px; cursor: pointer; transition: background-color .18s, border-color .18s, transform .18s; font-variant-numeric: tabular-nums; }
  .game:hover { background: var(--nio-raised); }
  .game:active { transform: scale(.97); }
  .game[aria-pressed="true"] { border-color: var(--nio-gold); background: var(--nio-raised); box-shadow: 0 0 0 1px var(--nio-gold); }
  .state { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; font-weight: 600; color: var(--nio-muted); white-space: nowrap; }
  .state.live { color: var(--nio-hit); }
  .state em { font-style: normal; color: var(--nio-accent); }
  .row { display: flex; align-items: center; gap: 9px; font-family: var(--font-display); font-weight: 700; font-size: 21px; line-height: 1.1; letter-spacing: .02em; }
  .row i { width: 4px; height: 17px; border-radius: 2px; background: var(--vb); }
  .row.h i { background: var(--hb); }
  .row b { margin-left: auto; font-weight: 800; }
  .dim { color: var(--nio-muted); }
  .arrow { position: absolute; z-index: 2; top: 50%; transform: translateY(-50%); display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border-radius: 50%; border: 1px solid var(--nio-border); background: var(--nio-raised); color: var(--nio-ink); cursor: pointer; box-shadow: 0 6px 20px var(--nio-shadow); }
  .arrow:hover { border-color: var(--nio-gold); }
  .left { left: -8px; } .right { right: -8px; }
  button:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  @media (hover: none) { .arrow { display: none; } }
  @media (max-width: 640px) { .game { flex-basis: 140px; } }
  @media (prefers-reduced-motion: reduce) { .game { transition: none; } .game:active { transform: none; } }
</style>
