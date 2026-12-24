<script>
  import { tr } from '$lib/i18n';
  import NbaPropsBoard from '$lib/components/NbaPropsBoard.svelte';
</script>

<svelte:head>
  <title>{tr('Mercado de puntos NBA · NioSports Pro')}</title>
</svelte:head>
<NbaPropsBoard mode="teams" />
