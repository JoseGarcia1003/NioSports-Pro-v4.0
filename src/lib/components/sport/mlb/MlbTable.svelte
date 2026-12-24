<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { msg, num, tr } from '$lib/i18n';
  import { badgeStyle } from '$lib/sports/core/duel-colors.js';
  import SportShell from '../SportShell.svelte';
  import DataTable from '../DataTable.svelte';
  import MlbSource from './MlbSource.svelte';
  export let data;
  const LEAGUE = { AL: msg('Liga Americana'), NL: msg('Liga Nacional') }, DIVISION = { E: msg('Este'), C: msg('Central'), W: msg('Oeste') };
  let league = 'AL';
  const three = x => num(x, 3, 3).replace(/^0(?=[.,])/, ''), wl = r => r.join('-'), share = r => r[0] / Math.max(1, r[0] + r[1]);
  $: columns = [{ key: 'w', label: tr('G||ganados'), title: tr('Ganados'), show: r => r.w }, { key: 'l', label: tr('P||perdidos'), title: tr('Perdidos'), show: r => r.l, low: true }, { key: 'pct', label: tr('%V'), title: tr('Porcentaje de victorias'), show: r => three(r.pct), strong: true }, { key: 'gb', label: tr('DIF. P'), title: tr('Partidos de diferencia con el líder'), show: r => (r.gb ? num(r.gb) : '—'), low: true },
    { key: 'home', label: tr('CASA'), title: tr('Balance como local'), show: r => wl(r.home), value: r => share(r.home) }, { key: 'away', label: tr('FUERA'), title: tr('Balance como visitante'), show: r => wl(r.away), value: r => share(r.away) }, { key: 'left', label: tr('ZURDOS'), title: tr('Balance ante abridores zurdos'), show: r => wl(r.left), value: r => share(r.left) }, { key: 'last10', label: tr('ÚLT. 10'), title: tr('Últimos 10 partidos'), show: r => wl(r.last10), value: r => r.last10[0] },
    { key: 'streak', label: tr('RACHA'), title: tr('Racha actual: G ganados, P perdidos'), show: r => (r.streak ? `${r.streak.won ? tr('G||ganados') : tr('P||perdidos')}${r.streak.n}` : '—'), value: r => (r.streak ? (r.streak.won ? 1 : -1) * r.streak.n : 0), tone: r => (r.streak?.won ? 'up' : 'down') },
    { key: 'rf', label: tr('CF'), title: tr('Carreras a favor'), show: r => r.rf }, { key: 'ra', label: tr('CC'), title: tr('Carreras en contra'), show: r => r.ra, low: true }, { key: 'diff', label: tr('DIF'), title: tr('Diferencia de carreras'), show: r => (r.diff > 0 ? '+' : '') + num(r.diff, 0), tone: r => (r.diff > 0 ? 'up' : r.diff < 0 ? 'down' : '') }];
</script>
<SportShell sport="mlb" title={tr('Clasificación')} lead={tr('Temporada regular {season}, por división. Calculada con los resultados de cada partido.', { season: data.shown })}>
  <div slot="tools" class="sp-pick"><div class="sp-segment" role="group" aria-label={tr('Liga')}>{#each Object.keys(LEAGUE) as l}<button type="button" aria-pressed={league === l} on:click={() => (league = l)}>{tr(LEAGUE[l])}</button>{/each}</div><label>{tr('Temporada')}<select value={data.shown} on:change={e => goto(`${$page.url.pathname}?season=${e.currentTarget.value}`, { noScroll: true, keepFocus: true })}>{#each data.seasons as s}<option value={s}>{s}</option>{/each}</select></label></div>
  {#each data.divisions.filter(d => d.league === league) as d (d.league + d.division)}
    <section><h2 class="slash">{tr(DIVISION[d.division])}</h2><DataTable {columns} rows={d.teams} label={`${tr(LEAGUE[league])}, ${tr(DIVISION[d.division])}`} first={tr('Equipo')} let:row><span class="club"><i class="sp-badge" style={badgeStyle(row.color)}>{row.abbr}</i>{row.name}</span></DataTable></section>
  {/each}
  <MlbSource slot="source" {data} />
</SportShell>
<style>.club { display: inline-flex; align-items: center; gap: 10px; } section:first-of-type { margin-top: 20px; }</style>
