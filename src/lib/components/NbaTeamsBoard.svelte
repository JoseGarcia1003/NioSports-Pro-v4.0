<script>
  import { tr, intlTag, num, pct } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { startLabel } from '$lib/product/teams.js';
  import { duelStyle } from '$lib/product/duel.js';
  import TeamMark from './TeamMark.svelte';
  import BetSheet from './BetSheet.svelte';
  import TeamGameAnalysis from './TeamGameAnalysis.svelte';
  import { scoreLine } from '$lib/models/nba-games-model.js';
  import { sided } from '$lib/nba/props.js';
  import { gameSlip } from '$lib/bankroll/picks.js';
  import { toTeamGame, rateVs, impliedLines, teamReferenceLine, marketTotalFor, PERIODS, forPeriod } from '$lib/nba/team-props.js';

  /** Board games ({id, home, visitor, homeName, visitorName, datetime}). */
  export let games = [];
  /** NBA calendar day of those games; without it bets cannot be saved. */
  export let day = null;
  /** { [team]: [[date, opp, home, pf, pa, season], ...] } newest first. */
  export let teams = null;
  /** Model forecasts by game id (server/nba-forecast.js), when the data is recent. */
  export let forecasts = null;
  /** 0 today, 1 tomorrow. */
  export let offset = 0;
  export let gameFilter = 'all';
  export let side = 'over';
  export let through = null;
  export let source = null;

  // Full game, halves or quarters; only the full game has a market line.
  let period = 'game';
  $: hasPeriods = Object.values(teams || {}).some(list => list.some(t => t[6] != null));
  $: if (!hasPeriods) period = 'game';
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

  const timeFormat = new Intl.DateTimeFormat(intlTag(), { hour: '2-digit', minute: '2-digit' });

  function teamSample(code, p) { return Array.isArray(teams?.[code]) ? forPeriod(teams[code].map(toTeamGame), p) : []; }

  // Saving a bet on this game: the card's lines and period, in any of its markets.
  let slip = null;
  const canBet = g => day && !/final|postponed|cancel/i.test(g.status ?? '');
  function betOn(c) {
    const line = id => c.markets.find(m => m.id === id).line;
    slip = gameSlip(c.g, { day, period, side, spread: c.market?.spread ?? null, lines: { total: line('total'), home: line('home'), visitor: line('visitor') } });
  }

  // The three markets of a game, each with its line, the model's forecast and the last ten.
  function build(g, period, side, totals, overrides, forecasts) {
    const books = marketTotalFor(g, totals), market = period === 'game' ? books : null, implied = impliedLines(market);
    const whole = forecasts?.games?.[g.id] ?? null, forecast = whole?.periods?.[period] ?? null;
    const rows = [g.visitor, g.home].map(code => ({ code, sample: teamSample(code, period) }));
    const [away, home] = rows.map(r => r.sample);
    const last10 = (values, line) => sided(rateVs(values, line, 10), side);
    const ready = (id, own, fallback) => {
      const key = `${g.id}:${period}:${id}`, custom = key in overrides, line = overrides[key] ?? own ?? fallback;
      return { key, custom, line };
    };
    const total = ready('total', market?.point, teamReferenceLine([...away, ...home].sort((a, b) => b.date.localeCompare(a.date)).map(x => x.total)));
    const markets = [
      { id: 'total', label: TOTAL_TEXT[period], ...total, dist: forecast?.total ?? null,
        tag: total.custom ? tr('Tuya') : market ? tr('Casa') : tr('Ref.'), hint: total.custom ? tr('Línea ajustada por ti') : market ? tr('Mediana de {books} casas', { books: market.books }) : tr('Línea de referencia'),
        down: tr('Bajar línea del total'), up: tr('Subir línea del total'), l10: rows.map(r => ({ label: `${r.code} L10`, h: last10(r.sample.map(x => x.total), total.line) })) },
      ...[['visitor', g.visitor, away], ['home', g.home, home]].map(([id, code, sample]) => {
        const own = ready(code, implied?.[id], teamReferenceLine(sample.map(x => x.pf)));
        return { id, team: code, label: tr('Puntos de {code}', { code }), ...own, dist: forecast?.[id] ?? null,
          tag: own.custom ? tr('Tuya') : implied ? tr('Implícita') : tr('Ref.'), hint: own.custom ? tr('Línea ajustada por ti') : implied ? tr('Calculada con el total y el hándicap de las casas') : tr('Línea de referencia'),
          down: tr('Bajar línea de {code}', { code }), up: tr('Subir línea de {code}', { code }), l10: [{ label: 'L10', h: last10(sample.map(x => x.pf), own.line) }] };
      })
    ];
    return { g, market, whole, forecast, rows, markets };
  }
  $: cards = teams ? games.filter(g => gameFilter === 'all' || String(g.id) === gameFilter).map(g => build(g, period, side, totals, overrides, forecasts)) : [];
  // A single game takes the whole page.
  $: single = cards.length === 1 ? cards[0] : null;

  // Season splits, league ranks, rest and past meetings of the open game: public, one read per game.
  let contexts = {};
  async function loadContext(id, offset) {
    if (id in contexts) return;
    contexts = { ...contexts, [id]: null };
    try {
      const res = await fetch(`/api/nba/context?game=${id}${offset ? '&day=1' : ''}`), body = await res.json();
      if (res.ok && body.games?.[id]) contexts = { ...contexts, [id]: body.games[id] };
    } catch { /* the analysis keeps the last 20 games of each team */ }
  }
  $: if (single && typeof window !== 'undefined') loadContext(single.g.id, offset);

  let top;
  function open(id) { gameFilter = String(id); top?.scrollIntoView?.({ block: 'start' }); }
  $: anyImplied = cards.some(c => impliedLines(c.market));
