<script>
  import { tr, intlTag, trn } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { gameStatus } from '$lib/product/teams.js';
  import { countdown, duelStyle, periodsOf } from '$lib/product/duel.js';
  import TeamMark from './TeamMark.svelte';
  import RollingNumber from './RollingNumber.svelte';

  // The signature of NioSports: both teams collide along a gold seam, like the
  // two halves of the logo. Always a real game; missing facts are left out.
  export let game;
  /** { point, books } consensus total, or null. */
  export let line = null;
  /** Entry of /api/nba/context for this game, or null. */
  export let preview = null;
  export let label = '';
  /** Heading level of the team names. */
  export let level = 2;

  const clock = new Intl.DateTimeFormat(intlTag(), { hour: '2-digit', minute: '2-digit' });
  let now = Date.now();
  onMount(() => { const t = setInterval(() => { now = Date.now(); }, 30000); return () => clearInterval(t); });

  $: st = gameStatus(Number.isFinite(Date.parse(game.datetime)) ? game : { ...game, datetime: game.status }, d => clock.format(d));
  $: scored = st.score && Number.isFinite(game.home_team_score) && Number.isFinite(game.visitor_team_score);
  $: periods = scored ? periodsOf(game) : [];
  $: top = Math.max(1, ...periods.flatMap(([, a, b]) => [a, b]));
  $: until = scored ? null : countdown(game.datetime, now);
  $: sides = [
    { key: 'v', role: tr('Visitante'), team: game.visitor_team, pts: game.visitor_team_score, won: scored && game.visitor_team_score > game.home_team_score, form: preview?.visitor },
    { key: 'h', role: tr('Local'), team: game.home_team, pts: game.home_team_score, won: scored && game.home_team_score > game.visitor_team_score, form: preview?.home }
  ];
  const wl = r => `${r.w}-${r.l}`;
</script>

