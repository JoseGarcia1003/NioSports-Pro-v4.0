<script>
  import { tr, intlTag, longDay, num } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { nbaSeason, loadNbaSeason } from '$lib/stores/nba-season.js';
  import { PLAYER_COLUMNS, TEAM_COLUMNS, QUICK_STATS, formatStat } from '$lib/nba/stat-columns.js';
  import { sortBy, withRanks, qualifies, PCT_QUALIFIER, TEAMS } from '$lib/nba/season.js';
  import jerseys from '$lib/nba/jerseys.json';
  import StaleNotice from './StaleNotice.svelte';
  import { backdrop } from '$lib/product/uniforms.js';
  import JerseyMark from './JerseyMark.svelte';
  import PlayerFigure from './PlayerFigure.svelte';
  import TeamMark from './TeamMark.svelte';

  // Leaders like the official NBA tables: click a column to rank by it.
  let view = 'players';
  let key = 'pts';
  let dir = 'desc';
  let query = '';
  let team = 'all';
  let limit = 50;
  let season = '';

  onMount(() => loadNbaSeason());
  function changeSeason() { limit = 50; loadNbaSeason(season); }
  function setView(v) { view = v; key = v === 'players' ? 'pts' : 'winPct'; dir = 'desc'; limit = 50; }
  function sort(k) { if (k === key) dir = dir === 'desc' ? 'asc' : 'desc'; else { key = k; dir = 'desc'; } limit = 50; }

  const shortDate = d => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString(intlTag(), { day: 'numeric', month: 'long' }) : '—');
  $: data = $nbaSeason.data;
  $: columns = view === 'players' ? PLAYER_COLUMNS : TEAM_COLUMNS;
  $: col = columns.find(c => c.key === key) ?? columns[0];
  $: maxGp = data ? Math.max(0, ...data.players.map(p => p.gp)) : 0;
  $: pool = !data ? [] : view === 'players'
    ? data.players
        .filter(p => team === 'all' || p.team === team)
        .filter(p => !query.trim() || p.name.toLowerCase().includes(query.trim().toLowerCase()))
        .filter(p => qualifies(p, key, maxGp))
    : data.teams.filter(t => !query.trim() || t.name.toLowerCase().includes(query.trim().toLowerCase()) || t.team.toLowerCase() === query.trim().toLowerCase());
  $: ranked = withRanks(sortBy(pool, key, dir), key, col.ratio ? 3 : col.d);
  $: visible = ranked.slice(0, limit);
  // The three leaders of the chosen statistic, only when the table reads from the top.
  $: podium = view === 'players' && dir === 'desc' && !query.trim() && ranked.length > 3 ? ranked.slice(0, 3) : [];
  $: qualifier = view === 'players' && PCT_QUALIFIER[key];
</script>

