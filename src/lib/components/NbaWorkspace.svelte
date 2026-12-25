<script>
  import { tr, clock } from '$lib/i18n';
  import { onMount, onDestroy } from 'svelte';
  import { get } from 'svelte/store';
  import { RotateCw, Search } from 'lucide-svelte';
  import { nbaCalendarUrl, nbaCalendarRows } from '$lib/product/calendar.js';
  import { totalLineFor } from '$lib/product/teams.js';
  import { featuredGame } from '$lib/product/duel.js';
  import { hasLiveGames, nbaToday, pollLive } from '$lib/stores/nba-today.js';
  import GameDuel from './GameDuel.svelte';
  import GameRail from './GameRail.svelte';
  import MatchPreview from './MatchPreview.svelte';
  let dayIndex=0, search='', games=[], selectedId=null, loading=true, unavailable=false, fetchedAt=null, mounted=false, signature=-1;
  let controller, generation=0;
  $: filtered=games.filter(game=>`${game.home_team.full_name} ${game.visitor_team.full_name}`.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es')));
  $: selected=filtered.find(game=>game.id===selectedId)||featuredGame(filtered);
  $: if(mounted && signature!==dayIndex){signature=dayIndex;load();loadPreviews(dayIndex);}
  const DAYS=[[-1,tr('Ayer')],[0,tr('Hoy')],[1,tr('Mañana')]];
  // Form, rest and meetings per game; optional context that never blocks the calendar.
  let previews={};
  async function loadPreviews(day){
    if(day<0||previews[day])return;
    try{const r=await fetch(`/api/nba/context${day?'?day=1':''}`);const b=await r.json();if(r.ok&&b.games)previews={...previews,[day]:b};}catch{/* the calendar stands on its own */}
  }
  $: preview=selected&&previews[dayIndex]?.games?.[selected.id];
  // Market totals (cached server-side, public): the O/U next to each game.
  let lines=null;
  onMount(()=>{selectedId=Number(new URLSearchParams(location.search).get('game'))||null;mounted=true;fetch('/api/odds/nba-totals').then(async r=>{const b=await r.json();lines=r.ok&&Array.isArray(b.events)?b:null;}).catch(()=>{lines=null;});return pollLive(()=>dayIndex===0&&!loading&&hasLiveGames(games),()=>load(true));});
  onDestroy(()=>{generation++;controller?.abort();});
  async function load(quiet=false){
    const run=++generation;controller?.abort();controller=new AbortController();
    if(!quiet){loading=true;unavailable=false;games=[];fetchedAt=null;}
    // Coming from Hoy the slate is already here: show it at once and refresh behind.
    const known=get(nbaToday);
    if(!quiet&&dayIndex===0&&known.state==='ready'){games=known.games;fetchedAt=known.fetchedAt;loading=false;quiet=true;}
    try{
      const response=await fetch(nbaCalendarUrl(Date.now(),dayIndex),{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
      const body=await response.json();const rows=nbaCalendarRows(response,body);
      if(run===generation){games=rows;fetchedAt=new Date();}
    }catch{if(run===generation&&!quiet)unavailable=true;}
    finally{if(run===generation)loading=false;}
  }
</script>

<div class="nba">
  <header class="page-head">
    <div><h1>{tr('Partidos')}</h1><p>{tr('Ayer, hoy y mañana. Elige un partido para ver cómo llegan los equipos.')}</p></div>
    <div class="toolbar">
      <div class="days" role="group" aria-label={tr('Día NBA')}>{#each DAYS as [id,label]}<button type="button" class:active={dayIndex===id} aria-pressed={dayIndex===id} on:click={()=>{selectedId=null;dayIndex=id;}}>{label}</button>{/each}</div>
      <label class="search" class:few={games.length<7&&!search}><Search size={18} aria-hidden="true"/><span class="sr">{tr('Buscar equipo')}</span><input type="search" bind:value={search} placeholder={tr('Buscar equipo')}/></label>
      <button type="button" class="refresh" on:click={()=>load()} disabled={loading} aria-label={tr('Actualizar calendario')} title={tr('Actualizar calendario')}><RotateCw size={18} aria-hidden="true"/></button>
    </div>
  </header>

  {#if loading}<div role="status" class="wait"><span class="sr">{tr('Consultando la jornada.')}</span><div class="skeleton rail-wait"></div><div class="skeleton duel-wait"></div></div>
  {:else if unavailable}<div class="empty" role="alert"><h2>{tr('La jornada necesita una fuente disponible.')}</h2><p>{tr('No pudimos confirmar los partidos. Puedes reintentar o ver cómo se construye el análisis mientras se restablece la información.')}</p><div class="empty-actions"><button type="button" class="act main" on:click={()=>load()}>{tr('Reintentar consulta')}</button><a class="act" href="/methodology">{tr('Conocer la metodología')}</a></div></div>
  {:else if filtered.length===0}<div class="empty"><h2>{search?tr('Ningún equipo coincide con tu búsqueda.'):tr('No hay NBA este día.')}</h2><p>{search?tr('Prueba con otro equipo o limpia la búsqueda.'):tr('El calendario recibido no tiene partidos para esta fecha. Mira otro día.')}</p>{#if search}<button type="button" class="act" on:click={()=>search=''}>{tr('Limpiar búsqueda')}</button>{:else}<div class="empty-actions">{#each DAYS.filter(([id])=>id!==dayIndex) as [id,label]}<button type="button" class="act" on:click={()=>{selectedId=null;dayIndex=id;}}>{tr('Ver {v}', { v: label.toLowerCase() })}</button>{/each}</div>{/if}</div>
  {:else}
    <GameRail games={filtered} {lines} selectedId={selected?.id} onSelect={id=>selectedId=id}/>
    <section class="report" aria-label={tr('Contexto del partido')}>
      <GameDuel game={selected} line={totalLineFor(selected,lines)} {preview} label={`NBA ${DAYS.find(([id])=>id===dayIndex)[1].toLowerCase()}`}>
        <a class="act main" href={`/sports/nba/partido/${selected.id}`}>{tr('Ver el partido completo')}</a>{#if dayIndex>=0}<a class="act" href={`/sports/nba/props?game=${selected.id}`}>{tr('Props de jugadores')}</a><a class="act" href={`/sports/nba/puntos?game=${selected.id}`}>{tr('Mercado de puntos')}</a>{/if}
      </GameDuel>
      <p class="source">{tr('Partidos: balldontlie, {fetchedAt}', { fetchedAt: clock(fetchedAt) })}{#if lines}{tr('. Líneas de total: {source}, mediana entre casas', { source: lines.source })}{/if}{tr('. Hora local.')}</p>
      {#if preview}{#key selected.id}<div class="context"><MatchPreview {preview} through={previews[dayIndex].through}/></div>{/key}
      {:else if dayIndex>=0}<p class="source">{tr('La comparación de los equipos aparece cuando hay resultados recientes guardados. Lesiones y descansos requieren confirmación aparte.')}</p>{/if}
    </section>
  {/if}
</div>

<style>
  .nba { max-width: 1320px; margin: auto; padding: 14px 24px 100px; color: var(--nio-ink); font-variant-numeric: tabular-nums; }
  .page-head { display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 18px 28px; margin: 0 0 22px; }
  h1 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(34px, 4vw, 52px); line-height: .95; margin: 0 0 8px; }
  .page-head p { color: var(--nio-muted); margin: 0; font-size: 15px; }
  .toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .days { display: flex; padding: 3px; border: 1px solid var(--nio-border); border-radius: 13px; background: var(--nio-surface); }
  .days button { min-width: 84px; min-height: 44px; border: 0; border-radius: 10px; background: none; color: var(--nio-muted); font: 600 14px/1 var(--font-sans); cursor: pointer; transition: background-color .18s, color .18s; }
  .days button:hover { color: var(--nio-ink); }
  .days .active { background: var(--nio-action); color: var(--nio-action-ink); }
  .days .active:hover { color: var(--nio-action-ink); }
  .search { display: flex; align-items: center; gap: 10px; min-height: 50px; padding: 0 14px; border: 1px solid var(--nio-border); border-radius: 13px; background: var(--nio-surface); color: var(--nio-muted); }
  .search:focus-within { border-color: var(--nio-gold); }
  .search input { width: 170px; min-width: 0; padding: 0; border: 0; background: none; color: var(--nio-ink); font: 15px var(--font-sans); outline: none; }
  .search input::placeholder { color: var(--nio-muted); opacity: 1; }
  .refresh { display: grid; place-items: center; width: 50px; height: 50px; padding: 0; border: 1px solid var(--nio-border); border-radius: 13px; background: var(--nio-surface); color: var(--nio-ink); cursor: pointer; }
  .refresh:hover { border-color: var(--nio-muted); }
  .refresh :global(svg) { transition: transform .5s var(--ease-out); }
  .refresh:active :global(svg) { transform: rotate(180deg); }
  .report { margin-top: 14px; }
  .report :global(.duel) { view-transition-name: duel; }
  .source { margin: 14px 0 0; font-size: 13px; line-height: 1.6; color: var(--nio-muted); }
  .context { margin-top: 34px; }
  .act { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 18px; border-radius: 12px; border: 1px solid var(--nio-border); background: none; color: var(--nio-ink); font: 600 14px/1 var(--font-sans); text-decoration: none; cursor: pointer; transition: transform .18s, background-color .18s; }
  .report .act { border-color: rgba(255, 255, 255, .22); background: rgba(10, 12, 16, .55); color: #fff; }
  .act:active { transform: scale(.97); }
  .act.main, .report .act.main { border-color: transparent; background: #f5c04a; color: #111317; font-weight: 700; }
  .act.main:hover, .report .act.main:hover { background: #ffd77a; }
  .empty { display: grid; justify-items: start; gap: 12px; padding: 44px 32px; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); }
  .empty h2 { margin: 0; font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 30px; line-height: 1; }
  .empty p { margin: 0 0 8px; max-width: 560px; color: var(--nio-muted); line-height: 1.6; }
  .empty-actions { display: flex; flex-wrap: wrap; gap: 10px; }
  .wait { display: grid; gap: 14px; }
  .skeleton { background: linear-gradient(100deg, var(--nio-surface) 30%, var(--nio-raised) 50%, var(--nio-surface) 70%) 0 0 / 220% 100%; animation: shimmer 1.4s linear infinite; }
  .rail-wait { height: 92px; border-radius: 14px; } .duel-wait { height: 420px; border-radius: 24px; }
  @keyframes shimmer { from { background-position: 110% 0; } to { background-position: -110% 0; } }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  a:focus-visible, button:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; }
  @media (max-width: 760px) {
    .nba { padding: 10px 16px 100px; }
    .page-head { margin-bottom: 16px; } .toolbar { width: 100%; } .days { flex: 1; } .days button { flex: 1; min-width: 0; }
    .page-head p, .search.few { display: none; } h1 { margin: 0; }
    .search { order: 1; flex: 1 1 100%; } .search input { width: 100%; }
    .act { flex: 1 1 auto; } .report .act.main { flex-basis: 100%; }
  }
  @media (prefers-reduced-motion: reduce) { .skeleton { animation: none; } .act, .refresh :global(svg) { transition: none; } .act:active { transform: none; } }
</style>