{#key game.id}
<div class="duel" class:is-live={st.live} style={duelStyle(game)}>
  <div class="field" aria-hidden="true"><i class="half v"></i><i class="half h"></i><i class="glow"></i><i class="seam"></i></div>

  <div class="top">
    <span class="label">{label}</span>
    {#if line && !st.score}<span class="line">O/U {line.point.toLocaleString(intlTag(), { maximumFractionDigits: 1 })}<small> · {trn(line.books, '{n} casa', '{n} casas')}</small></span>{/if}
  </div>

  <div class="face">
    {#each sides as s (s.key)}
      <div class={`side ${s.key}`} class:won={s.won} class:lost={scored && !st.live && !s.won}>
        <span class="abbr" aria-hidden="true">{s.team.abbreviation}</span>
        {#if scored}<b class="pts"><RollingNumber value={s.pts} /></b>{/if}
        <div class="who">
          <div class="id"><TeamMark team={s.team.abbreviation} size={40} decorative /><svelte:element this={`h${level}`} class="name">{s.team.full_name}</svelte:element></div>
          <span class="role">{s.role}{#if s.form}{' · '}{wl(s.form.record)}{/if}</span>
          {#if s.form?.recent?.length}
            <span class="form" role="img" aria-label={tr('Últimos {length}: {length2} ganados', { length: s.form.recent.length, length2: s.form.recent.filter(g => g.pts > g.oppPts).length })}>{#each [...s.form.recent].reverse() as g}<i class:w={g.pts > g.oppPts}></i>{/each}</span>
          {/if}
        </div>
      </div>
    {/each}
    <div class="mid">
      <strong class:live={st.live} class:clock={!scored}>{#if st.live}<i class="pulse" aria-hidden="true"></i>{/if}{st.label}</strong>
      {#if until}<span>{until}</span>{/if}
    </div>
  </div>

  {#if periods.length}
    <table class="periods">
      <caption class="sr">{tr('Puntos por periodo')}</caption>
      <thead class="sr"><tr><th scope="col">{tr('Periodo')}</th><th scope="col">{game.visitor_team.abbreviation}</th><th scope="col">{game.home_team.abbreviation}</th></tr></thead>
      <tbody>
        {#each periods as [name, a, b]}
          <tr><th scope="row">{name}</th>
            <td class="a" class:best={a > b}><i style={`--n:${a / top}`}></i><span>{a}</span></td>
            <td class="b" class:best={b > a}><i style={`--n:${b / top}`}></i><span>{b}</span></td></tr>
        {/each}
      </tbody>
    </table>
  {/if}
  {#if $$slots.default}<div class="actions"><slot /></div>{/if}
</div>
{/key}

<style>
  /* Always on graphite, also in the light theme: it is the court, not a card. */
  .duel { --ink: #fff; --soft: rgba(255, 255, 255, .78); position: relative; isolation: isolate; overflow: hidden; border-radius: 24px; background: #0a0c10; color: var(--ink); padding: 20px 28px 22px; box-shadow: 0 30px 70px -20px var(--nio-shadow); font-variant-numeric: tabular-nums; container-type: inline-size; }
  .field, .field i { position: absolute; inset: 0; }
  .field { z-index: -1; }
  .half.v { clip-path: polygon(0 0, 57% 0, 43% 100%, 0 100%); background: radial-gradient(120% 130% at 0% 0%, color-mix(in srgb, var(--v) 74%, #0a0c10), color-mix(in srgb, var(--v) 34%, #0a0c10) 58%, color-mix(in srgb, var(--v) 16%, #0a0c10)); animation: from-left .6s var(--ease-out) both; }
  .half.h { clip-path: polygon(57% 0, 100% 0, 100% 100%, 43% 100%); background: radial-gradient(120% 130% at 100% 0%, color-mix(in srgb, var(--h) 74%, #0a0c10), color-mix(in srgb, var(--h) 34%, #0a0c10) 58%, color-mix(in srgb, var(--h) 16%, #0a0c10)); animation: from-right .6s var(--ease-out) both; }
  .glow { background: radial-gradient(38% 90% at 50% 50%, rgba(245, 192, 74, .2), transparent 70%); animation: appear .5s .3s both; }
  .seam { clip-path: polygon(calc(57% - 1.5px) 0, calc(57% + 1.5px) 0, calc(43% + 1.5px) 100%, calc(43% - 1.5px) 100%); background: linear-gradient(180deg, #f5c04a, #fff3cf 50%, #f5c04a) 0 0 / 100% 200%; animation: strike .5s .28s cubic-bezier(.7, 0, .2, 1) both; }
  .is-live .seam { animation: strike .5s .28s cubic-bezier(.7, 0, .2, 1) both, current 2.6s 1s linear infinite; }
  @keyframes from-left { from { transform: translateX(-14%); opacity: 0; } }
  @keyframes from-right { from { transform: translateX(14%); opacity: 0; } }
  @keyframes strike { from { transform: translateY(-101%); } }
  @keyframes current { to { background-position: 0 200%; } }
  @keyframes appear { from { opacity: 0; } }

  .top { display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 28px; font-size: 13px; font-weight: 600; color: var(--soft); }
  .line { font-weight: 700; color: #ffd77a; white-space: nowrap; }
  .line small { font-size: 12px; color: var(--soft); font-weight: 500; }

  .face { display: grid; grid-template-columns: 1fr 1fr; align-items: center; min-height: 230px; position: relative; }
  .side { display: grid; grid-template-columns: auto 1fr; column-gap: 22px; align-items: center; min-width: 0; padding-right: 15%; animation: rise .5s .12s var(--ease-out) both; }
  .side.h { grid-template-columns: 1fr auto; text-align: right; padding: 0 0 0 15%; }
  @keyframes rise { from { transform: translateY(14px); opacity: 0; } }
  .abbr { font-family: var(--font-display); font-weight: 800; font-size: clamp(56px, 10cqi, 124px); line-height: .82; letter-spacing: -.01em; }
  .pts { font-family: var(--font-display); font-weight: 800; font-size: clamp(56px, 10cqi, 124px); line-height: .82; text-align: right; }
  .side.h .abbr { grid-column: 2; grid-row: 1; }
  .side.h .pts { grid-column: 1; grid-row: 1; text-align: left; }
  .lost .pts { opacity: .55; }
  .who { grid-column: 1 / -1; margin-top: 18px; display: grid; gap: 5px; min-width: 0; }
  .side.h .who { justify-items: end; }
  .id { display: flex; align-items: center; gap: 12px; } .side.h .id { flex-direction: row-reverse; }
  .name { margin: 0; font: 700 18px/1.2 var(--font-sans); letter-spacing: -.01em; text-transform: none; color: var(--ink); }
  .role { font-size: 13px; color: var(--soft); }
  .form { display: inline-flex; gap: 4px; margin-top: 3px; }
  .form i { width: 16px; height: 5px; border-radius: 3px; background: rgba(255, 255, 255, .3); }
  .form i.w { background: #fff; }

  .mid { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: grid; justify-items: center; gap: 4px; }
  .mid strong { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 999px; background: #0a0c10; border: 1px solid rgba(245, 192, 74, .55); font-size: 14px; font-weight: 700; white-space: nowrap; }
  .mid strong.clock { font-family: var(--font-display); font-weight: 800; font-size: 30px; line-height: 1; padding: 10px 18px; }
  .mid strong.live { color: #2fd17a; }
  .mid span { padding: 3px 10px; border-radius: 999px; background: rgba(10, 12, 16, .8); font-size: 13px; font-weight: 600; color: #fff; white-space: nowrap; }
  .pulse { width: 8px; height: 8px; border-radius: 50%; background: #2fd17a; animation: pulse 1.8s infinite; }
  @keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(47, 209, 122, .6); } 80%, 100% { box-shadow: 0 0 0 9px transparent; } }

  .periods { display: block; margin: 4px auto 0; width: fit-content; max-width: 100%; padding: 12px 18px; border-radius: 16px; background: rgba(10, 12, 16, .86); }
  .periods tbody { display: flex; gap: clamp(14px, 3cqi, 30px); }
  .periods tr { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 7px; justify-items: center; }
  .periods th { grid-column: 1 / -1; grid-row: 2; font-size: 12px; font-weight: 600; color: var(--soft); }
  .periods td { display: grid; gap: 4px; justify-items: center; align-content: end; height: 62px; padding: 0; font-size: 13px; font-weight: 500; color: var(--soft); }
  .periods td i { order: 2; width: 20px; height: calc(var(--n) * 40px); border-radius: 4px 4px 2px 2px; background: var(--vb); transform-origin: bottom; animation: grow .5s .35s var(--ease-out) both; }
  .periods .b i { background: var(--hb); }
  .periods .best { font-weight: 800; color: #fff; }
  @keyframes grow { from { transform: scaleY(0); } }

  .actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 18px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }

  @container (max-width: 640px) {
    .face { min-height: 0; padding: 26px 0 14px; align-items: start; }
    .side, .side.h { grid-template-columns: 1fr; padding: 0; justify-items: start; row-gap: 12px; }
    .side.h { justify-items: end; }
    .side.h .abbr, .side.h .pts { grid-column: 1; grid-row: auto; }
    .abbr { font-size: 46px; }
    .pts { font-size: 76px; }
    .who { margin-top: 4px; max-width: 46cqi; } .side.h .who { justify-content: end; } .id { gap: 8px; }
    .name { font-size: 15px; }
    .mid { top: 26px; transform: translateX(-50%); }
    .mid span { position: absolute; bottom: calc(100% + 6px); }
    .mid strong { font-size: 13px; padding: 6px 11px; }
    .mid strong.clock { font-size: 24px; padding: 8px 14px; }
    .periods { padding: 10px 12px; }
  }
  @media (max-width: 640px) { .duel { padding: 16px 18px 18px; border-radius: 20px; } }
  @media (prefers-reduced-motion: reduce) { .duel *, .duel .field i, .is-live .seam { animation: none; } }
</style>
