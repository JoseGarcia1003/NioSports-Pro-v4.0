<script>
  import { Check, Languages } from 'lucide-svelte';
  import { LOCALES, locale, tr } from '$lib/i18n';
  import { changeLanguage } from '$lib/i18n/switch.js';
  /** false: both languages side by side (Cuenta). true: one button to the other language. */
  export let compact = false;
  const current = locale();
  const other = LOCALES.find(l => l.id !== current);
</script>

{#if compact}
  <button type="button" class="compact" lang={other.id} aria-label={other.id === 'en' ? 'EN, switch to English' : 'ES, cambiar a español'} on:click={() => changeLanguage(other.id)}><Languages size={17} aria-hidden="true" /><span>{other.id.toUpperCase()}</span></button>
{:else}
  <div class="both" role="group" aria-label={tr('Idioma')}>
    {#each LOCALES as l}
      <button type="button" lang={l.id} class:chosen={l.id === current} aria-pressed={l.id === current} on:click={() => l.id !== current && changeLanguage(l.id)}>{l.name} {#if l.id === current}<Check size={14} aria-hidden="true" />{/if}</button>
    {/each}
  </div>
{/if}

<style>
  .compact { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 44px; min-height: 44px; padding: 0 10px; border: 0; border-radius: 10px; background: none; color: var(--nio-ink); font: 700 13px 'DM Sans', sans-serif; cursor: pointer; }
  .compact:hover { background: var(--nio-raised); }
  .both { display: flex; flex-wrap: wrap; gap: 8px; }
  .both button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 0 14px; border: 1px solid var(--nio-border); border-radius: 10px; background: none; color: var(--nio-ink); font: 600 14px 'DM Sans', sans-serif; cursor: pointer; }
  .both button.chosen { border-color: var(--nio-gold); }
  button:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  @media (max-width: 400px) { .compact :global(svg) { display: none; } }
</style>
