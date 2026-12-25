<script>
  import { tr, trn, pct, num as fmtNum, day, percentSign, link } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { MIN_SAMPLE } from '$lib/stats/calibration.js';
  import { STATS } from '$lib/nba/props.js';
  import GamesBacktest from '$lib/components/GamesBacktest.svelte';
  import { groupLabel, modelLabel, sportLabel } from '$lib/product/labels.js';

  // Public track record from the sealed ledger, plus each model's out-of-sample
  // backtest — always labelled as such and never mixed with published results.
  let state = 'loading', data = null;
  onMount(async () => {
    try { const res = await fetch('/api/public/transparency'); data = await res.json(); state = res.ok ? 'ready' : 'unavailable'; }
    catch { state = 'unavailable'; }
  });
    const num = (v, d = 3) => fmtNum(v, d, d);
  // Every sport that seals its forecasts, also while none has been decided.
  $: sports = r ? ['nba', 'football', 'tennis'].map(id => ({ id, waiting: r.waiting?.[id] ?? 0, ...(r.bySport.find(g => g.key === id) ?? { total: 0, decided: 0, hitRate: null, hitRateCI: null, reference: null }) })) : [];
  $: weeks = (r?.byWeek ?? []).slice(0, 24);
  const ci = c => (c ? `${pct(c.low)} – ${pct(c.high)}` : '—');
  $: r = data?.record;
  $: m = data?.models?.[0];
  $: bt = m?.backtest;
  $: games = data?.models?.[1];
  $: tests = bt ? [{ title: tr('Periodo de prueba'), ...bt.test }] : [];
  const date = d => day(d, { dateStyle: 'medium' });
  // Reliability chart geometry (0..1 on both axes).
  const W = 340, P = 44;
  const x = v => P + v * (W - 2 * P), y = v => W - P - v * (W - 2 * P);
</script>

<svelte:head><title>{tr('Transparencia · NioSports Pro')}</title></svelte:head>

