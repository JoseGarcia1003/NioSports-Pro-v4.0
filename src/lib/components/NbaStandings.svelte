<script>
  import { tr, intlTag } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { nbaSeason, loadNbaSeason } from '$lib/stores/nba-season.js';
  import StaleNotice from './StaleNotice.svelte';
  import { teamStyle } from '$lib/product/teams.js';
  import { teamBright } from '$lib/product/duel.js';

  // Conference standings computed from official box scores.
  let conf = 'both';
  let season = '';
  onMount(() => loadNbaSeason());

  const shortDate = d => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString(intlTag(), { day: 'numeric', month: 'long' }) : '—');
  const pctText = v => (v >= 1 ? '1.000' : v.toFixed(3).replace(/^0/, ''));
  const gbText = v => (v === 0 ? '—' : v.toLocaleString(intlTag(), { maximumFractionDigits: 1 }));
  const num = v => (v == null ? '—' : v.toLocaleString(intlTag(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const signed = v => (v == null ? '—' : `${v > 0 ? '+' : ''}${num(v)}`);
  $: data = $nbaSeason.data;
  $: through = data?.standingsThrough ?? data?.through ?? null;
  $: stale = data?.standingsStale === true;
  $: groups = data ? [['E', tr('Conferencia Este')], ['W', tr('Conferencia Oeste')]].filter(([c]) => conf === 'both' || conf === c) : [];
</script>

<section class="standings" aria-labelledby="standings-title">
  <header class="head">
    <div>
      <h1 id="standings-title">{tr('Clasificación')}</h1>
      <p class="lead">{tr('Fase regular {v}, por conferencia.', { v: data?.season ?? '' })}{#if through}{tr('{v}Resultados hasta el {through}', { v: ' ', through: shortDate(through) })}{#if data.standingsSource}{' '}({data.standingsSource}){/if}.{/if}</p>
    </div>
    <div class="tools">
      <div class="segment" role="group" aria-label={tr('Conferencia')}>
        {#each [['both', tr('Ambas')], ['E', tr('Este')], ['W', tr('Oeste')]] as [id, label]}
          <button type="button" class:on={conf === id} aria-pressed={conf === id} on:click={() => (conf = id)}>{label}</button>
        {/each}
      </div>
      {#if data?.seasons}
        <label class="season">{tr('Temporada')}
          <select bind:value={season} on:change={() => loadNbaSeason(season)}>
            {#each data.seasons as s, i}<option value={i === 0 ? '' : s}>{s}</option>{/each}
          </select>
        </label>
      {/if}
    </div>
  </header>

  {#if $nbaSeason.state === 'loading' || $nbaSeason.state === 'idle'}
    <div class="wait" role="status"><span class="sr">{tr('Cargando clasificación…')}</span>{#each Array(12) as _}<i></i>{/each}</div>
  {:else if $nbaSeason.state === 'unavailable'}
    <div class="state"><p>{tr('No pudimos cargar la clasificación. No mostramos datos sin fuente.')}</p><button type="button" on:click={() => loadNbaSeason(season)}>{tr('Reintentar')}</button></div>
  {:else}
    {#if stale}<StaleNotice {through} what={tr('Las posiciones')} detail={tr('Faltan los partidos jugados desde entonces.')} />{/if}
    <div class="grid" class:single={conf !== 'both'}>
      {#each groups as [c, title]}
        <section class="conf" aria-labelledby={`conf-${c}`}>
          <h2 id={`conf-${c}`} class="slash">{title}</h2>
          <!-- Scrollable region must be keyboard-focusable (WCAG 2.1.1; axe scrollable-region-focusable). -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="scroller" tabindex="0" role="region" aria-label={tr('Tabla de la {v}', { v: title.toLowerCase() })}>
            <table>
              <thead>
                <tr>
                  <th class="rk" scope="col">#</th><th class="name" scope="col">{tr('Equipo')}</th>
                  <th scope="col" title={tr('Ganados')}>{tr('G')}</th><th scope="col" title={tr('Perdidos')}>{tr('P')}</th><th scope="col" title={tr('Porcentaje de victorias')}>{tr('%V')}</th>
                  <th scope="col" title={tr('Partidos de diferencia con el líder')}>{tr('DIF. P')}</th><th scope="col" title={tr('Balance contra equipos de la conferencia')}>{tr('CONF')}</th>
                  <th scope="col" title={tr('Balance como local')}>{tr('LOCAL')}</th><th scope="col" title={tr('Balance como visitante')}>{tr('VISIT.')}</th>
                  <th scope="col" title={tr('Últimos 10 partidos')}>{tr('ÚLT. 10')}</th><th scope="col" title={tr('Racha actual: G ganados, P perdidos')}>{tr('RACHA')}</th>
                  <th scope="col" title={tr('Puntos anotados por partido')}>PTS</th><th scope="col" title={tr('Puntos permitidos por partido')}>{tr('RIV')}</th><th scope="col" title={tr('Diferencia de puntos por partido')}>{tr('DIF')}</th>
                </tr>
              </thead>
              <tbody>
                {#each data.standings[c] as t (t.team)}
                  <tr class:cut-po={t.rank === 6} class:cut-pi={t.rank === 10}>
                    <td class="rk">{t.rank}</td>
                    <th class="name" scope="row"><span class="team"><i class="badge" style={teamStyle(t.team)}>{t.team}</i><span class="tname">{t.name}</span></span></th>
                    <td>{t.w}</td><td>{t.l}</td><td class="strong"><span class="wp" style={`--n:${t.winPct};--team:${teamBright(t.team)}`}>{pctText(t.winPct)}</span></td><td>{gbText(t.gb)}</td>
                    <td>{t.confRecord}</td><td>{t.home}</td><td>{t.away}</td><td>{t.last10}</td>
                    <td class:win={t.streak.startsWith('G')} class:loss={t.streak.startsWith('P')}>{t.streak ? `${tr(t.streak[0])}${t.streak.slice(1)}` : '—'}</td>
                    <td>{num(t.ppg)}</td><td>{num(t.oppPpg)}</td><td class:win={t.diff > 0} class:loss={t.diff < 0}>{signed(t.diff)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </section>
      {/each}
    </div>
    <p class="legend"><span class="po"></span> {tr('Puestos 1–6: playoffs directos ·')} <span class="pi"></span> {tr('7–10: torneo play-in. Orden por % de victorias; empates resueltos por diferencia de puntos (desempate simplificado: los criterios oficiales de la NBA son más amplios).')}</p>
  {/if}
</section>

<style>
  .standings { max-width: 1320px; margin: auto; padding: 8px 24px 100px; color: var(--nio-ink); font-variant-numeric: tabular-nums; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; margin-bottom: 18px; }
  h1 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(34px, 4vw, 52px); line-height: .95; margin: 0 0 10px; }
  h2 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 26px; line-height: 1; margin: 0 0 14px; }
  .wp { display: inline-flex; align-items: center; justify-content: flex-end; gap: 10px; }
  .wp::before { content: ''; width: 56px; height: 5px; border-radius: 3px; background: linear-gradient(90deg, var(--team) calc(var(--n) * 100%), var(--nio-border) 0); }
  .lead { color: var(--nio-muted); max-width: 640px; margin: 0; line-height: 1.6; }
  .tools { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; }
  .season { display: grid; gap: 6px; font-size: 13px; color: var(--nio-muted); }
  select { min-height: var(--tap, 44px); padding: 0 12px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-surface); color: var(--nio-ink); font: inherit; font-size: 14px; }
  .segment { display: inline-flex; gap: 4px; padding: 4px; border-radius: 12px; border: 1px solid var(--nio-border); background: var(--nio-surface); }
  .segment button { min-height: var(--tap, 44px); padding: 0 14px; border-radius: 9px; border: 0; background: transparent; color: var(--nio-muted); font: inherit; font-weight: 700; font-size: 13px; cursor: pointer; }
  .segment button.on { background: var(--nio-selection); color: var(--nio-ink); box-shadow: inset 0 0 0 1px var(--nio-gold-border); }
  button:focus-visible, select:focus-visible, .scroller:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  .grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 36px; }
  .conf { min-width: 0; }
  .scroller { overflow-x: auto; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); }
  table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 14px; }
  th, td { padding: 10px 8px; text-align: right; white-space: nowrap; border-bottom: 1px solid var(--nio-border); }
  thead th { background: var(--nio-raised); color: var(--nio-muted); font-size: 12px; font-weight: 600; }
  .rk { width: 32px; text-align: center; color: var(--nio-muted); }
  .name { text-align: left; font-weight: 600; min-width: 190px; }
  .rk, .name { position: sticky; background: var(--nio-surface); z-index: 1; }
  .rk { left: 0; }
  .name { left: 32px; box-shadow: 1px 0 var(--nio-border); }
  thead .rk, thead .name { background: var(--nio-raised); z-index: 2; }
  .team { display: inline-flex; align-items: center; gap: 8px; }
  .badge { display: inline-grid; place-items: center; width: 38px; height: 22px; border-radius: 5px; background: var(--team); color: var(--team-ink, #fff); font-style: normal; font-family: var(--font-display); font-weight: 700; font-size: 12px; letter-spacing: .04em; box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); flex: none; }
  .name + td, .name + th { padding-left: 14px; }
  .strong { font-weight: 700; }
  .win { color: var(--nio-hit); font-weight: 700; }
  .loss { color: var(--nio-miss); font-weight: 700; }
  tr.cut-po td, tr.cut-po th { border-bottom: 2px solid var(--nio-gold); }
  tr.cut-pi td, tr.cut-pi th { border-bottom: 2px dashed var(--nio-muted); }
  tbody tr:hover td, tbody tr:hover th { background: var(--nio-raised); }
  .legend { margin: 16px 0 0; font-size: 13px; color: var(--nio-muted); line-height: 1.6; }
  .legend span { display: inline-block; width: 18px; height: 0; vertical-align: middle; margin-right: 4px; }
  .legend .po { border-top: 2px solid var(--nio-gold); }
  .legend .pi { border-top: 2px dashed var(--nio-muted); margin-left: 6px; }
  .state { color: var(--nio-muted); margin: 24px 0; }
  .state button { margin-top: 10px; min-height: var(--tap, 44px); padding: 0 16px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-raised); color: var(--nio-ink); font: inherit; font-weight: 600; cursor: pointer; }
  @media (max-width: 640px) { .lead { display: none; } h1 { margin: 0; } .standings { padding: 10px 16px 100px; } .name { min-width: 76px; } .tname { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; } th, td { padding: 9px 6px; } }
  .wait { display: grid; gap: 10px; }
  .wait i { height: 46px; border-radius: 10px; background: linear-gradient(100deg, var(--nio-surface) 30%, var(--nio-raised) 50%, var(--nio-surface) 70%) 0 0 / 220% 100%; animation: shimmer 1.4s linear infinite; }
  @keyframes shimmer { from { background-position: 110% 0; } to { background-position: -110% 0; } }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  @media (prefers-reduced-motion: reduce) { .wait i { animation: none; } }
</style>
