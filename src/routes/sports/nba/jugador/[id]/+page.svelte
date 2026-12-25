<script>
  import PlayerProfile from '$lib/components/PlayerProfile.svelte';
  export let data;
</script>
{#key data.id}<PlayerProfile id={data.id} />{/key}
