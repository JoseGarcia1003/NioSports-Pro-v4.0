<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { num, pct, tr, trn } from '$lib/i18n';
  import { sportTrendText } from '$lib/sports/trend-text.js';
  import { pairFaces } from '$lib/sports/tennis/players.js';
  import TrendRow from '$lib/components/TrendRow.svelte';
  import SportShell from '../SportShell.svelte';
  import Versus from '../Versus.svelte';
  import CompareBars from '../CompareBars.svelte';
  import Facts from '../Facts.svelte';
  import GamePills from '../GamePills.svelte';
  import Repeats from '../Repeats.svelte';
  import TourPicker from './TourPicker.svelte';
  import TennisSource from './TennisSource.svelte';
  import { ROUND, SURFACE, month, setsText } from './labels.js';

  export let data;
  const SURFACES = ['hard', 'clay', 'grass'];
  $: pair = pairFaces(data.faces[data.a], data.faces[data.b]); $: [left, right] = pair;
  $: me = data.players[data.a]; $: rival = data.players[data.b]; $: est = data.estimate;
  const open = next => { const q = { tour: data.tour.id, a: data.a, b: data.b, surface: data.surface, best: data.bestOf, ...next }; if (q.a !== q.b) goto(`${$page.url.pathname}?${new URLSearchParams(q)}`, { noScroll: true, keepFocus: true }); };
  $: side = (face, id, p) => ({ ...face, detail: [data.ranks[id] ? tr('N.º {rank} del ranking', { rank: data.ranks[id] }) : null, p.n ? tr('{won}-{lost} en 12 meses', { won: p.won, lost: p.n - p.won }) : tr('Sin partidos en 12 meses')].filter(Boolean).join(' · '),
    form: [...p.last].reverse().map(g => (g.won ? 'w' : 'l')), formLabel: tr('Últimos 5: {n} ganados', { n: p.last.filter(g => g.won).length }) });
  const share = v => (v == null ? '–' : pct(v, 0)), points = v => num(v, 0);
  $: compare = [
    ...SURFACES.map(s => ({ label: tr('Nivel en {surface}', { surface: tr(SURFACE[s]).toLowerCase() }), a: me.levels[s], b: rival.levels[s], show: points, max: 2400 })),
    { label: tr('Partidos ganados'), a: me.win, b: rival.win, show: share, max: 1 }, { label: tr('Sets ganados'), a: me.sets, b: rival.sets, show: share, max: 1 }, { label: tr('Juegos ganados'), a: me.games, b: rival.games, show: share, max: 1 },
    { label: tr('Gana tras perder el primer set'), a: me.comeback[0], b: rival.comeback[0], show: share, max: 1 }, { label: tr('Títulos'), a: me.titles, b: rival.titles, show: points }];
  $: KINDS = [['surface', tr('Rendir más en una superficie')], ['h2h', tr('Historial entre dos jugadores')], ['form', tr('Racha reciente')], ['decider', tr('Ganar en el último set')], ['tiebreak', tr('Ganar desempates')], ['comeback', tr('Remontar un set')], ['level', tr('Crecerse en los Grand Slam')]].map(([k, label]) => ({ label, ...data.evidence.kinds[k] }));
  const row = { percent: true, sided: false, when: e => month(e.date) };
</script>

