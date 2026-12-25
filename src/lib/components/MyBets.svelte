<script>
  // Saved bets: what is in play, followed minute by minute, and every settled one.
  import { tr, trn, num, pct, usd } from '$lib/i18n';
  import { onMount, onDestroy } from 'svelte';
  import { userId, authLoading } from '$lib/stores/auth.js';
  import { authenticatedFetch } from '$lib/services/authenticated-fetch.js';
  import { createBankrollWorkspace } from '$lib/bankroll/workspace.js';
  import { bankrollMetrics } from '$lib/bankroll/metrics.js';
  import { followBets } from '$lib/bankroll/follow.js';
  import { MARKETS } from '$lib/bankroll/picks.js';
  import BetRow from './BetRow.svelte';

  const workspace = createBankrollWorkspace({ session: userId, request: authenticatedFetch, example: null });
  onMount(() => { workspace.start(); return followBets(workspace); });
  onDestroy(workspace.destroy);

  const PAGE = 25;
  let status = 'all', origin = 'all', shown = PAGE;
  $: ({ data, loading, saving, failure } = $workspace);
  $: pending = data?.tickets || [];
  $: history = data?.history || [];
  const fits = (t, id) => id === 'all' || (id === 'null' ? ['push', 'void'].includes(t.status) : t.status === id);
  const from = (t, id) => id === 'all' || (id === 'signal' ? t.pick?.source === 'signal' : t.pick?.source !== 'signal');
  $: pool = history.filter(t => from(t, origin));
  $: open = pending.filter(t => from(t, origin));
  $: list = pool.filter(t => fits(t, status));
  $: status, origin, (shown = PAGE);
  $: totals = bankrollMetrics(pool);
  $: FILTERS = [['all', tr('Todas'), pool.length], ['win', tr('Ganadas'), totals.won], ['loss', tr('Perdidas'), totals.lost], ['null', tr('Nulas'), totals.push + totals.void]];
  const ORIGINS = [['all', tr('Todas')], ['signal', tr('Desde señales')], ['other', tr('Elegidas por ti')]];
  const signed = minor => `${minor > 0 ? '+' : minor < 0 ? '−' : ''}${usd(Math.abs(minor) / 100)}`;
  $: markets = Object.entries(Object.groupBy ? Object.groupBy(pool, t => t.pick?.market ?? 'manual') : pool.reduce((o, t) => { (o[t.pick?.market ?? 'manual'] ??= []).push(t); return o; }, {}))
    .map(([id, tickets]) => ({ id, label: id === 'manual' ? tr('Anotadas a mano') : tr(MARKETS[id]), m: bankrollMetrics(tickets) })).filter(x => x.m.decided).sort((a, b) => b.m.decided - a.m.decided);
  const result = t => outcome => workspace.transact(t.status === 'pending'
    ? { type: 'settle', amountMinor: 0, ticketId: t.id, outcome, note: t.note } : { type: 'correct', amountMinor: 0, ticketId: t.id, outcome });
</script>

