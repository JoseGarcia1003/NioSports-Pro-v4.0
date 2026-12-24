<script>
  import { onMount } from 'svelte';
  import { startLabel } from '$lib/product/teams.js';
  import { duelStyle } from '$lib/product/duel.js';
  import LineStrip from './LineStrip.svelte';
  import { toTeamGame, rateVs, mean, teamReferenceLine, marketTotalFor, PERIODS, forPeriod } from '$lib/nba/team-props.js';

  /** Board games ({id, home, visitor, homeName, visitorName, datetime}). */
  export let games = [];
  /** { [team]: [[date, opp, home, pf, pa, season], ...] } newest first. */
  export let teams = null;
  export let gameFilter = 'all';
  export let side = 'over';
  export let through = null;
  export let source = null;

  // Full game, first half or first quarter; only the full game has a market line.
  let period = 'game';
  $: hasPeriods = Object.values(teams || {}).some(list => list.some(t => t[6] != null));
  $: if (!hasPeriods) period = 'game';
  const PERIOD_TEXT = { game: 'del partido', h1: 'de la 1.ª mitad', q1: 'del 1.er cuarto' };
  const longDate = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('es', { day: 'numeric', month: 'long' });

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

  const fmt = n => (n == null ? '—' : n.toLocaleString('es', { maximumFractionDigits: 1 }));
  const pct = r => (r.rate == null ? '—' : `${Math.round((side === 'under' ? 1 - r.rate : r.rate) * 100)}%`);
  const hits = r => (side === 'under' ? r.under : r.over);
  const tone = r => { if (r.rate == null) return ''; const v = side === 'under' ? 1 - r.rate : r.rate; return v >= 0.6 ? 'hit' : v <= 0.4 ? 'miss' : ''; };
  const timeFormat = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' });
  const WINDOWS = [['L5', 5], ['L10', 10], ['L20', 20]];

  function teamSample(code, p) { return Array.isArray(teams?.[code]) ? forPeriod(teams[code].map(toTeamGame), p) : []; }

  $: cards = games
    .filter(g => gameFilter === 'all' || String(g.id) === gameFilter)
    .map(g => {
      const away = teamSample(g.visitor, period), home = teamSample(g.home, period);
      const market = period === 'game' ? marketTotalFor(g, totals) : null;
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
      return { g, market, totalKey, totalLine, totalCustom: totalKey in overrides, rows };
    });
</script>

