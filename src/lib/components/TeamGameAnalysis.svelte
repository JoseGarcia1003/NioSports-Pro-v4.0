<script>
  // One game of Mercado de puntos across the whole page: its three markets and,
  // for the chosen one, the games behind it, the reading and the model's reasons.
  import { day as shortDay, link, longDay, num, pct, tr } from '$lib/i18n';
  import { ArrowRight } from 'lucide-svelte';
  import { explainMarket, scoreLine } from '$lib/models/nba-games-model.js';
  import { PERIODS, forPeriod, mean, rateVs, toTeamGame } from '$lib/nba/team-props.js';
  import { sided } from '$lib/nba/props.js';
  import { EVIDENCE, analyseTeamLine } from '$lib/nba/team-analysis.js';
  import { duelStyle } from '$lib/product/duel.js';
  import HitTiles from './HitTiles.svelte';
  import TeamLineChart from './TeamLineChart.svelte';
  import TeamMark from './TeamMark.svelte';

  /** Card of NbaTeamsBoard: { g, market, forecast, whole, rows, markets }. */
  export let card;
  export let period = 'game';
  export let side = 'over';
  /** Entry of /api/nba/context?game= for this game, or null while it is missing. */
  export let context = null;
  export let proven = {};
  /** { n, error } of the model in past games. */
  export let record = null;
  export let start = '';
  export let onNudge;
  export let onReset;
  /** Opens the bet slip, or null when the game no longer takes bets. */
  export let onBet = null;

  let chosen = 'total';
  const one = v => num(v, 1, 1);
  const signed = v => (v > 0 ? `+${one(v)}` : v < 0 ? `−${one(-v)}` : one(0));
  const chance = (m, s) => (m.line == null || !m.dist ? null : scoreLine(m.dist, m.line)[s]);

  $: g = card.g;
  $: f = card.forecast;
  $: detail = context?.detail ?? null;
  $: games = code => forPeriod((detail?.season?.[code] ?? []).map(toTeamGame), period);
  $: recent = Object.fromEntries(card.rows.map(r => [r.code, r.sample]));
  $: m = card.markets.find(x => x.id === chosen) ?? card.markets[0];
  $: isTotal = m.id === 'total';
  $: team = isTotal ? null : m.team;
  $: rival = team === g.home ? g.visitor : g.home;
  $: pick = isTotal ? x => x.total : x => x.pf;
  $: met = forPeriod((detail?.meetings ?? []).map(toTeamGame), period).map(x => (isTotal || team === g.home ? x : { ...x, pf: x.pa, pa: x.pf, home: !x.home }));
  $: tired = form => (form?.restDays == null ? null : form.restDays === 0);
  $: restOf = code => (code === g.home ? context?.home : context?.visitor);

  $: reading = m.line == null ? null : analyseTeamLine({
    market: isTotal ? 'total' : 'team', period, side, line: m.line, team, rival,
    own: recent[isTotal ? g.visitor : team], other: recent[isTotal ? g.home : rival],
    ...(isTotal ? {} : { home: team === g.home, season: games(team), tired: tired(restOf(team)), rivalTired: tired(restOf(rival)) }),
    meetings: met, model: m.dist ? { mean: m.dist.mean, chance: chance(m, side), proven: !!proven?.[m.id] } : null
  });

  // Two samples per market: both teams' totals, or what one scores and the other allows.
  $: samples = m.line == null ? [] : (isTotal
    ? [g.visitor, g.home].map(code => ({ code, title: tr('Total en los partidos de {team}', { team: code }), of: x => x.total }))
    : [{ code: team, title: tr('Puntos que anota {team}', { team }), of: x => x.pf }, { code: rival, title: tr('Puntos que permite {team}', { team: rival }), of: x => x.pa }]
  ).map(s => {
    const list = recent[s.code], season = games(s.code), atHome = s.code === g.home;
    const rate = (sample, n = null) => sided(rateVs(sample.map(s.of), m.line, n), side);
    const venue = season.filter(x => x.home === atHome);
    return { ...s, avg: mean(list.map(s.of), 10), games: list.map(x => ({ date: x.date, opponent: x.opponent, home: x.home, value: s.of(x) })),
      tiles: [['L5', rate(list, 5)], ['L10', rate(list, 10)], ['L20', rate(list, 20)], ...(season.length ? [[tr('Temp.'), rate(season)], [atHome ? tr('En casa') : tr('Fuera'), rate(venue)]] : [])].map(([label, h]) => ({ label, h })) };
  });

  // Every figure that could stand for the line, on one scale.
  $: against = m.line == null ? [] : [
    m.dist && { label: tr('Espera el modelo'), value: m.dist.mean, main: true },
    ...samples.flatMap(s => {
      const season = games(s.code), atHome = s.code === g.home, venue = season.filter(x => x.home === atHome);
      const name = isTotal ? s.code : s.code === team ? tr('{team} anota', { team: s.code }) : tr('{team} permite', { team: s.code });
      return [
        { label: tr('{name}, últimos 10', { name }), value: mean(s.games.map(x => x.value), 10) },
        season.length >= 5 && { label: tr('{name}, temporada', { name }), value: mean(season.map(s.of)) },
        venue.length >= 5 && { label: atHome ? tr('{name}, en casa', { name }) : tr('{name}, fuera', { name }), value: mean(venue.map(s.of)) }
      ];
    })
  ].filter(x => x && x.value != null).map(x => ({ ...x, gap: x.value - m.line }));
  $: reach = Math.max(1, ...against.map(x => Math.abs(x.gap)));
  $: favours = gap => (side === 'under' ? gap < 0 : gap > 0);

  $: why = card.whole?.parts && m.dist ? explainMarket(card.whole, period, m.id) : null;
  const EFFECT = {
    homeAttack: () => tr('Ataque de {team}', { team: g.home }), visitorAttack: () => tr('Ataque de {team}', { team: g.visitor }),
    homeDefence: () => tr('Defensa de {team}', { team: g.home }), visitorDefence: () => tr('Defensa de {team}', { team: g.visitor }),
    court: () => tr('Jugar en {team}', { team: g.home }), rest: () => tr('Descanso')
  };
  $: effects = (why?.effects ?? []).filter(e => Math.abs(e.value) >= 0.05).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  $: push = Math.max(1, ...effects.map(e => Math.abs(e.value)));
  $: band = m.dist ? [m.dist.mean - 1.2816 * m.dist.sd, m.dist.mean + 1.2816 * m.dist.sd] : null;

  $: ranks = detail && [g.visitor, g.home].every(c => detail.ranks?.[c]?.[period]?.for) ? [[g.visitor, g.home], [g.home, g.visitor]].map(([a, b]) => ({ a, b, attack: detail.ranks[a][period].for, defence: detail.ranks[b][period].against })) : null;
  $: byPeriod = card.whole ? PERIODS.flatMap(([id, label]) => (card.whole.periods[id] ? [{ id, label, p: card.whole.periods[id], usual: detail?.league?.[id] }] : [])) : [];
  $: periodName = period === 'game' ? '' : ` · ${tr(PERIODS.find(([id]) => id === period)[1])}`;
  $: sideText = side === 'over' ? tr('más de {line}', { line: num(m.line) }) : tr('menos de {line}', { line: num(m.line) });
