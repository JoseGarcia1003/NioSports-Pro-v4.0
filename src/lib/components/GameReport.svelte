<script>
  import { onDestroy, onMount } from 'svelte';
  import { ArrowRight } from 'lucide-svelte';
  import { clock, day, link, longDay, num, pct, tr } from '$lib/i18n';
  import { gameSlip } from '$lib/bankroll/picks.js';
  import { average, toGame } from '$lib/nba/props.js';
  import { PERIODS, forPeriod, impliedLines, marketTotalFor, teamReferenceLine, toTeamGame } from '$lib/nba/team-props.js';
  import { gameStatus, totalLineFor } from '$lib/product/teams.js';
  import { teamBright } from '$lib/product/duel.js';
  import { topScorer } from '$lib/product/uniforms.js';
  import { authLoading, isAuthenticated } from '$lib/stores/auth';
  import { fetchBoard, keptBoard } from '$lib/stores/nba-board.js';
  import { loadNbaSeason, nbaSeason } from '$lib/stores/nba-season.js';
  import { hasLiveGames, pollLive } from '$lib/stores/nba-today.js';
  import { trendText } from '$lib/trends/text.js';
  import { topAbsences } from '$lib/trends/top.js';
  import AccountInvite from './AccountInvite.svelte';
  import BetSheet from './BetSheet.svelte';
  import GameDuel from './GameDuel.svelte';
  import GameForecast from './GameForecast.svelte';
  import InjuryReport from './InjuryReport.svelte';
  import InjuryTag from './InjuryTag.svelte';
  import JerseyMark from './JerseyMark.svelte';
  import MatchPreview from './MatchPreview.svelte';
  import ProLock from './ProLock.svelte';
  import StaleNotice from './StaleNotice.svelte';
  import StarDuel from './StarDuel.svelte';
  import TeamMark from './TeamMark.svelte';

  /** Game id of the provider (balldontlie). */
  export let id;

  let state = 'loading', data = null, context = null, lines = null, trends = null;
  $: game = data?.game ?? null;
  $: home = game?.home_team.abbreviation;
  $: visitor = game?.visitor_team.abbreviation;
  $: status = game ? gameStatus(game, d => clock(d)) : null;
  $: final = !!status?.score && !status.live;
  $: preview = context?.games?.[id] ?? null;
  $: when = !data ? '' : data.offset === 0 ? tr('NBA hoy') : data.offset === 1 ? tr('NBA mañana') : `NBA · ${day(data.day, { weekday: 'short', day: 'numeric', month: 'short', ...(data.offset == null ? { year: 'numeric' } : {}) })}`;

  async function load(quiet = false) {
    if (!quiet) state = 'loading';
    try {
      const res = await fetch(`/api/nba/game?id=${id}`);
      if (res.status === 404) { state = 'missing'; return; }
      const body = await res.json();
      if (!res.ok || !body.game?.home_team?.abbreviation) throw new Error('unavailable');
      const first = !data;
      data = body; state = 'ready';
      if (first) loadAround(body);
    } catch { if (!quiet) state = 'unavailable'; }
  }
  // Everything around the score is optional: each part appears when its source answers.
  function loadAround({ game: g, offset }) {
    loadNbaSeason();
    if (offset !== 0 && offset !== 1) return;
    const read = (url, set, ok) => fetch(url).then(async r => { const b = await r.json(); if (r.ok && ok(b)) set(b); }).catch(() => {});
    read(`/api/nba/context${offset ? '?day=1' : ''}`, b => (context = b), b => b.games);
    read('/api/odds/nba-totals', b => (lines = b), b => Array.isArray(b.events));
    read(`/api/nba/trends?home=${g.home_team.abbreviation}&visitor=${g.visitor_team.abbreviation}&day=${offset}`, b => (trends = b), b => Array.isArray(b.meetings));
  }
  let stop = () => {};
  onMount(() => { load(); stop = pollLive(() => !!game && data.offset != null && hasLiveGames([game]), () => load(true)); });
  onDestroy(() => stop());

  // ── Member part: model estimates and the players of both teams ──
  let board = null, boardState = 'idle';
  $: if ($isAuthenticated && boardState === 'idle' && (data?.offset === 0 || data?.offset === 1)) loadBoard(data.offset);
  async function loadBoard(offset) {
    boardState = 'loading';
    try { board = keptBoard(offset) ?? await fetchBoard(offset); boardState = 'ready'; } catch { boardState = 'unavailable'; }
  }

  let period = 'game';
  $: forecasts = board && board.teamsFresh !== false ? board.gameForecasts : null;
  $: forecast = forecasts?.games?.[id]?.periods?.[period] ?? null;
  $: periods = PERIODS.flatMap(([key, label]) => {
    const f = forecasts?.games?.[id]?.periods?.[key];
    if (!f) return [];
    const own = f.win.home >= f.win.visitor;
    return [{ key, label, team: own ? home : visitor, chance: own ? f.win.home : f.win.visitor, total: f.total.mean, proven: !!forecasts.proven?.[key]?.total }];
  });
  $: boardGame = board?.games?.find(g => g.id === id) ?? null;
  $: market = boardGame && period === 'game' ? marketTotalFor(boardGame, lines) : null;
  $: scored = code => (Array.isArray(board?.teams?.[code]) ? forPeriod(board.teams[code].map(toTeamGame), period) : []);
  $: implied = impliedLines(market);
  $: references = boardGame ? {
    total: market?.point ?? teamReferenceLine([...scored(home), ...scored(visitor)].sort((a, b) => b.date.localeCompare(a.date)).map(g => g.total)),
    home: implied?.home ?? teamReferenceLine(scored(home).map(g => g.pf)), visitor: implied?.visitor ?? teamReferenceLine(scored(visitor).map(g => g.pf))
  } : { total: null, home: null, visitor: null };

  // Saving a bet on this game, in any of its markets and with the lines on screen.
  let slip = null;
  $: canBet = !!boardGame && !!board.day && !/final|postponed|cancel/i.test(boardGame.status ?? '') && !final;
  const betOn = () => (slip = gameSlip(boardGame, { day: board.day, period, lines: references, spread: market?.spread ?? null }));

  const PROJECTED = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['fg3m', '3PM']];
  $: statsStale = board?.statsFresh === false;
  $: squads = board ? [visitor, home].map(code => ({ code, players: board.players.filter(p => p.gameId === id && p.team === code).map(p => {
    const games = p.games.map(toGame);
    return { ...p, cells: PROJECTED.map(([key]) => ({ mean: statsStale ? null : p.projections?.stats?.[key]?.mean ?? null, l10: average(games, key, 10) })) };
  }) })) : [];
  $: projected = squads.some(s => s.players.some(p => p.cells.some(c => c.mean != null)));
  let wide = {};

  $: scorers = $nbaSeason.data && game && !data.box ? [topScorer($nbaSeason.data.players, visitor), topScorer($nbaSeason.data.players, home)] : [];
  $: findings = trends && !trends.stale ? topAbsences(trends.absences) : [];
  $: tally = (trends?.meetings ?? []).reduce((s, m) => { const w = m.homePts > m.visitorPts ? m.home : m.home === home ? visitor : home; return { ...s, [w]: (s[w] || 0) + 1 }; }, {});
  $: boxes = data?.box ? [[visitor, data.box.visitor], [home, data.box.home]] : [];
  $: injuries = data?.injuries ?? null;
  $: hurt = new Map(Object.values(injuries?.teams ?? {}).flat().map(p => [p.id, p]));
  $: parts = [boxes.length && ['box', tr('Estadísticas')], injuries && ['injuries', tr('Bajas')], scorers[0] && scorers[1] && ['stars', tr('Figuras')], (forecast || boardState === 'loading') && ['model', tr('Modelo')], squads.some(s => s.players.length) && ['players', tr('Jugadores')], trends && ['trends', tr('Tendencias')], preview && ['form', tr('Cómo llegan')]].filter(Boolean);