<div class="page">
  <header class="head">
    <p class="eyebrow">{tr('Transparencia · Rendimiento real')}</p>
    <h1>{tr('Lo que de verdad acertamos')}</h1>
    <p class="lead">{tr('Calculado solo con los pronósticos del')} <a href={link('/verificar')}>{tr('registro sellado')}</a>{tr(': no se pueden quitar los fallos porque el cálculo recorre la cadena completa. Con menos de {MIN_SAMPLE} pronósticos decididos, ninguna cifra es concluyente.', { MIN_SAMPLE })}</p>
  </header>

  {#if state === 'loading'}
    <p class="state" role="status">{tr('Calculando…')}</p>
  {:else if state === 'unavailable'}
    <p class="state">{tr('No pudimos calcular el historial ahora mismo. No mostramos cifras sin fuente.')}</p>
  {:else}
    {#if !r.overall.conclusive}
      <p class="warn" role="note"><b>{tr('Muestra insuficiente.')}</b> {tr('Hay {decided} pronósticos decididos de los {MIN_SAMPLE} mínimos. Las cifras se muestran para que puedas auditarlas, no como prueba de acierto.', { decided: r.overall.decided, MIN_SAMPLE })}</p>
    {/if}
    <section class="block first" aria-labelledby="sport-title">
      <h2 id="sport-title">{tr('Por deporte')}</h2>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="scroller" tabindex="0" role="region" aria-label={tr('Rendimiento por deporte')}>
        <table>
          <thead><tr><th scope="col">{tr('Deporte')}</th><th scope="col">{tr('Acierto')}</th><th scope="col">{tr('IC 95 %')}</th><th scope="col">{tr('Decididos')}</th><th scope="col">{tr('Sellados sin resultado')}</th><th scope="col">{tr('Regla simple')}</th></tr></thead>
          <tbody>{#each sports as s}<tr><th scope="row">{sportLabel(s.id)}</th><td class="rate">{s.decided ? pct(s.hitRate, 0) : '—'}</td><td>{ci(s.hitRateCI)}</td><td>{fmtNum(s.decided, 0)}</td><td>{fmtNum(s.waiting + (s.pending ?? 0), 0)}</td><td>{s.reference ? tr('{rate} eligiendo siempre al local', { rate: pct(s.reference.hitRate, 0) }) : '—'}</td></tr>{/each}</tbody>
        </table>
      </div>
      <p class="muted small">{tr('No compares los porcentajes de un deporte con los de otro: en fútbol hay tres resultados posibles y en los demás, dos. En fútbol y tenis sellamos todos los partidos que el modelo puede estimar, sin elegirlos.')}</p>
    </section>

    {#if weeks.length}
      <section class="block" aria-labelledby="week-title">
        <h2 id="week-title">{tr('Semana a semana')}</h2>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="scroller" tabindex="0" role="region" aria-label={tr('Rendimiento por semana')}>
          <table>
            <thead><tr><th scope="col">{tr('Semana del')}</th><th scope="col">{tr('Deporte')}</th><th scope="col">{tr('Acertados')}</th><th scope="col">{tr('Decididos')}</th><th scope="col">{tr('Acierto')}</th><th scope="col">{tr('IC 95 %')}</th></tr></thead>
            <tbody>{#each weeks as g}<tr><th scope="row">{date(g.week)}</th><td>{sportLabel(g.sport)}</td><td>{g.hit}</td><td>{g.decided}</td><td>{g.decided ? pct(g.hitRate, 0) : '—'}</td><td>{ci(g.hitRateCI)}</td></tr>{/each}</tbody>
          </table>
        </div>
      </section>
    {/if}

    <h2 class="all">{tr('Todo junto')}</h2>
    <section class="tiles" aria-label={tr('Resumen')}>
      <div class="tile"><small>{tr('Publicados')}</small><b>{r.overall.total}</b><em>{tr('{seals} ediciones · {hiddenSeals} aún ocultas', { seals: r.seals, hiddenSeals: r.hiddenSeals })}</em></div>
      <div class="tile"><small>{tr('Acertados')}</small><b class="hit">{r.overall.hit}</b><em>{tr('Fallados {miss}', { miss: r.overall.miss })}</em></div>
      <div class="tile"><small>{tr('Anulados / empate')}</small><b>{r.overall.void + r.overall.push}</b><em>{tr('Pendientes {pending}', { pending: r.overall.pending })}</em></div>
      <div class="tile"><small>{tr('Tasa de acierto')}</small><b>{pct(r.overall.hitRate)}</b><em>{tr('IC 95 %: {hitRateCI}', { hitRateCI: ci(r.overall.hitRateCI) })}</em></div>
    </section>

    <section class="block" aria-labelledby="cal-title">
      <h2 id="cal-title">{tr('Calibración')}</h2>
      <p class="muted">{tr('Solo cuentan los pronósticos que llevaban una probabilidad del modelo ({scored} decididos). Si el modelo dice 60 %, debería acertar cerca del 60 % de esas veces.', { scored: r.probabilistic.scored })}</p>
      <dl class="metrics">
        <div><dt>{tr('Brier (menor es mejor)')}</dt><dd>{num(r.probabilistic.brier)}</dd></div>
        <div><dt>{tr('Log loss')}</dt><dd>{num(r.probabilistic.logLoss)}</dd></div>
        <div><dt>{tr('Prob. media / frecuencia real')}</dt><dd>{pct(r.probabilistic.meanP)} / {pct(r.probabilistic.scoredHitRate)}</dd></div>
      </dl>
      {#if !r.probabilistic.scored}<p class="state">{tr('Aún no hay pronósticos probabilísticos liquidados. Aparecerán cuando terminen los partidos de las ediciones selladas con el {v}.', { v: modelLabel(`${m?.id}@${m?.version}`) })}</p>{/if}
    </section>

    {#if r.byMarket.length}
      <section class="block" aria-labelledby="model-title">
        <h2 id="model-title">{tr('Por mercado y modelo')}</h2>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="scroller" tabindex="0" role="region" aria-label={tr('Rendimiento por grupo')}>
          <table>
            <thead><tr><th scope="col">{tr('Grupo')}</th><th scope="col">{tr('Decididos')}</th><th scope="col">{tr('Acierto')}</th><th scope="col">{tr('IC 95 %')}</th></tr></thead>
            <tbody>{#each [...r.byMarket, ...r.byModel] as g (g.key)}<tr><th scope="row" title={g.key}>{groupLabel(g.key)}</th><td>{g.decided}</td><td>{pct(g.hitRate)}</td><td>{ci(g.hitRateCI)}</td></tr>{/each}</tbody>
          </table>
        </div>
        {#if r.retroactive.total}<p class="muted small">{tr('{total} pronósticos proceden de una edición sellada retroactivamente (2/11/2026) y se identifican como tales en el registro.', { total: r.retroactive.total })}</p>{/if}
      </section>
    {/if}

    {#if m && bt}
      <section class="block model" aria-labelledby="bt-title">
        <h2 id="bt-title">{modelLabel(`${m.id}@${m.version}`)}</h2>
        <p class="warn" role="note"><b>{tr('Esto es una prueba histórica, no resultados publicados.')}</b> {tr(bt.protocol)} {tr(bt.line)}</p>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="scroller results" tabindex="0" role="region" aria-label={tr('Resultados de la prueba histórica por estadística')}>
          <table>
            <thead><tr><th scope="col">{tr('Estadística')}</th><th scope="col">{tr('Casos')}</th><th scope="col">{tr('Brier modelo')}</th><th scope="col">{tr('Brier regla L10')}</th><th scope="col">{tr('Mejora sobre tasa base')}</th><th scope="col">{tr('Error medio')}</th><th scope="col">{tr('Cobertura 80 %')}</th></tr></thead>
            <tbody>
              {#each tests as t}
                <tr class="group"><th scope="rowgroup" colspan="7">{t.title}: {date(t.from)} – {date(t.to)}</th></tr>
                {#each Object.entries(t.stats) as [stat, v]}<tr><th scope="row">{tr(STATS[stat].label)}</th><td>{fmtNum(v.n, 0)}</td><td>{num(v.brier)}</td><td>{num(v.l10.brier)}</td><td>{pct(v.skillVsBaseRate)}</td><td>{num(v.mae, 2)}</td><td>{pct(v.coverage80)}</td></tr>{/each}
              {/each}
            </tbody>
          </table>
        </div>
        <p class="muted small">{tr('En puntos, el modelo anterior obtuvo un Brier de {brier} en el mismo periodo y el actual, {brier2}.', { brier: num(bt.test.stats.pts.previous.brier), brier2: num(bt.test.stats.pts.brier) })}</p>
        {#each bt.market as k}
          <p class="warn" role="note"><b>{tr('Frente a las casas, el modelo todavía pierde.')}</b> {tr('En {days} {v} con líneas guardadas ({n} jugadores), el Brier de las casas fue {brierBooks} y el del modelo, {brierModel} (menor es mejor). Es una muestra muy corta; la ampliaremos con cada jornada.', { days: k.days, v: k.days === 1 ? tr('día') : tr('días'), n: k.n, brierBooks: num(k.brierBooks), brierModel: num(k.brierModel) })}</p>
        {/each}
        <figure class="chart">
          <svg viewBox={`0 0 ${W} ${W}`} role="img" aria-labelledby="rel-cap">
            <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} class="diag" />
            <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(0)} class="axis" /><line x1={x(0)} y1={y(0)} x2={x(0)} y2={y(1)} class="axis" />
            {#each [0, 0.25, 0.5, 0.75, 1] as t}<line class="grid" x1={x(t)} y1={y(0)} x2={x(t)} y2={y(1)} /><line class="grid" x1={x(0)} y1={y(t)} x2={x(1)} y2={y(t)} /><text x={x(t)} y={y(0) + 16} text-anchor="middle">{t * 100}{percentSign()}</text><text x={x(0) - 8} y={y(t) + 4} text-anchor="end">{t * 100}{percentSign()}</text>{/each}
            <text class="title" x={(x(0) + x(1)) / 2} y={W - 4} text-anchor="middle">{tr('Probabilidad estimada')}</text>
            <text class="title" transform={`translate(12 ${(y(0) + y(1)) / 2}) rotate(-90)`} text-anchor="middle">{tr('Frecuencia real')}</text>
            <polyline class="curve" points={bt.test.stats.pts.reliability.map(b => `${x(b.meanP)},${y(b.observed)}`).join(' ')} />
            {#each bt.test.stats.pts.reliability as b}<circle class:thin={b.n < 30} cx={x(b.meanP)} cy={y(b.observed)} r={Math.max(3, Math.min(8, Math.sqrt(b.n) / 2.6))}><title>{tr('{bin}: prob. media {meanP}, real {observed} (n={n})', { bin: b.bin, meanP: pct(b.meanP), observed: pct(b.observed), n: b.n })}</title></circle>{/each}
          </svg>
          <figcaption id="rel-cap">{tr('Curva de calibración de puntos (prueba histórica): eje horizontal, probabilidad estimada; vertical, frecuencia observada. La diagonal es la calibración perfecta; el tamaño del punto refleja el número de casos; los puntos atenuados tienen menos de 30 casos y son poco fiables.')}</figcaption>
        </figure>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="scroller" tabindex="0" role="region" aria-label={tr('Tabla de calibración')}>
          <table>
            <thead><tr><th scope="col">{tr('Tramo')}</th><th scope="col">{tr('Casos')}</th><th scope="col">{tr('Prob. media')}</th><th scope="col">{tr('Frecuencia real')}</th></tr></thead>
            <tbody>{#each bt.test.stats.pts.reliability as b}<tr><th scope="row">{b.bin}</th><td>{b.n}</td><td>{pct(b.meanP)}</td><td>{pct(b.observed)}</td></tr>{/each}</tbody>
          </table>
        </div>
        <h3>{tr('Limitaciones')}</h3>
        <ul>{#each bt.limitations as l}<li>{tr(l)}</li>{/each}</ul>
        <h3>{tr('Registro de cambios')}</h3>
        <ul>{#each m.changelog as c}<li>{tr(c)}</li>{/each}</ul>
      </section>
    {/if}
    {#if games?.backtest}<GamesBacktest model={games} />{/if}
  {/if}
</div>

<style>
  .page { max-width: 1320px; margin: 0 auto; padding: 26px 24px 100px; color: var(--nio-ink); font-variant-numeric: tabular-nums; }
  .eyebrow { font-size: 14px; color: var(--nio-muted); margin: 0 0 6px; }
  h1 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(34px, 4vw, 52px); line-height: .95; margin: 0 0 12px; }
  h2 { font-family: var(--font-display); text-transform: uppercase; font-size: 22px; margin: 0 0 10px; }
  h3 { font-size: 15px; margin: 14px 0 6px; }
  .lead { color: var(--nio-muted); line-height: 1.6; max-width: 760px; margin: 0 0 20px; }
  .lead a { color: var(--nio-accent); }
  .state, .muted { color: var(--nio-muted); line-height: 1.55; }
  .small { font-size: 12px; }
  .warn { padding: 12px 14px; border-radius: 12px; background: var(--nio-gold-soft); border: 1px solid var(--nio-gold-border); font-size: 13px; line-height: 1.55; margin: 0 0 16px; }
  .first { border-top: 0; padding-top: 0; margin-top: 0; }
  .rate { font-family: var(--font-display); font-weight: 800; font-size: 24px; line-height: 1; }
  .all { margin-top: 34px; }
  .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 20px; }
  .tile { border: 1px solid var(--nio-border); border-radius: 14px; background: var(--nio-surface); padding: 14px; display: grid; gap: 2px; }
  .tile small { font-size: 13px; text-transform: uppercase; letter-spacing: .08em; color: var(--nio-muted); font-weight: 600; }
  .tile b { font-family: var(--font-display); font-size: 34px; line-height: 1.05; }
  .tile b.hit { color: var(--nio-hit); }
  .tile em { font-style: normal; font-size: 12px; color: var(--nio-muted); }
  .block { border-top: 1px solid var(--nio-border); padding-top: 18px; margin-top: 18px; }
  .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin: 0 0 14px; }
  .metrics div { border: 1px solid var(--nio-border); border-radius: 12px; padding: 10px 12px; background: var(--nio-surface); }
  dt { font-size: 13px; color: var(--nio-muted); font-weight: 600; }
  dd { margin: 4px 0 0; font-family: var(--font-display); font-size: 22px; }
  .scroller { overflow-x: auto; border: 1px solid var(--nio-border); border-radius: 12px; background: var(--nio-surface); }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 9px 10px; text-align: right; border-bottom: 1px solid var(--nio-border); white-space: nowrap; }
  th[scope='row'], thead th:first-child { text-align: left; }
  thead th { background: var(--nio-raised); color: var(--nio-muted); font-size: 13px; }
  .results { margin-bottom: 10px; }
  .group th[scope='rowgroup'] { background: var(--nio-raised); font-weight: 600; text-align: left; }
  .chart { margin: 0 0 14px; display: grid; gap: 8px; max-width: 440px; }
  .chart svg { width: 100%; height: auto; }
  .chart text { font-size: 13px; fill: var(--nio-muted); }
  .chart text.title { font-size: 12px; font-weight: 600; fill: var(--nio-ink); }
  .grid { stroke: var(--nio-border); stroke-width: 1; }
  circle.thin { opacity: .35; }
  .diag { stroke: var(--nio-muted); stroke-dasharray: 4 4; }
  .axis { stroke: var(--nio-border); }
  .curve { fill: none; stroke: var(--nio-accent); stroke-width: 2; }
  circle { fill: var(--nio-accent); }
  figcaption { font-size: 12px; color: var(--nio-muted); line-height: 1.5; }
  ul { margin: 0; padding-left: 20px; color: var(--nio-muted); line-height: 1.7; font-size: 14px; }
  a:focus-visible, .scroller:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  @media (max-width: 720px) { .page { padding: 24px 16px 100px; } .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
