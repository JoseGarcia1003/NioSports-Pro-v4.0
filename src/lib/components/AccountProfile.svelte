<script>
  // Name, email and way of signing in.
  import { tr, day } from '$lib/i18n';
  import { goto } from '$app/navigation';
  import { BadgeCheck, LogOut, MailWarning, Pencil } from 'lucide-svelte';
  import { toasts } from '$lib/stores/ui.js';
  export let user;
  export let withPassword = true;

  let editing = false, name = '', busy = '';
  const PROVIDERS = { password: tr('Correo y contraseña'), 'google.com': 'Google' };
  $: methods = (user.providerData ?? []).map(p => PROVIDERS[p.providerId] ?? p.providerId);
  const since = value => day(new Date(value).toISOString(), { day: 'numeric', month: 'long', year: 'numeric' });

  async function run(id, action, done, failed) {
    if (busy) return;
    busy = id;
    try { await action(await import('$lib/firebase')); if (done) toasts.success(done); return true; }
    catch (e) { toasts.error(e?.code === 'auth/too-many-requests' ? tr('Demasiados intentos. Espera unos minutos antes de volver a intentarlo.') : failed); }
    finally { busy = ''; }
  }
  async function save() {
    const value = name.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!value) return;
    if (await run('name', f => f.saveDisplayName(value), tr('Nombre guardado.'), tr('No se pudo guardar el nombre.'))) editing = false;
  }
  const verify = () => run('verify', f => f.sendVerification(), tr('Te enviamos un correo para verificar tu dirección. Revisa también la carpeta de spam.'), tr('No se pudo enviar el correo.'));
  const change = () => run('password', f => f.resetPassword(user.email), tr('Te enviamos un correo para cambiar la contraseña. Revisa también la carpeta de spam.'), tr('No se pudo enviar el correo.'));
  const leave = () => run('leave', async f => { await f.logout(); goto('/'); }, null, tr('No se pudo cerrar la sesión.'));
</script>

<dl>
  <div class="line">
    <div><dt>{tr('Nombre')}</dt>
      {#if editing}
        <dd><form on:submit|preventDefault={save}>
          <input aria-label={tr('Nombre')} maxlength="60" autocomplete="name" required bind:value={name} />
          <button type="submit" class="solid" disabled={busy === 'name' || !name.trim()}>{busy === 'name' ? tr('Guardando…') : tr('Guardar')}</button>
          <button type="button" class="ghost" on:click={() => (editing = false)}>{tr('Cancelar')}</button>
        </form></dd>
      {:else}<dd>{user.displayName || tr('Sin nombre todavía')}</dd>{/if}
    </div>
    {#if !editing}<button type="button" class="ghost" on:click={() => { name = user.displayName ?? ''; editing = true; }}><Pencil size={15} aria-hidden="true" /> {tr('Editar')}</button>{/if}
  </div>
  <div class="line">
    <div><dt>{tr('Correo')}</dt><dd>{user.email ?? '—'}
      {#if user.emailVerified}<span class="state ok"><BadgeCheck size={15} aria-hidden="true" /> {tr('Verificado')}</span>{:else}<span class="state"><MailWarning size={15} aria-hidden="true" /> {tr('Sin verificar')}</span>{/if}</dd></div>
    {#if !user.emailVerified && user.email}<button type="button" class="ghost" disabled={!!busy} on:click={verify}>{tr('Verificar correo')}</button>{/if}
  </div>
  <div class="line">
    <div><dt>{tr('Forma de entrar')}</dt><dd>{methods.join(' · ') || '—'}</dd></div>
    {#if withPassword}<button type="button" class="ghost" disabled={!!busy} on:click={change}>{tr('Cambiar contraseña')}</button>{/if}
  </div>
  {#if user.metadata?.creationTime}<div class="line"><div><dt>{tr('Miembro desde')}</dt><dd>{since(user.metadata.creationTime)}</dd></div></div>{/if}
</dl>
<button type="button" class="ghost" on:click={leave} disabled={!!busy}><LogOut size={16} aria-hidden="true" /> {busy === 'leave' ? tr('Cerrando…') : tr('Cerrar sesión')}</button>

<style>
  dl { margin: 0; width: 100%; }
  .line { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 12px 0; border-top: 1px solid var(--nio-border); }
  .line > div { flex: 1 1 200px; min-width: 0; }
  dt { font-size: 13px; color: var(--nio-muted); }
  dd { margin: 2px 0 0; font-size: 15px; overflow-wrap: anywhere; }
  .state { display: inline-flex; align-items: center; gap: 4px; margin-left: 8px; font-size: 13px; color: var(--nio-muted); }
  .state.ok { color: var(--nio-hit); }
  form { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
  input { flex: 1 1 180px; min-width: 0; min-height: var(--tap, 44px); padding: 0 12px; border: 1px solid var(--nio-border); border-radius: 10px; background: var(--nio-page); color: var(--nio-ink); font: inherit; }
  button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: var(--tap, 44px); padding: 0 14px; border-radius: 10px; font: 700 14px var(--font-sans); cursor: pointer; }
  button:disabled { opacity: .55; cursor: default; }
  .ghost { border: 1px solid var(--nio-border); background: var(--nio-raised); color: var(--nio-ink); }
  .solid { border: 0; background: var(--nio-action); color: var(--nio-action-ink); }
</style>
