<script>
  import { tr, link, usd, pct } from '$lib/i18n';
  import { goto } from '$app/navigation';
  import { authenticatedFetch } from '$lib/services/authenticated-fetch.js';
  import { userId, authLoading } from '$lib/stores/auth';
  import { subscription } from '$lib/stores/subscription';
  import { toasts } from '$lib/stores/ui';
  import { COMPARISON, PRO_PRICE, yearlySaving } from '$lib/product/plans.js';
  import { Check, Minus, ArrowUpRight } from 'lucide-svelte';

  /** billing.open: the server accepts subscriptions. Until then nothing here can charge.
   *  beta: the limits of the free plan are off and everyone has everything. */
  export let data = { billing: { open: false, year: false }, beta: false };
  $: open = data.billing.open;
  let interval = 'month', busy = false;
  $: chosen = open && !data.billing.year ? 'month' : interval;
  $: subscribed = $userId && (['pro', 'elite'].includes($subscription.plan) || $subscription.status === 'past_due');
  $: free = COMPARISON.filter(row => row[2]);
  $: extra = COMPARISON.filter(row => row[2] !== row[3]);

  async function subscribe() {
    if (busy) return;
    if (!$userId) return goto(`/login?modo=registro&next=${encodeURIComponent('/pricing')}`);
    busy = true;
    try {
      const res = await authenticatedFetch('/api/billing/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ interval: chosen }) });
      const body = await res.json();
      if (res.status === 409) toasts.error(tr('Ya tienes una suscripción. Puedes gestionarla desde tu cuenta.'));
      else if (!res.ok || !body.url) throw new Error();
      else window.location.href = body.url;
    } catch { toasts.error(tr('No se pudo abrir el pago. No se te ha cobrado nada.')); }
    finally { busy = false; }
  }

  $: questions = [
    open ? null : [tr('¿Cuándo empezará a cobrarse Pro?'), tr('Cuando estén validados los datos diarios, los pagos y la revisión legal en Ecuador. Avisaremos antes en esta página y nadie pasará a pagar sin elegirlo.')],
    [tr('¿Pro garantiza que ganaré?'), tr('No. El modelo está en prueba y todavía no ha demostrado ser más preciso que las casas. Pro da más datos y estimaciones para decidir, no aciertos asegurados.')],
    [tr('¿Podré cancelar cuando quiera?'), tr('Sí, desde tu cuenta. Conservas Pro hasta el final del periodo pagado y después vuelves al plan gratuito con tu bankroll intacto.')],
    [tr('¿Qué no se cobrará nunca?'), tr('El historial de aciertos y fallos, tu bankroll y los límites de juego responsable.')]
  ].filter(Boolean);
</script>

<svelte:head><title>{tr('Planes · NioSports Pro')}</title></svelte:head>

<div class="page">
  <header class="head">
    <h1>{data.beta ? tr('Hoy, todo Pro es gratis.') : tr('Elige cuánto quieres ver.')}</h1>
    <p class="lead">{data.beta ? tr('Estamos en beta abierta: con tu cuenta tienes los dos planes completos sin pagar. Así quedarán cuando termine.') : open ? tr('Empieza gratis y pasa a Pro solo si te sirve. Cancelas cuando quieras.') : tr('Empieza con el plan gratuito. Pro se abrirá pronto y este será su precio.')}</p>
  </header>

  {#if !open || data.billing.year}
    <div class="toggle" role="group" aria-label={tr('Periodo de pago')}>
      <button type="button" class:on={chosen === 'month'} aria-pressed={chosen === 'month'} on:click={() => (interval = 'month')}>{tr('Mensual')}</button>
      <button type="button" class:on={chosen === 'year'} aria-pressed={chosen === 'year'} on:click={() => (interval = 'year')}>{tr('Anual')} <span>−{pct(yearlySaving(), 0)}</span></button>
    </div>
  {/if}

  <div class="grid">
    <section class="card" aria-labelledby="free-title">
      <h2 id="free-title">{tr('Gratis')}</h2>
      <p class="price"><b>{usd(0)}</b></p>
      <p class="note">{tr('Para seguir la NBA con datos y llevar tu registro.')}</p>
      <ul>
        {#each free as [name, , value]}<li><Check size={17} aria-hidden="true" /><span>{tr(name)}{#if value !== COMPARISON[0][2]}: <b>{tr(value).toLowerCase()}</b>{/if}</span></li>{/each}
      </ul>
      {#if $userId}
        <a class="cta plain" href="/sports/nba/props">{tr('Ir a las props del día')} <ArrowUpRight size={16} aria-hidden="true" /></a>
      {:else if $authLoading}
        <span class="cta plain" aria-hidden="true"></span>
      {:else}
        <a class={`cta ${open ? 'plain' : ''}`} href="/login?modo=registro">{tr('Crear cuenta gratis')} <ArrowUpRight size={16} aria-hidden="true" /></a>
      {/if}
    </section>

    <section class="card pro" aria-labelledby="pro-title">
      <div class="top"><h2 id="pro-title">Pro</h2>{#if !open}<span class="tag">{data.beta ? tr('Incluido en la beta') : tr('Muy pronto')}</span>{/if}</div>
      <p class="price"><b>{usd(chosen === 'year' ? PRO_PRICE.year / 12 : PRO_PRICE.month)}</b> <span>{tr('al mes')}</span></p>
      <p class="note">{chosen === 'year' ? tr('{total} en un pago al año.', { total: usd(PRO_PRICE.year) }) : tr('Se renueva cada mes.')} {#if !open}{tr('Precio previsto; hoy no se cobra.')}{/if}</p>
      <ul>
        <li><Check size={17} aria-hidden="true" /><span>{tr('Todo lo del plan gratuito')}</span></li>
        {#each extra as [name, detail, , value]}<li><Check size={17} aria-hidden="true" /><span><b>{tr(name)}{#if value !== COMPARISON[0][2]}: {tr(value).toLowerCase()}{/if}.</b> {tr(detail)}</span></li>{/each}
      </ul>
      {#if subscribed}
        <a class="cta" href="/account">{tr('Gestionar en tu cuenta')} <ArrowUpRight size={16} aria-hidden="true" /></a>
      {:else if open}
        <button type="button" class="cta" disabled={busy || $authLoading} on:click={subscribe}>{busy ? tr('Abriendo…') : tr('Pasar a Pro')}</button>
      {:else}
        <p class="closed">{data.beta ? tr('Todavía no se puede contratar: disfrútalo gratis durante la beta.') : tr('Todavía no se puede contratar. Mientras tanto, sigue con el plan gratuito.')}</p>
      {/if}
    </section>
  </div>

  <section class="compare" aria-labelledby="compare-title">
    <h2 id="compare-title">{tr('Comparación completa')}</h2>
    <table>
      <thead><tr><th scope="col">{tr('Módulo')}</th><th scope="col">{tr('Gratis')}</th><th scope="col">Pro</th></tr></thead>
      <tbody>
        {#each COMPARISON as [name, detail, inFree, inPro]}
          <tr><th scope="row">{tr(name)}<small>{tr(detail)}</small></th>
            {#each [inFree, inPro] as value}<td>{#if value}{tr(value)}{:else}<Minus size={16} aria-hidden="true" /><span class="sr">{tr('No incluido')}</span>{/if}</td>{/each}</tr>
        {/each}
      </tbody>
    </table>
  </section>

  <section class="faq" aria-labelledby="faq-title">
    <h2 id="faq-title">{tr('Preguntas frecuentes')}</h2>
    {#each questions as [question, answer]}<details><summary>{question}</summary><p>{answer}</p></details>{/each}
  </section>

  <p class="footer-note">{tr('NioSports no custodia dinero ni envía apuestas. Solo para mayores de 18 años.')} <a href={link('/legal/responsible-gambling')}>{tr('Juego responsable')}</a> · <a href={link('/legal/terms')}>{tr('Términos')}</a></p>
</div>

<style>
  .page { max-width: 1040px; margin: 0 auto; padding: 44px 24px 96px; color: var(--nio-ink); }
  .head { text-align: center; margin-bottom: 26px; }
  h1 { font-family: var(--font-display); text-transform: uppercase; font-size: clamp(2.6rem, 5.4vw, 4.2rem); line-height: .98; font-weight: 800; margin: 0 0 14px; text-wrap: balance; }
  h2 { font-family: var(--font-display); text-transform: uppercase; font-size: 28px; line-height: 1; font-weight: 800; margin: 0; }
  .lead { color: var(--nio-muted); max-width: 600px; margin: 0 auto; line-height: 1.6; text-wrap: pretty; }
  .toggle { display: flex; width: fit-content; margin: 0 auto 26px; padding: 4px; gap: 4px; border: 1px solid var(--nio-border); border-radius: 14px; background: var(--nio-surface); }
  .toggle button { min-height: var(--tap, 44px); padding: 0 18px; border: 0; border-radius: 10px; background: none; color: var(--nio-muted); font: 700 14px var(--font-sans); cursor: pointer; }
  .toggle .on { background: var(--nio-selection); color: var(--nio-ink); }
  .toggle span { color: var(--nio-accent); }
  .grid { display: grid; grid-template-columns: 1fr 1.15fr; gap: 20px; }
  .card { display: flex; flex-direction: column; gap: 14px; padding: 28px 26px; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); }
  .pro { border-color: var(--nio-gold); }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .tag { padding: 4px 12px; border-radius: 999px; border: 1px solid var(--nio-gold-border); background: var(--nio-gold-soft); color: var(--nio-accent); font-size: 13px; font-weight: 700; }
  .price { margin: 0; color: var(--nio-muted); font-size: 15px; }
  .price b { font-family: var(--font-display); font-size: 58px; line-height: 1; font-weight: 800; color: var(--nio-ink); font-variant-numeric: tabular-nums; }
  .note { margin: 0; color: var(--nio-muted); font-size: 14px; line-height: 1.5; min-height: 21px; }
  ul { list-style: none; margin: 4px 0; padding: 0; display: grid; gap: 11px; flex: 1; align-content: start; }
  li { display: grid; grid-template-columns: 18px 1fr; gap: 10px; font-size: 14px; line-height: 1.5; color: var(--nio-muted); }
  li b { color: var(--nio-ink); }
  li :global(svg) { margin-top: 2px; color: var(--nio-accent); }
  .cta { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 0 18px; border: 1px solid transparent; border-radius: 12px; background: var(--nio-action); color: var(--nio-action-ink); font: 700 15px var(--font-sans); text-decoration: none; cursor: pointer; }
  .cta.plain { background: var(--nio-raised); color: var(--nio-ink); border-color: var(--nio-border); }
  .cta:disabled { opacity: .6; cursor: default; }
  .closed { margin: 0; min-height: 48px; display: grid; place-items: center; text-align: center; padding: 8px 14px; border-radius: 12px; background: var(--nio-gold-soft); font-size: 14px; }
  .compare, .faq { margin-top: 48px; }
  .compare h2, .faq h2 { margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { padding: 13px 10px; border-top: 1px solid var(--nio-border); text-align: center; }
  thead th { border: 0; font-size: 13px; color: var(--nio-muted); }
  thead th:last-child { color: var(--nio-accent); }
  tr > :first-child { text-align: left; padding-left: 0; font-weight: 600; }
  td { width: 130px; }
  td:last-child { font-weight: 700; }
  td :global(svg) { color: var(--nio-muted); }
  small { display: block; margin-top: 2px; font-size: 13px; font-weight: 400; color: var(--nio-muted); }
  details { border-top: 1px solid var(--nio-border); }
  summary { display: flex; align-items: center; min-height: 52px; font-weight: 700; cursor: pointer; }
  summary::after { content: '+'; margin-left: auto; padding-left: 16px; color: var(--nio-accent); font-size: 22px; font-weight: 500; }
  details[open] summary::after { content: '−'; }
  details p { margin: 0 0 18px; max-width: 68ch; color: var(--nio-muted); line-height: 1.6; font-size: 15px; }
  .footer-note { margin: 32px 0 0; padding-top: 18px; border-top: 1px solid var(--nio-border); font-size: 13px; color: var(--nio-muted); }
  .footer-note a { color: var(--nio-accent); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  @media (max-width: 768px) {
    .page { padding: 26px 16px 96px; } .grid { grid-template-columns: 1fr; } .pro { order: -1; } .card { padding: 24px 18px; }
    td { width: 82px; } th, td { padding: 12px 6px; }
  }
</style>