<section class="stats" aria-labelledby="stats-title">
  <header class="head">
    <div>
      <h1 id="stats-title">{tr('Estadísticas')}</h1>
      <p class="lead">{tr('Promedios por partido de la fase regular {v}. Pulsa una columna para ordenar.', { v: data?.season ?? '' })}{#if data?.through}{tr('{v}Datos oficiales de box score hasta el {through}.', { v: ' ', through: shortDate(data.through) })}{/if}</p>
    </div>
    {#if data?.seasons}
      <label class="season">{tr('Temporada')}
        <select bind:value={season} on:change={changeSeason}>
          {#each data.seasons as s, i}<option value={i === 0 ? '' : s}>{s}</option>{/each}
        </select>
      </label>
    {/if}
  </header>

  {#if data?.stale}<StaleNotice through={data.through} what={view === 'players' ? tr('Las estadísticas de jugadores') : tr('Las estadísticas de equipos')} detail={tr('Los promedios no incluyen los partidos jugados desde entonces. La clasificación se actualiza aparte.')} />{/if}
  <div class="bar">
    <div class="segment" role="tablist" aria-label={tr('Tipo de estadística')}>
      <button type="button" role="tab" aria-selected={view === 'players'} class:on={view === 'players'} on:click={() => setView('players')}>{tr('Jugadores')}</button>
      <button type="button" role="tab" aria-selected={view === 'teams'} class:on={view === 'teams'} on:click={() => setView('teams')}>{tr('Equipos')}</button>
    </div>
    <input type="search" bind:value={query} placeholder={view === 'players' ? tr('Buscar jugador…') : tr('Buscar equipo…')} aria-label={view === 'players' ? tr('Buscar jugador') : tr('Buscar equipo')} />
    {#if view === 'players'}
      <label class="select">{tr('Equipo')}
        <select bind:value={team}>
          <option value="all">{tr('Todos')}</option>
          {#each Object.entries(TEAMS).sort((a, b) => a[1][2].localeCompare(b[1][2])) as [code, t]}<option value={code}>{t[2]}</option>{/each}
        </select>
      </label>
    {/if}
  </div>

  {#if view === 'players'}
    <div class="quick" role="group" aria-label={tr('Líderes por estadística')}>
      {#each QUICK_STATS as k}
        {@const c = PLAYER_COLUMNS.find(x => x.key === k)}
        <button type="button" class:on={key === k} aria-pressed={key === k} on:click={() => { key = k; dir = 'desc'; limit = 50; }} title={tr(c.title)}>{tr(c.label)}</button>
      {/each}
    </div>
  {/if}

  {#if $nbaSeason.state === 'loading' || $nbaSeason.state === 'idle'}
    <div class="wait" role="status"><span class="sr">{tr('Cargando estadísticas oficiales…')}</span>{#each Array(10) as _}<i></i>{/each}</div>
  {:else if $nbaSeason.state === 'unavailable'}
    <div class="state"><p>{tr('No pudimos cargar las estadísticas. No mostramos cifras sin fuente.')}</p><button type="button" on:click={() => loadNbaSeason(season)}>{tr('Reintentar')}</button></div>
  {:else}
    {#if podium.length}
      {#key key}<ol class="podium" aria-label={tr('Líderes en {v}', { v: tr(col.title).toLowerCase() })}>
        {#each podium as p (p.id)}
          <li style={`--team:${backdrop(p.team)}`}><div class="fig"><PlayerFigure name={p.name} team={p.team} decorative /></div><b>{formatStat(col, p[key])}</b><span class="lead-name"><strong><a href={`/sports/nba/jugador/${p.id}`}>{p.name}</a></strong><small>{tr('{rank}º en {v}', { rank: p.rank, v: tr(col.title).toLowerCase() })}</small>{#if key !== 'gp'}<small>{tr('{n} partidos', { n: p.gp })}</small>{/if}</span></li>
        {/each}
      </ol>{/key}
    {/if}
    <p class="meta">
      <span><b>{ranked.length}</b> {tr('{v} · ordenado por', { v: view === 'players' ? tr('jugadores') : tr('equipos') })} <b title={tr(col.title)}>{tr(col.label)}</b> ({tr(col.title).toLowerCase()}), {dir === 'desc' ? tr('de mayor a menor') : tr('de menor a mayor')}</span>
      {#if qualifier}<span class="qual">{tr(qualifier[0] === 'fga' ? 'Mínimo {min} tiros de campo intentados por partido y {games} partidos jugados.' : qualifier[0] === 'fg3a' ? 'Mínimo {min} triples intentados por partido y {games} partidos jugados.' : 'Mínimo {min} tiros libres intentados por partido y {games} partidos jugados.', { min: num(qualifier[1]), games: Math.ceil(maxGp / 2) })}</span>{/if}
    </p>
    <!-- Scrollable region must be keyboard-focusable (WCAG 2.1.1; axe scrollable-region-focusable). -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="scroller" tabindex="0" role="region" aria-label={tr('Tabla de estadísticas')}>
      <table>
        <thead>
          <tr>
            <th class="rk" scope="col">#</th>
            <th class="name" scope="col">{view === 'players' ? tr('Jugador') : tr('Equipo')}</th>
            {#if view === 'players'}<th scope="col" title={tr('Equipo')}>{tr('EQ')}</th>{/if}
            {#each columns as c}
              <th scope="col" class:active={c.key === key} aria-sort={c.key === key ? (dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
                <button type="button" title={tr(c.title)} on:click={() => sort(c.key)}>{tr(c.label)}{#if c.key === key}<span aria-hidden="true">{dir === 'desc' ? '▼' : '▲'}</span>{/if}</button>
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each visible as r (view === 'players' ? r.id : r.team)}
            <tr>
              <td class="rk">{r.rank}</td>
              <th class="name" scope="row">
                <span class="team">{#if view === 'players'}<JerseyMark name={r.name} team={r.team} size={30} />{:else}<TeamMark team={r.team} size={32} />{/if}{#if view === 'players'}<a class="who" href={`/sports/nba/jugador/${r.id}`}>{r.name}</a>{:else}<span class="who">{r.name}</span>{/if}</span>
              </th>
              {#if view === 'players'}<td class="eq">{r.team}</td>{/if}
              {#each columns as c}<td class:active={c.key === key} class:pos={c.signed && r[c.key] > 0} class:neg={c.signed && r[c.key] < 0}>{formatStat(c, r[c.key])}</td>{/each}
            </tr>
          {:else}
            <tr><td colspan={columns.length + 3} class="empty">{tr('Ningún resultado coincide con la búsqueda.')}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if ranked.length > limit}
      <button type="button" class="more" on:click={() => (limit += 50)}>{tr('Mostrar 50 más ({v} restantes)', { v: ranked.length - limit })}</button>
    {/if}
    <p class="foot">{tr('Promedios por partido calculados con el box score oficial de cada partido ({source}). Los porcentajes salen de los totales de la temporada, como en las tablas oficiales. Pueden diferir en una décima por redondeo de minutos.', { source: data?.source ?? 'stats.nba.com' })}{' '}{tr('Dorsales: Wikipedia (CC BY-SA), {date}.', { date: longDay(jerseys.asOf) })}</p>
  {/if}
</section>

<style>
  .stats { max-width: 1320px; margin: auto; padding: 8px 24px 100px; color: var(--nio-ink); font-variant-numeric: tabular-nums; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; margin-bottom: 18px; }
  h1 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(34px, 4vw, 52px); line-height: .95; margin: 0 0 10px; }
  .lead { color: var(--nio-muted); max-width: 680px; margin: 0; line-height: 1.6; }
  .season, .select { display: grid; gap: 6px; font-size: 13px; color: var(--nio-muted); }
  select, input[type='search'] { min-height: var(--tap, 44px); padding: 0 12px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-surface); color: var(--nio-ink); font: inherit; font-size: 14px; text-transform: none; letter-spacing: 0; }
  .bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; margin-bottom: 12px; }
  .bar input[type='search'] { flex: 1 1 220px; max-width: 340px; }
  .segment { display: inline-flex; gap: 4px; padding: 4px; border-radius: 12px; border: 1px solid var(--nio-border); background: var(--nio-surface); }
  .segment button { min-height: var(--tap, 44px); padding: 0 16px; border-radius: 9px; border: 0; background: transparent; color: var(--nio-muted); font: inherit; font-weight: 700; font-size: 14px; cursor: pointer; }
  .segment button.on { background: var(--nio-selection); color: var(--nio-ink); box-shadow: inset 0 0 0 1px var(--nio-gold-border); }
  .quick { display: flex; gap: 24px; margin: 6px 0 18px; overflow-x: auto; scrollbar-width: none; }
  .quick::-webkit-scrollbar { display: none; }
  .podium { list-style: none; margin: 0 0 24px; padding: 0; display: grid; grid-template-columns: 1.35fr 1fr 1fr; gap: 14px; }
  .podium li { position: relative; isolation: isolate; overflow: hidden; display: grid; align-content: end; gap: 10px; min-height: 250px; padding: 20px 22px; border-radius: 20px; background: radial-gradient(90% 120% at 82% 30%, color-mix(in srgb, var(--team) 90%, #fff), color-mix(in srgb, var(--team) 44%, #0a0c10) 62%, color-mix(in srgb, var(--team) 22%, #0a0c10)); color: #fff; animation: up .45s var(--ease-out) both; }
  .podium li:nth-child(2) { animation-delay: .07s; } .podium li:nth-child(3) { animation-delay: .14s; }
  @keyframes up { from { opacity: 0; transform: translateY(16px); } }
  .podium li::before { content: ''; position: absolute; z-index: -1; inset: 0; background: linear-gradient(90deg, rgba(10, 12, 16, .82), rgba(10, 12, 16, .5) 42%, transparent 66%); }
  .podium li:first-child::after { content: ''; position: absolute; inset: 0; z-index: -1; background: #f5c04a; clip-path: polygon(calc(52% - 1.5px) 0, calc(52% + 1.5px) 0, calc(40% + 1.5px) 100%, calc(40% - 1.5px) 100%); }
  .fig { position: absolute; z-index: -2; right: -30px; bottom: -34px; width: 256px; }
  .podium li:first-child .fig { right: 0; width: 256px; }
  .podium b { font-family: var(--font-display); font-weight: 800; font-size: 72px; line-height: .8; }
  .podium li:first-child b { font-size: 108px; }
  .who { display: inline-flex; align-items: center; min-height: 44px; }
  a.who, .lead-name a { color: inherit; text-decoration: none; } a.who:hover, .lead-name a:hover { color: var(--nio-accent); }
  .lead-name a { display: inline-block; }
  .lead-name { display: grid; gap: 2px; min-width: 0; max-width: 56%; }
  .podium strong { font-size: 17px; line-height: 1.25; font-weight: 600; }
  .podium small { font-size: 13px; color: rgba(255, 255, 255, .86); }
  .quick button { position: relative; flex: none; min-height: var(--tap, 44px); padding: 0 1px; border: 0; background: none; color: var(--nio-muted); font: 700 24px/1 var(--font-display); cursor: pointer; transition: color .18s; }
  .quick button:hover { color: var(--nio-ink); }
  .quick button.on { color: var(--nio-ink); }
  .quick button.on::after { content: ''; position: absolute; left: 0; right: 0; bottom: 2px; height: 3px; border-radius: 2px; background: var(--nio-gold); }
  button:focus-visible, select:focus-visible, input:focus-visible, .scroller:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  .meta { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 16px; margin: 0 0 8px; font-size: 13px; color: var(--nio-muted); }
  .meta b { color: var(--nio-ink); }
  .qual { color: var(--nio-accent); }
  .scroller { overflow-x: auto; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); }
  table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 14px; }
  th, td { padding: 10px 8px; text-align: right; white-space: nowrap; border-bottom: 1px solid var(--nio-border); }
  thead th { position: sticky; top: 0; padding-top: 0; padding-bottom: 0; background: var(--nio-raised); color: var(--nio-muted); font-size: 12px; font-weight: 600; z-index: 1; }
  thead th button { all: unset; cursor: pointer; display: inline-flex; gap: 3px; align-items: center; justify-content: flex-end; min-height: var(--tap, 44px); min-width: var(--tap, 44px); box-sizing: border-box; }
  thead th button:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; border-radius: 4px; }
  thead th.active { color: var(--nio-ink); box-shadow: inset 0 3px var(--nio-gold); }
  thead th span { font-size: 8px; color: var(--nio-accent); }
  td.active { background: var(--nio-gold-soft); color: var(--nio-ink); font-weight: 700; }
  .rk { width: 36px; text-align: center; color: var(--nio-muted); }
  .name { text-align: left; font-weight: 600; color: var(--nio-ink); }
  tbody th.name { font-weight: 600; }
  /* Rank and name stay visible while scrolling sideways. */
  .rk, .name { position: sticky; background: var(--nio-surface); z-index: 2; }
  .rk { left: 0; box-sizing: border-box; width: 36px; min-width: 36px; }
  .name + td { padding-left: 12px; }
  .name { left: 36px; min-width: 150px; box-shadow: 1px 0 var(--nio-border); }
  thead .rk, thead .name { background: var(--nio-raised); z-index: 3; }
  tbody tr:hover td, tbody tr:hover th { background: var(--nio-raised); }
  .team { vertical-align: middle; display: inline-flex; align-items: center; gap: 8px; }
  .eq { font-family: var(--font-display); font-weight: 700; font-size: 16px; }
  .pos { color: var(--nio-hit); }
  .neg { color: var(--nio-miss); }
  .empty { text-align: center; color: var(--nio-muted); padding: 24px; }
  .more { margin: 14px auto 0; display: block; min-height: var(--tap, 44px); padding: 0 18px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-raised); color: var(--nio-ink); font: inherit; font-weight: 700; cursor: pointer; }
  .state { color: var(--nio-muted); margin: 24px 0; }
  .state button { margin-top: 10px; min-height: var(--tap, 44px); padding: 0 16px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-raised); color: var(--nio-ink); font: inherit; font-weight: 600; cursor: pointer; }
  .foot { margin: 14px 0 0; font-size: 13px; max-width: 860px; color: var(--nio-muted); line-height: 1.55; }
  @media (max-width: 860px) {
    .podium { grid-template-columns: 1fr 1fr; }
    .podium li { padding: 16px; }
    .podium li:first-child { grid-column: 1 / -1; min-height: 210px; } .podium li:first-child b { font-size: 76px; } .podium li:first-child .fig { width: 212px; right: -22px; bottom: -26px; }
    .podium li:not(:first-child) { min-height: 286px; } .podium li:not(:first-child) b { font-size: 48px; } .podium li:not(:first-child) .fig { width: 170px; right: auto; left: calc(50% - 85px); bottom: 98px; }
    .podium li:not(:first-child)::before { background: linear-gradient(0deg, rgba(10, 12, 16, .94) 34%, transparent 56%); }
    .podium li:not(:first-child) .lead-name { max-width: none; }
  }
  @media (max-width: 640px) { .quick { margin-inline: -16px; padding-inline: 16px; } .lead { display: none; } h1 { margin: 0; } .bar .select { flex: 1; } .stats { padding: 10px 16px 100px; } .name { min-width: 120px; } th, td { padding: 9px 6px; } }
  .wait { display: grid; gap: 10px; }
  .wait i { height: 46px; border-radius: 10px; background: linear-gradient(100deg, var(--nio-surface) 30%, var(--nio-raised) 50%, var(--nio-surface) 70%) 0 0 / 220% 100%; animation: shimmer 1.4s linear infinite; }
  @keyframes shimmer { from { background-position: 110% 0; } to { background-position: -110% 0; } }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  @media (max-width: 560px) { .bar input[type='search'] { flex-basis: 100%; max-width: none; } }
  @media (prefers-reduced-motion: reduce) { .wait i, .podium li { animation: none; } }
</style>
