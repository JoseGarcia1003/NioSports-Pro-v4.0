<script>
  import { onMount } from 'svelte';
  import { Minus, Plus } from 'lucide-svelte';
  import { clock, day, longDay, num, pct, tr, trn } from '$lib/i18n';
  import jerseys from '$lib/nba/jerseys.json';
  import { analyseProp } from '$lib/nba/analysis.js';
  import { STATS, average, hitRate, referenceLine, seasonGames, sided, statValue, toGame } from '$lib/nba/props.js';
  import { TEAMS, sortBy, withRanks } from '$lib/nba/season.js';
  import { nbaCalendarRows, nbaCalendarUrl } from '$lib/product/calendar.js';
  import { gameStatus, playerKey } from '$lib/product/teams.js';
  import { backName, backdrop, jerseyNumber } from '$lib/product/uniforms.js';
  import { authenticatedFetch } from '$lib/services/authenticated-fetch.js';
  import { projectionLine } from '$lib/stats/calibration.js';
  import { authLoading, isAuthenticated } from '$lib/stores/auth';
  import { fetchBoard, keptBoard } from '$lib/stores/nba-board.js';
  import { loadNbaSeason, nbaSeason } from '$lib/stores/nba-season.js';
  import { shortName, trendText } from '$lib/trends/text.js';
  import AccountInvite from './AccountInvite.svelte';
  import BetSheet from './BetSheet.svelte';
  import HitTiles from './HitTiles.svelte';
  import InjuryTag from './InjuryTag.svelte';
  import PlayerFigure from './PlayerFigure.svelte';
  import ProjectionStrip from './ProjectionStrip.svelte';
  import ProLock from './ProLock.svelte';
  import PropChart from './PropChart.svelte';
  import PropReading from './PropReading.svelte';
  import PropSplits from './PropSplits.svelte';
  import StaleNotice from './StaleNotice.svelte';
  import TeamMark from './TeamMark.svelte';
  import TrendList from './TrendList.svelte';
  import TrendRow from './TrendRow.svelte';

  /** Player id of the official statistics. */
  export let id;

  const FIGURES = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['fg3m', '3PM'], ['min', 'MIN']];
  const WINDOWS = [['L5', 5], ['L10', 10], ['L20', 20]];

  // ── Public part: season averages, next game and its trends ──
  let next; // undefined while looking for it, null when there is none today or tomorrow
  let trends = null;
  onMount(() => loadNbaSeason());
  $: season = $nbaSeason.data;
  $: row = season?.players.find(p => p.id === id) ?? null;

  // ── Member part: every stored game, the day's board and the sportsbook line ──
  let details = null, history = 'loading', board = null, market = null, asked = false;
  $: if ($isAuthenticated && !asked) { asked = true; loadHistory(); loadMarket(); }
  async function loadHistory() {
    history = 'loading';
    try {
      const res = await authenticatedFetch(`/api/nba/player?id=${id}`), body = await res.json();
      if (!res.ok) throw new Error('unavailable');
      details = body; history = body.locked ? 'locked' : body.games.map(toGame);
    } catch { history = 'error'; }
  }
  async function loadMarket() {
    try {
      const res = await authenticatedFetch('/api/odds/nba-player-points'), body = await res.json();
      if (res.ok && body.players) market = body;
    } catch { /* the reference line stands in */ }
  }

  // Without the full history (free plan) the page studies the recent games of the day's board.
  $: games = Array.isArray(history) ? history : history === 'locked' && entry ? entry.games.map(toGame) : [];
  $: name = row?.name ?? details?.name ?? '';
  $: team = row?.team ?? games[0]?.team ?? null;
  $: number = jerseyNumber(name, team);
  $: position = details?.position ?? null;
  $: missing = !row && !name && $nbaSeason.state === 'ready' && ($authLoading ? false : !$isAuthenticated || Array.isArray(history) || history === 'locked');
  $: failed = !name && $nbaSeason.state === 'unavailable' && (!$isAuthenticated || history === 'error');
  $: ranks = row ? Object.fromEntries(FIGURES.map(([key]) => [key, withRanks(sortBy(season.players, key), key, 1).find(p => p.id === id)?.rank])) : {};

  let looked = false;
  $: if (team && !looked) { looked = true; findNext(team); }
  async function findNext(code) {
    for (const offset of [0, 1]) {
      try {
        const res = await fetch(nbaCalendarUrl(Date.now(), offset));
        const g = nbaCalendarRows(res, await res.json()).find(x => x.home_team.abbreviation === code || x.visitor_team.abbreviation === code);
        if (g && !/final|postponed|cancel/i.test(String(g.status_state || g.status))) {
          const home = g.home_team.abbreviation === code;
          next = { game: g, offset, home, opponent: (home ? g.visitor_team : g.home_team).abbreviation };
          break;
        }
      } catch { /* without a confirmed calendar there is no next game to show */ }
    }
    if (!next) { next = null; return; }
    fetch(`/api/nba/trends?home=${next.game.home_team.abbreviation}&visitor=${next.game.visitor_team.abbreviation}&day=${next.offset}`)
      .then(async r => { const b = await r.json(); if (r.ok && Array.isArray(b.vsOpponent)) trends = b; }).catch(() => {});
  }
  let boarded = false;
  $: if (next && $isAuthenticated && !boarded) { boarded = true; loadBoard(next.offset); }
  async function loadBoard(offset) { try { board = keptBoard(offset) ?? await fetchBoard(offset); } catch { board = null; } }

  // ── The prop being studied ──
  let stat = 'pts', side = 'over', sample = 'L20', lines = {}, logged = 10;
  const pointsLine = m => m?.players?.[playerKey(name)]?.consensus;
  $: book = Number.isFinite(pointsLine(market)) ? pointsLine(market) : null;
  $: lineFor = key => lines[key] ?? (key === 'pts' ? book : null) ?? referenceLine(games, key) ?? 0.5;
  $: line = lineFor(stat);
  const move = by => { lines = { ...lines, [stat]: Math.max(0.5, Math.round((line + by) * 2) / 2) }; };
  const reset = () => { const { [stat]: _, ...rest } = lines; lines = rest; };
  $: ofSeason = seasonGames(games);
  $: samples = [...WINDOWS.map(([key, n]) => ({ id: key, label: key, games: games.slice(0, n) })), { id: 'season', label: tr('Temporada'), games: ofSeason }]
    .map(s => ({ ...s, h: sided(hitRate(s.games, stat, line), side) }));
  $: charted = samples.find(s => s.id === sample).games;
  $: entry = board?.players?.find(p => p.id === id) ?? null;
  $: stale = !!season?.stale || board?.statsFresh === false;
  $: projections = !stale && entry?.projections?.stats ? entry.projections.stats : null;
  $: projection = projections?.[stat] ?? null;
  $: reading = next && games.length ? analyseProp({ games, stat, side, line, opponent: next.opponent, home: next.home, defense: board?.defense }) : null;
  $: markets = games.length ? Object.entries(STATS).map(([key, s]) => {
    const l = lineFor(key), model = projections?.[key];
    return { key, label: s.label, season: average(ofSeason, key), l10: average(games, key, 10), line: l, h: sided(hitRate(games, key, l, 10), side), mean: model?.mean ?? null, odds: model ? projectionLine(model, l)?.[side] : null };
  }) : [];

  // Saves the prop on screen as a bet; the server has the last word on the deadline.
  let draft = null;
  $: canBet = !!next && !!board?.day && !!entry;
  function betOn() {
    const g = next.game;
    draft = { market: 'player', source: 'board', gameId: g.id, day: board.day, tipoff: g.datetime, home: g.home_team.abbreviation, visitor: g.visitor_team.abbreviation, playerId: id, name, team, stat, side, line };
  }

  let studyEl;
  function study(key) { stat = key; studyEl?.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'auto' : 'smooth' }); }

  // ── What the trends of the next game say about this player ──
  $: mine = trends ? [
    ...trends.absences.flatMap(a => a.onMates.filter(t => Number(t.subject.id) === id)),
    ...trends.vsOpponent.filter(t => Number(t.subject.id) === id)
  ].sort((a, b) => ORDER.indexOf(a.strength) - ORDER.indexOf(b.strength)) : [];
  const ORDER = ['solid', 'emerging', 'anecdotal'];
  const vs = t => t.kind === 'vs_opponent';

  const when = g => gameStatus(g, d => clock(d)).label;
