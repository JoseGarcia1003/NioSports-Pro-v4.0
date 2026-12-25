<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { num, pct, tr, trn } from '$lib/i18n';
  import { badgeStyle } from '$lib/sports/core/duel-colors.js';
  import { SPORT_METRICS, sportTrendText } from '$lib/sports/trend-text.js';
  import TrendList from '$lib/components/TrendList.svelte';
  import TrendRow from '$lib/components/TrendRow.svelte';
  import SportShell from '../SportShell.svelte';
  import Versus from '../Versus.svelte';
  import CompareBars from '../CompareBars.svelte';
  import DataTable from '../DataTable.svelte';
  import Facts from '../Facts.svelte';
  import Meetings from '../Meetings.svelte';
  import Repeats from '../Repeats.svelte';
  import MlbSource from './MlbSource.svelte';
  export let data;

  let starId = null, metric = 'bases', side = 0, search = 'vsHand';
  $: team = id => data.teams[id];
  $: v = team(data.visitor); $: h = team(data.home);
  $: all = Object.values(data.teams).sort((a, b) => a.name.localeCompare(b.name));
  $: est = data.estimate;
  $: arms = data.arms;
  $: star = data.absences.find(a => a.id === starId) ?? data.absences.find(a => a.team && a.mates.length) ?? null;
  function open(away, home, awayStarter = '', homeStarter = '') { if (away !== home) goto(`${$page.url.pathname}?${new URLSearchParams({ away, home, ...(awayStarter && { awayStarter }), ...(homeStarter && { homeStarter }) })}`, { noScroll: true, keepFocus: true }); }
  $: sideOf = (id, role, arm) => ({ ...team(id), detail: `${role} · ${data.rows[id].w}-${data.rows[id].l}${arm ? ` · ${arm.name}` : ''}`, form: data.recent[id].map(w => (w ? 'w' : 'l')), formLabel: tr('Últimos 5: {n} ganados', { n: data.recent[id].filter(Boolean).length }) });
  $: wins = data.meetings.filter(m => m.homeRuns > m.visitorRuns).length;
  // Reasons, as runs added or removed against an average rival and park.
  const effect = x => (x > 0 ? '+' : '') + pct(x, 0);
  $: reasons = [['batting', tr('Bateo propio')], ['starter', tr('Abridor rival')], ['bullpen', tr('Relevo rival')], ['park', tr('Estadio')]].map(([k, label]) => ({ label, values: est.reasons.map(r => r[k]) }));
  $: rival = data.starters[data.visitor === data.batters[side].team ? data.home : data.visitor].find(p => p.id === data.chosen[1 - side]);
  $: list = data.batters[side][search].filter(t => t.metric === metric);
  $: duel = data.batters[side].vsStarter;
  $: group = rival && data.evidence.sides;
  $: KINDS = [['park', tr('Estadio que sube o baja las carreras')], ['split', tr('Bateador ante zurdos o diestros, uno por uno')], ['form', tr('Racha reciente')], ['venue', tr('Equipo en casa o fuera')], ['vs_opponent_pitcher', tr('Lanzador contra un equipo')], ['h2h', tr('Historial entre dos equipos')], ['absence_team', tr('Equipo sin su mejor bateador')], ['absence_player', tr('Bateador sin su compañero')], ['vs_opponent', tr('Bateador contra un equipo')]].map(([k, label]) => ({ label, ...data.evidence.kinds[k] }));
  const effectBases = x => `${x > 0 ? '+' : ''}${num(x, 2, 2)}`;
  const three = x => num(x, 3, 3).replace(/^0(?=[.,])/, '');
  $: duelColumns = [{ key: 'pa', label: tr('TURNOS'), title: tr('Veces que se enfrentaron'), show: r => r.pa }, { key: 'h', label: 'H', title: tr('Hits'), show: r => r.h }, { key: 'hr', label: 'HR', title: tr('Jonrones'), show: r => r.hr }, { key: 'k', label: 'K', title: tr('Ponches'), show: r => r.k, low: true }, { key: 'bb', label: 'BB', title: tr('Bases por bolas'), show: r => r.bb }, { key: 'avg', label: 'AVG', title: tr('Hits por turno al bate'), show: r => (r.ab ? three(r.h / r.ab) : '—'), value: r => (r.ab ? r.h / r.ab : null) }];
