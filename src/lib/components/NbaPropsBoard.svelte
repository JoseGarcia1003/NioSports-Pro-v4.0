<script>
  import { tr, intlTag, trn } from '$lib/i18n';
  import { onMount, tick } from 'svelte';
  import { STATS, toGame, hitRate, average, referenceLine, seasonGames, statValue, defenseFor, splitRate, sided, sortRows, teammateSplit, defenseForPosition } from '$lib/nba/props.js';
  import { playerKey, startLabel } from '$lib/product/teams.js';
  import { duelStyle } from '$lib/product/duel.js';
  import { analyseProp } from '$lib/nba/analysis.js';
  import { authenticatedFetch } from '$lib/services/authenticated-fetch.js';
  import { fetchBoard, keptBoard } from '$lib/stores/nba-board.js';
  import { projectionLine } from '$lib/stats/calibration.js';
  import { backdrop } from '$lib/product/uniforms.js';
  import JerseyMark from './JerseyMark.svelte';
  import PlayerFigure from './PlayerFigure.svelte';
  import ProLock from './ProLock.svelte';
  import ProjectionStrip from './ProjectionStrip.svelte';
  import { page } from '$app/stores';
  import NbaTeamsBoard from './NbaTeamsBoard.svelte';
  import BetSheet from './BetSheet.svelte';
  import StaleNotice from './StaleNotice.svelte';

  let state = 'loading';
  let payload = null;
  let stat = 'pts';
  let gameFilter = 'all';
  let query = '';
  let side = 'over';
  let venue = 'all';
  let minMinutes = 0;
  let sortBy = 'minutes';
  // Long slates: show 20 players at a time; filters fold away on phones.
  const PAGE = 20;
  let shown = PAGE;
  let showFilters = false;
  $: activeFilters = (side !== 'over') + (venue !== 'all') + (minMinutes > 0) + (sortBy !== 'minutes');
  $: stat, gameFilter, query, side, venue, minMinutes, sortBy, day, (shown = PAGE);
  let lines = {};
  let selected = null;
  let controller;
  let day = 0;
  let detailEl;
  /** 'players' (Props jugadores) or 'teams' (Mercado de puntos): each has its own page. */
  export let mode = 'players';
  $: view = mode;
  // The server says whether each data set is recent enough; unknown is not a warning.
  $: statsStale = payload?.statsFresh === false && !!payload.statsThrough;
  $: teamsStale = payload?.teamsFresh === false && !!payload.teamsThrough;

  async function load(nextDay = day) {
    day = nextDay;
    selected = null;
    gameFilter = 'all';
    controller?.abort();
    controller = new AbortController();
    const kept = keptBoard(day);
    if (!kept) state = 'loading';
    try {
      const body = kept ?? await fetchBoard(day, controller.signal);
      payload = { ...body, players: body.players.map(p => ({ ...p, games: p.games.map(toGame) })) };
      state = payload.players.length ? 'ready' : 'empty';
    } catch (err) {
      if (err?.name !== 'AbortError') state = 'unavailable';
    }
  }
  onMount(() => {
    // ?game=<id> (from the NBA hub) opens the board filtered to that game.
    const requested = $page?.url?.searchParams?.get('game');
    load().then(() => { if (requested && payload?.games?.some(g => String(g.id) === requested)) gameFilter = requested; });
    loadMarket();
    return () => controller?.abort();
  });

  // Sportsbook player-points lines (consensus across books), when available.
  let market = null;
  async function loadMarket() {
    try {
      const res = await authenticatedFetch('/api/odds/nba-player-points');
      const body = await res.json();
      market = res.ok && body.players && typeof body.players === 'object' && !Array.isArray(body.players) && Number.isFinite(Date.parse(body.fetchedAt)) ? body : null;
    } catch { market = null; }
  }
  function marketLine(p, s) {
    if (s !== 'pts' || !market) return null;
    const m = market.players[playerKey(p.name)];
    return m && Number.isFinite(m.consensus) ? m : null;
  }

  let history = {};
  // Rotation teammates per player and the one chosen for the "sin compañero" split.
  let mates = {};
  let mateId = '';
  async function loadHistory(id) {
    if (history[id]) return;
    history = { ...history, [id]: 'loading' };
    try {
      const res = await authenticatedFetch(`/api/nba/player?id=${id}`);
      const body = await res.json();
      if (!res.ok) throw new Error();
      history = { ...history, [id]: body.locked ? 'locked' : body.games.map(toGame) };
      mates = { ...mates, [id]: Array.isArray(body.teammates) ? body.teammates : null };
    } catch { history = { ...history, [id]: 'error' }; }
  }

  // Desktop: a panel beside the table. Below 1100px: a sheet over it, so the
  // reader never loses their place in a long list.
  let opener = null;
  const sheet = () => typeof window !== 'undefined' && window.innerWidth < 1100;
  async function select(id) {
    selected = selected === id ? null : id;
    mateId = '';
    if (!selected) return;
    loadHistory(selected);
    if (sheet()) { opener = document.activeElement; await tick(); detailEl?.querySelector('.close')?.focus({ preventScroll: true }); }
  }
  function close() { selected = null; opener?.focus?.({ preventScroll: true }); opener = null; }

  // Saves the open prop as a bet, with the line and side on screen.
  let draft = null;
  function betOn(r) {
    const g = payload.games.find(x => x.id === r.p.gameId);
    if (g) draft = { market: 'player', source: 'board', gameId: g.id, day: payload.day, tipoff: g.datetime, home: g.home, visitor: g.visitor, playerId: r.p.id, name: r.p.name, team: r.p.team, stat, side, line: r.line };
  }
  const canBet = r => payload?.day && !/final|postponed|cancel/i.test(payload.games.find(x => x.id === r.p.gameId)?.status ?? 'final');

  const key = (p, s) => `${p.id}:${s}`;
  function lineOf(p, s, overrides, _market) { return overrides[key(p, s)] ?? marketLine(p, s)?.consensus ?? referenceLine(p.games, s); }
  function nudge(p, delta) {
    const current = lineOf(p, stat, lines);
    lines = { ...lines, [key(p, stat)]: Math.max(0.5, Math.round((current + delta) * 2) / 2) };
  }
  function reset(p) { const { [key(p, stat)]: _, ...rest } = lines; lines = rest; }

  const pct = r => (r.rate == null ? '—' : `${Math.round(r.rate * 100)}%`);
  const tone = r => (r.rate == null ? '' : r.rate >= 0.6 ? 'hit' : r.rate <= 0.4 ? 'miss' : '');
  const fmt = n => (n == null ? '—' : n.toLocaleString(intlTag(), { maximumFractionDigits: 1 }));
  const shortDate = d => new Date(`${d}T12:00:00Z`).toLocaleDateString(intlTag(), { day: 'numeric', month: 'short' });
  const timeFormat = new Intl.DateTimeFormat(intlTag(), { hour: '2-digit', minute: '2-digit' });

  $: rows = sortRows((payload?.players || [])
    .filter(p => gameFilter === 'all' || String(p.gameId) === gameFilter)
    .filter(p => venue === 'all' || (venue === 'home') === p.home)
    .filter(p => p.minutesL5 >= minMinutes)
    .filter(p => !query.trim() || p.name.toLowerCase().includes(query.trim().toLowerCase()) || p.team.toLowerCase() === query.trim().toLowerCase())
    .map(p => {
      const line = lineOf(p, stat, lines, market);
      const book = key(p, stat) in lines ? null : marketLine(p, stat);
      return { p, line, book, custom: key(p, stat) in lines, l5: sided(hitRate(p.games, stat, line, 5), side), l10: sided(hitRate(p.games, stat, line, 10), side), l20: sided(hitRate(p.games, stat, line, 20), side), season: sided(hitRate(seasonGames(p.games), stat, line), side), avg: average(p.games, stat, 10), spark: p.games.slice(0, 10).reverse(), def: defenseFor(payload?.defense, p.opp, stat), posDef: defenseForPosition(payload?.defenseByPosition, p.opp, p.position, stat) };
    }), sortBy);
  // A bar "hits" when it lands on the chosen side of the line.
  $: isHit = (v, line) => (side === 'under' ? v < line : v > line);
  $: isMiss = (v, line) => (side === 'under' ? v > line : v < line);
  $: if (selected && !rows.some(r => r.p.id === selected)) selected = null;
  $: detail = rows.find(r => r.p.id === selected);
