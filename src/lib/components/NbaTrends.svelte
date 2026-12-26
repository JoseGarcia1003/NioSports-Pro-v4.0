<script>
  import { onDestroy, onMount } from 'svelte';
  import { day, longDay, num, pct, tr, trn } from '$lib/i18n';
  import { nbaCalendarRows, nbaCalendarUrl } from '$lib/product/calendar.js';
  import { featuredGame, teamBright } from '$lib/product/duel.js';
  import { TEAMS } from '$lib/nba/season.js';
  import { METRICS, STRENGTH, shortName, trendText } from '$lib/trends/text.js';
  import { topAbsences } from '$lib/trends/top.js';
  import { backdrop } from '$lib/product/uniforms.js';
  import JerseyMark from './JerseyMark.svelte';
  import PlayerFigure from './PlayerFigure.svelte';
  import TeamMark from './TeamMark.svelte';
  import GameRail from './GameRail.svelte';
  import StaleNotice from './StaleNotice.svelte';
  import TrendList from './TrendList.svelte';
  import TrendRow from './TrendRow.svelte';

  const CODES = Object.keys(TEAMS).sort((a, b) => TEAMS[a][2].localeCompare(TEAMS[b][2]));
  const HISTORY_EVERY_MS = 65 * 1000;

  let dayIndex = 0, games = [], calendar = 'loading', selectedId = null;
  let home = '', visitor = '', free = false;      // free: a matchup that is not on the calendar
  let data = null, state = 'idle', run = 0, timer = null;
  let starId = null, metric = 'points', vsMetric = 'points';

  async function loadDay(index, fallback = false) {
    dayIndex = index; calendar = 'loading';
    try {
      const res = await fetch(nbaCalendarUrl(Date.now(), index));
      games = nbaCalendarRows(res, await res.json()).filter(g => TEAMS[g.home_team.abbreviation] && TEAMS[g.visitor_team.abbreviation]);
      calendar = 'ready';
    } catch { games = []; calendar = 'unavailable'; }
    if (!games.length && fallback) return loadDay(1);
    const wanted = Number(new URLSearchParams(location.search).get('game'));
    const first = games.find(g => g.id === wanted) ?? featuredGame(games);
    if (first) pick(first.id);
    else if (!home) choose('BOS', 'NYK');
  }
  function pick(id) {
    const g = games.find(x => x.id === id);
    selectedId = id; free = false;
    open(g.home_team.abbreviation, g.visitor_team.abbreviation);
  }
  function choose(h, v) {
    if (h === v) return;
    const g = games.find(x => x.home_team.abbreviation === h && x.visitor_team.abbreviation === v);
    selectedId = g?.id ?? null; free = !g;
    open(h, v);
  }
  async function open(h, v, quiet = false) {
    const mine = ++run;
    clearTimeout(timer);
    home = h; visitor = v;
    if (!quiet) { data = null; state = 'loading'; starId = null; }
    try {
      const res = await fetch(`/api/nba/trends?home=${h}&visitor=${v}&day=${free ? 1 : dayIndex}`);
      const body = await res.json();
      if (!res.ok || !Array.isArray(body.vsOpponent)) throw new Error('unavailable');
      if (mine !== run) return;
      data = body; state = 'ready';
      // Past seasons arrive a few games per minute: keep going while the page is open.
      if (!body.historyComplete && body.meetings.length < 10) timer = setTimeout(() => { if (!document.hidden) open(h, v, true); }, HISTORY_EVERY_MS);
    } catch { if (mine === run && !quiet) state = 'unavailable'; }
  }
  onMount(() => loadDay(0, true));
  onDestroy(() => { run++; clearTimeout(timer); });

  $: absences = data?.absences ?? [];
  // Opens on the absence that matters now: a leader who missed the last game, else the first with games to compare.
  $: star = absences.find(a => a.player.id === starId) ?? absences.find(a => a.missedLast && a.onMates.length) ?? absences.find(a => a.onMates.length) ?? null;
  $: mates = (star?.onMates ?? []).filter(t => t.metric === metric).sort((a, b) => (b.value - b.baseline.value) - (a.value - a.baseline.value));
  $: rivals = (data?.vsOpponent ?? []).filter(t => t.metric === vsMetric).sort((a, b) => (b.value - b.baseline.value) - (a.value - a.baseline.value));
  $: top = topAbsences(absences);
  $: kinds = data?.evidence.kinds;
  $: clash = data?.venue.history;
  const wins = (t, side) => (side ? `${t.params.wins}-${t.params.losses}` : `${t.params.otherWins}-${t.params.otherLosses}`);
  const wonBy = m => (m.homePts > m.visitorPts ? m.home : m.home === home ? visitor : home);
  $: tally = (data?.meetings ?? []).reduce((s, m) => ({ ...s, [wonBy(m)]: (s[wonBy(m)] || 0) + 1 }), {});
