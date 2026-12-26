<script>
  import { tr, intlTag, trn, trText, pct } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { ArrowUpRight } from 'lucide-svelte';
  import { authenticatedFetch } from '$lib/services/authenticated-fetch.js';
  import { teamStyle } from '$lib/product/teams.js';
  import InjuryTag from './InjuryTag.svelte';
  import JerseyMark from './JerseyMark.svelte';
  import TeamMark from './TeamMark.svelte';
  import EditionSteps from './EditionSteps.svelte';
  import BetSheet from './BetSheet.svelte';
  import { partialScope } from '$lib/nba/signals.js';
  import { modelLabel } from '$lib/product/labels.js';

  // Sealed daily signals and their settled history. Every figure comes from the
  // server; nothing is computed or filled in on the client.
  /** false when the page already provides the heading (Señales page). */
  export let heading = true;
  let state = 'loading';
  let data = null;

  async function load() {
    state = 'loading';
    try {
      const res = await authenticatedFetch('/api/nba/signals');
      if (!res.ok) throw new Error();
      data = await res.json();
      state = 'ready';
    } catch { state = 'unavailable'; }
  }
  onMount(load);

  // Saving a signal as a bet: allowed until its game can have finished (the server has the last word).
  let draft = null, savedBets = {};
  const keyOf = s => `${s.playerId}:${s.side}`;
  const canBet = s => s.gameId && s.playerId && Date.now() - Date.parse(s.tipoff) < 3 * 3600e3;
  const betOn = s => { draft = { market: 'player', source: 'signal', gameId: s.gameId, day: data.edition.day, tipoff: s.tipoff, home: s.home ? s.team : s.opponent, visitor: s.home ? s.opponent : s.team,
    playerId: s.playerId, name: s.name, team: s.team, stat: s.stat ?? 'pts', side: s.side, line: s.line }; };

  const fmt = n => n.toLocaleString(intlTag(), { maximumFractionDigits: 1 });
  const time = iso => new Intl.DateTimeFormat(intlTag(), { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const date = d => new Date(`${d}T12:00:00Z`).toLocaleDateString(intlTag(), { weekday: 'short', day: 'numeric', month: 'short' });
  const REASONS = {
    lines_unavailable: tr('Todavía no hay líneas de las casas para los partidos de hoy. La edición se sella cuando existan.'),
    no_upcoming_games: tr('Los partidos de hoy ya empezaron sin edición sellada. Las señales solo se publican antes del inicio.'),
    data_stale: tr('Las estadísticas guardadas no están al día. No publicamos señales calculadas con datos desactualizados.'),
    unavailable: tr('No pudimos preparar la edición ahora mismo. No publicamos señales sin fuente.')
  };
  const STATUS = { hit: ['✓', tr('Acertó')], miss: ['✗', tr('Falló')], push: ['=', tr('Empate')], void: ['—', tr('No jugó')], pending: ['…', tr('Pendiente')] };
  $: summary = data?.history?.summary;
</script>

<section class="signals" aria-labelledby="signals-title">
  {#if heading}
  <header class="head">
    <div>
      <p class="eyebrow">{tr('NBA · Señales del día')}</p>
      <h2 id="signals-title">{tr('Lo que más dicen los datos hoy')}</h2>
      <p class="lead">{tr('Props de puntos con lectura claramente favorable frente a la línea real de las casas: al menos 3 señales a favor y 2 más que en contra. Se sellan antes del partido y no se editan después.')}</p>
    </div>
  </header>
  {/if}

  {#if state === 'loading'}
    <div role="status" class="wait"><span class="sr">{tr('Preparando la edición del día…')}</span>{#each [0, 1, 2] as _}<i></i>{/each}</div>
  {:else if state === 'unavailable'}
    <div class="state"><p>{tr('No pudimos cargar las señales. No mostramos datos sin fuente.')}</p><button type="button" on:click={load}>{tr('Reintentar')}</button></div>
  {:else}
    {#if data.edition}
      <p class="sealed">{tr('Edición sellada a las {sealedAt} ·', { sealedAt: time(data.edition.sealedAt) })} <span title={data.edition.method}>{modelLabel(`reading@${data.edition.method}`)}</span> · {trn(data.edition.entries.length, '{n} señal', '{n} señales')}
        {#if data.seal}{tr('· huella')} <code title={data.seal.hash}>{data.seal.hash.slice(0, 12)}…</code> <a href="/verificar">{tr('Verificar')}</a>{/if}</p>
      <p class="trial" role="note"><b>{tr('Modelo en prueba.')}</b> {tr('Todavía no ha demostrado ser más preciso que las casas; en la primera comparación fue peor. No tomes estas señales como recomendación de apuesta.')} <a href="/transparencia">{tr('Ver resultados')}</a></p>
      {#if data.edition.entries.length}
        <ul class="cards">
          {#each data.edition.entries as s}
            {#if s.locked}
            <li class="card locked"><div class="top"><TeamMark team={s.team} size={44} /><div class="who"><b>{tr('Selección premium')}</b><small>vs {s.opponent} · {time(s.tipoff)}</small></div></div><p class="state">{tr('Disponible con la suscripción. Su huella está en el')} <a href="/verificar">{tr('registro público')}</a>.</p></li>
            {:else}
            <li class="card" style={teamStyle(s.team)}>
              <div class="top">
                <JerseyMark name={s.name} team={s.team} size={48} />
                <div class="who"><b>{#if s.playerId}<a href={`/sports/nba/jugador/${s.playerId}`}>{s.name}</a>{:else}{s.name}{/if}</b><small>{s.home ? 'vs' : '@'} {s.opponent} · {time(s.tipoff)}</small></div>
                <span class="tally" title={tr('{favour} datos a favor y {against} en contra', { favour: s.favour, against: s.against })}><b>{s.favour}</b> {tr('a favor')}<br /><b>{s.against}</b> {tr('en contra')}</span>
              </div>
              <p class="pick"><span>{s.side === 'over' ? tr('Más de') : tr('Menos de')}</span> <b>{fmt(s.line)}</b> {tr('puntos')} <small>{trn(s.books, 'línea de mercado · {n} casa', 'línea de mercado · {n} casas')}</small></p>
              {#if data.injuries?.players?.[s.playerId]}<p class="injury"><InjuryTag injury={data.injuries.players[s.playerId]} /> {tr('Confirma si juega antes de usar esta señal: una edición sellada no se cambia.')}</p>{/if}
              {#if s.model}
                <p class="prob"><b>{pct(s.model.p, 0)}</b> {tr('probabilidad del modelo · rango probable {v}–{v2} pts (80 %)', { v: s.model.interval80[0], v2: s.model.interval80[1] })} <small title={s.model.model}>{modelLabel(s.model.model)}</small></p>
              {/if}
              <ul class="why">
                {#each s.findings as f}
                  <li class:pro={f.weight > 0} class:con={f.weight < 0}><span aria-hidden="true">{f.weight > 0 ? '▲' : f.weight < 0 ? '▼' : '!'}</span><span>{trText(f.text)}{#if partialScope(data.edition.method, f.title)}{' '}{tr('Cuenta solo sus últimos 20 partidos, no toda la temporada.')}{/if}</span></li>
                {/each}
              </ul>
              {#if canBet(s)}<button type="button" class="bet" on:click={() => betOn(s)}>{savedBets[keyOf(s)] ? tr('Guardada. Añadir otra') : tr('Guardar apuesta')}</button>{/if}
            </li>
            {/if}
          {/each}
        </ul>
      {:else}
        <p class="state">{tr('Hoy ninguna prop alcanza el umbral. Abstenerse también es una decisión del método.')}</p>
      {/if}
    {:else}
      <div class="waiting">
        <h2 class="slash">{tr('La edición de hoy')}</h2>
        <EditionSteps reason={data.reason} />
        <p>{REASONS[data.reason] ?? REASONS.unavailable}</p>
      </div>
    {/if}

    <section class="history" aria-labelledby="history-title">
      <div class="history-head">
        <svelte:element this={heading ? 'h3' : 'h2'} id="history-title" class="history-title slash">{tr('Historial verificable')}</svelte:element>
        {#if summary?.decided}
          <p class="score"><b>{tr('{hits} de {decided}', { hits: summary.hits, decided: summary.decided })}</b> {tr('({v} %) acertadas', { v: Math.round(summary.rate * 100) })}{#if summary.decided < 50}{' · '}<em>{tr('muestra pequeña: aún no es evidencia de acierto')}</em>{/if}{#if summary.pending}{' · '}{trn(summary.pending, '{n} pendiente', '{n} pendientes')}{/if}</p>
        {:else}
          <p class="score">{tr('Sin señales liquidadas todavía.')}</p>
        {/if}
      </div>
      {#if data.history?.days?.length}
        <div class="days">
          {#each data.history.days as d}
            <div class="day">
              <span class="day-label">{tr('{day} · sellada {sealedAt}', { day: date(d.day), sealedAt: time(d.sealedAt) })}</span>
              {#each d.entries as s}
                {@const st = STATUS[s.result.status]}
                <div class={`row ${s.result.status}`}>
                  <span class="mark" aria-label={st[1]}>{st[0]}</span>
                  <span class="desc"><b>{s.name}</b> {s.side === 'over' ? tr('más de') : tr('menos de')} {fmt(s.line)} pts</span>
                  <span class="actual">{s.result.actual != null ? `${s.result.actual} pts` : st[1]}</span>
                </div>
              {:else}
                <p class="muted">{tr('Sin señales ese día.')}</p>
              {/each}
            </div>
          {/each}
        </div>
      {/if}
      <p class="muted">{tr('Se incluyen todas las señales selladas, también las falladas. Una señal queda pendiente hasta que se cargan las estadísticas oficiales del partido. Ninguna cifra garantiza resultados futuros.')}</p>
    </section>
  {/if}

  {#if heading}<a class="more" href="/sports/nba/props">{tr('Explorar todas las props')} <ArrowUpRight size={16} /></a>{/if}
</section>
{#if draft}<BetSheet {draft} onClose={() => (draft = null)} onSaved={p => (savedBets = { ...savedBets, [keyOf(p)]: true })} />{/if}

<style>
  .trial { padding: 10px 12px; border-radius: 12px; background: var(--nio-gold-soft); border: 1px solid var(--nio-gold-border); font-size: 13px; line-height: 1.5; margin: 0 0 14px; }
  .trial a { color: inherit; }
  .injury { margin: 0 0 10px; font-size: 13px; line-height: 1.6; color: var(--nio-muted); }
  .signals { margin: 0 0 40px; font-variant-numeric: tabular-nums; }
  h2 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(30px, 3.6vw, 46px); line-height: .98; margin: 0 0 10px; }
  .eyebrow { font-size: 14px; color: var(--nio-muted); margin: 0 0 6px; }
  .lead { color: var(--nio-muted); max-width: 720px; margin: 0; line-height: 1.6; font-size: 15px; }
  .sealed { margin: 0 0 18px; font-size: 14px; line-height: 1.6; color: var(--nio-muted); }
  .sealed code { font-size: 13px; color: var(--nio-ink); }
  .sealed a, .card.locked a { color: var(--nio-accent); font-weight: 600; }
  .cards { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr)); gap: 20px; }
  .card { position: relative; overflow: hidden; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); padding: 22px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; grid-auto-rows: max-content; }
  .card:not(.locked)::before { content: ''; position: absolute; inset: 0 0 auto; height: 5px; background: linear-gradient(110deg, var(--team) 58%, var(--nio-gold) 58% 59.5%, transparent 59.5%); }
  .card.locked { border-style: dashed; }
  .top { display: flex; align-items: center; gap: 12px; }
  .who { display: grid; min-width: 0; }
  .who b { font-size: 17px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .who a { color: inherit; text-decoration-color: var(--nio-gold); text-underline-offset: 4px; }
  .who small { font-size: 13px; color: var(--nio-muted); }
  .tally { margin-left: auto; text-align: right; white-space: nowrap; font-size: 13px; line-height: 1.35; color: var(--nio-muted); }
  .tally b { color: var(--nio-ink); }
  .pick { margin: 0; font-size: 15px; }
  .pick span { font-family: var(--font-display); text-transform: uppercase; font-weight: 700; font-size: 24px; color: var(--nio-accent); }
  .pick b { font-family: var(--font-display); font-weight: 800; font-size: 52px; line-height: .9; margin: 0 4px; }
  .pick small { display: block; margin-top: 6px; font-size: 13px; color: var(--nio-muted); }
  .prob { margin: 0; padding-top: 14px; border-top: 1px solid var(--nio-border); font-size: 14px; line-height: 1.5; color: var(--nio-muted); }
  .prob b { color: var(--nio-ink); font-family: var(--font-display); font-size: 24px; }
  .prob small { display: block; font-size: 13px; }
  .why { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .why li { display: grid; grid-template-columns: 18px 1fr; gap: 4px; font-size: 14px; line-height: 1.5; color: var(--nio-muted); }
  .why li > span:first-child { font-size: 11px; line-height: 1.9; }
  .why li.pro > span:first-child { color: var(--nio-hit); }
  .why li.con > span:first-child { color: var(--nio-miss); }
  .bet { align-self: end; min-height: 48px; border-radius: 12px; border: 1px solid var(--nio-gold-border); background: var(--nio-gold-soft); color: var(--nio-ink); font: 600 15px/1 var(--font-sans); cursor: pointer; transition: border-color .18s; }
  .bet:hover { border-color: var(--nio-gold); }
  .waiting { padding: 26px 28px; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); }
  .waiting h2 { font-size: 26px; margin: 0 0 24px; }
  .waiting p { margin: 24px 0 0; max-width: 680px; font-size: 15px; line-height: 1.6; color: var(--nio-muted); }
  .state { color: var(--nio-muted); margin: 16px 0; }
  .state button { margin-top: 10px; min-height: 46px; padding: 0 16px; border-radius: 12px; border: 1px solid var(--nio-border); background: none; color: var(--nio-ink); font: 600 14px/1 var(--font-sans); cursor: pointer; }
  .wait { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr)); gap: 20px; }
  .wait i { height: 260px; border-radius: 20px; background: linear-gradient(100deg, var(--nio-surface) 30%, var(--nio-raised) 50%, var(--nio-surface) 70%) 0 0 / 220% 100%; animation: shimmer 1.4s linear infinite; }
  @keyframes shimmer { from { background-position: 110% 0; } to { background-position: -110% 0; } }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .history { margin-top: 24px; padding: 26px 28px; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); scroll-margin-top: 84px; }
  .history-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px 16px; }
  .history .history-title { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 26px; line-height: 1; margin: 0; }
  .score { margin: 0; font-size: 14px; color: var(--nio-muted); }
  .score b { color: var(--nio-ink); font-family: var(--font-display); font-size: 24px; }
  .score em { font-style: normal; color: var(--nio-accent); }
  .days { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; margin: 22px 0; }
  .day-label { display: block; font-size: 14px; font-weight: 600; margin-bottom: 8px; }
  .row { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto; gap: 10px; align-items: center; min-height: 46px; border-top: 1px solid var(--nio-border); font-size: 15px; }
  .row .desc b { font-weight: 600; }
  .mark { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 6px; background: var(--nio-raised); font-size: 13px; font-weight: 800; color: var(--nio-muted); }
  .row.hit .mark { color: var(--nio-hit); }
  .row.miss .mark { color: var(--nio-miss); }
  .actual { color: var(--nio-muted); white-space: nowrap; }
  .muted { margin: 16px 0 0; font-size: 13px; color: var(--nio-muted); line-height: 1.6; max-width: 820px; }
  .more { display: inline-flex; align-items: center; gap: 6px; margin-top: 16px; color: var(--nio-accent); text-decoration: none; font-weight: 600; font-size: 14px; min-height: var(--tap, 44px); }
  .more:focus-visible, button:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; }
  @media (max-width: 640px) { .history, .waiting, .card { padding: 20px 18px; } }
  @media (prefers-reduced-motion: reduce) { .wait i { animation: none; } }
</style>
