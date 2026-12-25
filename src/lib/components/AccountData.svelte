<script>
  // Take your data with you, or erase the account for good.
  import { tr } from '$lib/i18n';
  import { goto } from '$app/navigation';
  import { Download, Trash2 } from 'lucide-svelte';
  import { authenticatedFetch } from '$lib/services/authenticated-fetch.js';
  import { toasts } from '$lib/stores/ui.js';
  /** true when the person signs in with a password (otherwise, with Google). */
  export let withPassword = true;

  let exporting = false, open = false, password = '', understood = false, erasing = false, failure = '';

  async function download() {
    if (exporting) return;
    exporting = true;
    try {
      const res = await authenticatedFetch('/api/account/export');
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement('a'), { href: url, download: 'niosports-mis-datos.json' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch { toasts.error(tr('No se pudo preparar tu copia. Inténtalo de nuevo.')); }
    finally { exporting = false; }
  }

  const REASONS = {
    'auth/wrong-password': tr('Esa contraseña no es correcta.'),
    'auth/invalid-credential': tr('Esa contraseña no es correcta.'),
    'auth/user-mismatch': tr('Elige la misma cuenta de Google con la que entraste.'),
    'auth/popup-closed-by-user': tr('Cerraste la ventana de Google. No se ha borrado nada.'),
    'auth/popup-blocked': tr('Permite la ventana de Google para continuar.'),
    'auth/too-many-requests': tr('Demasiados intentos. Espera unos minutos antes de volver a intentarlo.'),
    active_subscription: tr('Tienes una suscripción activa. Cancélala primero para que no se te siga cobrando.')
  };
  async function erase() {
    if (erasing || !understood) return;
    erasing = true; failure = '';
    let erased = false;
    try {
      const firebase = await import('$lib/firebase');
      await firebase.confirmIdentity(withPassword ? password : undefined);
      const res = await authenticatedFetch('/api/account', { method: 'DELETE' });
      if (!res.ok) throw Object.assign(new Error(), { code: (await res.json().catch(() => ({}))).error });
      erased = true;
      await firebase.deleteLogin();
      toasts.success(tr('Tu cuenta y tus datos se han borrado.'));
      goto('/');
    } catch (e) {
      failure = erased ? tr('Tus datos ya se borraron, pero no el acceso. Vuelve a pulsar para terminar.') : REASONS[e.code] ?? tr('No se pudo borrar la cuenta. No se ha cambiado nada.');
    } finally { erasing = false; password = ''; }
  }
</script>

<div class="row">
  <div><h3>{tr('Descargar mis datos')}</h3><p>{tr('Perfil, plan, bankroll, tickets y límites en un archivo JSON.')}</p></div>
  <button type="button" class="ghost" on:click={download} disabled={exporting}><Download size={16} aria-hidden="true" /> {exporting ? tr('Preparando…') : tr('Descargar')}</button>
</div>
<div class="row">
  <div><h3>{tr('Eliminar mi cuenta')}</h3><p>{tr('Borra tu acceso, tu bankroll y todo lo guardado. No se puede deshacer.')}</p></div>
  <button type="button" class="ghost danger" aria-expanded={open} aria-controls="erase-form" on:click={() => { open = !open; failure = ''; }}><Trash2 size={16} aria-hidden="true" /> {open ? tr('Cancelar') : tr('Eliminar')}</button>
</div>
{#if open}
  <form id="erase-form" on:submit|preventDefault={erase}>
    <label class="check"><input type="checkbox" bind:checked={understood} /> <span>{tr('Entiendo que se borrará todo y que no hay copia para recuperarlo.')}</span></label>
    {#if withPassword}
      <label class="field">{tr('Tu contraseña, para confirmar que eres tú')}<input type="password" autocomplete="current-password" required bind:value={password} /></label>
    {:else}
      <p>{tr('Google te pedirá confirmar que eres tú.')}</p>
    {/if}
    {#if failure}<p class="error" role="alert">{failure}</p>{/if}
    <button type="submit" class="erase" disabled={!understood || erasing || (withPassword && !password)}>{erasing ? tr('Borrando…') : tr('Borrar mi cuenta para siempre')}</button>
  </form>
{/if}

<style>
  .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 20px; width: 100%; padding: 12px 0; border-top: 1px solid var(--nio-border); }
  .row > div { flex: 1 1 220px; }
  h3 { margin: 0 0 2px; font-size: 15px; font-weight: 700; }
  p { margin: 0; font-size: 14px; line-height: 1.5; color: var(--nio-muted); }
  button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: var(--tap, 44px); padding: 0 16px; border-radius: 10px; font: 700 14px var(--font-sans); cursor: pointer; }
  button:disabled { opacity: .55; cursor: default; }
  .ghost { border: 1px solid var(--nio-border); background: var(--nio-raised); color: var(--nio-ink); }
  .danger { color: var(--nio-miss); }
  form { display: grid; gap: 14px; width: 100%; padding: 16px; border: 1px solid var(--nio-miss); border-radius: 14px; }
  .check { display: flex; align-items: center; gap: 10px; font-size: 14px; min-height: var(--tap, 44px); }
  .check input { width: 20px; height: 20px; min-height: 20px; flex: none; accent-color: var(--nio-miss); }
  .field { display: grid; gap: 6px; font-size: 14px; }
  .field input { min-height: 46px; padding: 0 12px; border: 1px solid var(--nio-border); border-radius: 10px; background: var(--nio-page); color: var(--nio-ink); font: inherit; }
  .error { color: var(--nio-miss); }
  .erase { border: 1px solid var(--nio-miss); background: none; color: var(--nio-miss); justify-self: start; }
</style>
