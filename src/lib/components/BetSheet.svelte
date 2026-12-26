<script>
  // Records a bet the member is placing at a sportsbook: what, how much and at
  // which price. NioSports never sends bets; the server checks the pick and the
  // limits, and settles it later from the final result.
  import { tr, num, pct, usd, percentSign, clock } from '$lib/i18n';
  import { onDestroy, onMount, tick } from 'svelte';
  import { X, Check } from 'lucide-svelte';
  import { userId } from '$lib/stores/auth.js';
  import { authenticatedFetch } from '$lib/services/authenticated-fetch.js';
  import { createBankrollWorkspace } from '$lib/bankroll/workspace.js';
  import { stakePlan } from '$lib/bankroll/stake-plan.js';
  import { pickTitle, samePick, MARKETS } from '$lib/bankroll/picks.js';

  /** Selection with its display data: { market, gameId, day, tipoff, home, visitor, ... } (see bankroll/picks.js). */
  export let draft;
  /** Other markets the member may switch to; only the game board offers them. */
  export let markets = null;
  export let onClose = () => {};
  export let onSaved = () => {};

  const workspace = createBankrollWorkspace({ session: userId, request: authenticatedFetch, example: null });
  let dialog, opener, amount = '', odds = '', saved = null, pick = { ...draft }, lineText = '';
  const show = v => (v == null ? '' : num(v).replace(/[^\d.,-]/g, ''));
  lineText = show(pick.line);
  onMount(async () => {
    opener = document.activeElement;
    workspace.start();
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
    await tick();
    dialog.querySelector('#bet-amount')?.focus();
  });
  onDestroy(() => { workspace.destroy(); opener?.focus?.({ preventScroll: true }); });

  const decimal = text => { const t = String(text).trim().replace(',', '.').replace('−', '-'); return /^[-+]?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };
  const money = minor => usd(minor / 100);
  $: ({ data, loading, saving, failure } = $workspace);
  $: available = Number(data?.wallet?.available_minor || 0);
  $: amountMinor = /^\d+([.,]\d{1,2})?$/.test(amount.trim()) ? Math.round(decimal(amount) * 100) : 0;
  $: price = decimal(odds);
  $: hasLine = pick.market !== 'winner';
  $: line = decimal(lineText);
  $: lineOk = !hasLine || (Number.isInteger(line * 2) && (pick.market === 'spread' || line >= 0));
  $: selection = { ...pick, line: hasLine ? line : undefined };
  $: plan = amountMinor && amountMinor <= available ? stakePlan(available, amountMinor / available * 100, price) : null;
  $: already = lineOk ? (data?.tickets || []).filter(t => samePick(t.pick, selection)) : [];
  $: ready = plan && lineOk && !saving && !loading;
  const share = p => { amount = (Math.floor(available * p / 100) / 100).toFixed(2); };

  function choose(id) {
    const m = markets.find(x => x.id === id);
    pick = { ...draft, side: pick.side ?? 'over', ...m.pick };
    lineText = show(m.pick.line);
  }
  $: chosen = markets?.find(m => m.pick.market === pick.market && (m.pick.team ?? null) === (pick.team ?? null))?.id;

  async function submit() {
    if (!ready) return;
    const { market, gameId, day, source, playerId, stat, team, period, side } = selection;
    const ok = await workspace.transact({ type: 'stake', amountMinor, odds: price, pick: { market, gameId, day, source, playerId, stat, team, period, side, line: selection.line } });
    if (ok) { saved = { title: pickTitle(selection), amountMinor, price, balance: Number($workspace.data?.wallet?.available_minor || 0) }; onSaved(selection); await tick(); dialog.querySelector('.done a')?.focus(); }
  }
</script>