<SportShell sport="tennis" title={tr('Tendencias')} lead={tr('Dos jugadores frente a frente: qué pasó entre ellos, qué cambia con la superficie y cuánto de eso suele repetirse.')} query={`?tour=${data.tour.id}`}>
  <div slot="tools" class="sp-pick">
    <TourPicker {data} />
    <label>{tr('Jugador||tenis')}<select value={data.a} on:change={e => open({ a: e.currentTarget.value })}>{#each data.options as o}<option value={o.id} disabled={o.id === data.b}>{o.name}</option>{/each}</select></label>
    <label>{tr('Rival')}<select value={data.b} on:change={e => open({ b: e.currentTarget.value })}>{#each data.options as o}<option value={o.id} disabled={o.id === data.a}>{o.name}</option>{/each}</select></label>
  </div>
  <GamePills label={tr('Cruces con más historia entre los doce primeros')} games={data.rivalries.map(r => { const f = pairFaces(data.faces[r.a], data.faces[r.b]); return { id: r.a + r.b, when: trn(r.n, '{n} partido', '{n} partidos'), left: f[0], right: f[1], on: r.a === data.a && r.b === data.b, open: () => open({ a: r.a, b: r.b }) }; })} />
  <div class="sp-pick set"><div class="sp-segment" role="group" aria-label={tr('Superficie')}>{#each SURFACES as s}<button type="button" aria-pressed={s === data.surface} on:click={() => open({ surface: s })}>{tr(SURFACE[s])}</button>{/each}</div>
    {#if data.tour.id === 'atp'}<div class="sp-segment" role="group" aria-label={tr('Formato')}>{#each [3, 5] as n}<button type="button" aria-pressed={n === data.bestOf} on:click={() => open({ best: n })}>{tr('Al mejor de {n}', { n })}</button>{/each}</div>{/if}</div>

  <Versus left={side(left, data.a, me)} right={side(right, data.b, rival)} center={tr(SURFACE[data.surface])} chances={[{ p: est.a, label: left.name, side: 'v' }, { p: est.b, label: right.name, side: 'h' }]} chancesLabel={tr('Probabilidad de ganar')} />

  <section aria-labelledby="why"><h2 id="why" class="slash">{tr('Lo que espera el modelo')}</h2>
    <Facts items={[
      { label: tr('Nivel de {name}', { name: left.name }), value: points(me.levels[data.surface]), hint: tr('En esta superficie') },
      { label: tr('Nivel de {name}', { name: right.name }), value: points(rival.levels[data.surface]), hint: tr('En esta superficie') },
      { label: tr('Se decide en el último set'), value: pct(est.decider, 0), hint: tr('Al mejor de {n}', { n: data.bestOf }) },
      { label: tr('Gana un set suelto {name}', { name: left.name }), value: pct(est.set, 0), hint: tr('Probabilidad en cada set') }]} />
    <p class="sp-muted gap">{tr('El nivel sube al ganar y baja al perder, más cuanto más inesperado es el resultado. Mezcla todos los partidos con los jugados en esta superficie y se acerca a la media si el jugador lleva tiempo sin competir. Un jugador medio del circuito ronda los 1500.')}</p>
    {#each [[left, me], [right, rival]].filter(([, p]) => p.resting >= 25) as [face, p]}<p class="sp-muted rest">{tr('{name} no juega un cuadro principal desde {date}: el modelo le resta {n} puntos hasta que vuelva. No sabemos el motivo ni cuándo regresa.', { name: face.name, date: month(p.since), n: points(p.resting) })}</p>{/each}
  </section>

  <div class="sp-pair">
    <section aria-labelledby="h2h"><h2 id="h2h" class="slash">{tr('Entre ellos')}</h2>
      {#if data.meetings.length}
        <p class="tally"><b>{data.wins[0]}</b><span>{left.name}</span><b>{data.wins[1]}</b><span>{right.name}</span></p>
        <ul class="met">{#each data.meetings.slice(0, 10) as m}<li><span>{month(m.date)}</span><span><b>{m.won ? left.name : right.name}</b><small>{data.events[m.event]} · {tr(ROUND[m.round] ?? '')} · {tr(SURFACE[m.surface])}</small></span><em>{setsText(m.won ? m : { ...m, sets: m.sets.map(([x, y]) => [y, x]) })}</em></li>{/each}</ul>
        {#if data.h2h}<TrendRow {...row} expects={false} trend={data.h2h} title={sportTrendText(data.h2h)} usualLabel={tr('Otros rivales')} valueLabel={tr('Este rival')} />{/if}
      {:else}<p class="sp-muted">{tr('No se han enfrentado en un cuadro principal desde {year}.', { year: data.since })}</p>{/if}
    </section>
    <section aria-labelledby="surface"><h2 id="surface" class="slash">{tr('Superficie y momento')}</h2>
      <p class="sp-muted">{tr('Últimos cien partidos de cada jugador.')}</p>
      {#each data.surfaces as t (t.id)}<TrendRow {...row} trend={t} title={sportTrendText(t)} detail={tr('Ganados-perdidos')} usualLabel={tr('El resto')} valueLabel={tr(SURFACE[data.surface])} expects={data.evidence.kinds.surface.repeats} />{/each}
      {#each data.form as t (t.id)}<TrendRow {...row} expects={false} trend={t} title={sportTrendText(t)} detail={tr('Ganados-perdidos')} usualLabel={tr('El resto')} valueLabel={tr('Últimos 10')} />{/each}
    </section>
  </div>

  <section aria-labelledby="tight"><h2 id="tight" class="slash">{tr('Cuando el partido se aprieta')}</h2>
    <p class="sp-muted">{tr('Último set y desempates (tie-breaks). Suenan a carácter, pero al medirlos casi nada se mantiene de una temporada a otra.')}</p>
    <div class="sp-pair">
      <div>{#each data.decider as t (t.id)}<TrendRow {...row} expects={false} trend={t} title={sportTrendText(t)} detail={tr('Ganados-perdidos')} usualLabel={tr('El resto')} valueLabel={tr('Último set')} />{/each}</div>
      <div>{#each data.ties as t (t.id)}<TrendRow {...row} expects={false} trend={t} title={sportTrendText(t)} detail={tr('Sets ganados y perdidos')} usualLabel={tr('Otros sets')} valueLabel={tr('Desempates')} />{/each}</div>
    </div>
  </section>

  <section aria-labelledby="numbers"><h2 id="numbers" class="slash">{tr('Cara a cara en números')}</h2>
    <p class="sp-muted">{tr('Nivel actual y resultados de los últimos doce meses.')}</p>
    <CompareBars {left} {right} rows={compare} />
  </section>

  <Repeats kinds={KINDS} evidence={data.evidence} sample={tr('{n} partidos de ATP y WTA', { n: num(data.evidence.matches, 0) })} />
  <TennisSource slot="source" {data} />
</SportShell>

<style>
  .set { margin: 4px 0 14px; } .gap { margin-top: 16px; } .rest { padding-left: 14px; border-left: 2px solid var(--nio-gold); }
  .tally { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin: 0 0 10px; } .tally b { font: 800 34px/1 var(--font-display); } .tally span { margin-right: 14px; color: var(--nio-muted); font-size: 14px; }
  .met { list-style: none; margin: 0 0 14px; padding: 0; }
  li { display: grid; grid-template-columns: 74px minmax(0, 1fr) auto; gap: 12px; align-items: baseline; padding: 11px 0; border-bottom: 1px solid var(--nio-border); font-size: 14px; }
  li > span:first-child, small { color: var(--nio-muted); font-size: 13px; } small { display: block; margin-top: 2px; } li b { font-weight: 600; } em { font-style: normal; font-weight: 600; text-align: right; }
</style>
