<script>
  // What the games model expects of one game and period, beside the lines the
  // reader has chosen and, when there are any, what the sportsbooks say.
  import { tr, num, pct, link } from '$lib/i18n';
  import { scoreLine } from '$lib/models/nba-games-model.js';
  import TeamMark from './TeamMark.svelte';

  export let game;
  /** { total, margin, home, visitor: { mean, sd }, win: { home, draw, visitor } } */
  export let forecast;
  /** Markets of this period that beat the league average on unseen games. */
  export let proven = {};
  /** { spread, homeChance } of the sportsbooks, full game only. */
  export let market = null;
  export let period = 'game';
  export let side = 'over';
  export let lines = { total: null, home: null, visitor: null };

  const share = v => pct(v, 0), points = v => num(v, 1, 1), signed = v => (v > 0 ? `+${points(v)}` : points(v));
  $: chance = (dist, line) => (line == null ? null : scoreLine(dist, line)[side === 'under' ? 'under' : 'over']);
  $: favourite = forecast.margin.mean >= 0 ? game.home : game.visitor;
  $: rows = [['total', tr('Total')], ['visitor', tr('Puntos de {code}', { code: game.visitor })], ['home', tr('Puntos de {code}', { code: game.home })]]
    .map(([id, label]) => ({ id, label, mean: forecast[id].mean, line: lines[id], p: chance(forecast[id], lines[id]), proven: proven?.[id] }));
</script>

<section class="forecast" aria-label={tr('Estimación del modelo')}>
  <div class="top"><h3>{tr('Estimación del modelo')}</h3><span class="trial">{tr('En prueba')}</span></div>
  <div class="win">
    <span><b>{share(forecast.win.visitor)}</b><TeamMark team={game.visitor} size={24} decorative />{game.visitor}</span>
    {#if forecast.win.draw}<span class="draw"><b>{share(forecast.win.draw)}</b>{tr('Empate')}</span>{/if}
    <span class="home"><b>{share(forecast.win.home)}</b><TeamMark team={game.home} size={24} decorative />{game.home}</span>
  </div>
  <div class="bar" aria-hidden="true"><i style={`flex:${forecast.win.visitor}`}></i>{#if forecast.win.draw}<i class="even" style={`flex:${forecast.win.draw}`}></i>{/if}<i class="own" style={`flex:${forecast.win.home}`}></i></div>
  <p class="margin">{period === 'game' ? tr('Probabilidad de ganar.') : tr('Probabilidad de ganar el periodo.')} {tr('Margen esperado: {team} por {points}.', { team: favourite, points: points(Math.abs(forecast.margin.mean)) })}</p>
  <table>
    <thead><tr><th scope="col"><span class="sr-only">{tr('Mercado')}</span></th><th scope="col">{tr('Espera')}</th><th scope="col">{side === 'under' ? tr('Menos de') : tr('Más de')}</th></tr></thead>
    <tbody>{#each rows as r (r.id)}<tr><th scope="row">{r.label}{#if !r.proven}<sup aria-hidden="true">*</sup><span class="sr-only"> ({tr('sin mejora demostrada')})</span>{/if}</th><td>{points(r.mean)}</td><td>{#if r.p != null}<b>{share(r.p)}</b> <small>{num(r.line)}</small>{:else}—{/if}</td></tr>{/each}</tbody>
  </table>
  {#if market?.homeChance != null}
    <p class="books"><b>{tr('Las casas:')}</b> {tr('{team} gana con {p}', { team: game.home, p: share(market.homeChance) })}{#if market.spread != null}{tr(' y hándicap de {spread}', { spread: signed(market.spread) })}{/if}. {tr('Mediana entre casas, sin su margen.')}</p>
  {/if}
  <p class="note">{#if rows.some(r => !r.proven)}{tr('* En partidos no vistos de esta temporada no ha demostrado mejorar al promedio de la liga: tómalo como referencia.')}{' '}{/if}{tr('No conoce lesiones ni alineaciones. No es una recomendación de apuesta.')} <a href={link('/transparencia')}>{tr('Ver resultados')}</a></p>
</section>

<style>
  .forecast { padding: 16px 20px; border-bottom: 1px solid var(--nio-border); display: grid; gap: 10px; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  h3 { margin: 0; font-size: 15px; font-weight: 600; }
  .trial { padding: 4px 10px; border-radius: 999px; background: var(--nio-gold-soft); border: 1px solid var(--nio-gold-border); font-size: 13px; font-weight: 600; white-space: nowrap; }
  .win { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; color: var(--nio-muted); }
  .win > span { display: flex; align-items: center; gap: 8px; }
  .win .home { flex-direction: row-reverse; }
  .win b { font-family: var(--font-display); font-weight: 800; font-size: 34px; line-height: 1; color: var(--nio-ink); }
  .win .draw b { font-size: 22px; }
  .bar { display: flex; gap: 3px; height: 8px; }
  .bar i { border-radius: 4px; background: var(--nio-muted); }
  .bar .even { background: var(--nio-border); }
  .bar .own { background: var(--nio-gold); }
  p { margin: 0; font-size: 13px; line-height: 1.55; color: var(--nio-muted); }
  .margin, .books { font-size: 14px; }
  .books b { color: var(--nio-ink); font-weight: 600; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { padding: 7px 0; border-top: 1px solid var(--nio-border); text-align: right; font-weight: 500; }
  thead th { border: 0; font-size: 12px; color: var(--nio-muted); }
  tr > :first-child { text-align: left; }
  td b { font-family: var(--font-display); font-size: 19px; }
  td small { color: var(--nio-muted); font-size: 12px; }
  a { color: var(--nio-accent); }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