</script>

<article class="game" style={duelStyle({ visitor_team: { abbreviation: g.visitor }, home_team: { abbreviation: g.home } })}>
  <header>
    <h2><span><TeamMark team={g.visitor} size={64} decorative /><span class="code">{g.visitor}</span></span><span class="sr-only"> {tr('en')} </span><span class="h"><TeamMark team={g.home} size={64} decorative /><span class="code">{g.home}</span></span></h2>
    <strong class="start">{start}</strong>
    {#if f}
      <section class="win" aria-label={tr('Estimación del modelo')}>
        <div class="odds"><b><span class="sr-only">{g.visitor}{' '}</span>{pct(f.win.visitor, 0)}</b><span class="trial">{tr('Modelo en prueba')}</span><b><span class="sr-only">{g.home}{' '}</span>{pct(f.win.home, 0)}</b></div>
        <div class="split" aria-hidden="true"><i class="v" style={`flex:${f.win.visitor}`}></i>{#if f.win.draw}<i style={`flex:${f.win.draw}`}></i>{/if}<i class="h" style={`flex:${f.win.home}`}></i></div>
        <p>{period === 'game' ? tr('Probabilidad de ganar.') : tr('Probabilidad de ganar el periodo.')}{#if f.win.draw}{' '}{tr('Empate: {p}.', { p: pct(f.win.draw, 0) })}{/if} {tr('Margen esperado: {team} por {points}.', { team: f.margin.mean >= 0 ? g.home : g.visitor, points: one(Math.abs(f.margin.mean)) })}{#if card.market?.homeChance != null}{' '}<b>{tr('Las casas:')}</b> {tr('{team} gana con {p}', { team: g.home, p: pct(card.market.homeChance, 0) })}{#if card.market.spread != null}{tr(' y hándicap de {spread}', { spread: signed(card.market.spread) })}{/if}.{/if}</p>
      </section>
    {/if}
  </header>

  <div class="markets" role="group" aria-label={tr('Mercado')}>
    {#each card.markets as x (x.id)}
      {@const p = chance(x, side)}
      <div class="market" class:on={x.id === m.id}>
        <button type="button" class="choose" aria-pressed={x.id === m.id} on:click={() => (chosen = x.id)}>{#if x.team}<TeamMark team={x.team} size={26} decorative />{/if}{x.label}{x.team ? periodName : ''}</button>
        {#if x.line != null}
          <div class="line">
            <button type="button" aria-label={x.down} on:click={() => onNudge(x.key, x.line, -0.5)}>−</button>
            <b title={x.hint}>{num(x.line)}</b>
            <button type="button" aria-label={x.up} on:click={() => onNudge(x.key, x.line, 0.5)}>+</button>
            <em>{x.tag}</em>
            {#if x.custom}<button type="button" class="reset" on:click={() => onReset(x.key)}>{tr('Restablecer')}</button>{/if}
          </div>
          <dl>
            {#if x.dist}
              <div><dt>{tr('Espera el modelo')}</dt><dd>{one(x.dist.mean)}</dd></div>
              <div><dt>{side === 'over' ? tr('Más de') : tr('Menos de')}</dt><dd>{pct(p, 0)}</dd></div>
            {/if}
            {#each x.l10 as r}<div><dt>{r.label}</dt><dd>{r.h.rate == null ? '—' : `${r.h.hits}/${r.h.over + r.h.under}`}</dd></div>{/each}
          </dl>
        {:else}<p class="soft">{tr('Sin partidos guardados de este equipo.')}</p>{/if}
      </div>
    {/each}
  </div>

  {#if m.line != null}
    <div class="deep">
      <section class="panel games" aria-labelledby="tg-games">
        <h3 id="tg-games" class="slash">{m.label}{m.team ? periodName : ''}: {sideText}</h3>
        <p class="soft">{tr('Cada barra es un partido y mide cuánto se alejó de la línea. El más reciente, a la derecha.')}</p>
        {#each samples as s (s.code + s.title)}
          <div class="sample">
            <h4><TeamMark team={s.code} size={26} decorative />{s.title}<small>{tr('{avg} de media en L10', { avg: one(s.avg) })}</small></h4>
            {#if s.games.length}<TeamLineChart games={s.games} line={m.line} {side} label={s.title} /><HitTiles tiles={s.tiles} compact />{:else}<p class="soft">{tr('Sin partidos guardados de este equipo.')}</p>{/if}
          </div>
        {/each}
      </section>

      <div class="side">
      <section class="panel" aria-labelledby="tg-read">
        <h3 id="tg-read" class="slash">{tr('Qué respalda este lado')}</h3>
        <p class="tally"><b class="pro">{reading.favour}</b> {tr('a favor')} <b class="con">{reading.against}</b> {tr('en contra')} <b>{reading.findings.length - reading.favour - reading.against}</b> {tr('sin peso')}</p>
        <ul>
          {#each reading.findings as r (r.id)}
            <li class:pro={r.weight > 0} class:con={r.weight < 0}>
              <span class="arrow" aria-hidden="true">{r.weight > 0 ? '▲' : r.weight < 0 ? '▼' : '•'}</span>
              <div><b>{r.title}</b><p>{r.text}</p></div>
              {#if r.past}<span class="past"><b>{pct(r.past.rate, 0)}</b><small>{tr('en {n} casos', { n: num(r.past.n) })}</small></span>{/if}
            </li>
          {/each}
        </ul>
        <p class="soft">{#if period === 'game'}{tr('El porcentaje de la derecha es lo que pasó en casos parecidos desde {year}: cuántas veces se cumplió «{side}» frente a una línea neutra, calculada con promedios. Un dato cuenta a favor o en contra si pasó del 52,4 %, lo que hace falta acertar a cuota 1,91 para no perder. Las casas ya descuentan parte de esto.', { year: EVIDENCE.from.slice(0, 4), side: side === 'over' ? tr('más de') : tr('menos de') })}{:else}{tr('Solo hemos medido cuánto pesa cada dato en partidos completos: en este periodo se muestran, pero no cuentan a favor ni en contra.')}{/if} {tr('El modelo no conoce lesiones ni alineaciones. No es una recomendación de apuesta.')}</p>
      </section>
      {#if why}
        <section class="panel" aria-labelledby="tg-why">
          <h3 id="tg-why" class="slash">{tr('Por qué el modelo espera {points}', { points: one(m.dist.mean) })}</h3>
          <table class="gaps">
            <thead class="sr-only"><tr><th scope="col">{tr('Motivo')}</th><td></td><th scope="col">{tr('Puntos')}</th></tr></thead>
            <tbody>
              <tr class="main"><th scope="row">{tr('Punto de partida de la liga')}</th><td></td><td class="gap">{one(why.base)}</td></tr>
              {#each effects as e (e.id)}<tr><th scope="row">{EFFECT[e.id]()}</th><td class="track" aria-hidden="true"><i class:right={e.value > 0} class="plain" style={`width:${(Math.abs(e.value) / push) * 50}%`}></i></td><td class="gap">{signed(e.value)}</td></tr>{/each}
            </tbody>
          </table>
          <p class="soft">{tr('Según sus cálculos, 8 de cada 10 partidos así acaban entre {low} y {high}.', { low: num(band[0], 0), high: num(band[1], 0) })}{#if record?.error?.[period]?.[m.id]}{' '}{tr('En {n} partidos de esta temporada falló por {error} puntos de media.', { n: num(record.n), error: one(record.error[period][m.id]) })}{/if}{#if !proven?.[m.id]}{' '}{tr('En este mercado aún no mejora al promedio de la liga.')}{/if} <a href={link('/transparencia')}>{tr('Ver resultados')}</a></p>
        </section>
      {/if}
      </div>
    </div>

  {/if}

  {#if m.line != null || ranks || byPeriod.length || detail?.meetings?.length}
    <div class="more">
      {#if m.line != null}
      <section class="panel" aria-labelledby="tg-gap">
        <h3 id="tg-gap" class="slash">{tr('Frente a la línea de {line}', { line: num(m.line) })}</h3>
        <table class="gaps">
          <thead class="sr-only"><tr><th scope="col">{tr('Dato')}</th><th scope="col">{tr('Puntos')}</th><td></td><th scope="col">{tr('Diferencia')}</th></tr></thead>
          <tbody>{#each against as x}<tr class:main={x.main}><th scope="row">{x.label}</th><td>{one(x.value)}</td><td class="track" aria-hidden="true"><i class:right={x.gap > 0} class:hit={favours(x.gap)} style={`width:${(Math.abs(x.gap) / reach) * 50}%`}></i></td><td class="gap">{signed(x.gap)}</td></tr>{/each}</tbody>
        </table>
      </section>
      {/if}
      {#if ranks}
        <section class="panel" aria-labelledby="tg-clash">
          <h3 id="tg-clash" class="slash">{tr('Ataque contra defensa')}{periodName}</h3>
          {#each ranks as r}
            <div class="clash">
              <p><TeamMark team={r.a} size={30} decorative /><span><small>{tr('{team} anota', { team: r.a })}</small><b>{one(r.attack.value)}</b><small>{tr('{rank}.º de {of} en puntos anotados', { rank: r.attack.rank, of: detail.of })}</small></span></p>
              <p><TeamMark team={r.b} size={30} decorative /><span><small>{tr('{team} permite', { team: r.b })}</small><b>{one(r.defence.value)}</b><small>{tr('{rank}.º de {of} en puntos permitidos', { rank: r.defence.rank, of: detail.of })}</small></span></p>
            </div>
          {/each}
          <p class="soft">{tr('Promedios de la temporada. La media de la liga es {avg}.', { avg: one(detail.league[period]) })}</p>
        </section>
      {/if}
      {#if byPeriod.length}
        <section class="panel" aria-labelledby="tg-periods">
          <h3 id="tg-periods" class="slash">{tr('El modelo, por periodos')}</h3>
          <table class="plain-table">
            <thead><tr><th scope="col">{tr('Periodo')}</th><th scope="col">{g.visitor}</th><th scope="col">{g.home}</th><th scope="col">{tr('Total')}</th>{#if detail}<th scope="col">{tr('Liga')}</th>{/if}</tr></thead>
            <tbody>{#each byPeriod as x (x.id)}<tr class:on={x.id === period}><th scope="row">{tr(x.label)}</th><td>{one(x.p.visitor.mean)}</td><td>{one(x.p.home.mean)}</td><td><b>{one(x.p.total.mean)}</b></td>{#if detail}<td>{x.usual == null ? '—' : one(x.usual * 2)}</td>{/if}</tr>{/each}</tbody>
          </table>
        </section>
      {/if}
      {#if detail?.meetings?.length}
        <section class="panel" aria-labelledby="tg-met">
          <h3 id="tg-met" class="slash">{tr('Entre ellos')}{periodName}</h3>
          <table class="plain-table">
            <thead><tr><th scope="col">{tr('Fecha')}</th><th scope="col">{g.home}</th><th scope="col">{g.visitor}</th><th scope="col">{tr('Total')}</th></tr></thead>
            <tbody>{#each forPeriod(detail.meetings.map(toTeamGame), period).slice(0, 6) as x}<tr><th scope="row">{shortDay(x.date, { day: 'numeric', month: 'short', year: 'numeric' })}</th><td>{x.pf}</td><td>{x.pa}</td><td><b>{x.total}</b></td></tr>{/each}</tbody>
          </table>
        </section>
      {/if}
    </div>
  {/if}

  <footer>
    {#if onBet}<button type="button" class="bet" on:click={onBet}>{tr('Guardar apuesta')}</button>{/if}
    <a class="go" href={`/sports/nba/partido/${g.id}`}>{tr('Jugadores y tendencias del partido')} <ArrowRight size={16} aria-hidden="true" /></a>
  </footer>
</article>

<style>
  .game { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; font-variant-numeric: tabular-nums; }
  header { position: relative; isolation: isolate; overflow: hidden; border-radius: 20px; padding: 24px 32px; background: color-mix(in srgb, var(--h) 60%, #0a0c10); color: #fff; }
  header::before, header::after { content: ''; position: absolute; inset: 0; z-index: -1; }
  header::before { background: color-mix(in srgb, var(--v) 60%, #0a0c10); clip-path: polygon(0 0, 53% 0, 47% 100%, 0 100%); }
  header::after { background: #f5c04a; clip-path: polygon(calc(53% - 1.5px) 0, calc(53% + 1.5px) 0, calc(47% + 1.5px) 100%, calc(47% - 1.5px) 100%); }
  h2 { display: flex; justify-content: space-between; margin: 0; font-family: var(--font-display); font-weight: 800; font-size: 72px; line-height: .9; }
  h2 > span { display: inline-flex; align-items: center; gap: 16px; } h2 .h { flex-direction: row-reverse; }
  .start { position: absolute; left: 50%; top: 32px; transform: translateX(-50%); padding: 10px 18px; border-radius: 999px; background: #0a0c10; font: 800 26px/1 var(--font-display); white-space: nowrap; }
  .win { margin-top: 20px; padding: 16px 20px; border-radius: 14px; background: rgba(10, 12, 16, .94); }
  .odds { display: flex; align-items: center; justify-content: space-between; font: 800 38px/1 var(--font-display); }
  .trial { padding: 5px 11px; border: 1px solid rgba(245, 192, 74, .5); border-radius: 999px; color: #ffd77a; font: 600 13px/1 var(--font-sans); }
  .split { display: flex; gap: 3px; height: 8px; margin: 12px 0; } .split i { border-radius: 4px; background: rgba(255, 255, 255, .3); } .split .v { background: var(--vb); } .split .h { background: var(--hb); }
  .win p { margin: 0; font-size: 14px; line-height: 1.5; color: rgba(255, 255, 255, .82); } .win p b { color: #fff; font-weight: 600; }

  .markets { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
  .market { position: relative; display: grid; align-content: start; gap: 12px; padding: 14px 20px 18px; border: 1px solid var(--nio-border); border-radius: 18px; background: var(--nio-surface); transition: border-color .18s; }
  .market:hover { border-color: var(--nio-gold-border); } .market.on { border-color: var(--nio-gold); box-shadow: inset 0 0 0 1px var(--nio-gold); }
  /* The whole card chooses the market; the line buttons stay above it. */
  .choose { display: flex; align-items: center; gap: 9px; min-height: 40px; padding: 0; border: 0; background: none; color: var(--nio-ink); font: 600 16px/1.2 var(--font-sans); text-align: left; cursor: pointer; }
  .choose::after { content: ''; position: absolute; inset: 0; border-radius: 18px; }
  .choose:focus-visible { outline: 0; } .choose:focus-visible::after { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  .line { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .line b { min-width: 92px; text-align: center; font: 800 44px/1 var(--font-display); }
  .line em { font-style: normal; font-size: 13px; font-weight: 600; color: var(--nio-accent); }
  .line button { position: relative; z-index: 1; width: var(--tap, 44px); height: var(--tap, 44px); border: 1px solid var(--nio-border); border-radius: 50%; background: var(--nio-surface); color: var(--nio-ink); font: 500 20px/1 var(--font-sans); cursor: pointer; }
  .line button:hover { border-color: var(--nio-gold); }
  .line .reset { width: auto; border: 0; font-size: 13px; color: var(--nio-muted); text-decoration: underline; text-underline-offset: 3px; }
  dl { display: flex; gap: 10px 18px; justify-content: space-between; flex-wrap: wrap; margin: 0; padding-top: 12px; border-top: 1px solid var(--nio-border); }
  dt { font-size: 13px; color: var(--nio-muted); } dd { margin: 2px 0 0; font: 700 23px/1.1 var(--font-display); }

  .deep { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 20px; }
  .side { display: grid; gap: 20px; grid-template-rows: 1fr; }
  /* The charts take whatever height the reading beside them needs. */
  .games { display: flex; flex-direction: column; } .sample { flex: 1; display: flex; flex-direction: column; } .sample :global(figure) { flex: 1; display: flex; flex-direction: column; } .sample :global(.plot) { flex: 1 0 148px; }
  .more { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
  .panel { min-width: 0; padding: 22px 24px; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); }
  h3 { margin: 0 0 12px; font-family: var(--font-display); font-weight: 800; font-size: 25px; line-height: 1.05; text-transform: uppercase; }
  h4 { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; margin: 0; font-size: 15px; font-weight: 600; } h4 small { margin-left: auto; font-size: 13px; font-weight: 500; color: var(--nio-muted); }
  .sample { margin-top: 24px; } .sample :global(.tiles) { margin-top: 14px; }
  .soft { margin: 0; font-size: 13px; line-height: 1.55; color: var(--nio-muted); } .soft a { color: var(--nio-accent); }

  .tally { margin: 0 0 6px; font-size: 14px; color: var(--nio-muted); } .tally b { margin-left: 10px; font: 800 26px/1 var(--font-display); color: var(--nio-ink); } .tally b:first-child { margin-left: 0; }
  .tally .pro { color: var(--nio-hit); } .tally .con { color: var(--nio-miss); }
  ul { list-style: none; margin: 0 0 14px; padding: 0; }
  li { display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; gap: 10px; align-items: start; padding: 13px 0; border-bottom: 1px solid var(--nio-border); font-size: 14px; }
  li > div > b { font-weight: 600; } li p { margin: 3px 0 0; line-height: 1.45; color: var(--nio-muted); }
  .arrow { font-size: 12px; line-height: 1.7; color: var(--nio-muted); } .pro .arrow { color: var(--nio-hit); } .con .arrow { color: var(--nio-miss); }
  .past { display: grid; justify-items: end; } .past b { font: 700 22px/1 var(--font-display); } .past small { margin-top: 3px; font-size: 12px; color: var(--nio-muted); white-space: nowrap; }

  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { height: 40px; padding: 0 0 0 10px; border-bottom: 1px solid var(--nio-border); text-align: right; font-weight: 500; }
  tr > :first-child { padding-left: 0; text-align: left; }
  tbody tr:last-child > * { border-bottom: 0; }
  .gaps th { color: var(--nio-muted); } .gaps .main > * { color: var(--nio-ink); font-weight: 700; }
  .track { position: relative; width: 38%; } .track::before { content: ''; position: absolute; left: calc(50% + 5px); top: 7px; bottom: 7px; border-left: 1.5px solid var(--nio-accent); }
  .track i { position: absolute; top: 13px; height: 14px; right: calc(50% - 5px); max-width: calc(50% - 5px); border-radius: 4px 0 0 4px; background: var(--nio-miss); }
  .track .right { right: auto; left: calc(50% + 5px); border-radius: 0 4px 4px 0; } .track .hit { background: var(--nio-hit); } .track .plain { background: var(--nio-muted); }
  .gap { width: 62px; font: 700 18px/1 var(--font-display); } .gaps + .soft { margin-top: 12px; }
  .plain-table thead th { height: 32px; font-size: 13px; color: var(--nio-muted); } .plain-table td b { font: 700 18px/1 var(--font-display); } .plain-table .on > :first-child { color: var(--nio-accent); font-weight: 700; }

  .clash { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 14px 0; border-bottom: 1px solid var(--nio-border); } .clash + .soft { margin-top: 12px; }
  .clash p { display: flex; gap: 11px; margin: 0; } .clash span { display: grid; } .clash small { font-size: 13px; line-height: 1.35; color: var(--nio-muted); } .clash b { font: 800 30px/1.1 var(--font-display); }

  footer { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 28px; }
  .bet { min-height: 48px; padding: 0 28px; border: 1px solid var(--nio-gold-border); border-radius: 12px; background: var(--nio-gold-soft); color: var(--nio-ink); font: 600 15px/1 var(--font-sans); cursor: pointer; } .bet:hover { border-color: var(--nio-gold); }
  .go { display: inline-flex; align-items: center; gap: 8px; min-height: 46px; color: var(--nio-accent); font-size: 15px; font-weight: 600; text-decoration: none; } .go:hover { text-decoration: underline; }
  button:focus-visible, a:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (max-width: 1180px) { .deep { grid-template-columns: minmax(0, 1fr); } .line b { min-width: 74px; font-size: 36px; } }
  @media (max-width: 860px) { .more, .markets { grid-template-columns: minmax(0, 1fr); gap: 12px; } .line b { min-width: 92px; font-size: 40px; } }
  @media (max-width: 640px) {
    header { padding: 18px 16px 16px; } h2 { font-size: 36px; } h2 > span { gap: 8px; } h2 :global(svg) { width: 38px; height: 38px; } .start { top: 23px; font-size: 17px; padding: 8px 10px; } .win { padding: 14px; }
    .panel { padding: 18px 16px; } .track { width: 26%; } .bet { width: 100%; }
  }
  @media (prefers-reduced-motion: reduce) { .market { transition: none; } }
</style>
