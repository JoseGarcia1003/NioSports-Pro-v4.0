<script>
  import { longDay, tr } from '$lib/i18n';
  export let data;
  export let lineups = false;
</script>
<p>{tr('Resultados hasta el {date}.', { date: longDay(data.asOf) })}{' '}{tr('Fuentes:')} <a href="https://github.com/openfootball" rel="noopener">openfootball</a> ({tr('dominio público')}) {tr('y')} <a href={data.page} rel="noopener">Wikipedia</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="license noopener">CC BY-SA 4.0</a>).{#if lineups}{' '}{tr('Alineaciones y goles por jugador: temporada {season}.', { season: `${data.squadSeason}-${String(data.squadSeason + 1).slice(2)}` })}{/if}</p>
<slot />
