<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { clock, day, num, pct, tr, trn } from '$lib/i18n';
  import { badgeStyle } from '$lib/sports/core/duel-colors.js';
  import { sportTrendText } from '$lib/sports/trend-text.js';
  import TrendList from '$lib/components/TrendList.svelte';
  import TrendRow from '$lib/components/TrendRow.svelte';
  import SportShell from '../SportShell.svelte';
  import Versus from '../Versus.svelte';
  import CompareBars from '../CompareBars.svelte';
  import Facts from '../Facts.svelte';
  import GamePills from '../GamePills.svelte';
  import Meetings from '../Meetings.svelte';
  import Repeats from '../Repeats.svelte';
  import LeaguePicker from './LeaguePicker.svelte';
  import FootballSource from './FootballSource.svelte';
  import { chancesOf } from './chances.js';

  export let data;
  let starName = null;
  $: club = id => data.clubs[id];
  $: home = club(data.home); $: away = club(data.away);
  $: options = Object.values(data.clubs).filter(c => data.current.includes(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  $: est = data.estimate;
  $: star = data.absences.find(a => a.club + a.name === starName) ?? data.absences.find(a => a.team) ?? null;
  const open = (h, a) => { if (h !== a) goto(`${$page.url.pathname}?league=${data.league.id}&home=${h}&away=${a}`, { noScroll: true, keepFocus: true }); };
  const tally = r => `${r.w}-${r.d}-${r.l}`;
  $: side = (c, r, role, id) => ({ ...c, detail: r ? tr('{role} · {rank}.º con {pts} puntos ({record})', { role, rank: r.rank, pts: r.pts, record: tally(r) }) : role,
    form: [...data.recent[id]].reverse().map(g => (g.gf > g.ga ? 'w' : g.gf === g.ga ? 'd' : 'l')), formLabel: tr('Últimos 5: {n} ganados', { n: data.recent[id].filter(g => g.gf > g.ga).length }) });
  $: scheduled = data.next.find(g => g.h === data.home && g.a === data.away);
  $: wins = data.meetings.reduce((s, m) => { const w = m.score[0] > m.score[1] ? m.home : m.score[0] < m.score[1] ? m.away : 'd'; s[w] = (s[w] ?? 0) + 1; return s; }, {});
  $: [gh, ga] = data.goals.map(g => g.here);
  $: compare = [
    { label: tr('Goles a favor por partido'), a: gh.gf, b: ga.gf, show: v => num(v, 2, 2) }, { label: tr('Goles en contra por partido'), a: gh.ga, b: ga.ga, show: v => num(v, 2, 2), low: true },
    { label: tr('Partidos con más de 2,5 goles'), a: gh.over25, b: ga.over25, show: v => pct(v, 0), max: 1 }, { label: tr('Partidos en que marcan ambos'), a: gh.both, b: ga.both, show: v => pct(v, 0), max: 1 },
    { label: tr('Portería a cero'), a: gh.clean, b: ga.clean, show: v => pct(v, 0), max: 1 }];
  $: KINDS = [['venue', tr('Casa o fuera')], ['h2h', tr('Historial entre dos equipos')], ['form', tr('Racha reciente')], ['goals', tr('Partidos con muchos goles')], ['absence_team', tr('Equipo sin un titular')], ['absence_player', tr('Goleadores sin su compañero')]].map(([k, label]) => ({ label, ...data.evidence.kinds[k] }));
</script>

<SportShell sport="football" title={tr('Tendencias')} lead={tr('Qué pasó entre los dos equipos, qué cambia sin su goleador y cuánto de eso suele repetirse.')} query={`?league=${data.league.id}`}>
  <div slot="tools" class="sp-pick">
    <LeaguePicker {data} />
    <label>{tr('Local')}<select value={data.home} on:change={e => open(e.currentTarget.value, data.away)}>{#each options as c}<option value={c.id} disabled={c.id === data.away}>{c.name}</option>{/each}</select></label>
    <label>{tr('Visitante')}<select value={data.away} on:change={e => open(data.home, e.currentTarget.value)}>{#each options as c}<option value={c.id} disabled={c.id === data.home}>{c.name}</option>{/each}</select></label>
  </div>

  {#if data.next.length}<GamePills label={tr('Próximos partidos')} games={data.next.map(g => ({ id: g.h + g.a, when: day(g.startsAt ?? g.date, { weekday: 'short', day: 'numeric' }), left: club(g.h), right: club(g.a), on: g === scheduled, open: () => open(g.h, g.a) }))} />{/if}

  <Versus left={side(home, data.rows.home, tr('Local'), data.home)} right={side(away, data.rows.away, tr('Visitante'), data.away)} chances={est ? chancesOf(est.result, home.name, away.name) : []} chancesLabel={tr('Probabilidad de cada resultado')}
    center={scheduled ? (scheduled.startsAt ? `${day(scheduled.startsAt)} · ${clock(scheduled.startsAt)}` : day(scheduled.date)) : tr('Cruce de prueba')} />

  {#if est}
    <section aria-labelledby="why"><h2 id="why" class="slash">{tr('Lo que espera el modelo')}</h2>
      <Facts items={[
        { label: tr('Goles esperados'), value: `${num(est.expected.home, 1, 1)}–${num(est.expected.away, 1, 1)}`, hint: tr('{home} y {away}', { home: home.name, away: away.name }) },
        { label: tr('Más de 2,5 goles'), value: pct(est.over25, 0), hint: tr('Menos de 2,5: {p}', { p: pct(1 - est.over25, 0) }) },
        { label: tr('Marcan los dos'), value: pct(est.bothScore, 0), hint: tr('Al menos uno se queda a cero: {p}', { p: pct(1 - est.bothScore, 0) }) },
        { label: tr('Marcador más probable'), value: `${est.likelyScore.home}–${est.likelyScore.away}`, hint: tr('Aun así, solo ocurre el {p} de las veces', { p: pct(est.likelyScore.p, 0) }) }]} />
      <p class="sp-muted gap">{tr('Sale del ataque y la defensa que cada equipo ha mostrado en todos sus partidos de liga, con más peso en los recientes, y de la ventaja de jugar en casa. No incluye bajas ni alineación.')}</p>
    </section>
  {/if}

  <div class="sp-pair">
    <section aria-labelledby="h2h"><h2 id="h2h" class="slash">{tr('Entre ellos')}</h2>
      {#if data.meetings.length}
        <p class="tally"><b>{wins[data.home] ?? 0}</b><span>{home.name}</span><b>{wins.d ?? 0}</b><span>{tr('empates')}</span><b>{wins[data.away] ?? 0}</b><span>{away.name}</span></p>
        <Meetings list={data.meetings.map(m => ({ date: m.date, left: club(m.home).name, right: club(m.away).name, score: m.score }))} />
        {#if data.h2h}<TrendRow percent expects={false} trend={data.h2h} title={sportTrendText(data.h2h)} usualLabel={tr('Otros rivales')} valueLabel={tr('Este rival')} />{/if}
      {:else}<p class="sp-muted">{tr('No se han enfrentado en esta liga desde 2016.')}</p>{/if}
    </section>
    <section aria-labelledby="place"><h2 id="place" class="slash">{tr('Casa, fuera y momento')}</h2>
      {#each [...data.venue, ...data.form] as t (t.id)}<TrendRow percent expects={false} trend={t} title={sportTrendText(t)} detail={tr('Ganados-empatados-perdidos')} usualLabel={tr('El resto')} valueLabel={t.kind === 'form' ? tr('Últimos 10') : t.condition.venue === 'home' ? tr('En casa') : tr('Fuera')} />{/each}
    </section>
  </div>

  <section aria-labelledby="goals"><h2 id="goals" class="slash">{tr('Goles')}</h2>
    <p class="sp-muted">{tr('{home} en casa y {away} fuera, últimos {n} partidos de liga de cada uno en esa condición.', { home: home.name, away: away.name, n: Math.min(gh.n, ga.n) })}</p>
    <CompareBars left={home} right={away} rows={compare} />
  </section>

  <section aria-labelledby="absent"><h2 id="absent" class="slash">{tr('Cuando falta el goleador')}</h2>
    {#if data.absences.length}
      <p class="sp-muted">{tr('Los tres máximos goleadores de cada equipo en la temporada {season}. Contamos como ausencia los partidos en los que no fue titular. Puede que alguno ya no esté en el club.', { season: `${data.squadSeason}-${String(data.squadSeason + 1).slice(2)}` })}</p>
      <div class="sp-chips" role="group" aria-label={tr('Jugador ausente')}>{#each data.absences as a (a.club + a.name)}<button type="button" aria-pressed={a === star} on:click={() => (starName = a.club + a.name)}><i class="sp-badge" style={badgeStyle(club(a.club).color)}>{club(a.club).abbr}</i><span>{a.name}<small>{trn(a.goals, '{n} gol', '{n} goles')} · {trn(a.missed, '{n} ausencia', '{n} ausencias')}</small></span></button>{/each}</div>
      {#if star?.team}<TrendRow trend={{ ...star.team, subject: { ...star.team.subject, name: club(star.club).name } }} expects={false} title={sportTrendText({ ...star.team, subject: { name: club(star.club).name } })} detail={tr('Puntos por partido')} usualLabel={tr('Con él')} valueLabel={tr('Sin él')} />
      {:else if star}<p class="sp-muted">{tr('{name} fue titular casi siempre: no hay partidos suficientes sin él para comparar.', { name: star.name })}</p>{/if}
      <TrendList trends={star?.mates ?? []} let:trend={t}><TrendRow trend={t} expects={false} title={t.subject.name} detail={tr('Goles por partido como titular')} usualLabel={tr('Con él')} valueLabel={tr('Sin él')} /></TrendList>
    {:else}<p class="sp-muted">{tr('No tenemos alineaciones de esta liga: por ahora solo Premier League, LaLiga, Serie A, Bundesliga y Ligue 1.')}</p>{/if}
  </section>

  <Repeats kinds={KINDS} evidence={data.evidence} sample={tr('{n} partidos de nueve ligas', { n: num(data.evidence.matches, 0) })} />
  <FootballSource slot="source" {data} lineups={!!data.absences.length} />
</SportShell>

<style>
  .gap { margin-top: 20px; }
  .tally { display: grid; grid-template-columns: repeat(3, auto minmax(0, 1fr)); align-items: center; gap: 6px 10px; margin: 0 0 12px; font-size: 13px; color: var(--nio-muted); }
  .tally b { font: 800 44px/1 var(--font-display); color: var(--nio-ink); }
</style>
