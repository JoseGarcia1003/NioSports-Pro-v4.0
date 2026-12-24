<script>
  import { tr, intlTag } from '$lib/i18n';
  /** Last day covered by the data (YYYY-MM-DD). */
  export let through = null;
  export let what = tr('Las estadísticas de jugadores');
  /** What the reader should take from it on this screen. */
  export let detail = tr('Los porcentajes describen esos partidos, no la forma actual.');
  const longDate = d => new Date(`${d}T12:00:00Z`).toLocaleDateString(intlTag(), { day: 'numeric', month: 'long', year: 'numeric' });
</script>

<div class="stale" role="note">
  <p><b>{tr('{what} están atrasadas', { what })}{#if through}{tr(': llegan hasta el {through}', { through: longDate(through) })}{/if}.</b> {detail}</p>
</div>

<style>
  .stale { position: relative; margin: 0 0 20px; padding: 2px 0 2px 18px; max-width: 900px; color: var(--nio-muted); font-size: 14px; line-height: 1.55; }
  .stale::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; border-radius: 2px; background: var(--nio-miss); }
  .stale p { margin: 0; }
  .stale b { color: var(--nio-ink); font-weight: 600; }
</style>
