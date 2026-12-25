<script>
  import GameReport from '$lib/components/GameReport.svelte';
  export let data;
</script>
{#key data.id}<GameReport id={data.id} />{/key}