</script>

<div class="page">
  <header class="head">
    <div><h1>{tr('Tendencias')}</h1><p>{tr('Quién crece cuando falta la figura, quién domina a quién y cuánto de eso suele repetirse.')}</p></div>
    <div class="days" role="group" aria-label={tr('Día NBA')}>
      {#each [[0, tr('Hoy')], [1, tr('Mañana')]] as [id, label]}<button type="button" class:on={dayIndex === id} aria-pressed={dayIndex === id} on:click={() => loadDay(id)}>{label}</button>{/each}
    </div>
  </header>

  {#if games.length}<GameRail {games} {selectedId} onSelect={pick} />
  {:else if calendar === 'unavailable'}<p class="muted">{tr('No pudimos confirmar los partidos del día. Puedes elegir dos equipos.')}</p>
  {:else if calendar === 'ready'}<p class="muted">{tr('No hay partidos este día. Puedes elegir dos equipos.')}</p>{/if}

  <div class="picker">
    <label>{tr('Visitante')}<select value={visitor} on:change={e => choose(home, e.currentTarget.value)}>{#each CODES as c}<option value={c} disabled={c === home}>{TEAMS[c][2]}</option>{/each}</select></label>
    <span aria-hidden="true">@</span>
    <label>{tr('Local')}<select value={home} on:change={e => choose(e.currentTarget.value, visitor)}>{#each CODES as c}<option value={c} disabled={c === visitor}>{TEAMS[c][2]}</option>{/each}</select></label>
  </div>

  {#if state === 'loading' || state === 'idle'}
    <div class="wait" role="status"><span class="sr">{tr('Buscando tendencias…')}</span>{#each Array(7) as _}<i></i>{/each}</div>
  {:else if state === 'unavailable'}
    <div class="empty" role="alert"><p>{tr('No pudimos cargar las tendencias. No mostramos cifras sin fuente.')}</p><button type="button" on:click={() => open(home, visitor)}>{tr('Reintentar')}</button></div>
  {:else}
    {#if data.stale}<div class="stale"><StaleNotice through={data.through} /></div>{/if}

    {#if top.length}
      <section class="lead" aria-labelledby="t-top">
        <h2 id="t-top" class="slash">{tr('Lo más firme de este partido')}</h2>
        <ol>{#each top as { t, a }}<li>
          <b>{trendText(t)}</b>
          <span>{tr('{hits} de {n} por encima de su cifra habitual. Esperable la próxima vez: {adjusted}.', { hits: t.evidence.filter(e => e.value > t.baseline.value).length, n: t.sample.n, adjusted: num(t.adjusted, 1, 1) })}{#if a.missedLast}{' '}{tr('{name} no jugó el último partido de {team}.', { name: shortName(a.player.name), team: a.team })}{/if}</span>
        </li>{/each}</ol>
      </section>
    {/if}

    <section aria-labelledby="t-absent">
      <h2 id="t-absent" class="slash">{tr('Cuando falta la figura')}</h2>
      <p class="muted">{tr('Partidos que el jugador se perdió con su equipo actual, desde {season}. Confirma si juega.', { season: data.fromSeason })}</p>
      {#if absences.length}
        <div class="chips" role="group" aria-label={tr('Jugador ausente')}>
          {#each absences as a (a.player.id)}
            <button type="button" aria-pressed={star?.player.id === a.player.id} disabled={!a.onMates.length} on:click={() => (starId = a.player.id)}>
              <JerseyMark name={a.player.name} team={a.team} size={42} /><span>{shortName(a.player.name)}<small>{a.missedLast ? tr('No jugó el último') : trn(a.missed, '{n} ausencia', '{n} ausencias')}</small></span>
            </button>
          {/each}
        </div>
      {/if}
      {#if star}
        <div class="star" style={`--team:${backdrop(star.team)}`}>
          <div class="fig"><PlayerFigure name={star.player.name} team={star.team} decorative /></div>
          <div><h3>{tr('Sin {name}', { name: star.player.name })}</h3><p>{trn(star.missed, '{n} partido sin él desde {season}', '{n} partidos sin él desde {season}', { season: data.fromSeason })}{#if star.missedLast}{'. '}{tr('No jugó el último')}{/if}</p></div>
        </div>
        {#if star.onTeam}
          <TrendRow trend={star.onTeam} title={trendText(star.onTeam)} detail={tr('Diferencia media de puntos, descontados rival y sede')} usualLabel={tr('Con él')} valueLabel={tr('Sin él')} />
        {/if}
        <div class="segment" role="group" aria-label={tr('Estadística')}>{#each ['points', 'rebounds', 'assists'] as m}<button type="button" class:on={metric === m} aria-pressed={metric === m} on:click={() => (metric = m)}>{tr(METRICS[m])}</button>{/each}</div>
        <TrendList trends={mates} let:trend={t}>
          <TrendRow trend={t} title={t.subject.name} detail={tr('{usual} → {now} min', { usual: num(t.params.usualMinutes, 0), now: num(t.params.minutes, 0) })} usualLabel={tr('Con él')} valueLabel={tr('Sin él')} />
        </TrendList>
        <p class="measured">{tr('Lo comprobamos: quienes subieron 5 puntos o más sin la figura siguieron {later} por encima en las ausencias siguientes, y superaron su cifra habitual en el {share} de {n} partidos. Por eso mostramos una cifra esperable más prudente que la observada.', { later: num(kinds.absence_player.notable.laterGap), share: pct(kinds.absence_player.notable.aboveOwnAverage, 0), n: num(kinds.absence_player.notable.games, 0) })}</p>
      {:else}<p class="muted">{tr('Ninguna figura de estos equipos ha faltado lo suficiente para comparar.')}</p>{/if}
    </section>

    <section aria-labelledby="t-vs">
      <h2 id="t-vs" class="slash">{tr('Jugadores contra este rival')}</h2>
      {#if rivals.length}
        <p class="measured">{tr('Míralo como historia, no como pronóstico: quienes promediaron 5 puntos o más por encima de lo suyo contra un rival quedaron después en {later}, y superaron su cifra habitual en el {share} de {n} partidos.', { later: `${kinds.vs_opponent.notable.laterGap > 0 ? '+' : ''}${num(kinds.vs_opponent.notable.laterGap)}`, share: pct(kinds.vs_opponent.notable.aboveOwnAverage, 0), n: num(kinds.vs_opponent.notable.games, 0) })}</p>
        <div class="segment" role="group" aria-label={tr('Estadística')}>{#each ['points', 'rebounds', 'assists', 'threes'] as m}<button type="button" class:on={vsMetric === m} aria-pressed={vsMetric === m} on:click={() => (vsMetric = m)}>{tr(METRICS[m])}</button>{/each}</div>
        <TrendList trends={rivals} keep={6} let:trend={t}>
          <TrendRow trend={t} title={t.subject.name} detail={tr('{team} · {usual} → {now} min', { team: t.subject.team, usual: num(t.params.usualMinutes, 0), now: num(t.params.minutes, 0) })} usualLabel={tr('Los demás')} valueLabel={tr('Contra {rival}', { rival: t.opponent.name })} expects={kinds.vs_opponent.repeats} />
        </TrendList>
      {:else}<p class="muted">{tr('Ningún jugador de la rotación tiene tres partidos o más contra este rival desde {season}.', { season: data.fromSeason })}</p>{/if}
    </section>

    <div class="pair">
      <section aria-labelledby="t-h2h">
        <h2 id="t-h2h" class="slash">{tr('Últimos {n} entre ellos', { n: data.meetings.length || 10 })}</h2>
        {#if data.meetings.length}
          <p class="score" style={`--vb:${teamBright(visitor)};--hb:${teamBright(home)}`}><span class="v">{visitor} <b>{tally[visitor] || 0}</b></span><span class="h"><b>{tally[home] || 0}</b> {home}</span></p>
          <ul class="meetings">{#each data.meetings as m}
            <li><span>{day(m.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span><span class:won={m.visitorPts > m.homePts}>{m.home === home ? visitor : home} {m.visitorPts}</span><span class:won={m.homePts > m.visitorPts}>{m.home} {m.homePts}</span><small>{m.overtime ? tr('Prórroga') : ''}</small></li>
          {/each}</ul>
          {#if data.h2h}<p class="muted">{tr('{team} gana el {share} de sus partidos contra los demás en ese periodo. La historia entre dos equipos aporta poco una vez descontado su nivel.', { team: data.h2h.subject.name, share: pct(data.h2h.baseline.value, 0) })}</p>{/if}
        {:else}<p class="muted">{tr('No hay enfrentamientos guardados.')}</p>{/if}
        {#if data.meetings.length < 10 && !data.historyComplete}<p class="muted">{tr('Estamos completando temporadas anteriores; esta lista crecerá hasta 10.')}</p>{/if}
      </section>

      <section aria-labelledby="t-venue">
        <h2 id="t-venue" class="slash">{tr('Local contra visitante')}</h2>
        {#if data.venue.home && data.venue.visitor}
          <table>
            <thead><tr><td></td><th scope="col">{tr('En casa')}</th><th scope="col">{tr('Fuera')}</th></tr></thead>
            <tbody>
              <tr><th scope="row"><TeamMark team={visitor} size={42} /></th><td>{wins(data.venue.visitor, false)}</td><td class="here">{wins(data.venue.visitor, true)}</td></tr>
              <tr><th scope="row"><TeamMark team={home} size={42} /></th><td class="here">{wins(data.venue.home, true)}</td><td>{wins(data.venue.home, false)}</td></tr>
            </tbody>
          </table>
          {#if clash}
            <p class="clash"><b>{pct(clash.rate, 0)}</b><span>{tr('de victorias locales en {n} partidos con un cruce de balances parecido ({wins} de {n}).', { n: clash.n, wins: clash.homeWins })}</span></p>
            <p class="muted">{tr('Medido en {n} partidos desde {season}, con el balance que tenían antes de jugar. No es la probabilidad de este partido: no incluye bajas ni descanso.', { n: num(data.evidence.clashGames, 0), season: data.fromSeason })}</p>
          {/if}
        {:else}<p class="muted">{tr('Faltan partidos esta temporada para comparar casa y fuera.')}</p>{/if}
      </section>
    </div>

    <footer>
      <h2>{tr('Cómo leerlo')}</h2>
      <dl>{#each Object.values(STRENGTH) as s}<div><dt>{tr(s.label)}</dt><dd>{tr(s.hint)}</dd></div>{/each}</dl>
      <p>{tr('En este partido comparamos {n} combinaciones y corregimos el resultado por esa cantidad: al buscar tanto, algunas rachas aparecen por azar. «Esperable» acerca lo observado a la cifra habitual según lo que se mantuvo en {games} partidos, del {from} al {to}. Describe una asociación, no una causa.', { n: num((data.vsOpponent[0]?.tests || 0) + (absences.find(a => a.onMates.length)?.onMates[0].tests || 0), 0), games: num(data.evidence.games, 0), from: day(data.evidence.from, { day: 'numeric', month: 'short', year: 'numeric' }), to: day(data.evidence.to, { day: 'numeric', month: 'short', year: 'numeric' }) })}</p>
      <p>{#if data.through}{tr('Estadísticas de jugadores: {source}, hasta el {date}.', { source: data.source ?? 'stats.nba.com', date: longDay(data.through) })}{' '}{/if}{#if data.resultsThrough}{tr('Resultados: balldontlie, hasta el {date}.', { date: longDay(data.resultsThrough) })}{/if}{#if data.partial}{' '}{trn(data.partial, 'Dejamos fuera {n} partido con estadísticas incompletas.', 'Dejamos fuera {n} partidos con estadísticas incompletas.')}{/if}</p>
    </footer>
  {/if}
</div>

<style>
  .page { max-width: 1320px; margin: auto; padding: 14px 24px 100px; color: var(--nio-ink); font-variant-numeric: tabular-nums; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 18px 28px; margin-bottom: 22px; }
  h1, h2 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; line-height: 1; margin: 0; }
  h1 { font-size: clamp(34px, 4vw, 52px); line-height: .95; margin-bottom: 8px; }
  h2 { font-size: 28px; margin-bottom: 12px; }
  .head p { margin: 0; color: var(--nio-muted); font-size: 15px; }
  .days, .segment { display: inline-flex; padding: 3px; border: 1px solid var(--nio-border); border-radius: 13px; background: var(--nio-surface); }
  .days button, .segment button { min-height: var(--tap, 44px); padding: 0 16px; border: 0; border-radius: 10px; background: none; color: var(--nio-muted); font: 600 14px/1 var(--font-sans); cursor: pointer; transition: background-color .18s, color .18s; }
  .segment button::first-letter { text-transform: uppercase; }
  .days .on { background: var(--nio-action); color: var(--nio-action-ink); }
  .segment { margin: 18px 0 4px; max-width: 100%; overflow-x: auto; scrollbar-width: none; }
  .segment .on { background: var(--nio-selection); color: var(--nio-ink); box-shadow: inset 0 0 0 1px var(--nio-gold-border); }
  .picker { display: flex; align-items: flex-end; gap: 12px; margin: 18px 0 0; }
  .picker label { display: grid; gap: 6px; font-size: 13px; color: var(--nio-muted); min-width: 0; }
  .picker span { padding-bottom: 12px; color: var(--nio-muted); }
  select { width: 100%; min-height: var(--tap, 44px); padding: 0 12px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-surface); color: var(--nio-ink); font: 15px var(--font-sans); }
  section { margin-top: 48px; min-width: 0; }
  .muted, .measured { max-width: 760px; margin: 0 0 16px; font-size: 14px; line-height: 1.6; color: var(--nio-muted); }
  .measured { margin: 16px 0; color: var(--nio-ink); }
  .lead ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 24px 36px; }
  .lead b { display: block; font-family: var(--font-display); font-weight: 700; font-size: 28px; line-height: 1.08; text-wrap: balance; }
  .lead span { display: block; margin-top: 8px; font-size: 14px; line-height: 1.55; color: var(--nio-muted); }
  .chips { display: flex; gap: 10px; overflow-x: auto; scrollbar-width: none; padding: 3px; margin: 0 -3px 10px; }
  .chips button { flex: none; display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 8px 14px 8px 8px; border: 1px solid var(--nio-border); border-radius: 14px; background: var(--nio-surface); color: var(--nio-ink); font: 600 15px/1.2 var(--font-sans); text-align: left; cursor: pointer; transition: border-color .18s, background-color .18s; }
  .chips button:hover { background: var(--nio-raised); }
  .chips button[aria-pressed="true"] { border-color: var(--nio-gold); box-shadow: 0 0 0 1px var(--nio-gold); }
  .chips button:disabled { opacity: .5; cursor: default; }
  .chips small { display: block; margin-top: 2px; font-size: 12px; font-weight: 500; color: var(--nio-muted); }
  .stale { margin-top: 24px; }
  .star { position: relative; isolation: isolate; overflow: hidden; display: flex; align-items: flex-end; min-height: 220px; margin: 14px 0 18px; padding: 22px 26px; border-radius: 22px; color: #fff; background: radial-gradient(60% 130% at 80% 30%, color-mix(in srgb, var(--team) 90%, #fff), color-mix(in srgb, var(--team) 40%, #0a0c10) 64%, color-mix(in srgb, var(--team) 20%, #0a0c10)); }
  .star::before { content: ''; position: absolute; z-index: -1; inset: 0; background: linear-gradient(90deg, rgba(10, 12, 16, .84), rgba(10, 12, 16, .46) 46%, transparent 72%); }
  /* The missing player fades: he is the one who is not there. */
  .star .fig { position: absolute; z-index: -2; right: 5%; bottom: -40px; width: 232px; opacity: .72; }
  .star h3 { margin: 0; max-width: 11ch; font: 800 clamp(38px, 5vw, 64px)/.9 var(--font-display); text-transform: uppercase; }
  .star p { margin: 10px 0 0; font-size: 14px; color: rgba(255, 255, 255, .86); }
  .empty button { min-height: var(--tap, 44px); margin-top: 14px; padding: 0 16px; border-radius: 11px; border: 1px solid var(--nio-border); background: none; color: var(--nio-ink); font: 600 14px/1 var(--font-sans); cursor: pointer; }
  .empty button:hover { border-color: var(--nio-gold); }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 56px; }
  .score { display: flex; gap: 2px; margin: 0 0 12px; font-family: var(--font-display); font-weight: 700; font-size: 24px; }
  .score span { flex: 1; display: flex; align-items: center; gap: 12px; padding-bottom: 8px; border-bottom: 4px solid var(--vb); }
  .score .h { justify-content: flex-end; border-color: var(--hb); }
  .score .v { justify-content: space-between; padding-right: 14px; } .score .h { justify-content: space-between; padding-left: 14px; }
  .score b { font-size: 46px; line-height: 1; font-weight: 800; }
  .meetings { list-style: none; margin: 0 0 14px; padding: 0; font-size: 15px; }
  .meetings li { display: grid; grid-template-columns: 1.3fr 1fr 1fr auto; gap: 10px; align-items: center; min-height: 38px; border-bottom: 1px solid var(--nio-border); color: var(--nio-muted); }
  .meetings .won { color: var(--nio-ink); font-weight: 700; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
  td, th { padding: 10px 8px 10px 0; text-align: left; font-size: 14px; border-bottom: 1px solid var(--nio-border); }
  thead th { color: var(--nio-muted); font-size: 13px; font-weight: 500; }
  tbody td { font-family: var(--font-display); font-weight: 700; font-size: 26px; color: var(--nio-muted); }
  tbody .here { color: var(--nio-ink); font-weight: 800; }
  .clash { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 16px; margin: 0 0 12px; font-size: 15px; line-height: 1.5; }
  .clash b { font-family: var(--font-display); font-weight: 800; font-size: 52px; line-height: 1; color: var(--nio-accent); }
  footer { margin-top: 56px; padding-top: 28px; border-top: 1px solid var(--nio-border); color: var(--nio-muted); font-size: 14px; line-height: 1.6; }
  footer h2 { font-size: 20px; color: var(--nio-ink); }
  footer p { max-width: 860px; margin: 14px 0 0; }
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 12px 32px; margin: 0; }
  dt { color: var(--nio-ink); font-weight: 600; } dd { margin: 2px 0 0; }
  .wait { display: grid; gap: 12px; margin-top: 40px; }
  .wait i { height: 64px; border-radius: 12px; background: linear-gradient(100deg, var(--nio-surface) 30%, var(--nio-raised) 50%, var(--nio-surface) 70%) 0 0 / 220% 100%; animation: shimmer 1.4s linear infinite; }
  @keyframes shimmer { from { background-position: 110% 0; } to { background-position: -110% 0; } }
  .empty { margin-top: 40px; color: var(--nio-muted); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  button:focus-visible, select:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  @media (max-width: 860px) { .pair { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 760px) { .star { padding: 18px; } .star h3 { font-size: 32px; } .star .fig { right: -34px; } .star p { max-width: 56%; } .page { padding: 10px 16px 100px; } .head p { display: none; } h1 { margin: 0; } .head { margin-bottom: 16px; } .picker label { flex: 1; } section { margin-top: 38px; } h2 { font-size: 25px; } }
  @media (prefers-reduced-motion: reduce) { .wait i { animation: none; } .days button, .segment button, .chips button { transition: none; } }
</style>
