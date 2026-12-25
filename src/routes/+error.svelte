<script>
  import { tr } from '$lib/i18n';
  import { page } from '$app/stores';
  $: notFound = $page.status === 404;
</script>

<svelte:head><title>{notFound ? tr('Página no encontrada') : tr('Algo falló')} · NioSports Pro</title></svelte:head>

<section class="error" aria-labelledby="error-title">
  <p class="code" aria-hidden="true">{$page.status}</p>
  <h1 id="error-title">{notFound ? tr('Esta página no existe') : tr('No pudimos abrir esta página')}</h1>
  <p class="lead">{notFound ? tr('El enlace puede estar mal escrito o la página cambió de sitio.') : tr('Prueba de nuevo en un momento. Si sigue igual, vuelve más tarde.')}</p>
  <div class="actions">
    {#if notFound}<a class="primary" href="/">{tr('Ir al inicio')}</a>{:else}<button type="button" class="primary" on:click={() => location.reload()}>{tr('Reintentar')}</button><a href="/">{tr('Ir al inicio')}</a>{/if}
    <a href="/sports/nba">{tr('Ver los partidos')}</a>
  </div>
</section>

<style>
  .error { min-height: 70vh; display: grid; align-content: center; justify-items: center; text-align: center; padding: 48px 24px 110px; color: var(--nio-ink); }
  .code { font-family: var(--font-display); font-weight: 800; font-size: clamp(96px, 20vw, 190px); line-height: .85; color: var(--nio-accent); margin: 0 0 20px; }
  h1 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(30px, 5vw, 46px); line-height: 1; margin: 0 0 14px; }
  .lead { max-width: 460px; color: var(--nio-muted); line-height: 1.6; margin: 0 0 26px; }
  .actions { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
  a, button { display: inline-flex; align-items: center; min-height: var(--tap, 44px); padding: 0 20px; border-radius: 10px; border: 1px solid var(--nio-border); background: var(--nio-surface); color: var(--nio-ink); font: inherit; font-weight: 700; text-decoration: none; cursor: pointer; }
  .primary { background: var(--nio-action); border-color: var(--nio-action); color: var(--nio-action-ink); }
  a:focus-visible, button:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; }
</style>