</script>

<section class="teams" aria-label={tr('Props de equipo')} bind:this={top}>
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
  {#if !teams}
    <p class="state">{tr('No pudimos cargar los partidos por equipo. No mostramos cifras sin fuente.')}</p>
  {:else if single}
    {#key single.g.id}<TeamGameAnalysis card={single} {period} {side} context={contexts[single.g.id] ?? null} proven={forecasts?.proven?.[period]} record={forecasts?.record ?? null} start={startLabel(single.g, timeFormat)} onNudge={nudge} onReset={reset} onBet={canBet(single.g) ? () => betOn(single) : null} />{/key}
  {:else}
    <div class="cards">
      {#each cards as c (c.g.id)}
        <article class="card">
          <header style={duelStyle({ visitor_team: { abbreviation: c.g.visitor }, home_team: { abbreviation: c.g.home } })}>
            <h2><span><TeamMark team={c.g.visitor} size={44} decorative />{c.g.visitor}</span><span class="sr-only"> {tr('en')} </span><span>{c.g.home}<TeamMark team={c.g.home} size={44} decorative /></span></h2>
            <small>{startLabel(c.g, timeFormat)}</small>
          </header>
          <table>
            <thead><tr><th scope="col">{side === 'over' ? tr('Más de') : tr('Menos de')}</th><th scope="col">{tr('Línea')}</th>{#if c.forecast}<th scope="col">{tr('Modelo')}</th><th scope="col">{tr('Prob.')}</th>{/if}<th scope="col">L10</th></tr></thead>
            <tbody>
              {#each c.markets as m (m.id)}
                {@const hits = m.l10.reduce((s, x) => s + x.h.hits, 0)}{@const n = m.l10.reduce((s, x) => s + x.h.over + x.h.under, 0)}
                <tr><th scope="row">{m.team ?? tr('Total')}</th><td title={m.hint}><b>{m.line == null ? '—' : num(m.line)}</b><small>{m.tag}</small></td>
                  {#if c.forecast}<td>{num(m.dist.mean, 1, 1)}</td><td>{m.line == null ? '—' : pct(scoreLine(m.dist, m.line)[side], 0)}</td>{/if}
                  <td>{n ? `${hits}/${n}` : '—'}</td></tr>
              {/each}
            </tbody>
          </table>
          <button type="button" class="open" aria-label={tr('Ver análisis de {game}', { game: `${c.g.visitor} @ ${c.g.home}` })} on:click={() => open(c.g.id)}>{tr('Ver análisis')}</button>
        </article>
      {:else}
        <p class="state">{tr('No hay partidos para este filtro.')}</p>
      {/each}
    </div>
  {/if}
  {#if teams}
    <p class="notice">
      {#if through}{tr('Resultados hasta el {through}', { through: longDate(through) })}{#if source}{' '}({source}){/if}.{' '}{/if}{#if period === 'game'}<b>{tr('«Casa»')}</b>{tr(': total real del partido, mediana entre casas')}{#if totals}{' '}({totals.source}, {timeFormat.format(new Date(totals.fetchedAt))}){/if}.{' '}{#if anyImplied}<b>{tr('«Implícita»')}</b>{tr(': puntos de cada equipo que salen del total y el hándicap de las casas; no es una línea publicada.')}{' '}{/if}{:else}{tr('No consultamos líneas de casas para este periodo.')}{#if period === 'h2' || period === 'q4'}{' '}{tr('Sin contar la prórroga.')}{/if}{' '}{/if}<b>{tr('«Ref.»')}</b>{tr(': mediana de sus últimos 10 partidos ajustada a ,5,')} <b>{tr('no es una línea de casa')}</b>{tr('; frente a ella, un L10 cercano al 50 % es lo normal.')} {tr('Modelo en prueba: no conoce lesiones ni alineaciones.')}
    </p>
  {/if}
</section>
{#if slip}<BetSheet {...slip} onClose={() => (slip = null)} />{/if}

<style>
  .teams { scroll-margin-top: 90px; font-variant-numeric: tabular-nums; }
  .bar { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; }
  .notice { margin: 24px 0 0; max-width: 980px; color: var(--nio-muted); font-size: 13px; line-height: 1.6; }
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
  table { width: calc(100% - 40px); margin: 10px 20px 0; border-collapse: collapse; font-size: 15px; }
  th, td { height: 52px; padding: 0 0 0 8px; text-align: right; font-weight: 500; border-bottom: 1px solid var(--nio-border); }
  thead th { height: 34px; font-size: 13px; color: var(--nio-muted); } tr > :first-child { padding-left: 0; text-align: left; } tbody th { font-weight: 600; }
  td b { font-family: var(--font-display); font-weight: 800; font-size: 24px; line-height: 1; } td small { display: block; font-size: 12px; color: var(--nio-muted); }
  .open { min-height: 48px; margin: 16px 20px 20px; border-radius: 12px; border: 1px solid var(--nio-gold-border); background: var(--nio-gold-soft); color: var(--nio-ink); font: 600 15px/1 var(--font-sans); cursor: pointer; }
  .open:hover { border-color: var(--nio-gold); }
  button:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  .state { color: var(--nio-muted); }
  .segment { max-width: 100%; overflow-x: auto; scrollbar-width: none; display: inline-flex; padding: 3px; border-radius: 13px; border: 1px solid var(--nio-border); background: var(--nio-surface); }
  .segment button { flex: none; min-height: var(--tap, 44px); padding: 0 14px; border-radius: 10px; border: 0; background: none; color: var(--nio-muted); font: 600 14px/1 var(--font-sans); cursor: pointer; transition: background-color .18s, color .18s; }
  .segment button.on { background: var(--nio-selection); color: var(--nio-ink); box-shadow: inset 0 0 0 1px var(--nio-gold-border); }
  @media (prefers-reduced-motion: reduce) { .segment button { transition: none; } }
</style>
