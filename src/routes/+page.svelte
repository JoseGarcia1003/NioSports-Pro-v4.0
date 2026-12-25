<script>
  import { tr } from '$lib/i18n';
 import { isAuthenticated } from '$lib/stores/auth';
 import LandingExperience from '$lib/components/landing/LandingExperience.svelte';
 import Today from './today/+page.svelte';
 export let data;
</script>
<svelte:head><title>{tr('NioSports Pro · Deportes, análisis y bankroll')}</title></svelte:head>
{#if $isAuthenticated}<Today/>{:else}<LandingExperience featured={data.featured}/>{/if}
