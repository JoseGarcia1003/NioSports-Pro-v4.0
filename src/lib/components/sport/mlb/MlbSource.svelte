<script>
  import { day, tr } from '$lib/i18n';
  export let data;
</script>
<p>{tr('Temporada regular, partidos hasta el {date}.', { date: day(data.asOf, { day: 'numeric', month: 'long', year: 'numeric' }) })} <span lang="en">The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at <a href="https://www.retrosheet.org" rel="noopener">www.retrosheet.org</a>.</span></p>
<slot />