<section class="teams" aria-label="Props de equipo">
  <div class="bar">
  {#if hasPeriods}
    <div class="segment" role="group" aria-label="Periodo">
      {#each PERIODS as [id, label]}<button type="button" class:on={period === id} aria-pressed={period === id} on:click={() => (period = id)}>{label}</button>{/each}
    </div>
  {/if}
  <div class="segment" role="group" aria-label="Lado de la línea">
    <button type="button" class:on={side === 'over'} aria-pressed={side === 'over'} on:click={() => (side = 'over')}>Más de</button>
    <button type="button" class:on={side === 'under'} aria-pressed={side === 'under'} on:click={() => (side = 'under')}>Menos de</button>
  </div>
  </div>
  <p class="notice">
    Puntos de cada equipo y total {PERIOD_TEXT[period]}{#if through}, con resultados hasta el {longDate(through)}{/if}{#if source}{' '}({source}){/if}. {#if period === 'game'}<b>«Casa»</b>: total real del partido, mediana entre casas{#if totals}{' '}({totals.source}, {timeFormat.format(new Date(totals.fetchedAt))}){/if}.{:else}No consultamos líneas de casas para este periodo.{/if} <b>«Ref.»</b>: mediana de sus últimos 10 partidos ajustada a ,5, <b>no es una línea de casa</b>.
  </p>
  {#if !teams}
    <p class="state">No pudimos cargar los partidos por equipo. No mostramos cifras sin fuente.</p>
  {:else}
    <div class="cards">
      {#each cards as c (c.g.id)}
        <article class="card">
          <header style={duelStyle({ visitor_team: { abbreviation: c.g.visitor }, home_team: { abbreviation: c.g.home } })}>
            <h2><span>{c.g.visitor}</span><span class="sr-only"> en </span><span>{c.g.home}</span></h2>
            <small>{startLabel(c.g, timeFormat)}</small>
          </header>

          <div class="block">
            <div class="block-head">
              <h3>Total {PERIOD_TEXT[period]}</h3>
              {#if c.totalLine != null}
                <span class="line">
                  <button type="button" aria-label="Bajar línea del total" on:click={() => nudge(c.totalKey, c.totalLine, -0.5)}>−</button>
                  <b title={c.totalCustom ? 'Línea ajustada por ti' : c.market ? `Mediana de ${c.market.books} casas` : 'Línea de referencia'}>{fmt(c.totalLine)}</b>
                  <button type="button" aria-label="Subir línea del total" on:click={() => nudge(c.totalKey, c.totalLine, 0.5)}>+</button>
                  <em>{c.totalCustom ? 'Tuya' : c.market ? 'Casa' : 'Ref.'}</em>
                  {#if c.totalCustom}<button type="button" class="reset" on:click={() => reset(c.totalKey)}>Restablecer</button>{/if}
                </span>
              {/if}
            </div>
            {#each c.rows as r}
              <div class="rates">
                <span class="who">{r.code}</span>
                {#if c.totalLine != null}<LineStrip values={r.tot} line={c.totalLine} {side} label={`Totales de los últimos ${r.tot.length} partidos de ${r.code}`} />{/if}
                {#each r.totals as [label, h]}<span class={`rate ${tone(h)}`}><small>{label}</small><b>{pct(h)}</b><em>{hits(h)}/{h.over + h.under}</em></span>{/each}
              </div>
            {/each}
            <p class="hint">Partidos de cada equipo cuyo total {period === 'game' ? '' : PERIOD_TEXT[period] + ' '}quedó {side === 'over' ? 'por encima' : 'por debajo'} de la línea.</p>
          </div>

          {#each c.rows as r}
            <div class="block">
              <div class="block-head">
                <h3>Puntos de {r.code}{period === 'game' ? '' : period === 'h1' ? ' · 1.ª mitad' : ' · 1.er cuarto'}</h3>
                {#if r.line != null}
                  <span class="line">
                    <button type="button" aria-label={`Bajar línea de ${r.code}`} on:click={() => nudge(r.key, r.line, -0.5)}>−</button>
                    <b>{fmt(r.line)}</b>
                    <button type="button" aria-label={`Subir línea de ${r.code}`} on:click={() => nudge(r.key, r.line, 0.5)}>+</button>
                    <em>{r.custom ? 'Tuya' : 'Ref.'}</em>
                    {#if r.custom}<button type="button" class="reset" on:click={() => reset(r.key)}>Restablecer</button>{/if}
                  </span>
                {/if}
              </div>
              {#if r.n}
                <div class="rates solo">
                  <LineStrip values={r.pts} line={r.line} {side} label={`Puntos de ${r.code} en sus últimos ${r.pts.length} partidos`} />
                  {#each r.windows as [label, h]}<span class={`rate ${tone(h)}`}><small>{label}</small><b>{pct(h)}</b><em>{hits(h)}/{h.over + h.under}</em></span>{/each}
                </div>
                <p class="hint">Promedia {fmt(r.avg)} en L10{#if r.oppAllows != null}; su rival de hoy permite {fmt(r.oppAllows)} en sus últimos 10{/if}.</p>
              {:else}
                <p class="hint">Sin partidos guardados de este equipo.</p>
              {/if}
            </div>
          {/each}
        </article>
      {:else}
        <p class="state">No hay partidos para este filtro.</p>
      {/each}
    </div>
  {/if}
</section>

<style>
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
  .segment { display: inline-flex; padding: 3px; border-radius: 13px; border: 1px solid var(--nio-border); background: var(--nio-surface); }
  .segment button { min-height: var(--tap, 44px); padding: 0 14px; border-radius: 10px; border: 0; background: none; color: var(--nio-muted); font: 600 14px/1 var(--font-sans); cursor: pointer; transition: background-color .18s, color .18s; }
  .segment button.on { background: var(--nio-selection); color: var(--nio-ink); box-shadow: inset 0 0 0 1px var(--nio-gold-border); }
  @media (prefers-reduced-motion: reduce) { .line button, .segment button { transition: none; } .line button:active { transform: none; } }
</style>
