<script>
  // Short state of a player in the injury report. The word carries the meaning; the colour only helps.
  import { tr } from '$lib/i18n';
  import { injuryLabel } from '$lib/product/labels.js';
  /** @type {{ kind: string, status: string } | null | undefined} */
  export let injury = null;
</script>

{#if injury}<em class={`tag ${injury.kind}`} title={tr('Parte de lesiones')}>{injuryLabel(injury)}</em>{/if}

<style>
  .tag { display: inline-flex; align-items: center; min-height: 20px; padding: 0 8px; border: 1px solid var(--nio-border); border-radius: 999px; color: var(--nio-ink); font: 600 12px/1 var(--font-sans); font-style: normal; white-space: nowrap; }
  .out, .doubtful { border-color: color-mix(in srgb, var(--nio-miss) 55%, transparent); color: var(--nio-miss); }
  .questionable { border-color: var(--nio-gold-border); }
</style>
