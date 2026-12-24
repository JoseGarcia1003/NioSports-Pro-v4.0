<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { tr } from '$lib/i18n';
  /** ATP or WTA; keeps the section. */
  export let data;
</script>
<div class="sp-segment" role="group" aria-label={tr('Circuito')}>{#each data.tours as t}<button type="button" aria-pressed={t.id === data.tour.id} on:click={() => goto(`${$page.url.pathname}?tour=${t.id}`, { noScroll: true, keepFocus: true })}>{t.name}</button>{/each}</div>