<dialog bind:this={dialog} aria-labelledby="bet-title" on:close={onClose} on:click={e => { if (e.target === dialog) dialog.close?.(); }}>
  <div class="sheet">
    <header>
      <div><h2 id="bet-title">{saved ? tr('Apuesta guardada') : tr('Guardar apuesta')}</h2><p>{draft.visitor} @ {draft.home}{#if draft.tipoff}{' · '}{clock(draft.tipoff)}{/if}</p></div>
      <button type="button" class="x" aria-label={tr('Cerrar')} on:click={() => (dialog.close ? dialog.close() : onClose())}><X size={20} aria-hidden="true" /></button>
    </header>

    {#if saved}
      <div class="done" role="status">
        <span class="seal"><Check size={26} aria-hidden="true" /></span>
        <p class="what">{saved.title}</p>
        <p>{tr('{stake} a cuota {odds}. Te quedan {balance} disponibles.', { stake: money(saved.amountMinor), odds: num(saved.price, 2, 2), balance: money(saved.balance) })}</p>
        <p class="small">{draft.market === 'player' ? tr('Se liquida sola cuando llegan sus estadísticas: al terminar el partido o a la mañana siguiente.') : tr('Se liquida sola minutos después del final del partido.')}</p>
        <a class="primary" href="/apuestas">{tr('Ver mis apuestas')}</a>
      </div>
    {:else}
      <form on:submit|preventDefault={submit}>
        {#if markets}
          <div class="chips" role="group" aria-label={tr('Mercado')}>{#each markets as m (m.id)}<button type="button" class:on={chosen === m.id} aria-pressed={chosen === m.id} on:click={() => choose(m.id)}>{m.label}</button>{/each}</div>
        {/if}
        <p class="what">{lineOk ? pickTitle(selection) : pick.team && pick.market !== 'player' ? `${tr(MARKETS[pick.market])} ${pick.team}` : tr(MARKETS[pick.market])}</p>
        {#if hasLine}
          <div class="pair">
            {#if pick.market !== 'spread'}
              <div class="chips two" role="group" aria-label={tr('Lado de la línea')}>{#each [['over', tr('Más de')], ['under', tr('Menos de')]] as [id, label]}<button type="button" class:on={pick.side === id} aria-pressed={pick.side === id} on:click={() => (pick = { ...pick, side: id })}>{label}</button>{/each}</div>
            {/if}
            <label class="grow">{tr('Línea de tu casa')}<input bind:value={lineText} inputmode="text" autocomplete="off" required aria-invalid={!lineOk} /></label>
          </div>
          {#if !lineOk}{#if pick.market === 'spread'}<p class="small">{tr('Escríbelo con su signo, como lo muestra tu casa: −4,5 o +4,5.')}</p>{:else}<p class="small warn">{tr('Las líneas van de medio en medio punto: 24, 24,5, 25.')}</p>{/if}{/if}
        {/if}
        <div class="pair">
          <label class="grow" for="bet-amount">{tr('Importe en dólares')}<input id="bet-amount" bind:value={amount} inputmode="decimal" autocomplete="off" placeholder="10" required /></label>
          <label class="grow" for="bet-odds">{tr('Cuota decimal')}<input id="bet-odds" bind:value={odds} inputmode="decimal" autocomplete="off" placeholder={num(1.91, 2)} required /></label>
        </div>
        {#if data?.wallet && available > 0}
          <div class="chips four" role="group" aria-label={tr('Porcentaje del saldo')}>{#each [1, 2, 3, 5] as p}<button type="button" on:click={() => share(p)}>{p}{percentSign()}</button>{/each}</div>
        {/if}

        <div class="outcome" aria-live="polite">
          {#if loading}<p class="small">{tr('Consultando tu saldo…')}</p>
          {:else if !data}<p class="small">{tr('No pudimos consultar tu saldo.')} <button type="button" class="link" on:click={workspace.load}>{tr('Reintentar')}</button></p>
          {:else if available <= 0}<p class="small">{tr('No tienes saldo disponible en tu registro.')} <a href="/bankroll">{tr('Añadir capital')}</a></p>
          {:else if plan}
            <dl><div><dt>{tr('Si aciertas')}</dt><dd class="good">+{money(plan.profitMinor)}</dd></div><div><dt>{tr('Debe acertar más del')}</dt><dd>{pct(plan.breakEven)}</dd></div><div><dt>{tr('Parte de tu saldo')}</dt><dd class:warn={amountMinor / available > .05}>{pct(amountMinor / available)}</dd></div></dl>
          {:else if amountMinor > available}<p class="small warn">{tr('Supera tu saldo disponible de {available}.', { available: money(available) })}</p>
          {:else}<p class="small">{tr('Disponible: {available}. Escribe el importe y la cuota que te dio tu casa.', { available: money(available) })}</p>{/if}
        </div>
        {#if already.length}<p class="small warn">{tr('Ya tienes esta misma apuesta en juego por {stake}.', { stake: money(already.reduce((s, t) => s + Number(t.stake_minor), 0)) })}</p>{/if}
        {#if failure && data}<p class="small bad" role="alert">{failure}</p>{/if}
        <button class="primary" type="submit" disabled={!ready}>{saving ? tr('Guardando…') : tr('Guardar apuesta')}</button>
        <p class="small">{tr('Solo lo anotamos: NioSports no envía apuestas ni mueve dinero. El modelo sigue en prueba y no es una recomendación.')}</p>
      </form>
    {/if}
  </div>
</dialog>

<style>
  dialog { width: min(480px, 100vw); max-width: none; max-height: 100dvh; margin: auto; padding: 0; border: 1px solid var(--nio-border); border-radius: 24px; background: var(--nio-surface); color: var(--nio-ink); font-family: var(--font-sans); font-variant-numeric: tabular-nums; }
  dialog::backdrop { background: rgb(0 0 0 / .62); backdrop-filter: blur(3px); }
  dialog[open] { animation: rise .28s var(--ease-out); }
  @keyframes rise { from { opacity: 0; transform: translateY(18px); } }
  .sheet { padding: 24px; }
  header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding-bottom: 16px; border-bottom: 1px solid var(--nio-border); }
  h2 { margin: 0; font-family: var(--font-display); font-weight: 800; font-size: 28px; line-height: 1; text-transform: uppercase; }
  header p { margin: 6px 0 0; font-size: 14px; color: var(--nio-muted); }
  .x { width: 44px; height: 44px; margin: -8px -8px 0 0; padding: 0; border: 0; }
  form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; margin-top: 16px; }
  .what { margin: 0; font-family: var(--font-display); font-weight: 700; font-size: 26px; line-height: 1.1; text-wrap: balance; overflow-wrap: anywhere; }
  button, .primary { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 14px; border: 1px solid var(--nio-border); border-radius: 12px; background: none; color: var(--nio-ink); font: 600 14px/1.1 var(--font-sans); text-decoration: none; cursor: pointer; }
  button:disabled { opacity: .5; cursor: not-allowed; }
  .primary { min-height: 52px; border-color: transparent; background: var(--nio-action); color: var(--nio-action-ink); font-size: 15px; font-weight: 700; }
  button:focus-visible, a:focus-visible, input:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; } .chips button { flex: 1 1 auto; }
  .chips.four { display: grid; grid-template-columns: repeat(4, 1fr); } .chips.two { flex: 1.3; flex-wrap: nowrap; align-self: end; } .chips.two button { padding: 0 8px; min-height: 50px; }
  .chips .on { background: var(--nio-selection); border-color: var(--nio-gold-border); }
  .pair { display: flex; gap: 12px; }
  .grow { flex: 1; min-width: 0; font-size: 14px; font-weight: 500; color: var(--nio-muted); }
  input { display: block; width: 100%; min-height: 50px; margin-top: 6px; padding: 0 14px; border: 1px solid var(--nio-border); border-radius: 12px; background: var(--nio-page); color: var(--nio-ink); font: 600 18px var(--font-sans); }
  input::placeholder { color: var(--nio-muted); opacity: .6; font-weight: 400; }
  .outcome { min-height: 52px; display: grid; align-content: center; }
  dl { display: flex; justify-content: space-between; gap: 12px; margin: 0; }
  dt { font-size: 13px; color: var(--nio-muted); } dd { margin: 2px 0 0; font-family: var(--font-display); font-weight: 700; font-size: 24px; line-height: 1; }
  .small { margin: 0; font-size: 13px; line-height: 1.55; color: var(--nio-muted); } .small a, .link { color: var(--nio-accent); font-weight: 600; }
  .link { min-height: 0; padding: 0; border: 0; text-decoration: underline; font-size: 13px; }
  .good { color: var(--nio-hit); } .bad { color: var(--nio-miss); } .warn { color: var(--nio-accent); }
  .done { display: grid; justify-items: start; gap: 12px; margin-top: 20px; } .done p { margin: 0; font-size: 15px; line-height: 1.55; } .done p.small { font-size: 13px; } .done .what { font-size: 26px; line-height: 1.1; } .done .primary { width: 100%; margin-top: 6px; }
  .seal { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 50%; background: var(--nio-gold); color: #111317; }
  @media (max-width: 560px) { dialog { width: 100vw; margin: auto 0 0; border-radius: 24px 24px 0 0; } .sheet { padding: 20px 18px max(20px, env(safe-area-inset-bottom)); } }
  @media (prefers-reduced-motion: reduce) { dialog[open] { animation: none; } }
</style>
