<script>
  import { tr } from '$lib/i18n';
  import MyBets from '$lib/components/MyBets.svelte';
</script>
<svelte:head><title>{tr('Mis apuestas · NioSports Pro')}</title></svelte:head>
<div class="product-page">
  <header class="product-heading"><div>
    <h1>{tr('Mis apuestas')}</h1>
    <p>{tr('Lo que guardaste, cómo va y cómo terminó. Los resultados y tu bankroll se actualizan solos.')}</p>
  </div></header>
  <MyBets />
</div>