{#if loading || $authLoading}<div role="status"><span class="sr">{tr('Consultando tus apuestas…')}</span><i class="wait"></i><i class="wait tall"></i></div>
{:else if !data}
  <div class="panel"><h2>{$userId ? tr('No pudimos cargar tus apuestas') : tr('Tus apuestas, en un solo lugar')}</h2><p class="quiet">{$userId ? failure : tr('Inicia sesión para guardar apuestas y ver sus resultados.')}</p>
    {#if $userId}<button type="button" on:click={workspace.load}>{tr('Reintentar')}</button>{:else}<a class="primary" href="/login?next=/apuestas">{tr('Iniciar sesión')}</a>{/if}</div>
{:else if !pending.length && !history.length}
  <div class="panel"><h2>{tr('Todavía no has guardado ninguna')}</h2><p class="quiet">{tr('Abre una señal, una prop o un partido, pulsa «Guardar apuesta» y escribe tu importe y tu cuota. El resultado y tu saldo se actualizan solos.')}</p>
    <div class="row"><a class="primary" href="/predictions">{tr('Ver las señales de hoy')}</a><a class="ghost" href="/sports/nba/puntos">{tr('Mercado de puntos')}</a></div></div>
{:else}
  {#if failure}<p class="alert" role="alert">{failure}</p>{/if}
  <div class="chips origin" role="group" aria-label={tr('Origen')}>{#each ORIGINS as [id, label]}<button type="button" class:on={origin === id} aria-pressed={origin === id} on:click={() => (origin = id)}>{label}</button>{/each}</div>
  <dl class="strip">
    <div><dt>{tr('Resultado')}</dt><dd class:good={totals.profitMinor > 0} class:bad={totals.profitMinor < 0}>{signed(totals.profitMinor)}</dd></div>
    <div><dt>{tr('Ganadas y perdidas')}</dt><dd>{totals.won}–{totals.lost}</dd></div>
    <div><dt>{tr('Acierto')}</dt><dd>{totals.hitRate == null ? '—' : pct(totals.hitRate, 0)}</dd></div>
    <div><dt>{tr('Yield, beneficio por dólar apostado')}</dt><dd>{totals.yield == null ? '—' : pct(totals.yield)}</dd></div>
    <div><dt>{tr('Cuota media')}</dt><dd>{totals.averageOdds == null ? '—' : num(totals.averageOdds, 2, 2)}</dd></div>
  </dl>
  {#if totals.decided && !totals.conclusive}<p class="small">{tr('Con menos de 30 apuestas decididas, estas cifras son orientativas.')}</p>{/if}

  <section class="panel" aria-labelledby="open-bets"><div class="head"><h2 id="open-bets" class="slash">{tr('En juego')}</h2><span>{open.length ? tr('{stake} comprometidos', { stake: usd(open.reduce((s, t) => s + Number(t.stake_minor), 0) / 100) }) : ''}</span></div>
    {#each open as t (t.id)}<BetRow ticket={t} live={data.live?.[t.id]} disabled={saving} onResult={result(t)} />{:else}<p class="quiet">{tr('No tienes apuestas en juego.')}</p>{/each}
  </section>

  <section class="panel" aria-labelledby="closed-bets"><div class="head"><h2 id="closed-bets" class="slash">{tr('Historial')}</h2>
    <div class="chips" role="group" aria-label={tr('Resultado')}>{#each FILTERS as [id, label, n]}<button type="button" class:on={status === id} aria-pressed={status === id} on:click={() => (status = id)}>{label} <small>{n}</small></button>{/each}</div></div>
    {#each list.slice(0, shown) as t (t.id)}<BetRow ticket={t} disabled={saving} onResult={result(t)} />{:else}<p class="quiet">{tr('No hay apuestas con ese resultado.')}</p>{/each}
    {#if list.length > shown}<button type="button" class="more" on:click={() => (shown += PAGE)}>{trn(list.length - shown, 'Ver {n} más', 'Ver {n} más')}</button>{/if}
  </section>

  {#if markets.length > 1}
    <section class="panel" aria-labelledby="by-market"><h2 id="by-market" class="slash">{tr('Por mercado')}</h2>
      <table><thead><tr><th scope="col">{tr('Mercado')}</th><th scope="col">{tr('Ganadas y perdidas')}</th><th scope="col">{tr('Resultado')}</th></tr></thead>
        <tbody>{#each markets as { id, label, m } (id)}<tr><th scope="row">{label}</th><td>{m.won}–{m.lost}</td><td class:good={m.profitMinor > 0} class:bad={m.profitMinor < 0}>{signed(m.profitMinor)}</td></tr>{/each}</tbody></table>
    </section>
  {/if}
{/if}

<style>
  .panel { min-width: 0; margin: 24px 0 0; padding: 26px 28px; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); }
  .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px 20px; margin-bottom: 18px; } .head > span { font-size: 14px; color: var(--nio-muted); }
  h2 { margin: 0; font-size: 26px; line-height: 1; }
  .quiet { margin: 14px 0 20px; max-width: 62ch; font-size: 15px; line-height: 1.6; color: var(--nio-muted); } .head + .quiet { margin: 0; }
  .row { display: flex; flex-wrap: wrap; gap: 10px; }
  button, .primary, .ghost { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 46px; padding: 0 16px; border: 1px solid var(--nio-border); border-radius: 12px; background: none; color: var(--nio-ink); font: 600 14px/1 var(--font-sans); text-decoration: none; cursor: pointer; }
  .primary { border-color: transparent; background: var(--nio-action); color: var(--nio-action-ink); font-weight: 700; }
  button:focus-visible, a:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; } .chips .on { background: var(--nio-selection); border-color: var(--nio-gold-border); } .chips small { color: var(--nio-muted); font-weight: 500; }
  .strip { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); margin: 0; padding: 26px 0 8px; font-variant-numeric: tabular-nums; }
  .strip div { display: flex; flex-direction: column; justify-content: space-between; gap: 4px; padding: 0 18px; } .strip div:first-child { padding-left: 0; } .strip div + div { border-left: 1px solid var(--nio-border); }
  dt { font-size: 13px; line-height: 1.4; color: var(--nio-muted); } dd { margin: 0; font-family: var(--font-display); font-weight: 700; font-size: 32px; line-height: 1.05; white-space: nowrap; }
  .good { color: var(--nio-hit); } .bad { color: var(--nio-miss); }
  .small { margin: 10px 0 0; font-size: 13px; color: var(--nio-muted); }
  .alert { margin: 0 0 16px; padding: 12px 16px; border-left: 3px solid var(--nio-miss); border-radius: 4px 12px 12px 4px; background: var(--nio-surface); font-size: 14px; }
  .more { width: 100%; margin-top: 10px; }
  table { width: 100%; margin-top: 16px; border-collapse: collapse; font-size: 15px; font-variant-numeric: tabular-nums; } th, td { padding: 12px 0; border-top: 1px solid var(--nio-border); text-align: right; font-weight: 500; } thead th { border: 0; font-size: 13px; color: var(--nio-muted); } tr > :nth-child(n + 2) { padding-left: 16px; } tr > :first-child { text-align: left; } td:last-child { font-weight: 600; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .wait { display: block; height: 80px; margin-bottom: 20px; border-radius: 20px; background: linear-gradient(100deg, var(--nio-surface) 30%, var(--nio-raised) 50%, var(--nio-surface) 70%) 0 0 / 220% 100%; animation: shimmer 1.4s linear infinite; } .wait.tall { height: 320px; }
  @keyframes shimmer { from { background-position: 110% 0; } to { background-position: -110% 0; } }
  @media (max-width: 860px) { .strip { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px 0; } .strip div:nth-child(odd) { padding-left: 0; border-left: 0; } .strip div:last-child { grid-column: 1 / -1; } }
  @media (max-width: 640px) { .panel { padding: 20px 18px; } .head .chips { display: grid; grid-template-columns: 1fr 1fr; width: 100%; } }
  @media (prefers-reduced-motion: reduce) { .wait { animation: none; } }
</style>