</script>

<svelte:head><title>{name ? tr('{name}: estadísticas y props · NioSports Pro', { name }) : tr('Jugador NBA · NioSports Pro')}</title></svelte:head>

<div class="page">
  {#if missing}
    <div class="empty"><h1>{tr('No encontramos a este jugador')}</h1><p>{tr('No tiene partidos guardados en esta temporada.')}</p><a class="act main" href="/sports/nba/estadisticas">{tr('Ver todos los jugadores')}</a></div>
  {:else if failed}
    <div class="empty" role="alert"><h1>{tr('Sin estadísticas ahora mismo')}</h1><p>{tr('No pudimos cargar las estadísticas. No mostramos cifras sin fuente.')}</p><button type="button" class="act main" on:click={() => { loadNbaSeason(); if ($isAuthenticated) loadHistory(); }}>{tr('Reintentar')}</button></div>
  {:else if !name}
    <div class="wait" role="status"><span class="sr-only">{tr('Cargando al jugador…')}</span><i class="tall"></i><i></i><i></i></div>
  {:else}
    <header class="hero" style={`--team:${backdrop(team)}`}>
      <div class="fig"><PlayerFigure {name} {team} decorative /></div>
      <div class="who">
        <p class="team"><TeamMark {team} size={38} decorative /><span>{TEAMS[team]?.[2] ?? team}{#if number}{' · '}#{number}{/if}{#if position}{' · '}{position}{/if}</span><InjuryTag injury={entry?.injury} /></p>
        <h1><span>{name.slice(0, name.length - backName(name).length).trim()}</span>{' '}{backName(name)}</h1>
        {#if next}<a class="next" href={`/sports/nba/partido/${next.game.id}`}><b>{next.home ? 'vs' : '@'} {next.opponent}</b><span>{next.offset ? tr('Mañana') : tr('Hoy')} · {when(next.game)}</span></a>
        {:else if next === null}<p class="next quiet">{tr('Sin partido hoy ni mañana')}</p>{/if}
      </div>
      {#if row}
        <dl class="figures">
          {#each FIGURES as [key, label]}<div><dt>{label}</dt><dd>{num(row[key], 1, 1)}{#if ranks[key] <= 50}<small>{tr('{rank}º de la liga', { rank: ranks[key] })}</small>{/if}</dd></div>{/each}
        </dl>
      {/if}
    </header>
    {#if row}<p class="source">{tr('Promedios de {n} partidos de la fase regular {season}. Fuente: {source}, hasta el {date}.', { source: season.source ?? 'stats.nba.com', n: row.gp, season: season.season, date: longDay(season.through) })}</p>{/if}
    {#if stale}<StaleNotice through={season?.through ?? board?.statsThrough} />{/if}

    {#if !$isAuthenticated && !$authLoading}
      <AccountInvite text={tr('Con tu cuenta ves todos sus partidos, los once mercados con su línea y la estimación del modelo.')} />
    {:else if history === 'loading'}
      <div class="wait" role="status"><span class="sr-only">{tr('Cargando historial completo…')}</span><i></i><i class="tall"></i></div>
    {:else if history === 'error'}
      <div class="empty" role="alert"><p>{tr('No se pudo cargar el historial completo.')}</p><button type="button" class="act" on:click={loadHistory}>{tr('Reintentar')}</button></div>
    {:else}
      {#if history === 'locked'}<ProLock title={tr('Historial completo del jugador.')} text={tr('Local, visitante, contra este rival y con o sin un compañero.')} />{/if}
    {#if games.length}
      <section class="study" bind:this={studyEl} aria-labelledby="study-title">
        <div class="chips" role="group" aria-label={tr('Estadística')}>
          {#each Object.entries(STATS) as [key, s]}<button type="button" class:on={stat === key} aria-pressed={stat === key} on:click={() => (stat = key)}>{tr(s.short)}</button>{/each}
        </div>
        <div class="prop">
          <h2 id="study-title">{tr(STATS[stat].label)}</h2>
          <div class="segment" role="group" aria-label={tr('Lado de la línea')}>
            <button type="button" class:on={side === 'over'} aria-pressed={side === 'over'} on:click={() => (side = 'over')}>{tr('Más de')}</button>
            <button type="button" class:on={side === 'under'} aria-pressed={side === 'under'} on:click={() => (side = 'under')}>{tr('Menos de')}</button>
          </div>
          <div class="line">
            <button type="button" aria-label={tr('Bajar línea')} on:click={() => move(-0.5)}><Minus size={18} aria-hidden="true" /></button>
            <b>{num(line)}</b>
            <button type="button" aria-label={tr('Subir línea')} on:click={() => move(0.5)}><Plus size={18} aria-hidden="true" /></button>
          </div>
          <p class="origin">{#if stat in lines}{tr('Línea ajustada por ti')}. <button type="button" on:click={reset}>{tr('Restablecer')}</button>{:else if stat === 'pts' && book != null}{tr('Línea real de las casas (mediana)')}{:else}{tr('Línea de referencia: mediana de sus últimos 10 partidos. No es la línea de una casa.')}{/if}</p>
          {#if canBet}<button type="button" class="bet" on:click={betOn}>{tr('Guardar apuesta')}</button>{/if}
        </div>

        <div class="cols" class:single={!next}>
          <div>
            <HitTiles tiles={samples} selected={sample} onSelect={key => (sample = key)} label={tr('Partidos del gráfico')} />
            <div class="graph"><PropChart games={charted} {stat} {line} {side} height={280} /></div>
            <p class="muted">{tr('Del más antiguo (izquierda) al más reciente (derecha). Los partidos exactamente en la línea no cuentan. Fuente: {source}.', { source: season?.source ?? 'stats.nba.com' })}</p>
          </div>
          <div class="aside">
            {#if projection}<ProjectionStrip {projection} {line} odds={projectionLine(projection, line)} {side} unit={tr(STATS[stat].label).toLowerCase()} />
            {:else if board?.locked && entry}<ProLock title={tr('Estimación del modelo por jugador.')} text={tr('Resultado esperado e intervalo en once mercados.')} />{/if}
            {#if reading}<PropReading {reading} {side} {line} {stale} through={season?.through ?? board?.statsThrough} />
            {:else if next === null}<p class="muted">{tr('La lectura y la estimación del modelo aparecen cuando su equipo juega hoy o mañana.')}</p>{/if}
          </div>
        </div>
      </section>

      {#if Array.isArray(history)}<section aria-labelledby="p-splits">
        <h2 id="p-splits" class="slash">{tr('Según las circunstancias')}</h2>
        <p class="lead">{tr('{stat}, {side} de {line}.', { stat: tr(STATS[stat].label), side: side === 'over' ? tr('más') : tr('menos'), line: num(line) })}</p>
        <PropSplits {stat} {line} {side} {history} mates={details?.teammates} opponent={next?.opponent ?? null} {position} defense={board?.defense} defenseByPosition={board?.defenseByPosition} />
      </section>{/if}
    {/if}
    {/if}

    {#if mine.length}
      <section aria-labelledby="p-trends">
        <h2 id="p-trends" class="slash">{tr('Sus tendencias contra {team}', { team: next.opponent })}</h2>
        <TrendList trends={mine} let:trend={t}>
          <TrendRow trend={t} title={trendText(t)} usualLabel={vs(t) ? tr('Los demás') : tr('Con {name}', { name: shortName(t.params.absent) })} valueLabel={vs(t) ? tr('Contra {rival}', { rival: t.opponent.name }) : tr('Sin {name}', { name: shortName(t.params.absent) })} expects={!vs(t) || trends.evidence.kinds.vs_opponent.repeats} />
        </TrendList>
      </section>
    {/if}

    {#if markets.length}
      <section aria-labelledby="p-markets">
        <h2 id="p-markets" class="slash">{tr('Todos sus mercados')}</h2>
        <p class="lead">{tr('Pulsa un mercado para estudiarlo arriba.')}</p>
        <!-- Scrollable regions must be reachable with the keyboard (WCAG 2.1.1). -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="scroller" tabindex="0" role="region" aria-labelledby="p-markets">
          <table class="markets">
            <thead><tr><th scope="col">{tr('Mercado')}</th><th scope="col">{tr('Temporada')}</th><th scope="col">L10</th><th scope="col">{tr('Línea')}</th><th scope="col">{side === 'over' ? tr('Más de') : tr('Menos de')} · L10</th>{#if projections}<th scope="col">{tr('Espera el modelo')}</th><th scope="col">{tr('Probabilidad')}</th>{/if}</tr></thead>
            <tbody>
              {#each markets as m (m.key)}
                <tr class:on={m.key === stat}>
                  <th scope="row"><button type="button" on:click={() => study(m.key)}>{tr(m.label)}</button></th>
                  <td>{num(m.season, 1, 1)}</td><td>{num(m.l10, 1, 1)}</td><td>{num(m.line)}</td>
                  <td class:hit={m.h.rate >= .6} class:miss={m.h.rate != null && m.h.rate <= .4}><b>{pct(m.h.rate, 0)}</b> <small>{m.h.hits}/{m.h.over + m.h.under}</small></td>
                  {#if projections}<td>{num(m.mean, 1, 1)}</td><td>{pct(m.odds, 0)}</td>{/if}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="p-log">
        <h2 id="p-log" class="slash">{tr('Partido a partido')}</h2>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="scroller" tabindex="0" role="region" aria-labelledby="p-log">
          <table>
            <thead><tr><th scope="col">{tr('Fecha')}</th><th scope="col">{tr('Rival')}</th><th scope="col">MIN</th>{#each ['pts', 'reb', 'ast', 'fg3m', 'stl', 'blk', 'tov'] as key}<th scope="col" class:sel={key === stat} title={tr(STATS[key].label)}>{STATS[key].short}</th>{/each}</tr></thead>
            <tbody>
              {#each games.slice(0, logged) as g (`${g.gameId}:${g.date}`)}
                <tr><th scope="row">{day(g.date, { day: 'numeric', month: 'short', year: '2-digit' })}</th><td class="opp"><span><TeamMark team={g.opponent} size={26} decorative />{g.home ? 'vs' : '@'} {g.opponent}</span></td><td>{num(g.minutes, 0)}</td>{#each ['pts', 'reb', 'ast', 'fg3m', 'stl', 'blk', 'tov'] as key}<td class:sel={key === stat}>{statValue(g, key)}</td>{/each}</tr>
              {/each}
            </tbody>
          </table>
        </div>
        {#if games.length > logged}<button type="button" class="act more" on:click={() => (logged += 20)}>{trn(games.length - logged, 'Ver más ({n} partido)', 'Ver más ({n} partidos)')}</button>{/if}
      </section>
    {/if}
    <p class="source foot">{tr('Ilustración propia; no es una imagen oficial.')} {tr('Dorsales: Wikipedia (CC BY-SA), {date}.', { date: longDay(jerseys.asOf) })} {tr('No conocemos las alineaciones: confirma si juega.')}</p>
  {/if}
</div>
{#if draft}<BetSheet {draft} onClose={() => (draft = null)} />{/if}

<style>
  .bet { min-height: 48px; padding: 0 22px; border-radius: 12px; border: 1px solid var(--nio-gold-border); background: var(--nio-gold-soft); color: var(--nio-ink); font: 600 15px/1 var(--font-sans); cursor: pointer; }
  .bet:hover { border-color: var(--nio-gold); }
  .page { max-width: 1320px; margin: auto; padding: 14px 24px 100px; color: var(--nio-ink); font-variant-numeric: tabular-nums; }
  h1, h2 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; line-height: 1; margin: 0; }
  h2 { font-size: 28px; margin-bottom: 12px; }
  section { margin-top: 48px; min-width: 0; }

  /* Always on graphite, like the duel of a game: the player enters the court. */
  .hero { position: relative; isolation: isolate; overflow: hidden; display: grid; align-content: end; min-height: 440px; padding: 30px 34px 26px; border-radius: 24px; color: #fff; background: radial-gradient(52% 120% at 76% 34%, color-mix(in srgb, var(--team) 92%, #fff), color-mix(in srgb, var(--team) 44%, #0a0c10) 62%, color-mix(in srgb, var(--team) 18%, #0a0c10)); box-shadow: 0 30px 70px -20px var(--nio-shadow); }
  .hero::before { content: ''; position: absolute; z-index: -1; inset: 0; background: linear-gradient(90deg, rgba(10, 12, 16, .84), rgba(10, 12, 16, .5) 42%, transparent 66%), linear-gradient(0deg, rgba(10, 12, 16, .82), transparent 34%); }
  .hero::after { content: ''; position: absolute; z-index: -1; top: -10%; bottom: -10%; left: 53%; width: 4px; background: linear-gradient(180deg, transparent, #f5c04a 30% 70%, transparent); transform: skewX(-14deg); opacity: .85; }
  .fig { position: absolute; z-index: -2; right: 3%; bottom: -46px; width: min(480px, 44%); animation: enter .6s var(--ease-out) both; }
  @keyframes enter { from { transform: translateX(40px); opacity: 0; } }
  .team { display: flex; align-items: center; gap: 12px; margin: 0 0 14px; font-size: 15px; font-weight: 600; }
  h1 { max-width: 620px; font-size: clamp(56px, 8.4vw, 118px); line-height: .84; letter-spacing: -.005em; overflow-wrap: anywhere; }
  h1 span { display: block; font-size: .42em; line-height: 1.05; color: rgba(255, 255, 255, .86); }
  .next { display: inline-flex; align-items: center; gap: 12px; min-height: 46px; margin: 20px 0 0; padding: 0 18px; border: 1px solid rgba(245, 192, 74, .55); border-radius: 999px; background: rgba(10, 12, 16, .72); color: #fff; font-size: 14px; text-decoration: none; }
  .next b { font-family: var(--font-display); font-size: 22px; font-weight: 800; }
  a.next:hover { background: #0a0c10; border-color: #f5c04a; }
  .quiet { border-color: rgba(255, 255, 255, .24); color: rgba(255, 255, 255, .86); }
  .figures { display: flex; flex-wrap: wrap; gap: 14px 40px; margin: 30px 0 0; }
  .figures div { display: grid; align-content: start; min-width: 74px; }
  .figures dt { font-size: 13px; font-weight: 600; color: rgba(255, 255, 255, .8); }
  .figures dd { margin: 0; font-family: var(--font-display); font-weight: 800; font-size: 50px; line-height: .95; }
  .figures small { display: block; margin-top: 4px; font: 400 13px/1.4 var(--font-sans); color: #ffd77a; }
  .source { margin: 14px 0 18px; font-size: 13px; line-height: 1.6; color: var(--nio-muted); }
  .foot { margin-top: 44px; }

  .study { margin-top: 30px; scroll-margin-top: 84px; }
  .chips { display: flex; gap: 26px; overflow-x: auto; scrollbar-width: none; border-bottom: 1px solid var(--nio-border); }
  .chips::-webkit-scrollbar { display: none; }
  .chips button { position: relative; flex: none; min-height: 50px; padding: 0 1px; border: 0; background: none; color: var(--nio-muted); font: 700 24px/1 var(--font-display); cursor: pointer; transition: color .18s; }
  .chips button:hover, .chips .on { color: var(--nio-ink); }
  .chips .on::after { content: ''; position: absolute; inset: auto 0 0; height: 3px; border-radius: 3px 3px 0 0; background: var(--nio-gold); }
  .prop { display: flex; align-items: center; flex-wrap: wrap; gap: 14px 22px; margin: 24px 0 20px; }
  .prop h2 { margin: 0; font-size: 40px; }
  .segment { display: inline-flex; padding: 3px; border: 1px solid var(--nio-border); border-radius: 13px; background: var(--nio-surface); }
  .segment button { min-height: 44px; padding: 0 16px; border: 0; border-radius: 10px; background: none; color: var(--nio-muted); font: 600 14px/1 var(--font-sans); cursor: pointer; }
  .segment .on { background: var(--nio-selection); color: var(--nio-ink); box-shadow: inset 0 0 0 1px var(--nio-gold-border); }
  .line { display: inline-flex; align-items: center; gap: 8px; }
  .line button { display: grid; place-items: center; width: 46px; height: 46px; padding: 0; border: 1px solid var(--nio-border); border-radius: 50%; background: none; color: var(--nio-ink); cursor: pointer; transition: border-color .18s; }
  .line button:hover { border-color: var(--nio-gold); }
  .line b { min-width: 84px; text-align: center; font-family: var(--font-display); font-weight: 800; font-size: 46px; line-height: 1; color: var(--nio-accent); }
  .origin { margin: 0; flex: 1 1 220px; font-size: 13px; line-height: 1.5; color: var(--nio-muted); }
  .origin button { min-height: 44px; padding: 0 4px; border: 0; background: none; color: var(--nio-accent); font: inherit; text-decoration: underline; cursor: pointer; }
  .cols { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(320px, 1fr); gap: 48px; align-items: start; }
  .single { grid-template-columns: minmax(0, 1fr); gap: 18px; }
  .graph { margin-top: 22px; }
  .aside > :global(:first-child) { border-top: 0; padding-top: 0; margin-top: 0; }
  .muted, .lead { margin: 0; max-width: 760px; font-size: 14px; line-height: 1.6; color: var(--nio-muted); }
  .muted { font-size: 13px; } .lead { margin-bottom: 14px; }

  .scroller { overflow-x: auto; border: 1px solid var(--nio-border); border-radius: 18px; background: var(--nio-surface); }
  .scroller:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  table { width: 100%; border-collapse: collapse; font-size: 15px; white-space: nowrap; }
  th, td { height: 48px; padding: 0 14px; text-align: right; font-weight: 500; border-top: 1px solid var(--nio-border); }
  thead th { height: 42px; border: 0; font-size: 13px; color: var(--nio-muted); }
  tr > :first-child { position: sticky; left: 0; text-align: left; background: var(--nio-surface); }
  tbody tr:hover > * { background: var(--nio-raised); }
  .markets button { width: 100%; min-height: 47px; padding: 0; border: 0; background: none; color: var(--nio-ink); font: 600 15px/1 var(--font-sans); text-align: left; cursor: pointer; }
  .markets button:hover { color: var(--nio-accent); }
  .markets .on > :first-child { box-shadow: inset 3px 0 var(--nio-gold); }
  .markets td b { font-family: var(--font-display); font-size: 21px; } td small { font-size: 12px; color: var(--nio-muted); }
  .hit b { color: var(--nio-hit); } .miss b { color: var(--nio-miss); }
  .opp { text-align: left; } thead th:nth-child(2):not(.markets *) { text-align: left; }
  .opp span { display: inline-flex; vertical-align: middle; align-items: center; gap: 9px; }
  .sel { color: var(--nio-ink); font-weight: 700; background: color-mix(in srgb, var(--nio-gold) 9%, transparent); }

  .act { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 18px; border-radius: 12px; border: 1px solid var(--nio-border); background: none; color: var(--nio-ink); font: 600 14px/1 var(--font-sans); text-decoration: none; cursor: pointer; }
  .act:hover { border-color: var(--nio-gold); }
  .act.main { border-color: transparent; background: #f5c04a; color: #111317; font-weight: 700; }
  .more { margin: 14px auto 0; display: flex; }
  .empty { display: grid; justify-items: start; gap: 14px; margin-top: 20px; padding: 40px 32px; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); }
  .empty h1 { font-size: 34px; } .empty p { margin: 0; color: var(--nio-muted); }
  .wait { display: grid; gap: 14px; margin-top: 20px; }
  .wait i { height: 72px; border-radius: 16px; background: linear-gradient(100deg, var(--nio-surface) 30%, var(--nio-raised) 50%, var(--nio-surface) 70%) 0 0 / 220% 100%; animation: shimmer 1.4s linear infinite; }
  .wait .tall { height: 380px; border-radius: 24px; }
  @keyframes shimmer { from { background-position: 110% 0; } to { background-position: -110% 0; } }
  button:focus-visible, a:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }

  @media (max-width: 980px) { .cols { grid-template-columns: minmax(0, 1fr); gap: 30px; } }
  @media (max-width: 760px) {
    .page { padding: 10px 16px 110px; } section { margin-top: 40px; } h2 { font-size: 25px; }
    .hero { min-height: 580px; padding: 20px 18px 18px; border-radius: 20px; }
    .hero::before { background: linear-gradient(0deg, rgba(10, 12, 16, .95) 38%, rgba(10, 12, 16, .55) 52%, transparent 66%), linear-gradient(90deg, rgba(10, 12, 16, .5), transparent 60%); }
    .hero::after { left: 24%; bottom: 52%; }
    .fig { right: 0; top: 4px; bottom: auto; width: 272px; }
    .team { margin-bottom: 10px; font-size: 14px; }
    h1 { font-size: clamp(44px, 14.5vw, 68px); }
    .figures { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; margin-top: 20px; }
    .figures div { min-width: 0; } .figures dd { font-size: 29px; } .figures small { font-size: 12px; line-height: 1.25; }
    .study { margin-top: 18px; } .chips { margin-inline: -16px; padding-inline: 16px; }
    .prop h2 { flex: 1 1 100%; font-size: 34px; } .line b { min-width: 68px; font-size: 40px; }
    th, td { padding: 0 11px; font-size: 14px; }
  }
  @media (prefers-reduced-motion: reduce) { .fig, .wait i { animation: none; } }
</style>
