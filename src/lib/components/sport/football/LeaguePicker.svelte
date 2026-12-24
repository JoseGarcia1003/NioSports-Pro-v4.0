<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { tr } from '$lib/i18n';
  /** League selector; keeps the section and drops the clubs of the previous league. */
  export let data;
  const change = e => goto(`${$page.url.pathname}?league=${e.currentTarget.value}`, { noScroll: true, keepFocus: true });
</script>
<label class="sp-wide">{tr('Liga')}<select value={data.league.id} on:change={change}>{#each data.leagues as l}<option value={l.id}>{l.name} · {tr(l.country)}</option>{/each}</select></label>
