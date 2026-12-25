<script>
  import { tr, intlTag } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { startLabel } from '$lib/product/teams.js';
  import { duelStyle } from '$lib/product/duel.js';
  import TeamMark from './TeamMark.svelte';
  import LineStrip from './LineStrip.svelte';
  import BetSheet from './BetSheet.svelte';
  import GameForecast from './GameForecast.svelte';
  import { toTeamGame, rateVs, mean, teamReferenceLine, marketTotalFor, PERIODS, forPeriod } from '$lib/nba/team-props.js';

  /** Board games ({id, home, visitor, homeName, visitorName, datetime}). */
  export let games = [];
  /** NBA calendar day of those games; without it bets cannot be saved. */
  export let day = null;
  /** { [team]: [[date, opp, home, pf, pa, season], ...] } newest first. */
  export let teams = null;
  /** Model forecasts by game id (server/nba-forecast.js), when the data is recent. */
  export let forecasts = null;
  export let gameFilter = 'all';
  export let side = 'over';
  export let through = null;
  export let source = null;

  // Full game, halves or quarters; only the full game has a market line.
  let period = 'game';
  $: hasPeriods = Object.values(teams || {}).some(list => list.some(t => t[6] != null));
  $: if (!hasPeriods) period = 'game';
  const POINTS_TEXT = {
    game: tr('Puntos de cada equipo y total del partido'),
    h1: tr('Puntos de cada equipo y total de la 1.ª mitad'),
    h2: tr('Puntos de cada equipo y total de la 2.ª mitad'),
    q1: tr('Puntos de cada equipo y total del 1.er cuarto'),
    q2: tr('Puntos de cada equipo y total del 2.º cuarto'),
    q3: tr('Puntos de cada equipo y total del 3.er cuarto'),
    q4: tr('Puntos de cada equipo y total del 4.º cuarto')
  };
  const TOTAL_TEXT = { game: tr('Total del partido'), h1: tr('Total de la 1.ª mitad'), h2: tr('Total de la 2.ª mitad'), q1: tr('Total del 1.er cuarto'), q2: tr('Total del 2.º cuarto'), q3: tr('Total del 3.er cuarto'), q4: tr('Total del 4.º cuarto') };
  const longDate = d => new Date(`${d}T12:00:00Z`).toLocaleDateString(intlTag(), { day: 'numeric', month: 'long' });

  // Market game totals (cached server-side; no credits per visit).
  let totals = null;
  onMount(async () => {
    try {
      const res = await fetch('/api/odds/nba-totals');
      const body = await res.json();
      totals = res.ok && Array.isArray(body.events) ? body : null;
    } catch { totals = null; }
  });

  let overrides = {};
  const nudge = (key, current, delta) => { overrides = { ...overrides, [key]: Math.max(0.5, Math.round((current + delta) * 2) / 2) }; };
  const reset = key => { const { [key]: _, ...rest } = overrides; overrides = rest; };

  const fmt = n => (n == null ? '—' : n.toLocaleString(intlTag(), { maximumFractionDigits: 1 }));
  const pct = r => (r.rate == null ? '—' : `${Math.round((side === 'under' ? 1 - r.rate : r.rate) * 100)}%`);
  const hits = r => (side === 'under' ? r.under : r.over);
  const tone = r => { if (r.rate == null) return ''; const v = side === 'under' ? 1 - r.rate : r.rate; return v >= 0.6 ? 'hit' : v <= 0.4 ? 'miss' : ''; };
  const timeFormat = new Intl.DateTimeFormat(intlTag(), { hour: '2-digit', minute: '2-digit' });
  const WINDOWS = [['L5', 5], ['L10', 10], ['L20', 20]];

  function teamSample(code, p) { return Array.isArray(teams?.[code]) ? forPeriod(teams[code].map(toTeamGame), p) : []; }

  // Saving a bet on this game: the card's lines and period, in any of its markets.
  let draft = null, markets = null;
  const canBet = g => day && !/final|postponed|cancel/i.test(g.status ?? '');
  function betOn(c) {
    const { g } = c, team = code => ({ market: 'team', team: code, period, line: c.rows.find(r => r.code === code).line });
    const spread = c.market?.spread ?? null;
    markets = [
      { id: 'total', label: tr('Total'), pick: { market: 'total', period, line: c.totalLine } },
      ...[g.visitor, g.home].map(code => ({ id: `pts-${code}`, label: tr('Puntos de {code}', { code }), pick: team(code) })),
      // Winner and handicap are full-game markets.
      ...(period === 'game' ? [g.visitor, g.home].map(code => ({ id: `win-${code}`, label: tr('Gana {team}', { team: code }), pick: { market: 'winner', team: code } })) : []),
      ...(period === 'game' ? [g.visitor, g.home].map(code => ({ id: `hcp-${code}`, label: tr('Hándicap {code}', { code }), pick: { market: 'spread', team: code, line: spread == null ? null : code === g.home ? spread : -spread } })) : [])
    ];
    draft = { source: 'board', gameId: g.id, day, tipoff: g.datetime, home: g.home, visitor: g.visitor, side, ...markets[0].pick };
  }

  $: cards = games
    .filter(g => gameFilter === 'all' || String(g.id) === gameFilter)
    .map(g => {
      const away = teamSample(g.visitor, period), home = teamSample(g.home, period);
      const books = marketTotalFor(g, totals), market = period === 'game' ? books : null;
      const totalKey = `${g.id}:${period}:total`;
      const refTotal = teamReferenceLine([...away, ...home].sort((a, b) => b.date.localeCompare(a.date)).map(x => x.total));
      const totalLine = overrides[totalKey] ?? market?.point ?? refTotal;
      const rows = [[g.visitor, away, g.home], [g.home, home, g.visitor]].map(([code, sample, opp]) => {
        const key = `${g.id}:${period}:${code}`;
        const ref = teamReferenceLine(sample.map(x => x.pf));
        const line = overrides[key] ?? ref;
        const oppSample = teamSample(opp, period);
        return { code, key, line, custom: key in overrides, n: sample.length, pts: sample.slice(0, 10).map(x => x.pf).reverse(), tot: sample.slice(0, 10).map(x => x.total).reverse(),
          windows: WINDOWS.map(([label, n]) => [label, rateVs(sample.map(x => x.pf), line, n)]),
          avg: mean(sample.map(x => x.pf), 10), oppAllows: mean(oppSample.map(x => x.pa), 10),
          totals: WINDOWS.map(([label, n]) => [label, rateVs(sample.map(x => x.total), totalLine, n)]) };
      });
      return { g, market, forecast: forecasts?.games?.[g.id]?.periods?.[period] ?? null, totalKey, totalLine, totalCustom: totalKey in overrides, rows };
    });
