<script>
  /** Last day covered by the data (YYYY-MM-DD). */
  export let through = null;
  export let what = 'Las estadísticas de jugadores';
  /** What the reader should take from it on this screen. */
  export let detail = 'Los porcentajes describen esos partidos, no la forma actual.';
  const longDate = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
</script>

<div class="stale" role="note">
  <span aria-hidden="true">!</span>
  <p><b>{what} están atrasadas{#if through}: llegan hasta el {longDate(through)}{/if}.</b> {detail}</p>
</div>

<style>
  .stale { display: grid; grid-template-columns: 28px 1fr; gap: 12px; align-items: start; margin: 0 0 16px; padding: 14px 16px; border: 1px solid color-mix(in srgb, var(--nio-miss) 45%, transparent); border-radius: 12px; background: color-mix(in srgb, var(--nio-miss) 9%, var(--nio-surface)); color: var(--nio-ink); font-size: 14px; line-height: 1.55; }
  .stale span { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; border: 1px solid var(--nio-miss); color: var(--nio-miss); font-weight: 800; }
  .stale p { margin: 0; }
</style>
