<script>
  import { num, tr } from '$lib/i18n';
  import { STATS, defenseFor, defenseForPosition, sided, splitRate, teammateSplit } from '$lib/nba/props.js';
  import HitTiles from './HitTiles.svelte';
  import ProLock from './ProLock.svelte';
  // The same prop under each circumstance: venue, rival, minutes and a missing teammate.
  export let stat = 'pts';
  export let line = 0;
  export let side = 'over';
  /** Full history from toGame(), 'loading', 'error' or 'locked'. */
  export let history = 'loading';
  export let mates = null;
  /** Rival of the next game; null when there is none. */
  export let opponent = null;
  export let position = null;
  export let defense = null;
  export let defenseByPosition = null;

  let mateId = '';
  $: hist = Array.isArray(history) ? history : null;
  $: label = tr(STATS[stat].label).toLowerCase();
  $: def = opponent ? defenseFor(defense, opponent, stat) : null;
  $: posDef = opponent ? defenseForPosition(defenseByPosition, opponent, position, stat) : null;
  $: circumstances = [[tr('Local'), g => g.home], [tr('Visitante'), g => !g.home], ...(opponent ? [[`vs ${opponent}`, g => g.opponent === opponent]] : []), ['30+ min', g => g.minutes >= 30]];
  $: tiles = hist ? circumstances.map(([name, fn]) => ({ label: name, h: sided(splitRate(hist, stat, line, fn), side) })) : [];
  $: mate = mates?.find(m => String(m.id) === mateId);
  $: split = mate && hist ? teammateSplit(hist, stat, line, mate) : null;
</script>

<div class="context">
  {#if def}
    <p class="def-line"><b>{tr('Defensa de {opp}:', { opp: opponent })}</b> {tr('permite {value} {v} por partido · puesto', { value: num(def.value), v: label })} <b class:good={def.rank <= 10} class:bad={def.rank > def.of - 10}>{tr('{rank}º de {of}', { rank: def.rank, of: def.of })}</b> {tr('(1 = permite más) · {games} partidos esta temporada.', { games: def.games })}</p>
  {/if}
  {#if posDef}
    <p class="def-line"><b>{tr('Contra {label} ({position}):', { label: tr(posDef.label), position })}</b> {tr('{opp} permite {value} {v} por partido · puesto', { opp: opponent, value: num(posDef.value), v: label })} <b class:good={posDef.rank <= 10} class:bad={posDef.rank > posDef.of - 10}>{tr('{rank}º de {of}', { rank: posDef.rank, of: posDef.of })}</b> {tr('· {games} partidos{v}. Posición oficial de stats.nba.com.', { games: posDef.games, v: posDef.games < 8 ? tr(' (muestra aún corta)') : '' })}</p>
  {/if}
  {#if history === 'loading'}
    <p class="muted" role="status">{tr('Cargando historial completo…')}</p>
  {:else if history === 'error'}
    <p class="muted">{tr('No se pudo cargar el historial completo.')}</p>
  {:else if history === 'locked'}
    <ProLock title={tr('Historial completo del jugador.')} text={tr('Local, visitante, contra este rival y con o sin un compañero.')} />
  {:else if hist}
    <HitTiles {tiles} compact />
    {#if mates?.length}
      <div class="mate">
        <label>{tr('Sin compañero')}
          <select bind:value={mateId}>
            <option value="">{tr('Elegir compañero…')}</option>
            {#each mates as m}<option value={String(m.id)}>{tr('{name} · {minutes} min · faltó a {missed}', { name: m.name, minutes: num(m.minutes), missed: m.missed })}</option>{/each}
          </select>
        </label>
        {#if split}
          <HitTiles compact tiles={[{ label: tr('Sin {name}', { name: mate.name }), h: sided(split.without, side) }, { label: tr('Con {name}', { name: mate.name }), h: sided(split.with, side) }]} />
          <p class="muted">{tr('{v}Temporada {season} con {team}. Cuenta como ausente si no tiene estadísticas en ese partido (lesión, descanso o decisión técnica; la fuente no distingue el motivo). Solo se listan compañeros habituales.', { v: split.without.n < 5 ? tr('Muestra pequeña: menos de 5 partidos sin él, no es concluyente. ') : '', season: mate.season, team: mate.team })}</p>
        {/if}
      </div>
    {/if}
    <p class="muted">{tr('Divisiones sobre {n} partidos guardados (temporadas {seasons}).', { n: hist.length, seasons: [...new Set(hist.map(g => g.season))].join(tr(' y ')) })}</p>
  {/if}
</div>

<style>
  .context { margin: 0 0 16px; display: grid; gap: 10px; }
  .def-line { margin: 0; font-size: 13px; line-height: 1.55; color: var(--nio-muted); }
  .def-line b { color: var(--nio-ink); }
  .def-line .good { color: var(--nio-hit); }
  .def-line .bad { color: var(--nio-miss); }
  .muted { margin: 0; font-size: 13px; line-height: 1.55; color: var(--nio-muted); }
  .mate { margin: 12px 0 4px; display: grid; gap: 8px; }
  label { display: grid; gap: 6px; font-size: 13px; font-weight: 600; color: var(--nio-muted); }
  select { width: 100%; min-height: var(--tap, 44px); padding: 0 12px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-surface); color: var(--nio-ink); font: 500 14px var(--font-sans); }
</style>
