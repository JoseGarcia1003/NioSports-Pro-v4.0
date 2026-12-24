<script>
  import { tr, intlTag, usd as fmtUsd } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { authenticatedFetch } from '$lib/services/authenticated-fetch.js';

  // Responsible-use panel: limits, pauses and behavioural alerts. The server
  // enforces every limit; this panel only shows and requests changes.
  let view = null, state = 'loading', message = '', saving = false;
  let form = { maxStake: '', daily: '', weeklyLoss: '' };
  const money = v => (v == null ? tr('Sin límite') : fmtUsd(v / 100));
  const when = v => new Intl.DateTimeFormat(intlTag(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(v));
  const toMinor = v => (String(v).trim() === '' ? undefined : Math.round(Number(String(v).replace(',', '.')) * 100));

  async function load() {
    try { const res = await authenticatedFetch('/api/bankroll/limits'); if (!res.ok) throw new Error(); view = await res.json(); state = 'ready'; }
    catch { state = 'unavailable'; }
  }
  onMount(load);

  async function save(body) {
    saving = true; message = '';
    try {
      const res = await authenticatedFetch('/api/bankroll/limits', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      view = data;
      message = Object.keys(data.deferred || {}).length ? tr('Los límites más estrictos se aplicaron ya. Los más amplios se aplicarán en 24 horas (periodo de enfriamiento).') : tr('Cambios aplicados.');
      form = { maxStake: '', daily: '', weeklyLoss: '' };
    } catch { message = tr('No se pudo guardar. Revisa los importes.'); }
    finally { saving = false; }
  }
  function submit() {
    const body = {};
    for (const [k, f] of [['maxStakeMinor', 'maxStake'], ['dailyStakeMinor', 'daily'], ['weeklyLossMinor', 'weeklyLoss']]) { const v = toMinor(form[f]); if (v !== undefined) body[k] = v; }
    if (Object.keys(body).length) save(body);
  }
</script>

<section class="panel limits" aria-labelledby="limits-title">
  <h2 id="limits-title" class="slash">{tr('Límites y pausas')}</h2>
  {#if state === 'loading'}<p class="muted" role="status">{tr('Consultando tus límites…')}</p>
  {:else if state === 'unavailable'}<p class="muted">{tr('No pudimos cargar tus límites.')}</p>
  {:else}
    {#each view.alerts as a}<p class="alert" class:warn={a.level === 'warning'} role="note">{a.text}</p>{/each}
    {#if view.limits.pauseUntil}<p class="alert warn" role="status">{tr('Pausa activa hasta el {pauseUntil}. No se pueden registrar tickets nuevos.', { pauseUntil: when(view.limits.pauseUntil) })}</p>{/if}
    <dl>
      <div><dt>{tr('Máximo por ticket')}</dt><dd>{money(view.limits.maxStakeMinor)}</dd></div>
      <div><dt>{tr('Máximo diario')}</dt><dd>{money(view.limits.dailyStakeMinor)}</dd></div>
      <div><dt>{tr('Pérdida semanal máxima')}</dt><dd>{money(view.limits.weeklyLossMinor)}</dd></div>
    </dl>
    {#if view.pending}<p class="muted small">{tr('Cambios pendientes desde el {pendingFrom}.', { pendingFrom: when(view.pendingFrom) })}</p>{/if}
    <form on:submit|preventDefault={submit}>
      <label>{tr('Máximo por ticket (USD)')}<input inputmode="decimal" bind:value={form.maxStake} placeholder={tr('Ej. 20')} /></label>
      <label>{tr('Máximo diario (USD)')}<input inputmode="decimal" bind:value={form.daily} placeholder={tr('Ej. 50')} /></label>
      <label>{tr('Pérdida semanal (USD)')}<input inputmode="decimal" bind:value={form.weeklyLoss} placeholder={tr('Ej. 100')} /></label>
      <button type="submit" disabled={saving}>{tr('Guardar límites')}</button>
    </form>
    <div class="pause" role="group" aria-label={tr('Tomar una pausa')}>
      <span>{tr('Tomar una pausa:')}</span>
      {#each [[1, '24 h'], [7, tr('7 días')], [30, tr('30 días')]] as [d, label]}<button type="button" disabled={saving} on:click={() => save({ pauseDays: d })}>{label}</button>{/each}
    </div>
    <p class="muted small">{tr('Endurecer un límite se aplica al instante; ampliarlo o quitarlo tarda 24 horas. Una pausa no se puede acortar.')} <a href="/legal/responsible-gambling">{tr('Juego responsable')}</a></p>
    {#if message}<p class="muted" role="status">{message}</p>{/if}
  {/if}
</section>

<style>
  .limits { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; padding: 24px; border: 1px solid var(--nio-border); border-radius: 20px; background: var(--nio-surface); font-variant-numeric: tabular-nums; }
  h2 { margin: 0; font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 24px; line-height: 1; }
  .muted { margin: 0; color: var(--nio-muted); font-size: 14px; line-height: 1.55; }
  .small { font-size: 13px; max-width: 760px; }
  .muted a { color: var(--nio-accent); }
  .alert { margin: 0; padding: 4px 0 4px 14px; border-left: 3px solid var(--nio-border); font-size: 14px; line-height: 1.5; }
  .alert.warn { border-color: var(--nio-gold); }
  dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin: 0; }
  dt { font-size: 13px; color: var(--nio-muted); }
  dd { margin: 2px 0 0; font-family: var(--font-display); font-weight: 700; font-size: 26px; line-height: 1.1; }
  form { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto; gap: 16px; align-items: end; }
  label { display: grid; gap: 6px; font-size: 13px; color: var(--nio-muted); }
  input { width: 100%; min-height: 48px; border-radius: 12px; border: 1px solid var(--nio-border); background: var(--nio-page); color: var(--nio-ink); font: 16px var(--font-sans); padding: 0 14px; }
  button { min-height: 48px; padding: 0 16px; border-radius: 12px; border: 1px solid var(--nio-border); background: none; color: var(--nio-ink); font: 600 14px/1 var(--font-sans); cursor: pointer; transition: border-color .18s, transform .18s; }
  button:hover:not(:disabled) { border-color: var(--nio-muted); }
  button:active:not(:disabled) { transform: scale(.97); }
  button:disabled { opacity: .5; }
  .pause { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 14px; color: var(--nio-muted); }
  button:focus-visible, input:focus-visible, a:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  @media (max-width: 720px) { .limits { padding: 20px 18px; } form { grid-template-columns: minmax(0, 1fr); gap: 12px; } dl { gap: 10px; } dd { font-size: 21px; } .pause span { flex-basis: 100%; } .pause button { flex: 1; } }
  @media (prefers-reduced-motion: reduce) { button { transition: none; } button:active:not(:disabled) { transform: none; } }
</style>
