<script>
  import { longDay, tr } from '$lib/i18n';
  export let data;
</script>
<p>{tr('Cuadros revisados el {date}.', { date: longDay(data.asOf) })}{' '}{tr('Fuentes:')} <a href={data.page} rel="noopener">Wikipedia</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="license noopener">CC BY-SA 4.0</a>).{' '}{tr('Los cuadros dan la semana del torneo, no el día de cada partido: por eso mostramos el mes.')}</p>
<slot />
