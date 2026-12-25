<script>
  // Out-of-sample test of the games model, never mixed with published results.
  import { tr, pct, num, day } from '$lib/i18n';
  import { PERIODS } from '$lib/nba/team-props.js';
  import { modelLabel } from '$lib/product/labels.js';

  export let model;
  $: bt = model.backtest;
  $: win = bt.test.winner;
  // The screens offer more periods (second half) than the model was tested on.
  $: evaluated = PERIODS.filter(([period]) => bt.test.markets[period]);
  $: markets = [['margin', tr('Margen')], ['total', tr('Total')], ['home', tr('Puntos del local')], ['visitor', tr('Puntos del visitante')]];
  const date = d => day(d, { dateStyle: 'medium' });
  const verdict = g => (g.low > 0 ? tr('Mejora') : g.high < 0 ? tr('Peor') : tr('Sin diferencia clara'));
</script>

<section class="block" aria-labelledby="games-title">
  <h2 id="games-title">{modelLabel(`${model.id}@${model.version}`)}</h2>
  <p class="warn" role="note"><b>{tr('Esto es una prueba histórica, no resultados publicados.')}</b> {tr(bt.protocol)}</p>
  <p>{tr('En {n} partidos ({from} – {to}) acertó al ganador en el {rate}; elegir siempre al equipo con mejor balance habría acertado el {record}. Su Brier fue {brier} frente a {base} de suponer siempre la ventaja media del local (menor es mejor).', { n: num(bt.test.n, 0), from: date(bt.test.from), to: date(bt.test.to), rate: pct(win.accuracy), record: pct(win.betterRecordAccuracy), brier: num(win.brier, 3, 3), base: num(win.homeRateBrier, 3, 3) })}</p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="scroller" tabindex="0" role="region" aria-label={tr('Error del modelo de partidos por mercado')}>
    <table>
      <thead><tr><th scope="col">{tr('Mercado')}</th><th scope="col">{tr('Error medio')}</th><th scope="col">{tr('Promedio de la liga')}</th><th scope="col">{tr('Cobertura 80 %')}</th><th scope="col">{tr('Frente al promedio')}</th></tr></thead>
      <tbody>
        {#each evaluated as [period, label]}
          <tr class="group"><th scope="rowgroup" colspan="5">{tr(label)}</th></tr>
          {#each markets as [id, name]}{@const v = bt.test.markets[period][id]}<tr><th scope="row">{name}</th><td>{num(v.mae, 2, 2)}</td><td>{num(v.leagueAverageMae, 2, 2)}</td><td>{pct(v.coverage80)}</td><td>{verdict(v.gainOverLeagueAverage)}</td></tr>{/each}
        {/each}
      </tbody>
    </table>
  </div>
  <p class="small">{tr('Error medio en puntos. «Mejora» solo cuando el intervalo de confianza del 95 % queda por completo a favor del modelo.')}</p>
  <h3>{tr('Limitaciones')}</h3>
  <ul>{#each bt.limitations as l}<li>{tr(l)}</li>{/each}</ul>
  <h3>{tr('Registro de cambios')}</h3>
  <ul>{#each model.changelog as c}<li>{tr(c)}</li>{/each}</ul>
</section>

<style>
  .block { border-top: 1px solid var(--nio-border); padding-top: 18px; margin-top: 18px; }
  h2 { font-family: var(--font-display); text-transform: uppercase; font-size: 22px; margin: 0 0 10px; }
  h3 { font-size: 15px; margin: 14px 0 6px; }
  p { color: var(--nio-muted); line-height: 1.6; max-width: 860px; }
  .small { font-size: 12px; }
  .warn { max-width: none; padding: 12px 14px; border-radius: 12px; background: var(--nio-gold-soft); border: 1px solid var(--nio-gold-border); color: var(--nio-ink); font-size: 13px; line-height: 1.55; margin: 0 0 16px; }
  .scroller { overflow-x: auto; border: 1px solid var(--nio-border); border-radius: 12px; background: var(--nio-surface); }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 9px 10px; text-align: right; border-bottom: 1px solid var(--nio-border); white-space: nowrap; }
  tr > :first-child { text-align: left; }
  thead th { background: var(--nio-raised); color: var(--nio-muted); }
  .group th { background: var(--nio-raised); font-weight: 600; }
  ul { margin: 0; padding-left: 20px; color: var(--nio-muted); line-height: 1.7; font-size: 14px; }
  .scroller:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
</style>
