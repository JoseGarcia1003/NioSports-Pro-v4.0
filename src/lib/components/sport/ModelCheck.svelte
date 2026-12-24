<script>
  import { tr } from '$lib/i18n';
  /** rows: [{ season, n, cells: [text…] }]; heads: column names. */
  export let heads;
  export let rows;
  export let model = '';
</script>
<section aria-labelledby="check"><h2 id="check" class="slash">{tr('Cómo acierta el modelo')}</h2>
  <p class="sp-muted"><slot /></p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="scroller" tabindex="0" role="region" aria-label={tr('Cómo acierta el modelo')}><table><thead><tr>{#each heads as h}<th scope="col">{h}</th>{/each}</tr></thead><tbody>{#each rows as r}<tr>{#each r as c, i}{#if i === 0}<th scope="row">{c}</th>{:else}<td>{c}</td>{/if}{/each}</tr>{/each}</tbody></table></div>
  <p class="sp-muted">{tr('Versión {model}. No la hemos comparado con las cuotas de las casas: superar a la referencia no significa ganar dinero apostando.', { model })}</p>
</section>
<style>
  .scroller { overflow-x: auto; margin-bottom: 14px; } table { width: 100%; max-width: 980px; border-collapse: collapse; } th, td { padding: 12px 18px 12px 0; text-align: left; border-bottom: 1px solid var(--nio-border); font-size: 15px; white-space: nowrap; } thead th { font-size: 13px; font-weight: 500; color: var(--nio-muted); } td { font: 700 22px/1 var(--font-display); }
</style>