</script>

<SportShell sport="mlb" title={tr('Tendencias')} lead={tr('Qué empuja las carreras de este cruce, quién batea mejor contra quién y cuánto de eso suele repetirse.')}>
  <div slot="tools" class="sp-pick">
    <label>{tr('Visitante')}<select value={data.visitor} on:change={e => open(e.currentTarget.value, data.home)}>{#each all as t}<option value={t.id} disabled={t.id === data.home}>{t.name}</option>{/each}</select></label>
    <label>{tr('Local')}<select value={data.home} on:change={e => open(data.visitor, e.currentTarget.value)}>{#each all as t}<option value={t.id} disabled={t.id === data.visitor}>{t.name}</option>{/each}</select></label>
    <label>{tr('Abridor de {team}', { team: v.abbr })}<select value={data.chosen[0]} on:change={e => open(data.visitor, data.home, e.currentTarget.value, data.chosen[1])}>{#each data.starters[data.visitor] as p}<option value={p.id}>{p.name}</option>{/each}</select></label>
    <label>{tr('Abridor de {team}', { team: h.abbr })}<select value={data.chosen[1]} on:change={e => open(data.visitor, data.home, data.chosen[0], e.currentTarget.value)}>{#each data.starters[data.home] as p}<option value={p.id}>{p.name}</option>{/each}</select></label>
  </div>

  <Versus left={sideOf(data.visitor, tr('Visitante'), arms[0])} right={sideOf(data.home, tr('Local'), arms[1])} center={tr('Cruce de prueba')} chances={[{ p: 1 - est.homeWin, label: v.name, side: 'v' }, { p: est.homeWin, label: h.name, side: 'h' }]} chancesLabel={tr('Probabilidad de victoria')} />

  <section aria-labelledby="why"><h2 id="why" class="slash">{tr('Lo que espera el modelo')}</h2>
    <Facts items={[{ label: tr('Carreras esperadas'), value: `${num(est.runs[0], 1, 1)}–${num(est.runs[1], 1, 1)}`, hint: tr('{home} y {away}', { home: v.name, away: h.name }) }, { label: tr('Total esperado'), value: num(est.runs[0] + est.runs[1], 1, 1), hint: tr('Media de la liga: {n}', { n: num(2 * data.league, 1, 1) }) }, { label: tr('Más de {line} carreras', { line: num(est.line, 1, 1) }), value: pct(est.over, 0), hint: tr('Menos de {line}: {p}', { line: num(est.line, 1, 1), p: pct(1 - est.over, 0) }) }]} />
    <div class="why"><table><caption class="sp-sr">{tr('Qué suma o resta carreras')}</caption><thead><tr><th scope="col">{tr('Qué suma o resta carreras')}</th><th scope="col">{v.abbr}</th><th scope="col">{h.abbr}</th></tr></thead><tbody>{#each reasons as r}<tr><th scope="row">{r.label}</th>{#each r.values as x}<td class:up={x > .02} class:down={x < -.02}>{effect(x)}</td>{/each}</tr>{/each}</tbody></table></div>
    <p class="sp-muted">{tr('Frente a un equipo y un estadio medios. Sede: {park}. Puedes cambiar los abridores arriba.', { park: est.park })}</p>
  </section>

  <section aria-labelledby="bats"><h2 id="bats" class="slash">{tr('Bateadores')}</h2>
    <div class="tabs"><div class="sp-segment" role="group" aria-label={tr('Equipo')}>{#each [v, h] as t, i}<button type="button" aria-pressed={side === i} on:click={() => (side = i)}>{t.name}</button>{/each}</div>
      <div class="sp-segment" role="group" aria-label={tr('Comparación')}><button type="button" aria-pressed={search === 'vsHand'} on:click={() => (search = 'vsHand')}>{rival?.throws === 'L' ? tr('Ante zurdos') : tr('Ante diestros')}</button><button type="button" aria-pressed={search === 'vsTeam'} on:click={() => (search = 'vsTeam')}>{tr('Contra {team}', { team: (side ? v : h).abbr })}</button></div>
      <div class="sp-segment" role="group" aria-label={tr('Estadística')}>{#each ['bases', 'hits', 'strikeouts'] as m}<button type="button" aria-pressed={metric === m} on:click={() => (metric = m)}>{tr(SPORT_METRICS[m])}</button>{/each}</div></div>
    {#if search === 'vsHand' && rival && group}<p class="sp-muted">{tr('{name} lanza con la {hand}. En grupo, el efecto es pequeño pero constante cada temporada: ante un lanzador zurdo, un bateador zurdo cambia su media en {l} bases por partido y uno diestro en {r}.', { name: rival.name, hand: rival.throws === 'L' ? tr('izquierda') : tr('derecha'), l: effectBases(group.L.bases.gap), r: effectBases(group.R.bases.gap) })}</p>
    {:else}<p class="sp-muted">{tr('Titulares con al menos tres turnos, desde 2024. «Esperable» acerca lo observado a lo que suele mantenerse.')}</p>{/if}
    {#if list.length}<TrendList trends={list} keep={5} let:trend={t}><TrendRow trend={t} title={t.subject.name} detail={tr('{metric} por partido', { metric: tr(SPORT_METRICS[metric]) })} usualLabel={tr('El resto')} valueLabel={search === 'vsHand' ? (rival?.throws === 'L' ? tr('Ante zurdos') : tr('Ante diestros')) : tr('Este rival')} /></TrendList>
    <p class="sp-muted gap">{tr('Las {n} diferencias más marcadas de {all} comparaciones. Al buscar tanto, algunas aparecen por azar.', { n: list.length, all: num(data.batters[side].compared, 0) })}</p>
    {:else}<p class="sp-muted">{tr('No hay partidos suficientes para comparar.')}</p>{/if}
  </section>

  {#if rival}<section><h2 class="slash">{tr('Cara a cara con {name}', { name: rival.name })}</h2>
    {#if duel.length}<DataTable ranked={false} columns={duelColumns} rows={duel} label={tr('Cara a cara con {name}', { name: rival.name })} first={tr('Bateador')} let:row>{row.name}</DataTable><p class="sp-muted gap">{tr('Desde 2021, con cinco turnos o más. Son muestras muy cortas: sirven de contexto, no de pronóstico.')}</p>
    {:else}<p class="sp-muted">{tr('Ningún bateador de este equipo tiene cinco turnos contra él desde 2021.')}</p>{/if}
  </section>{/if}

  {#if arms[0] && arms[1]}<section aria-labelledby="arms"><h2 id="arms" class="slash">{tr('Los abridores')}</h2>
    <CompareBars left={{ ...v, name: arms[0].name }} right={{ ...h, name: arms[1].name }} rows={[{ label: tr('Carreras limpias por 9 entradas (ERA)'), a: arms[0].era, b: arms[1].era, show: x => num(x, 2, 2), low: true }, { label: tr('Corredores por entrada (WHIP)'), a: arms[0].whip, b: arms[1].whip, show: x => num(x, 2, 2), low: true }, { label: tr('Ponches por 9 entradas'), a: arms[0].k9, b: arms[1].k9, show: x => num(x, 1, 1) }, { label: tr('Ponches por salida'), a: arms[0].strikeouts, b: arms[1].strikeouts, show: x => num(x, 1, 1) }, { label: tr('Salidas como abridor'), a: arms[0].starts, b: arms[1].starts, show: x => num(x, 0) }]} />
  </section>{/if}

  <div class="sp-pair">
    <section aria-labelledby="h2h"><h2 id="h2h" class="slash">{tr('Entre ellos')}</h2>
      {#if data.meetings.length}<p class="tally"><b>{data.meetings.length - wins}</b><span>{v.name}</span><b>{wins}</b><span>{h.name}</span></p>
        <Meetings list={data.meetings.map(m => ({ date: m.date, left: v.abbr, right: h.abbr, score: [m.visitorRuns, m.homeRuns], note: m.innings > 9 ? trn(m.innings, '{n} entrada', '{n} entradas') : '' }))} />
        {#if data.h2h}<TrendRow percent expects={false} trend={data.h2h} title={sportTrendText(data.h2h)} usualLabel={tr('Otros rivales')} valueLabel={tr('Este rival')} />{/if}
      {:else}<p class="sp-muted">{tr('No se han enfrentado desde 2021.')}</p>{/if}
    </section>
    <section aria-labelledby="place"><h2 id="place" class="slash">{tr('Casa, fuera y momento')}</h2>
      {#each [...data.venue, ...data.form] as t (t.id)}<TrendRow percent expects={false} trend={t} title={sportTrendText(t)} usualLabel={tr('El resto')} valueLabel={t.kind === 'form' ? tr('Últimos 10') : t.condition.venue === 'home' ? tr('En casa') : tr('Fuera')} />{/each}
    </section>
  </div>

  <section aria-labelledby="absent"><h2 id="absent" class="slash">{tr('Cuando falta la figura')}</h2>
    <p class="sp-muted">{tr('Los tres titulares con más bases por partido de cada equipo en {season}, y lo que pasó los días que no fueron titulares.', { season: data.season })}</p>
    <div class="sp-chips" role="group" aria-label={tr('Jugador ausente')}>{#each data.absences as a (a.id)}<button type="button" aria-pressed={a === star} on:click={() => (starId = a.id)}><i class="sp-badge" style={badgeStyle(team(a.club).color)}>{team(a.club).abbr}</i><span>{a.name}<small>{trn(a.missed, '{n} ausencia', '{n} ausencias')}</small></span></button>{/each}</div>
    {#if star?.team}<TrendRow percent expects={false} trend={star.team} title={sportTrendText(star.team)} usualLabel={tr('Con él')} valueLabel={tr('Sin él')} />{:else if star}<p class="sp-muted">{tr('{name} fue titular casi siempre: no hay partidos suficientes sin él para comparar.', { name: star.name })}</p>{/if}
    <TrendList trends={star?.mates ?? []} let:trend={t}><TrendRow trend={t} expects={false} title={t.subject.name} detail={tr('{metric} por partido', { metric: tr(SPORT_METRICS.bases) })} usualLabel={tr('Con él')} valueLabel={tr('Sin él')} /></TrendList>
  </section>

  <Repeats kinds={KINDS} evidence={data.evidence} sample={tr('{n} partidos de MLB', { n: num(data.evidence.games, 0) })} />
  <MlbSource slot="source" {data} />
</SportShell>

<style>
  .why { overflow-x: auto; margin: 26px 0 12px; } .why table { width: 100%; max-width: 640px; border-collapse: collapse; } .why :is(th, td) { padding: 11px 16px 11px 0; border-bottom: 1px solid var(--nio-border); text-align: left; font-size: 15px; font-weight: 500; } .why thead th { font-size: 13px; color: var(--nio-muted); } .why td { font: 800 24px/1 var(--font-display); color: var(--nio-muted); } .why td.up { color: var(--nio-hit); } .why td.down { color: var(--nio-miss); }
  .tabs { display: flex; flex-wrap: wrap; gap: 8px 12px; margin-bottom: 14px; } .gap { margin-top: 16px; }
  .tally { display: grid; grid-template-columns: repeat(2, auto minmax(0, 1fr)); align-items: center; gap: 6px 10px; margin: 0 0 12px; font-size: 13px; color: var(--nio-muted); } .tally b { font: 800 44px/1 var(--font-display); color: var(--nio-ink); }
</style>