</script>

<svelte:window on:keydown={e => { if (e.key === 'Escape' && selected && !draft) close(); }} />
<section class="props" class:open={detail} aria-labelledby="props-title">
  <header class="head">
    <div>
      <h1 id="props-title">{view === 'teams' ? tr('Mercado de puntos') : tr('Props de jugadores')}</h1>
      <p class="lead">{view === 'teams' ? tr('Cuántas veces cada equipo y cada partido superaron la línea.') : tr('Cuántas veces cada jugador superó la línea en sus últimos partidos.')}{#if view === 'players'}{tr('{v}Datos oficiales de box score', { v: ' ' })}{#if payload?.statsThrough}{tr('{v}hasta el {statsThrough}', { v: ' ', statsThrough: shortDate(payload.statsThrough) })}{/if}.{/if}</p>
    </div>
    <div class="days" role="group" aria-label={tr('Día')}>
      <button type="button" class:on={day === 0} aria-pressed={day === 0} on:click={() => load(0)}>{tr('Hoy')}</button>
      <button type="button" class:on={day === 1} aria-pressed={day === 1} on:click={() => load(1)}>{tr('Mañana')}</button>
    </div>
  </header>


  {#if view === 'players' && statsStale}
    <StaleNotice through={payload.statsThrough} detail={tr('Los porcentajes describen esos partidos, no la forma actual, y algún jugador puede haber cambiado de equipo. No los uses para decidir hoy.')} />
  {:else if view === 'teams' && teamsStale}
    <StaleNotice through={payload.teamsThrough} what={tr('Las cifras de equipos')} detail={tr('Los porcentajes describen esos partidos, no la forma actual.')} />
  {/if}

  {#if payload?.games?.length}
    <div class="games" role="group" aria-label={tr('Partido')}>
      <button type="button" class:on={gameFilter === 'all'} aria-pressed={gameFilter === 'all'} on:click={() => (gameFilter = 'all')}><span>{tr('Todos los partidos')}</span><small>{payload.games.length}</small></button>
      {#each payload.games as g (g.id)}
        <button type="button" class:on={gameFilter === String(g.id)} aria-pressed={gameFilter === String(g.id)} style={duelStyle({ visitor_team: { abbreviation: g.visitor }, home_team: { abbreviation: g.home } })} on:click={() => (gameFilter = String(g.id))}><i aria-hidden="true"></i><span>{g.visitor} @ {g.home}</span><small>{startLabel(g, timeFormat)}</small></button>
      {/each}
    </div>
  {/if}

  {#if view === 'players'}
  <div class="controls">
    <div class="chips" role="group" aria-label={tr('Estadística')}>
      {#each Object.entries(STATS) as [id, s]}
        <button type="button" class:on={stat === id} aria-pressed={stat === id} on:click={() => (stat = id)}>{tr(s.short)}</button>
      {/each}
    </div>
    <input type="search" placeholder={tr('Buscar jugador o equipo (MIL)…')} aria-label={tr('Buscar jugador o equipo')} bind:value={query} />
  </div>

  <button type="button" class="filters-toggle" aria-expanded={showFilters} aria-controls="props-filters" on:click={() => (showFilters = !showFilters)}>
    {tr('Filtros')}{activeFilters ? ` · ${trn(activeFilters, '{n} activo', '{n} activos')}` : ''} <span aria-hidden="true">{showFilters ? '▲' : '▼'}</span>
  </button>
  <div class="filters" id="props-filters" class:collapsed={!showFilters}>
    <div class="segment" role="group" aria-label={tr('Lado de la línea')}>
      <button type="button" class:on={side === 'over'} aria-pressed={side === 'over'} on:click={() => (side = 'over')}>{tr('Más de')}</button>
      <button type="button" class:on={side === 'under'} aria-pressed={side === 'under'} on:click={() => (side = 'under')}>{tr('Menos de')}</button>
    </div>
    <div class="segment" role="group" aria-label={tr('Localía de hoy')}>
      {#each [['all', tr('Todos')], ['home', tr('Local')], ['away', tr('Visitante')]] as [id, label]}
        <button type="button" class:on={venue === id} aria-pressed={venue === id} on:click={() => (venue = id)}>{label}</button>
      {/each}
    </div>
    <label class="select">{tr('Minutos L5')}
      <select bind:value={minMinutes}>
        <option value={0}>{tr('Todos')}</option><option value={20}>20+</option><option value={25}>25+</option><option value={30}>30+</option>
      </select>
    </label>
    <label class="select">{tr('Ordenar')}
      <select bind:value={sortBy}>
        <option value="minutes">{tr('Más minutos')}</option><option value="l5">{tr('Mejor L5')}</option><option value="l10">{tr('Mejor L10')}</option><option value="l20">{tr('Mejor L20')}</option><option value="season">{tr('Mejor temporada')}</option>
      </select>
    </label>
  </div>
  <p class="notice">
    {#if market}<b>{tr('«Casa»')}</b>{tr(': línea real de puntos, mediana entre casas de apuestas ({source}, actualizada {v}).', { source: market.source, v: timeFormat.format(new Date(market.fetchedAt)) })} {/if}<b>{tr('«Ref.»')}</b>{tr(': línea de referencia (mediana de sus últimos 10 partidos ajustada a ,5),')} <b>{tr('no es la línea de una casa')}</b>{tr('. Ajusta cualquiera con − / +.')}
  </p>
  {/if}

  {#if state === 'loading'}
    <div class="wait" role="status"><span class="sr">{tr('Cargando jugadores y estadísticas…')}</span>{#each Array(view === 'teams' ? 3 : 8) as _}<i class:tall={view === 'teams'}></i>{/each}</div>
  {:else if state === 'unavailable'}
    <div class="state"><p>{tr('No pudimos cargar las estadísticas ahora mismo. No mostramos cifras sin fuente.')}</p><button type="button" on:click={() => load()}>{tr('Reintentar')}</button></div>
  {:else if view === 'teams' && payload?.games?.length}
    {#if payload.locked}<ProLock title={tr('Estimación del modelo por partido.')} text={tr('Ganador, margen, total, mitades y cuartos de cada partido.')} />{/if}
    <NbaTeamsBoard day={payload.day ?? null} games={payload.games} teams={payload.teams ?? null} through={payload.teamsThrough ?? null} source={payload.teamsSource ?? null} forecasts={teamsStale ? null : payload.gameForecasts ?? null} {gameFilter} bind:side />
  {:else if state === 'empty'}
    <p class="state">{tr('No hay partidos o jugadores con datos suficientes para este día.')}</p>
  {:else}
    <div class="layout" class:with-detail={detail}>
      <div class="table" role="table" aria-label={tr('Props de {label}', { label: tr(STATS[stat].label) })}>
        <div class="tr th" role="row">
          <span role="columnheader">{tr('Jugador')}</span><span role="columnheader">{tr('Línea')}</span><span role="columnheader">L5</span><span role="columnheader">L10</span><span role="columnheader">L20</span><span role="columnheader">{tr('Temp.')}</span><span role="columnheader">{tr('Prom. L10')}</span><span role="columnheader">{tr('Últimos 10')}</span>
        </div>
        {#each rows.slice(0, shown) as r (r.p.id)}
          <div class="tr" role="row" class:active={selected === r.p.id}>
            <span role="cell" class="player-cell"><button type="button" class="player" on:click={() => select(r.p.id)} aria-expanded={selected === r.p.id}>
              <JerseyMark name={r.p.name} team={r.p.team} size={44} />
              <span><b>{r.p.name}</b><small>{r.p.team} {r.p.home ? 'vs' : '@'} {r.p.opp} · {fmt(r.p.minutesL5)} min L5{#if r.def}{' '}<em class="def" class:good={r.def.rank <= 10} class:bad={r.def.rank > r.def.of - 10} title={tr('{opp} permite {value} por partido; puesto {rank} de {of} (1 = permite más)', { opp: r.p.opp, value: fmt(r.def.value), rank: r.def.rank, of: r.def.of })}>{tr('DEF {rank}º', { rank: r.def.rank })}</em>{/if}</small></span>
            </button></span>
            <span class="line" role="cell">
              <button type="button" aria-label={tr('Bajar línea')} on:click={() => nudge(r.p, -0.5)}>−</button>
              <b class:custom={r.custom} title={r.custom ? tr('Línea ajustada por ti') : r.book ? tr('Mediana de {length} casas', { length: r.book.books.length }) : tr('Línea de referencia')}>{fmt(r.line)}</b>
              <button type="button" aria-label={tr('Subir línea')} on:click={() => nudge(r.p, 0.5)}>+</button>
              {#if r.custom}<button type="button" class="reset" aria-label={tr('Volver a la línea inicial')} on:click={() => reset(r.p)}>↺</button>{:else}<em class="src" class:mkt={r.book}>{r.book ? tr('Casa') : tr('Ref.')}</em>{/if}
            </span>
            {#each [r.l5, r.l10, r.l20, r.season] as h, i}
              <span role="cell" class={`rate ${tone(h)}`} data-label={['L5', 'L10', 'L20', tr('Temp.')][i]}><b>{pct(h)}</b><small title={h.push ? tr('{push} partido(s) exactamente en la línea, no cuentan', { push: h.push }) : ''}>{h.hits}/{h.over + h.under}{h.push ? ` · ${h.push} =` : ''}</small></span>
            {/each}
            <span role="cell" class="avg">{fmt(r.avg)}</span>
            <span role="cell" class="spark" aria-label={tr('Últimos 10: {v}', { v: r.spark.map(g => statValue(g, stat)).join(', ') })}>
              {#each r.spark as g}
                {@const v = statValue(g, stat)}
                {@const max = Math.max(r.line * 2, ...r.spark.map(x => statValue(x, stat)), 1)}
                <i class:over={isHit(v, r.line)} class:under={isMiss(v, r.line)} style={`height:${Math.max(6, (v / max) * 100)}%`}></i>
              {/each}
              <em style={`bottom:${(r.line / Math.max(r.line * 2, ...r.spark.map(x => statValue(x, stat)), 1)) * 100}%`}></em>
            </span>
          </div>
        {/each}
        {#if !rows.length}<p class="state">{tr('Ningún jugador coincide con la búsqueda.')}</p>{/if}
      </div>
      {#if rows.length > shown}<button type="button" class="more" on:click={() => (shown += PAGE)}>{tr('Mostrar {PAGE} jugadores más · {v} restantes', { PAGE: Math.min(PAGE, rows.length - shown), v: rows.length - shown })}</button>{/if}

      {#if detail}
        {@const games20 = detail.p.games.slice(0, 20).reverse()}
        {@const hist = Array.isArray(history[detail.p.id]) ? history[detail.p.id] : null}
        {@const reading = analyseProp({ games: detail.p.games, history: hist, stat, side, line: detail.line, opponent: detail.p.opp, home: detail.p.home, defense: payload?.defense })}
        {@const max = Math.max(detail.line * 1.6, ...games20.map(g => statValue(g, stat)), 1)}
        <button type="button" class="veil" tabindex="-1" aria-label={tr('Cerrar')} on:click={close}></button>
        <aside class="detail" style={`--team:${backdrop(detail.p.team)}`} bind:this={detailEl} aria-label={tr('Detalle de {name}', { name: detail.p.name })}>
          <div class="close-bar"><button type="button" class="close" aria-label={tr('Cerrar detalle')} on:click={close}>✕</button></div>
          <div class="detail-head">
            <div class="fig"><PlayerFigure name={detail.p.name} team={detail.p.team} decorative /></div>
            <div><h2>{detail.p.name}</h2><p>{tr(STATS[stat].label)} · {side === 'over' ? tr('más de') : tr('menos de')} {fmt(detail.line)} · {detail.p.home ? 'vs' : '@'} {detail.p.opp}</p></div>
          </div>
          <div class="kpis">
            {#each [['L5', detail.l5], ['L10', detail.l10], ['L20', detail.l20], [tr('Temporada'), detail.season]] as [label, h]}
              <div class={tone(h)}><span>{label}</span><b>{pct(h)}</b><small>{tr('{hits} de {v}', { hits: h.hits, v: h.over + h.under })}</small></div>
            {/each}
          </div>
          {#if canBet(detail)}<button type="button" class="bet" on:click={() => betOn(detail)}>{tr('Guardar apuesta')}</button>{/if}
          {#if !statsStale && detail.p.projections?.stats?.[stat]}
            {@const projection = detail.p.projections.stats[stat]}
            <ProjectionStrip {projection} line={detail.line} odds={projectionLine(projection, detail.line)} {side} unit={tr(STATS[stat].label).toLowerCase()} />
          {:else if payload.locked}
            <ProLock title={tr('Estimación del modelo por jugador.')} text={tr('Resultado esperado e intervalo en once mercados.')} />
          {/if}
          <section class="reading" aria-labelledby="reading-title">
            <div class="reading-head">
              <h3 id="reading-title">{tr('Lectura de los datos')}</h3>
              {#if statsStale}<span class="verdict mixta">{tr('Sin veredicto')}</span>{:else}<span class={`verdict ${reading.reading}`}>{reading.reading === 'favorable' ? tr('Favorable') : reading.reading === 'desfavorable' ? tr('Desfavorable') : tr('Mixta')}</span>{/if}
            </div>
            <p class="tally">{#if statsStale}{tr('Datos hasta el {statsThrough}: demasiado antiguos para un veredicto sobre el partido de hoy.{v}', { statsThrough: shortDate(payload.statsThrough), v: ' ' })}{/if}{trn(reading.favour, '{n} señal a favor', '{n} señales a favor')} · {tr('{n} en contra', { n: reading.against })} · {side === 'over' ? tr('para «más de {line}»', { line: fmt(detail.line) }) : tr('para «menos de {line}»', { line: fmt(detail.line) })}{#if history[detail.p.id] === 'loading'} {tr('· cargando historial…')}{/if}</p>
            <ul>
              {#each reading.findings as f}
                <li class:pro={f.weight > 0} class:con={f.weight < 0} class:caution={f.caution}>
                  <span class="mark" aria-hidden="true">{f.weight > 0 ? '▲' : f.weight < 0 ? '▼' : f.caution ? '!' : '•'}</span>
                  <span><b>{f.title}.</b> {f.text}</span>
                </li>
              {/each}
            </ul>
            <p class="muted">{tr('Resumen automático de datos verificados. No es una probabilidad ni una recomendación de apuesta.')}</p>
          </section>
          <div class="context">
            {#if detail.def}
              <p class="def-line"><b>{tr('Defensa de {opp}:', { opp: detail.p.opp })}</b> {tr('permite {value} {v} por partido · puesto', { value: fmt(detail.def.value), v: tr(STATS[stat].label).toLowerCase() })} <b class:good={detail.def.rank <= 10} class:bad={detail.def.rank > detail.def.of - 10}>{tr('{rank}º de {of}', { rank: detail.def.rank, of: detail.def.of })}</b> {tr('(1 = permite más) · {games} partidos esta temporada.', { games: detail.def.games })}</p>
            {/if}
            {#if detail.posDef}
              <p class="def-line"><b>{tr('Contra {label} ({position}):', { label: tr(detail.posDef.label), position: detail.p.position })}</b> {tr('{opp} permite {value} {v} por partido · puesto', { opp: detail.p.opp, value: fmt(detail.posDef.value), v: tr(STATS[stat].label).toLowerCase() })} <b class:good={detail.posDef.rank <= 10} class:bad={detail.posDef.rank > detail.posDef.of - 10}>{tr('{rank}º de {of}', { rank: detail.posDef.rank, of: detail.posDef.of })}</b> {tr('· {games} partidos{v}. Posición oficial de stats.nba.com.', { games: detail.posDef.games, v: detail.posDef.games < 8 ? tr(' (muestra aún corta)') : '' })}</p>
            {/if}
            {#if history[detail.p.id] === 'loading'}
              <p class="muted" role="status">{tr('Cargando historial completo…')}</p>
            {:else if history[detail.p.id] === 'error'}
              <p class="muted">{tr('No se pudo cargar el historial completo.')}</p>
            {:else if history[detail.p.id] === 'locked'}
              <ProLock title={tr('Historial completo del jugador.')} text={tr('Local, visitante, contra este rival y con o sin un compañero.')} />
            {:else if hist}
              <div class="splits">
                {#each [[tr('Local'), g => g.home], [tr('Visitante'), g => !g.home], [`vs ${detail.p.opp}`, g => g.opponent === detail.p.opp], ['30+ min', g => g.minutes >= 30]] as [label, fn]}
                  {@const h = sided(splitRate(hist, stat, detail.line, fn), side)}
                  <div class={tone(h)}><span>{label}</span><b>{pct(h)}</b><small>{h.n ? tr('{hits} de {v}', { hits: h.hits, v: h.over + h.under }) : tr('sin partidos')}</small></div>
                {/each}
              </div>
              {#if mates[detail.p.id]?.length}
                {@const mate = mates[detail.p.id].find(m => String(m.id) === mateId)}
                <div class="mate">
                  <label>{tr('Sin compañero')}
                    <select bind:value={mateId}>
                      <option value="">{tr('Elegir compañero…')}</option>
                      {#each mates[detail.p.id] as m}<option value={String(m.id)}>{tr('{name} · {minutes} min · faltó a {missed}', { name: m.name, minutes: fmt(m.minutes), missed: m.missed })}</option>{/each}
                    </select>
                  </label>
                  {#if mate}
                    {@const split = teammateSplit(hist, stat, detail.line, mate)}
                    <div class="splits two">
                      {#each [[tr('Sin {name}', { name: mate.name }), sided(split.without, side)], [tr('Con {name}', { name: mate.name }), sided(split.with, side)]] as [label, h]}
                        <div class={tone(h)}><span>{label}</span><b>{pct(h)}</b><small>{h.n ? tr('{hits} de {v}', { hits: h.hits, v: h.over + h.under }) : tr('sin partidos')}</small></div>
                      {/each}
                    </div>
                    <p class="muted">{tr('{v}Temporada {season} con {team}. Cuenta como ausente si no tiene estadísticas en ese partido (lesión, descanso o decisión técnica; la fuente no distingue el motivo). Solo se listan compañeros habituales.', { v: split.without.n < 5 ? tr('Muestra pequeña: menos de 5 partidos sin él, no es concluyente. ') : '', season: mate.season, team: mate.team })}</p>
                  {/if}
                </div>
              {/if}
              <p class="muted">{tr('Divisiones sobre {n} partidos guardados (temporadas {seasons}).', { n: hist.length, seasons: [...new Set(hist.map(g => g.season))].join(tr(' y ')) })}</p>
            {/if}
          </div>
          <div class="chart" role="img" aria-label={tr('Últimos {length} partidos frente a la línea {line}', { length: games20.length, line: fmt(detail.line) })}>
            <em class="ref" style={`bottom:${(detail.line / max) * 100}%`}><span>{fmt(detail.line)}</span></em>
            {#each games20 as g, i}
              {@const v = statValue(g, stat)}
              <div class="bar-col">
                <span class="val">{v}</span>
                <i class:over={isHit(v, detail.line)} class:under={isMiss(v, detail.line)} style={`height:${Math.max(3, (v / max) * 100)}%`}></i>
                {#if i % 2 === games20.length % 2}<small>{g.home ? '' : '@'}{g.opponent}</small>{/if}
              </div>
            {/each}
          </div>
          <p class="foot">{tr('Del más antiguo (izquierda) al más reciente (derecha). Incluye la temporada anterior si hace falta para completar 20 partidos. Fuente: stats.nba.com.')}</p>
        </aside>
      {/if}
    </div>
  {/if}
</section>
{#if draft}<BetSheet {draft} onClose={() => (draft = null)} />{/if}

<style>
  .bet { width: 100%; min-height: 48px; margin: 14px 0; border-radius: 12px; border: 1px solid var(--nio-gold-border); background: var(--nio-gold-soft); color: var(--nio-ink); font: 600 15px/1 var(--font-sans); cursor: pointer; }
  .bet:hover { border-color: var(--nio-gold); }
  .bet:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  .mate { margin: 12px 0 4px; display: grid; gap: 8px; }
  .mate label { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: var(--nio-muted); text-transform: uppercase; letter-spacing: .06em; }
  .mate select { min-height: var(--tap, 44px); padding: 0 12px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-surface); color: var(--nio-ink); font: inherit; font-size: 14px; text-transform: none; letter-spacing: 0; font-weight: 500; }
  .splits.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .props { max-width: 1320px; margin: auto; padding: 8px 24px 100px; color: var(--nio-ink); font-family: var(--font-sans); font-variant-numeric: tabular-nums; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; flex-wrap: wrap; margin-bottom: 18px; }
  h1 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(34px, 4.2vw, 52px); line-height: .95; margin: 0 0 10px; }
  .lead { color: var(--nio-muted); max-width: 640px; margin: 0; line-height: 1.6; }
  .days { display: flex; padding: 3px; border: 1px solid var(--nio-border); border-radius: 13px; background: var(--nio-surface); }
  .chips, .games { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
  .chips::-webkit-scrollbar, .games::-webkit-scrollbar { display: none; }
  button { font: inherit; cursor: pointer; }
  .days button, .chips button, .games button { flex: none; min-height: var(--tap, 44px); padding: 0 14px; border-radius: 10px; border: 0; background: none; color: var(--nio-muted); font-weight: 600; font-size: 14px; transition: color .18s, background-color .18s; }
  .days button { min-width: 84px; }
  .days button.on { background: var(--nio-action); color: var(--nio-action-ink); }
  /* The statistic is the main choice of the page: big, one gold mark. */
  .chips { gap: 24px; }
  .chips button { position: relative; padding: 0 1px; border-radius: 0; font-family: var(--font-display); font-weight: 700; font-size: 24px; letter-spacing: .01em; }
  .chips button:hover, .games button:hover { color: var(--nio-ink); }
  .chips button.on { color: var(--nio-ink); }
  .chips button.on::after { content: ''; position: absolute; left: 0; right: 0; bottom: 2px; height: 3px; border-radius: 2px; background: var(--nio-gold); }
  .games button { display: inline-flex; align-items: center; gap: 9px; border: 1px solid var(--nio-border); background: var(--nio-surface); border-radius: 12px; }
  .games button.on { border-color: var(--nio-gold); color: var(--nio-ink); background: var(--nio-raised); }
  .games i { width: 14px; height: 18px; background: linear-gradient(110deg, var(--vb) 46%, transparent 46% 54%, var(--hb) 54%); border-radius: 3px; }
  .games small { font-weight: 500; font-size: 13px; color: var(--nio-muted); }
  .notice { margin: 0 0 14px; max-width: 860px; color: var(--nio-muted); font-size: 13px; line-height: 1.6; }
  .notice b { color: var(--nio-ink); font-weight: 600; }
  .controls { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
  input[type='search'] { min-height: var(--tap, 44px); min-width: 260px; flex: 0 1 320px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-surface); color: var(--nio-ink); font: inherit; }
  .games { margin-bottom: 20px; }
  .filters { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: center; margin: 4px 0 12px; }
  .filters-toggle { display: none; }
  .more { display: block; margin: 14px auto; min-height: 44px; padding: 0 18px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-raised); color: var(--nio-ink); font-weight: 700; }
  .more:focus-visible, .filters-toggle:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  @media (max-width: 640px) {
    .filters-toggle { display: inline-flex; gap: 8px; align-items: center; min-height: var(--tap, 44px); margin: 0 0 10px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-surface); color: var(--nio-ink); font-weight: 700; font-size: 14px; }
    .filters-toggle span { font-size: 9px; color: var(--nio-accent); }
    .filters.collapsed { display: none; }
  }
  .segment { display: inline-flex; padding: 3px; border: 1px solid var(--nio-border); border-radius: 10px; background: var(--nio-surface); }
  .segment button { min-height: var(--tap, 44px); padding: 0 12px; border: 0; border-radius: 7px; background: none; color: var(--nio-muted); font-weight: 600; font-size: 13px; }
  .segment button.on { background: var(--nio-selection); color: var(--nio-ink); box-shadow: inset 0 0 0 1px var(--nio-gold-border); }
  .select { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; color: var(--nio-muted); font-weight: 600; }
  .select select { min-height: var(--tap, 44px); padding: 0 10px; border-radius: 9px; border: 1px solid var(--nio-border); background: var(--nio-surface); color: var(--nio-ink); font: inherit; font-weight: 600; }
  .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; align-items: start; }
  .layout.with-detail { grid-template-columns: minmax(0, 1fr) minmax(360px, 420px); grid-template-rows: auto 1fr; }
  .with-detail :is(.table, .more) { grid-column: 1; }
  .with-detail .detail { grid-column: 2; grid-row: 1 / span 2; }
  @media (min-width: 1101px) { .with-detail .tr { grid-template-columns: minmax(170px, 1fr) 176px repeat(4, 58px) 58px; } .with-detail .spark, .with-detail .th span:last-child { display: none; } }
  .table { border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); overflow: hidden; }
  .tr { display: grid; grid-template-columns: minmax(200px, 2.2fr) 176px repeat(4, 64px) 64px minmax(120px, 1.2fr); align-items: center; gap: 10px; padding: 9px 18px; border-top: 1px solid var(--nio-border); }
  .tr.th { border-top: 0; font-size: 13px; color: var(--nio-muted); font-weight: 500; }
  .tr:not(.th) { transition: background-color .15s; }
  .tr:not(.th):hover { background: var(--nio-raised); }
  .tr.active, .tr.active:hover { background: var(--nio-selection); box-shadow: inset 3px 0 var(--nio-gold); }
  .player-cell { min-width: 0; }
  .player { display: flex; width: 100%; align-items: center; gap: 10px; min-width: 0; text-align: left; background: none; border: 0; color: inherit; padding: 4px 0; }
  .player span { display: grid; min-width: 0; }
  .player b { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .player small { font-size: 12px; color: var(--nio-muted); }
  .line { display: inline-flex; align-items: center; gap: 4px; }
  .line button { width: var(--tap, 44px); height: var(--tap, 44px); flex: none; position: relative; border-radius: 50%; border: 1px solid transparent; background: none; color: var(--nio-muted); font-size: 20px; line-height: 1; transition: border-color .18s, color .18s; }
  .line button:hover { border-color: var(--nio-gold); color: var(--nio-ink); }
  .line b { min-width: 40px; text-align: center; font-family: var(--font-display); font-size: 24px; }
  .line b.custom { color: var(--nio-accent); }
  .src { font-style: normal; font-size: 12px; font-weight: 500; color: var(--nio-muted); }
  .src.mkt { color: var(--nio-accent); font-weight: 600; }
  .line .reset { border: 0; background: none; color: var(--nio-muted); width: 20px; }
  .rate { display: grid; justify-items: center; padding: 6px 0; border-radius: 10px; }
  /* The table reads as a heat map: the tint finds the streaks before the figure is read. */
  .rate.hit { background: color-mix(in srgb, var(--nio-hit) 11%, transparent); }
  .rate.miss { background: color-mix(in srgb, var(--nio-miss) 11%, transparent); }
  .rate b { font-family: var(--font-display); font-size: 22px; line-height: 1.1; }
  .rate small { font-size: 12px; color: var(--nio-muted); }
  .rate.hit b, .kpis .hit b { color: var(--nio-hit); }
  .rate.miss b, .kpis .miss b { color: var(--nio-miss); }
  .avg { text-align: center; font-family: var(--font-display); font-size: 20px; color: var(--nio-muted); }
  .spark { position: relative; display: flex; align-items: flex-end; gap: 3px; height: 44px; }
  .spark i { flex: 1; border-radius: 2px 2px 0 0; background: var(--nio-border); min-width: 4px; }
  .spark i.over { background: var(--nio-hit); }
  .spark i.under { background: var(--nio-miss); }
  .spark em { position: absolute; left: 0; right: 0; border-top: 1px dashed var(--nio-accent); }
  .state { padding: 22px 14px; color: var(--nio-muted); margin: 0; }
  .state button { margin-top: 10px; min-height: var(--tap, 44px); padding: 0 16px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-raised); color: var(--nio-ink); font-weight: 600; }
  .detail { position: sticky; top: 80px; max-height: calc(100vh - 96px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); padding: 0 20px 20px; animation: aside-in .28s var(--ease-out); }
  @keyframes aside-in { from { opacity: 0; transform: translateX(16px); } }
  .veil { display: none; }
  .detail-head { position: relative; isolation: isolate; overflow: hidden; display: flex; align-items: flex-end; min-height: 232px; margin: 0 -20px 18px; padding: 18px 20px; color: #fff; background: radial-gradient(80% 110% at 76% 34%, color-mix(in srgb, var(--team) 90%, #fff), color-mix(in srgb, var(--team) 42%, #0a0c10) 66%, color-mix(in srgb, var(--team) 20%, #0a0c10)); }
  .detail-head::before { content: ''; position: absolute; z-index: -1; inset: 0; background: linear-gradient(90deg, rgba(10, 12, 16, .84), rgba(10, 12, 16, .5) 44%, transparent 68%); }
  .detail-head::after { content: ''; position: absolute; inset: auto 0 0; height: 3px; background: #f5c04a; }
  .detail-head .fig { position: absolute; z-index: -2; right: -20px; bottom: -34px; width: 238px; }
  .detail-head h2 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 40px; line-height: .92; margin: 0; max-width: 210px; }
  .detail-head p { margin: 8px 0 0; font-size: 14px; max-width: 190px; color: rgba(255, 255, 255, .86); }
  /* The button stays reachable while the panel scrolls, without taking height. */
  .close-bar { position: sticky; top: 12px; z-index: 4; height: 0; display: flex; justify-content: flex-end; }
  .close { flex: none; width: var(--tap, 44px); height: var(--tap, 44px); border-radius: 50%; border: 1px solid var(--nio-border); background: var(--nio-surface); color: var(--nio-ink); }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 16px 0; }
  .kpis div { display: grid; justify-items: center; padding: 10px 4px; border-radius: 12px; background: var(--nio-raised); }
  .kpis .hit, .splits .hit { background: color-mix(in srgb, var(--nio-hit) 11%, transparent); }
  .kpis .miss, .splits .miss { background: color-mix(in srgb, var(--nio-miss) 11%, transparent); }
  .kpis span { font-size: 13px; color: var(--nio-muted); }
  .kpis b { font-family: var(--font-display); font-size: 30px; line-height: 1.1; }
  .kpis small { font-size: 12px; color: var(--nio-muted); }
  .chart { position: relative; display: flex; align-items: flex-end; gap: 4px; height: 200px; padding-top: 18px; margin-bottom: 26px; }
  .bar-col { position: relative; flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; }
  .bar-col i { width: 100%; border-radius: 3px 3px 0 0; background: var(--nio-border); }
  .bar-col i.over { background: var(--nio-hit); }
  .bar-col i.under { background: var(--nio-miss); }
  .bar-col .val { font-size: 11px; font-weight: 700; margin-bottom: 2px; }
  .bar-col small { position: absolute; bottom: -20px; font-size: 11px; color: var(--nio-muted); white-space: nowrap; }
  .ref { position: absolute; left: 0; right: 0; border-top: 2px dashed var(--nio-accent); z-index: 1; }
  .ref span { position: absolute; right: 0; top: -18px; font-size: 11px; font-weight: 700; color: var(--nio-accent); background: var(--nio-surface); padding: 0 4px; border-radius: 4px; }
  .def { white-space: nowrap; font-style: normal; font-weight: 600; font-size: 12px; color: var(--nio-muted); margin-left: 4px; }
  .def.good { color: var(--nio-hit); }
  .def.bad { color: var(--nio-miss); }
  .context { margin: 0 0 16px; display: grid; gap: 10px; }
  .def-line { margin: 0; font-size: 13px; line-height: 1.55; color: var(--nio-muted); }
  .def-line b { color: var(--nio-ink); }
  .def-line b.good { color: var(--nio-hit); }
  .def-line b.bad { color: var(--nio-miss); }
  .splits { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .splits div { display: grid; padding: 9px 10px; border-radius: 12px; background: var(--nio-raised); }
  .splits span { overflow: hidden; text-overflow: ellipsis; font-size: 13px; color: var(--nio-muted); white-space: nowrap; }
  .splits b { font-family: var(--font-display); font-size: 24px; line-height: 1.15; }
  .splits small { font-size: 12px; color: var(--nio-muted); }
  .splits .hit b { color: var(--nio-hit); }
  .splits .miss b { color: var(--nio-miss); }
  .muted { margin: 0; font-size: 13px; line-height: 1.55; color: var(--nio-muted); }
  .reading { margin: 0 0 20px; padding: 18px 0; border-block: 1px solid var(--nio-border); }
  .reading-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  .reading h3 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 22px; margin: 0; letter-spacing: .01em; }
  .verdict { font-size: 13px; font-weight: 700; padding: 3px 10px; border-radius: 999px; border: 1px solid var(--nio-border); color: var(--nio-muted); }
  .verdict.favorable { color: var(--nio-hit); border-color: color-mix(in srgb, var(--nio-hit) 45%, transparent); }
  .verdict.desfavorable { color: var(--nio-miss); border-color: color-mix(in srgb, var(--nio-miss) 45%, transparent); }
  .tally { margin: 6px 0 12px; font-size: 13px; line-height: 1.5; color: var(--nio-muted); }
  .reading ul { list-style: none; margin: 0 0 10px; padding: 0; display: grid; gap: 8px; }
  .reading li { display: grid; grid-template-columns: 18px 1fr; gap: 6px; font-size: 14px; line-height: 1.5; color: var(--nio-muted); }
  .reading li b { color: var(--nio-ink); }
  .reading .mark { font-size: 11px; line-height: 1.9; color: var(--nio-muted); text-align: center; }
  .reading li.pro .mark { color: var(--nio-hit); }
  .reading li.con .mark { color: var(--nio-miss); }
  .reading li.caution .mark { color: var(--nio-accent); font-weight: 800; }
  .foot { font-size: 13px; color: var(--nio-muted); line-height: 1.55; margin: 0; }
  button:focus-visible, input:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  .wait { display: grid; gap: 8px; } .wait:has(.tall) { grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr)); gap: 20px; }
  .wait i { height: 64px; border-radius: 14px; background: linear-gradient(100deg, var(--nio-surface) 30%, var(--nio-raised) 50%, var(--nio-surface) 70%) 0 0 / 220% 100%; animation: shimmer 1.4s linear infinite; }
  .wait i.tall { height: 420px; border-radius: 20px; }
  @keyframes shimmer { from { background-position: 110% 0; } to { background-position: -110% 0; } }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  @media (max-width: 1100px) {
    .layout.with-detail { grid-template-columns: minmax(0, 1fr); }
    .veil { display: block; position: fixed; inset: 0; z-index: 190; border: 0; background: rgba(5, 6, 9, .66); animation: fade .2s; }
    .detail { position: fixed; z-index: 200; inset: auto 0 0; max-height: 88dvh; border-radius: 24px 24px 0 0; border-width: 1px 0 0; padding-bottom: max(24px, env(safe-area-inset-bottom)); animation: sheet-in .32s var(--ease-out); }
    :global(body:has(.props.open)) { overflow: hidden; }
    @keyframes sheet-in { from { transform: translateY(100%); } }
    @keyframes fade { from { opacity: 0; } }
  }
  @media (prefers-reduced-motion: reduce) { .detail, .veil, .wait i { animation: none; } }
  @media (max-width: 860px) {
    .props { padding: 10px 16px 110px; } .lead { display: none; } h1 { margin: 0; }
    .chips { margin-inline: -16px; padding-inline: 16px; } .games { margin-inline: -16px; padding-inline: 16px; }
    .tr { grid-template-columns: repeat(4, minmax(0, 1fr)); row-gap: 10px; padding: 14px; }
    .tr.th { display: none; }
    .player-cell { grid-column: 1 / -1; }
    .line { grid-column: 1 / span 2; justify-content: flex-start; order: 1; } .spark { grid-column: 3 / span 2; order: 2; } .rate { order: 3; }
    .line button { border-color: var(--nio-border); } .line .reset { border: 0; } .line { gap: 2px; } .src { display: none; }
    .avg { display: none; }
    .rate { padding: 7px 4px; } .rate:not(.hit):not(.miss) { background: var(--nio-raised); }
    .rate::before { content: attr(data-label); font-size: 12px; color: var(--nio-muted); }
    .spark { height: 44px; }
    input[type='search'] { min-width: 0; flex: 1 1 100%; }
    .kpis, .splits { grid-template-columns: repeat(2, 1fr); }
  }
</style>
