<script>
  import { onMount } from 'svelte';
  import { ArrowRight, ChevronDown } from 'lucide-svelte';
  import { currentUser } from '$lib/stores/auth.js';
  import { subscription } from '$lib/stores/subscription.js';
  import { nbaToday, loadNbaToday, hasLiveGames, pollLive } from '$lib/stores/nba-today.js';
  import { authenticatedFetch } from '$lib/services/authenticated-fetch.js';
  import { keepDashboard, keptDashboard } from '$lib/stores/dashboard.js';
  import { planLabel } from '$lib/product/navigation.js';
  import { dashboardNotices, recordLabel } from '$lib/product/dashboard.js';
  import { teamStyle, totalLineFor } from '$lib/product/teams.js';
  import { dayReadings, featuredGame } from '$lib/product/duel.js';
  import GameDuel from './GameDuel.svelte';
  import GameRail from './GameRail.svelte';
  import BalanceChart from './BalanceChart.svelte';
  import EditionSteps from './EditionSteps.svelte';

  // Hoy: the games first, then what stands out in them, then the member's own
  // record. Every figure comes from the server or the provider.
  let state = 'loading', d = null, context = null, chosen = null;
  async function load() {
    const uid = $currentUser?.uid;
    d = keptDashboard(uid);
    state = d ? 'ready' : 'loading';
    try {
      const res = await authenticatedFetch('/api/dashboard');
      if (!res.ok) throw new Error();
      d = await res.json(); state = 'ready';
      keepDashboard(uid, d);
    } catch { state = 'unavailable'; }
  }
  async function loadContext() {
    try { const r = await authenticatedFetch('/api/nba/context'); const b = await r.json(); if (r.ok && b.games) context = b; } catch { /* the games stand on their own */ }
  }
  onMount(() => {
    load(); loadContext(); loadNbaToday();
    return pollLive(() => hasLiveGames($nbaToday.games), () => loadNbaToday({ force: true, quiet: true }));
  });

  $: name = $currentUser?.displayName?.trim().split(/\s+/)[0];
  const today = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const time = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' });
  const usd = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
  const money = v => usd.format(Number(v || 0) / 100);
  /** Signed amount with a real minus sign: «+$38,20», «−$20,00». */
  const signed = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${usd.format(Math.abs(Number(v || 0)) / 100)}`;
  const pct = v => (v == null ? '—' : `${v < 0 ? '−' : ''}${Math.abs(v * 100).toLocaleString('es', { maximumFractionDigits: 1 })} %`);
  const num = v => v.toLocaleString('es', { maximumFractionDigits: 1 });
  const MOVES = { deposit: 'Capital añadido', withdraw: 'Capital retirado', stake: 'Ticket registrado', settle: 'Ticket liquidado' };
  const KIND = { streak: 'Racha', rest: 'Descanso', total: 'Total', last10: 'Forma' };

  $: ({ state: slate, games, fetchedAt, lines } = $nbaToday);
  $: slateBusy = slate === 'loading' || slate === 'idle';
  $: featured = games.find(g => g.id === chosen) || featuredGame(games);
  $: readings = dayReadings(games, context?.games, lines);
  $: notices = d ? dashboardNotices(d) : [];
  $: record = recordLabel(d?.record?.summary);
  $: bank = d?.bankroll;
  $: busy = state === 'loading';
  $: trend = (bank?.trend || []).map(p => ({ value: p.value, label: `${MOVES[p.kind] ?? 'Movimiento'} · ${new Date(p.at).toLocaleDateString('es', { day: 'numeric', month: 'short' })}` }));

  // First steps: size of a ticket for the capital the member is thinking of.
  let start = '100';
  $: startAmount = /^\d{1,7}([.,]\d{1,2})?$/.test(start.trim()) ? Number(start.replace(',', '.')) : 0;

  const tools = [
    ['/sports/nba/props', 'Props de jugadores', 'Cada jugador frente a su línea'],
    ['/sports/nba/puntos', 'Mercado de puntos', 'Equipos, mitades y totales'],
    ['/sports/nba/estadisticas', 'Estadísticas', 'Líderes de la temporada'],
    ['/sports/nba/clasificacion', 'Clasificación', 'Este, Oeste y forma'],
    ['/deportes', 'Otros deportes', 'Fútbol, tenis y MLB']
  ];
</script>

<div class="dash">
  <header class="head">
    <div>
      <p class="date">{today}</p>
      <h1>{name ? `Hola, ${name}` : 'Tu jornada'}</h1>
    </div>
    <div class="head-side">
      {#if state === 'unavailable'}
        <div class="alert" role="alert"><p>No pudimos cargar tu resumen. Tus datos no se han perdido.</p><button type="button" on:click={load}>Reintentar</button></div>
      {:else if notices.length}
        <details class="alerts">
          <summary><i class={notices.some(n => n.level === 'warn') ? 'warn' : 'ok'} aria-hidden="true"></i>{notices.length} {notices.length === 1 ? 'aviso' : 'avisos'}<ChevronDown size={16} aria-hidden="true" /></summary>
          <ul>
            {#each notices as n (n.id)}
              <li><i class={n.level} aria-hidden="true"></i><p>{n.text}{#if n.href}{' '}<a href={n.href}>{n.action}</a>{/if}</p></li>
            {/each}
          </ul>
        </details>
      {/if}
      <a class="plan" href="/pricing">{planLabel($subscription)}</a>
    </div>
  </header>

  <section class="slate" aria-label="Partidos NBA de hoy" aria-busy={slateBusy}>
    {#if slateBusy}
      <div class="rail-wait skeleton" aria-hidden="true"></div><div class="duel-wait skeleton" role="status" aria-label="Cargando los partidos"></div>
    {:else if featured}
      {#if games.length > 1}<GameRail {games} {lines} selectedId={featured.id} onSelect={id => (chosen = id)} />{/if}
      <GameDuel game={featured} line={totalLineFor(featured, lines)} preview={context?.games?.[featured.id]} label={chosen ? 'NBA hoy' : 'Partido destacado'}>
        <a class="act main" href={`/sports/nba/props?game=${featured.id}`}>Props de jugadores</a>
        <a class="act" href={`/sports/nba/puntos?game=${featured.id}`}>Mercado de puntos</a>
        <a class="act" href={`/sports/nba?game=${featured.id}`}>Cómo llegan</a>
      </GameDuel>
      <p class="source">Partidos: balldontlie, {time.format(fetchedAt)}{#if lines}. Líneas: {lines.source}, mediana entre casas, {time.format(new Date(lines.fetchedAt))}{:else}. Líneas de total no disponibles ahora mismo{/if}. Hora local.</p>
    {:else if slate === 'empty'}
      <div class="panel quiet"><h2>Hoy no hay NBA</h2><p>El calendario no tiene partidos para hoy. Mira los de mañana o repasa los de ayer.</p><a class="act main" href="/sports/nba">Abrir el calendario</a></div>
    {:else}
      <div class="panel quiet"><h2>Sin calendario ahora mismo</h2><p>No pudimos confirmar los partidos y no mostramos datos sin fuente.</p><button class="act main" type="button" on:click={() => loadNbaToday({ force: true })}>Volver a consultar</button></div>
    {/if}
  </section>

  <div class="grid">
    <div class="col">
      {#if readings.length}
        <section aria-labelledby="read-title">
          <h2 id="read-title" class="slash">Lo que destaca hoy</h2>
          <ul class="readings">
            {#each readings as r (r.id)}
              <li><a href={`/sports/nba?game=${r.gameId}`} style={teamStyle(r.team)}>
                <span class="big">{r.value}</span>
                <span class="text"><small>{KIND[r.kind]}</small><b>{r.title}</b><span>{r.detail}</span></span>
              </a></li>
            {/each}
          </ul>
        </section>
      {/if}

      <section class="panel" aria-labelledby="top-title">
        <div class="panel-head"><h2 id="top-title" class="slash">Señales de hoy</h2><a class="more" href="/predictions">Ver señales <ArrowRight size={16} aria-hidden="true" /></a></div>
        {#if busy}
          <div class="skeleton block" aria-hidden="true"></div>
        {:else if d?.edition?.sealed && d.edition.top.length}
          <ul class="picks">
            {#each d.edition.top as s}
              {#if s.locked}
                <li class="locked"><i class="badge" style={teamStyle(s.team)}>{s.team}</i><span class="who"><b>Selección premium</b><small>vs {s.opponent} · {time.format(new Date(s.tipoff))}</small></span></li>
              {:else}
                <li>
                  <i class="badge" style={teamStyle(s.team)}>{s.team}</i>
                  <span class="who"><b>{s.name}</b><small>{s.home ? 'vs' : '@'} {s.opponent} · {time.format(new Date(s.tipoff))}</small></span>
                  <span class="call"><b>{s.side === 'over' ? 'Más de' : 'Menos de'} {num(s.line)}</b><small>{s.p != null ? `${Math.round(s.p * 100)} % según el modelo` : 'puntos'}</small></span>
                </li>
              {/if}
            {/each}
          </ul>
          <p class="muted">Selladas a las {time.format(new Date(d.edition.sealedAt))}{#if d.edition.sealHash}, huella <code>{d.edition.sealHash.slice(0, 10)}…</code>{/if}. Una probabilidad no es una garantía.</p>
        {:else if d?.edition?.sealed}
          <p class="muted">Hoy ninguna prop alcanza el umbral del método. Abstenerse también es una decisión.</p>
        {:else}
          <EditionSteps reason={d?.edition?.reason} fresh={d?.data?.fresh ?? null} />
          <p class="muted">La edición se publica sola antes del primer partido, cuando las tres condiciones se cumplen.</p>
        {/if}
        {#if !busy && d}
          <a class="record" href="/transparencia"><span>Historial de 30 días</span><b>{record.value === '—' ? '' : record.value}</b><small>{record.note}</small><ArrowRight size={16} aria-hidden="true" /></a>
        {/if}
      </section>
    </div>

    <section class="panel bank" aria-labelledby="bank-title">
      <div class="panel-head"><h2 id="bank-title" class="slash">Tu bankroll</h2><a class="more" href="/bankroll">Abrir <ArrowRight size={16} aria-hidden="true" /></a></div>
      {#if busy}
        <div class="skeleton block tall" aria-hidden="true"></div>
      {:else if bank?.started}
        <div><span class="figure">{money(bank.availableMinor)}</span><p class="muted">disponible{#if bank.reservedMinor > 0}, con {money(bank.reservedMinor)} en juego{/if}</p></div>
        <BalanceChart points={trend} height={120} format={money} />
        <dl class="stats">
          <div><dt>Beneficio</dt><dd class:pos={bank.profitMinor > 0} class:neg={bank.profitMinor < 0}>{signed(bank.profitMinor)}</dd></div>
          <div><dt>Yield</dt><dd>{pct(bank.metrics?.yield)}</dd></div>
          <div><dt>Acierto</dt><dd>{bank.metrics?.decided ? `${bank.metrics.won}/${bank.metrics.decided}` : '—'}</dd></div>
        </dl>
        {#if bank.metrics && !bank.metrics.conclusive}<p class="muted">Con menos de 30 tickets liquidados estas cifras son orientativas.</p>{/if}
        {#if bank.recent?.length}
          <ul class="moves" aria-label="Últimos movimientos">
            {#each bank.recent as m (m.id)}<li><span>{MOVES[m.kind] ?? m.kind}{m.note ? ` · ${m.note}` : ''}</span><b class:pos={m.deltaMinor > 0 && m.kind === 'settle'}>{signed(m.deltaMinor)}</b></li>{/each}
          </ul>
        {/if}
      {:else if bank}
        <label class="ask" for="start-amount">¿Con cuánto capital empiezas?</label>
        <div class="amount"><span aria-hidden="true">$</span><input id="start-amount" inputmode="decimal" autocomplete="off" maxlength="10" bind:value={start} /></div>
        <div class="presets" role="group" aria-label="Importes rápidos">{#each ['50', '100', '250', '500'] as v}<button type="button" aria-pressed={start === v} on:click={() => (start = v)}>${v}</button>{/each}</div>
        <dl class="stats two" aria-live="polite">
          <div><dt>1 % por ticket</dt><dd>{startAmount ? usd.format(startAmount * .01) : '—'}</dd></div>
          <div><dt>2 % por ticket</dt><dd>{startAmount ? usd.format(startAmount * .02) : '—'}</dd></div>
        </dl>
        <a class="act main" href={startAmount ? `/bankroll?inicio=${startAmount}` : '/bankroll'}>Empezar mi registro</a>
        <p class="muted">Es un registro personal: NioSports no mueve dinero ni envía apuestas.</p>
      {:else}
        <p class="muted">No pudimos consultar tu bankroll ahora mismo.</p>
      {/if}
    </section>
  </div>

  <nav aria-label="Explorar">
    <ul class="tools">{#each tools as [href, label, text]}<li><a href={href}><b>{label}</b><span>{text}</span></a></li>{/each}</ul>
  </nav>
</div>

<style>
  .dash { max-width: 1320px; margin: 0 auto; padding: 26px 24px 100px; color: var(--nio-ink); font-variant-numeric: tabular-nums; display: grid; grid-template-columns: minmax(0, 1fr); gap: 28px; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
  .date { margin: 0 0 4px; font-size: 14px; color: var(--nio-muted); }
  .date::first-letter { text-transform: uppercase; }
  h1 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(34px, 3.6vw, 48px); line-height: .95; margin: 0; }
  h2 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 24px; line-height: 1; letter-spacing: .01em; margin: 0; }
  .head-side { display: flex; align-items: center; gap: 10px; }
  .plan, .alerts summary { display: inline-flex; align-items: center; gap: 8px; min-height: var(--tap, 44px); padding: 0 14px; border-radius: 999px; border: 1px solid var(--nio-border); background: var(--nio-surface); color: var(--nio-ink); font-weight: 600; font-size: 14px; text-decoration: none; white-space: nowrap; cursor: pointer; }
  .plan { border-color: var(--nio-gold-border); color: var(--nio-accent); }
  .alerts { position: relative; }
  .alerts summary { list-style: none; }
  .alerts summary::-webkit-details-marker { display: none; }
  .alerts summary :global(svg) { transition: transform .2s; }
  .alerts[open] summary :global(svg) { transform: rotate(180deg); }
  .alerts i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--nio-muted); }
  .alerts i.ok { background: var(--nio-hit); } .alerts i.warn { background: var(--nio-gold); }
  .alerts ul { position: absolute; z-index: 20; right: 0; top: calc(100% + 8px); width: min(400px, calc(100vw - 32px)); list-style: none; margin: 0; padding: 6px 18px; border: 1px solid var(--nio-border); border-radius: 16px; background: var(--nio-raised); box-shadow: 0 24px 60px var(--nio-shadow); animation: drop .18s var(--ease-out); }
  @keyframes drop { from { opacity: 0; transform: translateY(-6px); } }
  .alerts li { display: grid; grid-template-columns: 8px 1fr; gap: 12px; padding: 14px 0; }
  .alerts li + li { border-top: 1px solid var(--nio-border); }
  .alerts li i { margin-top: 7px; }
  .alerts p { margin: 0; font-size: 14px; line-height: 1.5; }
  .alerts a { color: var(--nio-accent); font-weight: 600; text-underline-offset: 3px; }
  .alert { display: flex; align-items: center; gap: 12px; font-size: 14px; }
  .alert p { margin: 0; }
  .alert button { min-height: var(--tap, 44px); border: 0; background: none; color: var(--nio-accent); font: inherit; font-weight: 700; cursor: pointer; }

  .slate { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .slate :global(.duel) { view-transition-name: duel; }
  .source { margin: 0; font-size: 13px; color: var(--nio-muted); }
  .rail-wait { height: 92px; border-radius: 14px; } .duel-wait { height: 420px; border-radius: 24px; }
  .act { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 18px; border-radius: 12px; border: 1px solid rgba(255, 255, 255, .22); background: rgba(10, 12, 16, .55); color: #fff; font: 600 14px/1 var(--font-sans); text-decoration: none; cursor: pointer; transition: background-color .18s, transform .18s; }
  .act:hover { background: rgba(10, 12, 16, .85); }
  .act:active { transform: scale(.97); }
  .act.main { background: #f5c04a; border-color: transparent; color: #111317; font-weight: 700; }
  .act.main:hover { background: #ffd77a; }

  .grid { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 28px; align-items: start; }
  .col { display: grid; grid-template-columns: minmax(0, 1fr); gap: 28px; }
  .panel { border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); padding: 22px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .panel-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin: -6px 0; }
  .more { display: inline-flex; align-items: center; gap: 6px; min-height: var(--tap, 44px); color: var(--nio-accent); font-weight: 600; font-size: 14px; text-decoration: none; white-space: nowrap; }
  .more :global(svg), .record :global(svg) { transition: transform .18s; }
  .more:hover :global(svg), .record:hover :global(svg) { transform: translateX(4px); }
  .quiet { justify-items: start; padding: 34px 28px; }
  .quiet p { margin: 0; color: var(--nio-muted); max-width: 520px; line-height: 1.6; }
  .muted { margin: 0; color: var(--nio-muted); font-size: 14px; line-height: 1.55; }
  code { font-size: 12px; }

  .readings { list-style: none; margin: 16px 0 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .readings li:last-child:nth-child(odd) { grid-column: 1 / -1; }
  .readings a { position: relative; overflow: hidden; display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 16px; align-items: center; height: 100%; min-height: 128px; padding: 16px 18px 16px 0; border-radius: 18px; background: var(--nio-surface); border: 1px solid var(--nio-border); color: var(--nio-ink); text-decoration: none; transition: border-color .18s, transform .18s; }
  .readings a:hover { border-color: var(--nio-gold-border); transform: translateY(-2px); }
  .readings a::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 106px; background: var(--team); clip-path: polygon(0 0, 100% 0, 78% 100%, 0 100%); }
  .big { position: relative; padding-left: 14px; font-family: var(--font-display); font-weight: 800; font-size: 40px; line-height: 1; color: var(--team-ink); white-space: nowrap; letter-spacing: -.01em; }
  .big:not(:empty) { font-size: clamp(28px, 2.6vw, 40px); }
  .text { display: grid; gap: 4px; min-width: 0; font-size: 14px; line-height: 1.4; color: var(--nio-muted); }
  .text small { font-size: 13px; color: var(--nio-accent); font-weight: 600; }
  .text b { color: var(--nio-ink); font-weight: 600; font-size: 15px; }

  .picks { list-style: none; margin: 0; padding: 0; display: grid; }
  .picks li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 14px; align-items: center; min-height: 66px; padding: 10px 0; border-top: 1px solid var(--nio-border); }
  .picks li:first-child { border-top: 0; }
  .badge { display: inline-grid; place-items: center; width: 46px; height: 30px; border-radius: 7px; background: var(--team); color: var(--team-ink, #fff); font-style: normal; font-family: var(--font-display); font-weight: 700; font-size: 15px; letter-spacing: .04em; }
  .who, .call { display: grid; min-width: 0; }
  .who b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
  .who small, .call small { color: var(--nio-muted); font-size: 13px; }
  .call { text-align: right; }
  .call b { font-family: var(--font-display); font-size: 22px; font-weight: 800; white-space: nowrap; }
  .record { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 12px; min-height: 48px; padding-top: 10px; border-top: 1px solid var(--nio-border); font-size: 14px; font-weight: 600; text-decoration: none; color: var(--nio-ink); }
  .record b { font-family: var(--font-display); font-size: 22px; font-weight: 800; }
  .record small { font-size: 13px; font-weight: 400; color: var(--nio-muted); }
  .record :global(svg) { margin-left: auto; color: var(--nio-accent); }

  .figure { display: block; font-family: var(--font-display); font-weight: 800; font-size: 56px; line-height: 1; letter-spacing: -.005em; }
  .stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 0; padding: 14px 0; border-block: 1px solid var(--nio-border); }
  .stats.two { grid-template-columns: 1fr 1fr; }
  .stats div + div { border-left: 1px solid var(--nio-border); padding-left: 16px; }
  dt { font-size: 13px; color: var(--nio-muted); }
  dd { margin: 2px 0 0; font-family: var(--font-display); font-size: 26px; line-height: 1.1; font-weight: 700; white-space: nowrap; }
  .pos { color: var(--nio-hit); } .neg { color: var(--nio-miss); }
  .moves { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .moves li { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; }
  .moves span { color: var(--nio-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .moves b { font-weight: 600; }
  .ask { font-size: 16px; font-weight: 600; }
  .amount { display: flex; align-items: baseline; gap: 6px; border-bottom: 2px solid var(--nio-gold); font-family: var(--font-display); font-weight: 800; font-size: 56px; line-height: 1; }
  .amount span { color: var(--nio-muted); }
  .amount input { min-width: 0; width: 100%; padding: 4px 0; border: 0; background: none; color: inherit; font: inherit; }
  .amount input:focus { outline: none; }
  .amount:focus-within { box-shadow: 0 2px 0 var(--nio-gold); }
  .presets { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .presets button { min-height: var(--tap, 44px); border-radius: 10px; border: 1px solid var(--nio-border); background: none; color: var(--nio-ink); font: 600 14px/1 var(--font-sans); cursor: pointer; transition: border-color .18s; }
  .presets button:hover { border-color: var(--nio-muted); }
  .presets [aria-pressed="true"] { border-color: var(--nio-gold); background: var(--nio-gold-soft); color: var(--nio-accent); }

  .tools { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); border-top: 1px solid var(--nio-border); }
  .tools a { display: grid; gap: 4px; padding: 20px 12px 20px 0; text-decoration: none; color: var(--nio-ink); font-size: 15px; }
  .tools b { font-weight: 600; transition: color .18s; }
  .tools span { font-size: 13px; color: var(--nio-muted); }
  .tools a:hover b { color: var(--nio-accent); }

  .skeleton { background: linear-gradient(100deg, var(--nio-surface) 30%, var(--nio-raised) 50%, var(--nio-surface) 70%) 0 0 / 220% 100%; animation: shimmer 1.4s linear infinite; }
  .skeleton.block { height: 150px; border-radius: 14px; } .skeleton.tall { height: 330px; }
  @keyframes shimmer { from { background-position: 110% 0; } to { background-position: -110% 0; } }
  a:focus-visible, button:focus-visible, summary:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; border-radius: 8px; }
  @media (prefers-reduced-motion: reduce) { .skeleton, .alerts ul { animation: none; } .act, .readings a { transition: none; } .act:active, .readings a:hover { transform: none; } }

  @media (max-width: 1100px) { .readings { grid-template-columns: 1fr; } .readings a { min-height: 104px; } }
  @media (max-width: 900px) { .grid { grid-template-columns: minmax(0, 1fr); } .tools { grid-template-columns: repeat(2, minmax(0, 1fr)); } .tools li { border-bottom: 1px solid var(--nio-border); } }
  @media (max-width: 640px) {
    .dash { padding: 18px 16px 100px; gap: 24px; }
    .head { align-items: center; } .plan { display: none; }
    .panel { padding: 18px; }
    .act { flex: 1 1 auto; } .act.main { flex-basis: 100%; }
    .duel-wait { height: 470px; }
    .picks li { grid-template-columns: auto minmax(0, 1fr); } .call { grid-column: 2; text-align: left; }
  }
</style>
