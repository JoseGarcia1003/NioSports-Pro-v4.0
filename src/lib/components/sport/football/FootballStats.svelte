<script>
  import { num, pct, tr } from '$lib/i18n';
  import { badgeStyle } from '$lib/sports/core/duel-colors.js';
  import SportShell from '../SportShell.svelte';
  import DataTable from '../DataTable.svelte';
  import ModelCheck from '../ModelCheck.svelte';
  import LeaguePicker from './LeaguePicker.svelte';
  import FootballSource from './FootballSource.svelte';
  export let data;
  const season = s => (s === 2026 ? tr('{season}, en curso', { season: '2026-27' }) : `${s}-${String(s + 1).slice(2)}`);
  $: columns = [
    { key: 'attack', label: tr('ATAQUE'), title: tr('Goles que esperamos que marque a un rival medio en campo neutral'), show: r => num(r.attack, 2, 2), strong: true }, { key: 'defence', label: tr('DEFENSA'), title: tr('Goles que esperamos que reciba de un rival medio en campo neutral'), show: r => num(r.defence, 2, 2), low: true, strong: true },
    { key: 'gf', label: tr('GF/PJ'), title: tr('Goles a favor por partido'), show: r => num(r.gf, 2, 2) }, { key: 'ga', label: tr('GC/PJ'), title: tr('Goles en contra por partido'), show: r => num(r.ga, 2, 2), low: true },
    { key: 'over25', label: tr('+2,5'), title: tr('Partidos con más de 2,5 goles'), show: r => pct(r.over25, 0) }, { key: 'both', label: tr('AMBOS'), title: tr('Partidos en que marcan ambos'), show: r => pct(r.both, 0) }, { key: 'clean', label: tr('A CERO'), title: tr('Partidos sin recibir gol'), show: r => pct(r.clean, 0) },
    { key: 'ppg', label: tr('PTS/PJ'), title: tr('Puntos por partido'), show: r => num(r.ppg, 2, 2) }];
  $: rows = [...data.rows].sort((a, b) => (b.attack - b.defence) - (a.attack - a.defence));
</script>
<SportShell sport="football" title={tr('Estadísticas')} lead={tr('Fuerza de cada equipo según nuestro modelo y lo que ha hecho esta temporada.')} query={`?league=${data.league.id}`}>
  <div slot="tools" class="sp-pick"><LeaguePicker {data} /></div>
  <DataTable {columns} {rows} label={tr('Estadísticas de equipos')} first={tr('Equipo')} let:row><span class="club"><i class="sp-badge" style={badgeStyle(data.clubs[row.id].color)}>{data.clubs[row.id].abbr}</i>{data.clubs[row.id].name}</span></DataTable>
  <p class="sp-muted gap">{tr('Ataque y defensa descuentan el nivel de los rivales, así que pueden diferir de los goles por partido. En defensa, menos es mejor.')}</p>
  <ModelCheck model="1.0.0" heads={[tr('Temporada'), tr('Partidos'), tr('Acierta el favorito'), tr('Error del modelo'), tr('Error de la referencia')]} rows={data.evaluation.tests.map(t => [season(t.season), num(t.matches, 0), pct(t.result.favouriteWon, 0), num(t.result.logLoss, 3, 3), num(t.result.referenceLogLoss, 3, 3)])}>
    {tr('Fijamos sus ajustes con 2021-2023 y después lo probamos con partidos que no había visto, en las nueve ligas. El error es la pérdida logarítmica: cuanto más bajo, mejor. La referencia dice siempre la frecuencia habitual de local, empate y visitante.')}
  </ModelCheck>
  <FootballSource slot="source" {data} />
</SportShell>
<style>.club { display: inline-flex; align-items: center; gap: 10px; } .gap { margin-top: 16px; }</style>