</script>

<svelte:head><title>{game ? tr('{visitor} en {home} · NioSports Pro', { visitor: game.visitor_team.full_name, home: game.home_team.full_name }) : tr('Partido NBA · NioSports Pro')}</title></svelte:head>

<div class="page">
  {#if state === 'loading'}
    <div class="wait" role="status"><span class="sr-only">{tr('Cargando el partido…')}</span><i class="tall"></i><i></i><i></i></div>
  {:else if state === 'missing'}
    <div class="empty"><h1>{tr('No encontramos este partido')}</h1><p>{tr('Mostramos los partidos de ayer, hoy y mañana, y los resultados guardados de esta temporada.')}</p><a class="act main" href={link('/sports/nba')}>{tr('Ver los partidos')}</a></div>
  {:else if state === 'unavailable'}
    <div class="empty" role="alert"><h1>{tr('Sin conexión con el calendario')}</h1><p>{tr('No pudimos confirmar los partidos y no mostramos datos sin fuente.')}</p><button type="button" class="act main" on:click={() => load()}>{tr('Reintentar')}</button></div>
  {:else}
    <h1 class="sr-only">{tr('{visitor} en {home}', { visitor: game.visitor_team.full_name, home: game.home_team.full_name })}</h1>
    <GameDuel {game} line={totalLineFor(game, lines)} {preview} label={when} />
    <p class="source">{tr('Partidos: balldontlie')}{#if data.fetchedAt}, {clock(data.fetchedAt)}{/if}{#if lines && !status.score && totalLineFor(game, lines)}{tr('. Líneas de total: {source}, mediana entre casas', { source: lines.source })}{/if}{tr('. Hora local.')}{#if status.live}{' '}{tr('Se actualiza cada minuto.')}{/if}</p>
    <div class="bar">{#if parts.length > 1}<nav class="parts" aria-label={tr('En esta página')}>{#each parts as [anchor, label]}<a href={`#${anchor}`}>{label}</a>{/each}</nav>{/if}
      {#if canBet}<button type="button" class="bet" on:click={betOn}>{tr('Guardar apuesta')}</button>{/if}</div>

    {#if boxes.length}
      <section id="box" aria-labelledby="g-box">
        <h2 id="g-box" class="slash">{tr('Estadísticas del partido')}</h2>
        <div class="squads">
          {#each boxes as [code, players] (code)}
            <div style={`--c:${teamBright(code)}`}>
              <h3><TeamMark team={code} size={38} decorative />{code === home ? game.home_team.full_name : game.visitor_team.full_name}</h3>
              <!-- Scrollable regions must be reachable with the keyboard (WCAG 2.1.1). -->
              <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
              <div class="scroller" tabindex="0" role="region" aria-label={tr('Estadísticas de {team}', { team: code })}>
                <table class="box">
                  <thead><tr><th scope="col">{tr('Jugador')}</th>{#each ['MIN', 'PTS', 'REB', 'AST', 'FG', '3P', 'STL', 'BLK', 'TOV', '+/-'] as c}<th scope="col">{c}</th>{/each}</tr></thead>
                  <tbody>{#each players as p (p.id ?? p.name)}<tr><th scope="row">{#if p.id}<a href={`/sports/nba/jugador/${p.id}`}>{p.name}</a>{:else}{p.name}{/if}</th><td>{num(p.min, 0)}</td><td class="main">{p.pts}</td><td>{p.reb}</td><td>{p.ast}</td><td>{p.fgm}/{p.fga}</td><td>{p.fg3m}/{p.fg3a}</td><td>{p.stl}</td><td>{p.blk}</td><td>{p.tov}</td><td>{p.pm == null ? '—' : p.pm > 0 ? `+${p.pm}` : p.pm}</td></tr>{/each}</tbody>
                </table>
              </div>
            </div>
          {/each}
        </div>
        <p class="muted">{tr('Fuente: {source}.', { source: data.box.source ?? 'stats.nba.com' })}{#if status.live}{' '}{tr('En vivo: las cifras pueden corregirse.')}{/if}</p>
      </section>
    {:else if final}<p class="muted late">{tr('Las estadísticas de los jugadores llegan con el envío diario, al día siguiente del partido.')}</p>{/if}

    {#if injuries}
      <section id="injuries" aria-labelledby="g-injuries">
        <h2 id="g-injuries" class="slash">{tr('Bajas y dudas')}</h2>
        <InjuryReport report={injuries} teams={[[visitor, game.visitor_team.full_name], [home, game.home_team.full_name]]} />
      </section>
    {/if}

    {#if scorers[0] && scorers[1]}
      <section id="stars" aria-labelledby="g-stars">
        <h2 id="g-stars" class="slash">{tr('Las figuras, frente a frente')}</h2>
        <StarDuel visitor={scorers[0]} home={scorers[1]} />
        <p class="muted">{tr('Máximo anotador de cada equipo esta temporada, entre quienes jugaron al menos la mitad de los partidos. Promedios hasta el {date}.', { date: longDay($nbaSeason.data.through) })}{' '}{#if !injuries}{tr('No sabemos si juegan: confirma las bajas.')}{:else}{#each scorers.filter(s => hurt.has(s.id)) as s (s.id)}<b>{s.name}</b> <InjuryTag injury={hurt.get(s.id)} />{' '}{/each}{/if}</p>
      </section>
    {/if}

    {#if data.offset === 0 || data.offset === 1}
      {#if !$isAuthenticated && !$authLoading}
        <AccountInvite text={tr('Con tu cuenta ves la estimación del modelo para este partido y qué espera de cada jugador.')} />
      {:else if boardState === 'loading'}<div class="wait" role="status"><span class="sr-only">{tr('Cargando jugadores y estadísticas…')}</span><i></i><i class="mid"></i></div>
      {:else if boardState === 'unavailable'}<p class="muted late">{tr('No pudimos cargar los jugadores ni la estimación del modelo.')} <button type="button" class="act" on:click={() => loadBoard(data.offset)}>{tr('Reintentar')}</button></p>
      {:else if board}
        {#if forecast}
          <section id="model" aria-labelledby="g-model">
            <h2 id="g-model" class="slash">{tr('Lo que espera el modelo')}</h2>
            <div class="segment" role="group" aria-label={tr('Periodo')}>{#each periods as p}<button type="button" class:on={period === p.key} aria-pressed={period === p.key} on:click={() => (period = p.key)}>{tr(p.label)}</button>{/each}</div>
            <div class="split"><div class="model"><GameForecast game={boardGame} {forecast} proven={forecasts.proven?.[period]} {market} {period} lines={references} /></div>
              {#if periods.length > 1}
                <table class="periods">
                  <thead><tr><th scope="col">{tr('Periodo')}</th><th scope="col">{tr('Favorito')}</th><th scope="col">{tr('Gana')}</th><th scope="col">{tr('Total')}</th></tr></thead>
                  <tbody>{#each periods as p (p.key)}<tr class:on={p.key === period}><th scope="row">{tr(p.label)}</th><td><span><TeamMark team={p.team} size={24} decorative />{p.team}</span></td><td>{pct(p.chance, 0)}</td><td>{num(p.total, 1, 1)}{#if !p.proven}<sup aria-hidden="true">*</sup><span class="sr-only"> ({tr('sin mejora demostrada')})</span>{/if}</td></tr>{/each}</tbody>
                </table>
              {/if}
            </div>
            <a class="go" href={`/sports/nba/puntos?game=${id}`}>{tr('Mover las líneas en Mercado de puntos')} <ArrowRight size={16} aria-hidden="true" /></a>
          </section>
        {:else if board.locked}
          <section id="model"><ProLock title={tr('Estimación del modelo por partido.')} text={tr('Ganador, margen, total, mitades y cuartos de cada partido.')} /></section>
        {/if}
        {#if squads.some(s => s.players.length)}
          <section id="players" aria-labelledby="g-players">
            <h2 id="g-players" class="slash">{tr('Jugador por jugador')}</h2>
            {#if statsStale}<StaleNotice through={board.statsThrough} />{/if}
            <p class="muted">{projected ? tr('Cifra grande: lo que espera el modelo en prueba. Cifra pequeña: su promedio en los últimos 10 partidos.') : tr('Promedio de sus últimos 10 partidos.')} {injuries ? tr('Rotación habitual según sus últimos 5 partidos, aunque alguno sea baja.') : tr('Rotación habitual según sus últimos 5 partidos; no conocemos bajas.')}</p>
            <div class="squads">
              {#each squads as s (s.code)}
                <div style={`--c:${teamBright(s.code)}`}>
                  <h3><TeamMark team={s.code} size={38} decorative />{s.code === home ? game.home_team.full_name : game.visitor_team.full_name}</h3>
                  <table class="squad">
                    <thead><tr><th scope="col">{tr('Jugador')}</th>{#each PROJECTED as [, label]}<th scope="col">{label}</th>{/each}</tr></thead>
                    <tbody>
                      {#each wide[s.code] ? s.players : s.players.slice(0, 8) as p (p.id)}
                        <tr><th scope="row"><a href={`/sports/nba/jugador/${p.id}`}><JerseyMark name={p.name} team={p.team} size={40} /><span><b>{p.name}</b><small>{num(p.minutesL5, 0)} min L5 <InjuryTag injury={p.injury} /></small></span></a></th>
                          {#each p.cells as c}<td>{#if c.mean != null}<b>{num(c.mean, 1, 1)}</b><small>{num(c.l10, 1, 1)}</small>{:else}<b>{num(c.l10, 1, 1)}</b>{/if}</td>{/each}</tr>
                      {/each}
                    </tbody>
                  </table>
                  {#if s.players.length > 8 && !wide[s.code]}<button type="button" class="act more" on:click={() => (wide = { ...wide, [s.code]: true })}>{tr('Ver toda la rotación')}</button>{/if}
                </div>
              {/each}
            </div>
            <a class="go" href={`/sports/nba/props?game=${id}`}>{tr('Comparar sus líneas en Props')} <ArrowRight size={16} aria-hidden="true" /></a>
          </section>
        {/if}
      {/if}
    {/if}

    {#if trends}
      <section id="trends" aria-labelledby="g-trends">
        <h2 id="g-trends" class="slash">{tr('Tendencias')}</h2>
        {#if trends.stale}<StaleNotice through={trends.through} />{/if}
        <div class="trends" class:solo={!findings.length}>
          {#if findings.length}<ol>{#each findings as { t, a }}<li><b>{trendText(t)}</b><span>{tr('En {n} partidos sin él.', { n: t.sample.n })}{#if a.missedLast}{' '}{tr('No jugó el último de {team}.', { team: a.team })}{/if}</span></li>{/each}</ol>{/if}
          <div class="facts" style={`--vb:${teamBright(visitor)};--hb:${teamBright(home)}`}>
            {#if trends.meetings.length}<p class="score"><span>{visitor} <b>{tally[visitor] || 0}</b></span><span><b>{tally[home] || 0}</b> {home}</span></p><p class="muted">{tr('Últimos {n} entre ellos', { n: trends.meetings.length })}</p>{/if}
            {#if trends.venue.history}<p class="clash"><b>{pct(trends.venue.history.rate, 0)}</b><span>{tr('de victorias locales en {n} partidos con un cruce de balances parecido ({wins} de {n}).', { n: trends.venue.history.n, wins: trends.venue.history.homeWins })}</span></p>{/if}
          </div>
        </div>
        <a class="go" href={`${link('/sports/nba/tendencias')}?game=${id}`}>{tr('Ver todas las tendencias del partido')} <ArrowRight size={16} aria-hidden="true" /></a>
      </section>
    {/if}

    {#if preview}<section id="form"><MatchPreview {preview} through={context.through} /></section>{/if}
  {/if}
</div>
{#if slip}<BetSheet {...slip} onClose={() => (slip = null)} />{/if}

<style>
  .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; margin-top: 18px; }
  .bar nav { min-width: 0; }
  .bet { min-height: 48px; padding: 0 22px; border-radius: 12px; border: 1px solid var(--nio-gold-border); background: var(--nio-gold-soft); color: var(--nio-ink); font: 600 15px/1 var(--font-sans); cursor: pointer; }
  .bet:hover { border-color: var(--nio-gold); }
  .page { max-width: 1320px; margin: auto; padding: 14px 24px 100px; color: var(--nio-ink); font-variant-numeric: tabular-nums; }
  h1, h2, h3 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; line-height: 1; margin: 0; }
  h2 { font-size: 30px; margin-bottom: 16px; }
  h3 { display: flex; align-items: center; gap: 12px; padding-bottom: 12px; border-bottom: 3px solid var(--c); font-size: 22px; }
  section { margin-top: 52px; min-width: 0; scroll-margin-top: 84px; }
  .page :global(.duel) { view-transition-name: duel; }
  .source, .muted { margin: 14px 0 0; max-width: 820px; font-size: 13px; line-height: 1.6; color: var(--nio-muted); }
  h2 + .muted { margin: -6px 0 18px; } .late { margin-top: 30px; }
  .parts { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
  .parts a { flex: none; display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; border: 1px solid var(--nio-border); border-radius: 999px; color: var(--nio-ink); font-size: 14px; font-weight: 600; text-decoration: none; transition: border-color .18s; }
  .parts a:hover { border-color: var(--nio-gold); }

  .squads { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 34px 48px; }
  .scroller { overflow-x: auto; } .scroller:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 0 8px; text-align: right; font-weight: 500; border-bottom: 1px solid var(--nio-border); }
  thead th { height: 38px; font-size: 13px; color: var(--nio-muted); }
  tr > :first-child { padding-left: 0; text-align: left; }
  .box { font-size: 14px; white-space: nowrap; } .box td { height: 46px; } .box a { display: inline-flex; align-items: center; min-height: 46px; padding-right: 10px; font-weight: 600; }
  .box tbody th { position: sticky; left: 0; background: var(--nio-page); }
  .box .main { font-family: var(--font-display); font-weight: 800; font-size: 20px; }
  tbody a { color: var(--nio-ink); text-decoration: none; } tbody a:hover { color: var(--nio-accent); }
  .squad th a { display: flex; align-items: center; gap: 12px; min-height: 60px; }
  .squad th span { display: grid; min-width: 0; } .squad th b { font-size: 15px; font-weight: 600; } .squad small { display: block; font-size: 12px; font-weight: 500; color: var(--nio-muted); }
  .squad td { width: 62px; } .squad td b { font-family: var(--font-display); font-weight: 700; font-size: 22px; line-height: 1.05; }

  .segment { display: inline-flex; max-width: 100%; margin-bottom: 16px; padding: 3px; border: 1px solid var(--nio-border); border-radius: 13px; background: var(--nio-surface); overflow-x: auto; scrollbar-width: none; }
  .segment button { flex: none; min-height: 44px; padding: 0 16px; border: 0; border-radius: 10px; background: none; color: var(--nio-muted); font: 600 14px/1 var(--font-sans); cursor: pointer; }
  .segment .on { background: var(--nio-selection); color: var(--nio-ink); box-shadow: inset 0 0 0 1px var(--nio-gold-border); }
  .split { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 30px 48px; align-items: start; }
  .periods { font-size: 15px; } .periods th, .periods td { height: 48px; } .periods td span { display: inline-flex; align-items: center; gap: 8px; vertical-align: middle; } .periods tbody th { font-weight: 600; } .periods .on > :first-child { color: var(--nio-accent); }
  .model { border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); overflow: hidden; }
  .model :global(.forecast) { border: 0; padding: 22px 26px; }
  .go { display: inline-flex; align-items: center; gap: 8px; min-height: 46px; margin-top: 10px; color: var(--nio-accent); font-size: 15px; font-weight: 600; text-decoration: none; }
  .go:hover { text-decoration: underline; }

  .trends { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 30px 56px; } .solo { grid-template-columns: minmax(0, 620px); }
  ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 20px; }
  li b { display: block; font-family: var(--font-display); font-weight: 700; font-size: 26px; line-height: 1.1; text-wrap: balance; }
  li span { display: block; margin-top: 6px; font-size: 14px; line-height: 1.5; color: var(--nio-muted); }
  .score { display: flex; gap: 2px; margin: 0; font-family: var(--font-display); font-weight: 700; font-size: 24px; }
  .score span { flex: 1; display: flex; align-items: center; justify-content: space-between; padding: 0 14px 8px 0; border-bottom: 4px solid var(--vb); } .score span + span { padding: 0 0 8px 14px; border-color: var(--hb); }
  .score b { font-size: 46px; line-height: 1; font-weight: 800; }
  .clash { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 16px; margin: 22px 0 0; font-size: 15px; line-height: 1.5; }
  .clash b { font-family: var(--font-display); font-weight: 800; font-size: 52px; line-height: 1; color: var(--nio-accent); }

  .act { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 18px; border-radius: 12px; border: 1px solid var(--nio-border); background: none; color: var(--nio-ink); font: 600 14px/1 var(--font-sans); text-decoration: none; cursor: pointer; }
  .act:hover { border-color: var(--nio-gold); } .act.main { border-color: transparent; background: #f5c04a; color: #111317; font-weight: 700; } .more { margin-top: 14px; }
  .empty { display: grid; justify-items: start; gap: 14px; margin-top: 20px; padding: 40px 32px; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); }
  .empty h1 { font-size: 34px; } .empty p { margin: 0; color: var(--nio-muted); line-height: 1.6; }
  .wait { display: grid; gap: 14px; margin-top: 20px; }
  .wait i { height: 72px; border-radius: 16px; background: linear-gradient(100deg, var(--nio-surface) 30%, var(--nio-raised) 50%, var(--nio-surface) 70%) 0 0 / 220% 100%; animation: shimmer 1.4s linear infinite; }
  .wait .tall { height: 420px; border-radius: 24px; } .wait .mid { height: 260px; }
  @keyframes shimmer { from { background-position: 110% 0; } to { background-position: -110% 0; } }
  a:focus-visible, button:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  @media (max-width: 980px) { .squads, .trends, .split { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 760px) {
    .page { padding: 10px 16px 110px; } section { margin-top: 42px; } h2 { font-size: 26px; }
    .parts { margin-inline: -16px; padding-inline: 16px; } .bar .bet { width: 100%; }
    .squad th, .squad td { padding: 0 4px; } .squad tr > :first-child { padding-left: 0; } .squad td { width: 46px; } .squad td b { font-size: 20px; } .squad th a { gap: 9px; } .squad th b { font-size: 14px; }
    .model :global(.forecast) { padding: 18px 16px; }
  }
  @media (prefers-reduced-motion: reduce) { .wait i { animation: none; } .parts a { transition: none; } }
</style>
