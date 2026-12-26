<script>
  // Owner only: what is ready and what is missing before charging. The settings
  // come from the server as yes/no; the decisions outside the code stay manual.
  import { tr } from '$lib/i18n';
  import { Check, Circle } from 'lucide-svelte';
  import { authenticatedFetch } from '$lib/services/authenticated-fetch.js';
  export let setup;
  /** The owner's own subscription, if a payment has been tried. */
  export let sub = {};
  $: connected = setup.secret && setup.webhook && setup.month;
  $: tried = sub.status && sub.status !== 'none';
  let busy = false, failure = '';
  async function tryPayment() {
    if (busy) return;
    busy = true; failure = '';
    try {
      const res = await authenticatedFetch('/api/billing/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ interval: 'month' }) });
      const { url } = await res.json();
      if (!res.ok || !url) throw new Error();
      window.location.href = url;
    } catch { failure = tr('No se pudo abrir el pago. No se te ha cobrado nada.'); }
    finally { busy = false; }
  }
  $: settings = [
    [setup.secret && setup.webhook, tr('Conexión con el procesador de pagos'), 'WHOP_API_KEY · WHOP_WEBHOOK_SECRET'],
    [setup.month, tr('Precio mensual creado'), 'WHOP_PLAN_PRO'],
    [setup.year, tr('Precio anual creado'), 'WHOP_PLAN_PRO_YEAR'],
    [setup.gating, tr('Límites del plan gratuito encendidos'), 'PREMIUM_GATING_ENABLED'],
    [setup.billing, tr('Cobro encendido'), 'BILLING_ENABLED']
  ];
  const outside = [
    tr('Respuesta escrita de un abogado sobre la licencia de pronósticos en Ecuador.'),
    tr('Un procesador que acepte tu país y esta actividad, con un pago real de prueba.'),
    tr('Un plan de alojamiento que permita uso comercial y copias de seguridad de la base de datos.')
  ];
  $: ready = settings.filter(([ok]) => ok).length;
</script>

<section class="launch" aria-labelledby="launch-title">
  <div class="top"><h2 id="launch-title">{tr('Lanzamiento de Pro')}</h2><small>{tr('Solo visible para el propietario')}</small></div>
  <div class="cols">
    <div>
      <h3>{tr('Ajustes: {ready} de {total}', { ready, total: settings.length })}</h3>
      <ul>{#each settings as [ok, label, key]}<li class:ok><span class="mark">{#if ok}<Check size={16} aria-hidden="true" />{:else}<Circle size={14} aria-hidden="true" />{/if}</span><span>{label} <span class="sr">{ok ? tr('listo') : tr('pendiente')}</span><code>{key}</code></span></li>{/each}</ul>
    </div>
    <div>
      <h3>{tr('Decisiones fuera de la página')}</h3>
      <ul>{#each outside as text}<li><span class="mark"><Circle size={14} aria-hidden="true" /></span><span>{text}</span></li>{/each}</ul>
    </div>
  </div>
  {#if tried}<p role="status">{tr('Pago recibido: plan {plan}, estado {status}.', { plan: sub.plan, status: sub.status })}</p>
  {:else if connected}
    <button type="button" disabled={busy} on:click={tryPayment}>{busy ? tr('Abriendo…') : tr('Probar el pago')}</button>
    <p class="hint">{setup.sandbox ? tr('Modo de prueba: usa una tarjeta de prueba de Whop. Nadie más puede pagar.') : tr('Modo real: se cobrará a la tarjeta que uses.')}</p>
    {#if failure}<p role="alert">{failure}</p>{/if}
  {/if}
  <p>{tr('Que un ajuste exista no prueba que funcione: falta un pago de prueba de principio a fin. La página no deja cobrar hasta que estén todos, salvo el precio anual, que es opcional.')}</p>
</section>

<style>
  .launch { margin-top: 16px; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); padding: 24px; }
  .top { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 16px; margin-bottom: 16px; }
  h2 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 24px; line-height: 1; margin: 0; }
  h3 { font-size: 14px; font-weight: 700; margin: 0 0 10px; }
  small, p { color: var(--nio-muted); font-size: 13px; line-height: 1.55; }
  p { margin: 18px 0 0; }
  button { min-height: 48px; margin-top: 20px; padding: 0 18px; border: 0; border-radius: 12px; background: var(--nio-action); color: var(--nio-action-ink); font: 700 15px var(--font-sans); cursor: pointer; }
  button:disabled { opacity: .6; cursor: default; }
  .hint { margin-top: 8px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
  li { display: grid; grid-template-columns: 20px 1fr; gap: 10px; font-size: 14px; line-height: 1.45; color: var(--nio-muted); }
  li.ok { color: var(--nio-ink); }
  .mark { display: grid; place-items: center; height: 20px; }
  .ok .mark { color: var(--nio-hit); }
  code { display: block; font-family: var(--font-mono); font-size: 12px; color: var(--nio-muted); overflow-wrap: anywhere; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  @media (max-width: 760px) { .cols { grid-template-columns: 1fr; } .launch { padding: 20px 16px; } }
</style>