</script>

<section class="teams" aria-label={tr('Props de equipo')}>
  <div class="bar">
  {#if hasPeriods}
    <div class="segment" role="group" aria-label={tr('Periodo')}>
      {#each PERIODS as [id, label]}<button type="button" class:on={period === id} aria-pressed={period === id} on:click={() => (period = id)}>{tr(label)}</button>{/each}
    </div>
  {/if}
  <div class="segment" role="group" aria-label={tr('Lado de la línea')}>
    <button type="button" class:on={side === 'over'} aria-pressed={side === 'over'} on:click={() => (side = 'over')}>{tr('Más de')}</button>
    <button type="button" class:on={side === 'under'} aria-pressed={side === 'under'} on:click={() => (side = 'under')}>{tr('Menos de')}</button>
  </div>
  </div>
  <p class="notice">
    {POINTS_TEXT[period]}{#if through}{tr(', con resultados hasta el {through}', { through: longDate(through) })}{/if}{#if source}{' '}({source}){/if}. {#if period === 'game'}<b>{tr('«Casa»')}</b>{tr(': total real del partido, mediana entre casas')}{#if totals}{' '}({totals.source}, {timeFormat.format(new Date(totals.fetchedAt))}){/if}.{:else}{tr('No consultamos líneas de casas para este periodo.')}{#if period === 'h2' || period === 'q4'}{' '}{tr('Sin contar la prórroga.')}{/if}{/if} <b>{tr('«Ref.»')}</b>{tr(': mediana de sus últimos 10 partidos ajustada a ,5,')} <b>{tr('no es una línea de casa')}</b>.
  </p>
  {#if !teams}
    <p class="state">{tr('No pudimos cargar los partidos por equipo. No mostramos cifras sin fuente.')}</p>
  {:else}
    <div class="cards">
      {#each cards as c (c.g.id)}
        <article class="card">
          <header style={duelStyle({ visitor_team: { abbreviation: c.g.visitor }, home_team: { abbreviation: c.g.home } })}>
            <h2><span><TeamMark team={c.g.visitor} size={44} decorative />{c.g.visitor}</span><span class="sr-only"> {tr('en')} </span><span>{c.g.home}<TeamMark team={c.g.home} size={44} decorative /></span></h2>
            <small>{startLabel(c.g, timeFormat)}</small>
          </header>

          {#if c.forecast}
            <GameForecast game={c.g} forecast={c.forecast} proven={forecasts.proven[period]} market={c.market} {period} {side}
              lines={{ total: c.totalLine, visitor: c.rows[0].line, home: c.rows[1].line }} />
          {/if}

          <div class="block">
            <div class="block-head">
              <h3>{TOTAL_TEXT[period]}</h3>
              {#if c.totalLine != null}
                <span class="line">
                  <button type="button" aria-label={tr('Bajar línea del total')} on:click={() => nudge(c.totalKey, c.totalLine, -0.5)}>−</button>
                  <b title={c.totalCustom ? tr('Línea ajustada por ti') : c.market ? tr('Mediana de {books} casas', { books: c.market.books }) : tr('Línea de referencia')}>{fmt(c.totalLine)}</b>
                  <button type="button" aria-label={tr('Subir línea del total')} on:click={() => nudge(c.totalKey, c.totalLine, 0.5)}>+</button>
                  <em>{c.totalCustom ? tr('Tuya') : c.market ? tr('Casa') : tr('Ref.')}</em>
                  {#if c.totalCustom}<button type="button" class="reset" on:click={() => reset(c.totalKey)}>{tr('Restablecer')}</button>{/if}
                </span>
              {/if}
            </div>
            {#each c.rows as r}
              <div class="rates">
                <span class="who">{r.code}</span>
                {#if c.totalLine != null}<LineStrip values={r.tot} line={c.totalLine} {side} label={tr('Totales de los últimos {length} partidos de {code}', { length: r.tot.length, code: r.code })} />{/if}
                {#each r.totals as [label, h]}<span class={`rate ${tone(h)}`}><small>{label}</small><b>{pct(h)}</b><em>{hits(h)}/{h.over + h.under}</em></span>{/each}
              </div>
            {/each}
            <p class="hint">{side === 'over' ? tr('Partidos de cada equipo con ese total por encima de la línea.') : tr('Partidos de cada equipo con ese total por debajo de la línea.')}</p>
          </div>

          {#each c.rows as r}
            <div class="block">
              <div class="block-head">
                <h3>{tr('Puntos de {code}', { code: r.code })}{period === 'game' ? '' : ` · ${tr(PERIODS.find(([id]) => id === period)[1])}`}</h3>
                {#if r.line != null}
                  <span class="line">
                    <button type="button" aria-label={tr('Bajar línea de {code}', { code: r.code })} on:click={() => nudge(r.key, r.line, -0.5)}>−</button>
                    <b>{fmt(r.line)}</b>
                    <button type="button" aria-label={tr('Subir línea de {code}', { code: r.code })} on:click={() => nudge(r.key, r.line, 0.5)}>+</button>
                    <em>{r.custom ? tr('Tuya') : tr('Ref.')}</em>
                    {#if r.custom}<button type="button" class="reset" on:click={() => reset(r.key)}>{tr('Restablecer')}</button>{/if}
                  </span>
                {/if}
              </div>
              {#if r.n}
                <div class="rates solo">
                  <LineStrip values={r.pts} line={r.line} {side} label={tr('Puntos de {code} en sus últimos {length} partidos', { code: r.code, length: r.pts.length })} />
                  {#each r.windows as [label, h]}<span class={`rate ${tone(h)}`}><small>{label}</small><b>{pct(h)}</b><em>{hits(h)}/{h.over + h.under}</em></span>{/each}
                </div>
                <p class="hint">{tr('Promedia {avg} en L10', { avg: fmt(r.avg) })}{#if r.oppAllows != null}{tr('; su rival de hoy permite {oppAllows} en sus últimos 10', { oppAllows: fmt(r.oppAllows) })}{/if}.</p>
              {:else}
                <p class="hint">{tr('Sin partidos guardados de este equipo.')}</p>
              {/if}
            </div>
          {/each}
          {#if canBet(c.g)}<div class="block"><button type="button" class="bet" on:click={() => betOn(c)}>{tr('Guardar apuesta')}</button></div>{/if}
        </article>
      {:else}
        <p class="state">{tr('No hay partidos para este filtro.')}</p>
      {/each}
    </div>
  {/if}
</section>
{#if draft}<BetSheet {draft} {markets} onClose={() => (draft = null)} />{/if}

<style>
  .bet { width: 100%; min-height: 48px; border-radius: 12px; border: 1px solid var(--nio-gold-border); background: var(--nio-gold-soft); color: var(--nio-ink); font: 600 15px/1 var(--font-sans); cursor: pointer; }
  .bet:hover { border-color: var(--nio-gold); }
  .teams { font-variant-numeric: tabular-nums; }
  .bar { display: flex; flex-wrap: wrap; gap: 10px; }
  .notice { margin: 14px 0 22px; max-width: 860px; color: var(--nio-muted); font-size: 13px; line-height: 1.6; }
  .notice b { color: var(--nio-ink); font-weight: 600; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr)); gap: 20px; }
  .card { border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); overflow: hidden; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; }
  header { position: relative; isolation: isolate; background: color-mix(in srgb, var(--h) 60%, #0a0c10); color: #fff; }
  header::before, header::after { content: ''; position: absolute; inset: 0; z-index: -1; }
  header::before { background: color-mix(in srgb, var(--v) 60%, #0a0c10); clip-path: polygon(0 0, 54% 0, 46% 100%, 0 100%); }
  header::after { background: #f5c04a; clip-path: polygon(calc(54% - 1px) 0, calc(54% + 1px) 0, calc(46% + 1px) 100%, calc(46% - 1px) 100%); }
  h2 { display: flex; justify-content: space-between; margin: 0; padding: 16px 20px; font-family: var(--font-display); font-weight: 800; font-size: 40px; line-height: .9; }
  h2 span { display: inline-flex; align-items: center; gap: 10px; }
  header small { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: 6px 12px; border-radius: 999px; background: #0a0c10; font-size: 13px; font-weight: 600; white-space: nowrap; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .block { padding: 16px 20px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .block + .block { border-top: 1px solid var(--nio-border); }
  .block-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  h3 { margin: 0; font-size: 15px; font-weight: 600; }
  .line { display: inline-flex; align-items: center; gap: 4px; }
  .line b { font-family: var(--font-display); font-size: 28px; line-height: 1; font-weight: 800; min-width: 66px; text-align: center; }
  .line em { font-style: normal; font-size: 12px; font-weight: 600; color: var(--nio-accent); margin-left: 4px; }
  .line button { width: var(--tap, 44px); height: var(--tap, 44px); border-radius: 50%; border: 1px solid var(--nio-border); background: none; color: var(--nio-ink); font: 500 20px/1 var(--font-sans); cursor: pointer; transition: border-color .18s, transform .18s; }
  .line button:hover { border-color: var(--nio-gold); }
  .line button:active { transform: scale(.92); }
  .line .reset { width: auto; border: 0; padding: 0 4px; font-size: 13px; color: var(--nio-muted); text-decoration: underline; text-underline-offset: 3px; }
  button:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  .rates { display: grid; grid-template-columns: 38px minmax(70px, 1fr) repeat(3, 48px); gap: 10px; align-items: center; }
  .rates.solo { grid-template-columns: minmax(70px, 1fr) repeat(3, 48px); }
  .who { font-family: var(--font-display); font-weight: 700; font-size: 18px; }
  .rate { display: grid; justify-items: end; }
  .rate small, .rate em { font-style: normal; font-size: 12px; line-height: 1.3; color: var(--nio-muted); }
  .rate b { font-family: var(--font-display); font-size: 22px; line-height: 1.1; }
  .rate.hit b { color: var(--nio-hit); }
  .rate.miss b { color: var(--nio-miss); }
  .hint { margin: 0; font-size: 13px; color: var(--nio-muted); line-height: 1.5; }
  .state { color: var(--nio-muted); }
  .segment { max-width: 100%; overflow-x: auto; scrollbar-width: none; display: inline-flex; padding: 3px; border-radius: 13px; border: 1px solid var(--nio-border); background: var(--nio-surface); }
  .segment button { flex: none; min-height: var(--tap, 44px); padding: 0 14px; border-radius: 10px; border: 0; background: none; color: var(--nio-muted); font: 600 14px/1 var(--font-sans); cursor: pointer; transition: background-color .18s, color .18s; }
  .segment button.on { background: var(--nio-selection); color: var(--nio-ink); box-shadow: inset 0 0 0 1px var(--nio-gold-border); }
  @media (prefers-reduced-motion: reduce) { .line button, .segment button { transition: none; } .line button:active { transform: none; } }
</style>
