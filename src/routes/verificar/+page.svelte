<script>
  import { tr, intlTag, trn, pct, link } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { ShieldCheck, ShieldAlert, Download, Lock, Clock } from 'lucide-svelte';
  import { verifyChain, sha256Hex, GENESIS } from '$lib/integrity/seal.js';
  import { marketLabel, modelLabel, sportLabel } from '$lib/product/labels.js';

  // Public verification: the browser re-computes every SHA-256 itself and checks
  // the chain links. Nothing here trusts a "verified" flag sent by our server.
  let state = 'loading', seals = [], verdicts = new Map(), chainOk = null, open = null;
  let pasted = '', pastedHash = '', pastedResult = null;

  const dt = new Intl.DateTimeFormat(intlTag(), { dateStyle: 'medium', timeStyle: 'short' });
  const when = v => (v ? dt.format(new Date(v)) : '—');
  const short = h => `${h.slice(0, 10)}…${h.slice(-6)}`;
  // The predicted side of a sealed football or tennis match, in words.
  const pickOf = (s, e) => (s.sport === 'tennis' ? (e.pick === e.a.id ? e.a.name : e.b.name) : e.pick === 'draw' ? tr('Empate||fútbol') : e[e.pick].name);
  const num = v => (typeof v === 'number' ? v.toLocaleString(intlTag(), { maximumFractionDigits: 1 }) : v);

  onMount(async () => {
    try {
      const res = await fetch('/api/public/seals?limit=200');
      const body = await res.json();
      if (!res.ok) throw new Error();
      seals = body.seals;
      const asc = [...seals].sort((a, b) => a.seq - b.seq);
      const startPrev = asc[0]?.seq === 1 ? GENESIS : null;
      const result = await verifyChain(asc, { startPrev });
      verdicts = new Map(result.records.map(r => [r.seq, r]));
      chainOk = result.ok;
      state = 'ready';
    } catch { state = 'unavailable'; }
  });

  async function checkPasted() {
    const text = pasted.trim();
    if (!text) return;
    const hash = await sha256Hex(text);
    const known = seals.find(s => s.hash === hash);
    pastedResult = { hash, matches: pastedHash ? hash === pastedHash.trim().toLowerCase() : null, known };
  }
  const entries = s => { try { return JSON.parse(s.text).entries; } catch { return []; } };
  const download = s => {
    const url = URL.createObjectURL(new Blob([s.text], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `niosports-${s.editionKey.replace(/:/g, '_')}.json` });
    a.click(); URL.revokeObjectURL(url);
  };
</script>

<svelte:head><title>{tr('Verificar pronósticos · NioSports Pro')}</title></svelte:head>

<div class="page">
  <header class="head">
    <p class="eyebrow">{tr('Transparencia · Registro sellado')}</p>
    <h1>{tr('Verifica cada pronóstico')}</h1>
    <p class="lead">{tr('Cada edición se guarda como un texto exacto y se resume con una huella SHA-256 antes del primer partido. Cada huella incluye la anterior, formando una cadena: cambiar cualquier registro pasado rompería todos los siguientes. Tu navegador recalcula aquí todas las huellas; no tienes que confiar en nosotros.')}</p>
  </header>

  {#if state === 'loading'}
    <p class="state" role="status">{tr('Cargando el registro y verificando en tu navegador…')}</p>
  {:else if state === 'unavailable'}
    <p class="state">{tr('No pudimos cargar el registro. Inténtalo más tarde.')}</p>
  {:else}
    <div class="summary" class:bad={!chainOk} role="status">
      {#if chainOk}<ShieldCheck size={22} aria-hidden="true" />{:else}<ShieldAlert size={22} aria-hidden="true" />{/if}
      <p><b>{chainOk ? tr('Cadena íntegra') : tr('Se detectó una inconsistencia')}</b> {trn(seals.length, '· {n} registro verificado en este navegador con Web Crypto (SHA-256).', '· {n} registros verificados en este navegador con Web Crypto (SHA-256).')}</p>
    </div>

    {#if !seals.length}
      <p class="state">{tr('Todavía no hay ediciones selladas.')}</p>
    {:else}
      <ol class="ledger">
        {#each seals as s (s.seq)}
          {@const v = verdicts.get(s.seq)}
          <li class="seal">
            <div class="row">
              <span class="seq">#{s.seq}</span>
              <div class="what">
                <strong>{sportLabel(s.sport)} · {marketLabel(s.market)} · {s.day}</strong>
                <small>{trn(s.entryCount, '{n} pronóstico', '{n} pronósticos')} · <span title={s.model}>{modelLabel(s.model)}</span></small>
              </div>
              <span class="badge" class:ok={v?.ok} class:fail={!v?.ok}>{v?.ok ? (v.content === 'verified' ? tr('Verificado') : tr('Huella encadenada')) : 'Error'}</span>
            </div>
            <dl class="meta">
              <div><dt>{tr('Huella')}</dt><dd><code title={s.hash}>{short(s.hash)}</code></dd></div>
              <div><dt>{tr('Sellado')}</dt><dd>{when(s.sealedAt)}</dd></div>
              <div><dt>{tr('Primer partido')}</dt><dd>{when(s.firstEventAt)}</dd></div>
              <div><dt>{tr('Anclaje externo')}</dt><dd>{s.anchors.length ? `OpenTimestamps (${s.anchors.length})` : tr('Pendiente')}</dd></div>
            </dl>
            {#if s.backfilled}<p class="note"><Clock size={14} aria-hidden="true" /> {tr('Sellado retroactivamente desde una tabla inmutable: no prueba por sí solo que el contenido existiera antes del partido.')}</p>{/if}
            {#if v && !v.ok}<p class="note fail">{tr('Problemas: {v}', { v: v.problems.join(', ') })}</p>{/if}
            {#if s.revealed && s.text}
              <div class="actions">
                <button type="button" on:click={() => (open = open === s.seq ? null : s.seq)} aria-expanded={open === s.seq}>{open === s.seq ? tr('Ocultar contenido') : tr('Ver contenido sellado')}</button>
                <button type="button" on:click={() => download(s)}><Download size={14} aria-hidden="true" /> {tr('Texto exacto (.json)')}</button>
                {#each s.anchors as a}<a href={`/api/public/seals/${s.hash}/ots?calendar=${encodeURIComponent(a.calendar)}`}><Download size={14} aria-hidden="true" /> {tr('Prueba .ots')}</a>{/each}
              </div>
              {#if open === s.seq}
                <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                <div class="scroller" tabindex="0" role="region" aria-label={tr('Contenido sellado del registro {seq}', { seq: s.seq })}>
                  {#if s.sport !== 'nba'}<table>
                    <thead><tr><th scope="col">{tr('Partido')}</th><th scope="col">{tr('Pronóstico')}</th><th scope="col">{tr('Prob. modelo')}</th></tr></thead>
                    <tbody>{#each entries(s) as e}<tr><th scope="row">{e.name}</th><td>{pickOf(s, e)}</td><td>{pct(e.model.p, 0)}</td></tr>{/each}</tbody>
                  </table>{:else}<table>
                    <thead><tr><th scope="col">{tr('Jugador')}</th><th scope="col">{tr('Lado')}</th><th scope="col">{tr('Línea')}</th><th scope="col">{tr('Prob. modelo')}</th></tr></thead>
                    <tbody>{#each entries(s) as e}<tr><th scope="row">{e.name}</th><td>{e.side === 'over' ? tr('Más de') : tr('Menos de')}</td><td>{num(e.line)}</td><td>{e.model?.p != null ? pct(e.model.p, 0) : '—'}</td></tr>{/each}</tbody>
                  </table>{/if}
                </div>
              {/if}
            {:else}
              <p class="note"><Lock size={14} aria-hidden="true" /> {tr('Contenido oculto hasta {revealAfter}. La huella ya es pública: cuando se revele, cualquiera podrá comprobar que coincide.', { revealAfter: when(s.revealAfter) })}</p>
            {/if}
          </li>
        {/each}
      </ol>
    {/if}

    <section class="check" aria-labelledby="check-title">
      <h2 id="check-title">{tr('Comprueba un texto tú mismo')}</h2>
      <p class="muted">{tr('Pega el texto exacto de una edición (el archivo .json descargado) y, si quieres, la huella publicada. Calculamos el SHA-256 en tu navegador.')}</p>
      <label for="pasted">{tr('Texto sellado')}</label>
      <textarea id="pasted" bind:value={pasted} rows="4" spellcheck="false"></textarea>
      <label for="pasted-hash">{tr('Huella publicada (opcional)')}</label>
      <input id="pasted-hash" bind:value={pastedHash} autocomplete="off" spellcheck="false" />
      <button type="button" class="primary" on:click={checkPasted}>{tr('Calcular SHA-256')}</button>
      {#if pastedResult}
        <p class="result" role="status"><code>{pastedResult.hash}</code><br />
          {#if pastedResult.matches === true}{tr('Coincide con la huella indicada.')}{:else if pastedResult.matches === false}{tr('No coincide con la huella indicada: el texto no es el sellado.')}{/if}
          {pastedResult.known ? tr(' Es el registro #{seq} del libro.', { seq: pastedResult.known.seq }) : tr(' No corresponde a ningún registro listado.')}</p>
      {/if}
    </section>
  {/if}

  <section class="limits" aria-labelledby="limits-title">
    <h2 id="limits-title">{tr('Qué demuestra y qué no')}</h2>
    <ul>
      <li><b>{tr('Demuestra integridad:')}</b> {tr('si alguien cambiara una coma de un registro, su huella y toda la cadena posterior dejarían de cuadrar en tu navegador.')}</li>
      <li><b>{tr('La base de datos rechaza cambios:')}</b> {tr('verifica cada huella al guardarla, exige el orden de la cadena y que el sellado sea anterior al primer partido, y no permite editar ni borrar.')}</li>
      <li><b>{tr('Anclaje independiente:')}</b> {tr('cada huella se envía a calendarios públicos de OpenTimestamps, que la anclan en la cadena de bloques de Bitcoin (en horas). La prueba .ots se verifica con la herramienta oficial')} <code>{tr('ots verify')}</code> {tr('sin depender de NioSports.')}</li>
      <li><b>{tr('Límite:')}</b> {tr('mientras una huella no está anclada, la prueba de fecha depende de nuestra base de datos. Quien administre el servidor podría, en teoría, reescribir la cadena entera antes del anclaje; el anclaje externo es lo que lo impide.')}</li>
      <li><b>{tr('Límite:')}</b> {tr('el sello prueba qué se publicó y cuándo, no que el pronóstico sea bueno. Para eso está la')} <a href={link('/transparencia')}>{tr('calibración pública')}</a>.</li>
    </ul>
  </section>
</div>

<style>
  .page { max-width: 1320px; margin: 0 auto; padding: 26px 24px 100px; color: var(--nio-ink); font-variant-numeric: tabular-nums; }
  .eyebrow { font-size: 14px; color: var(--nio-muted); margin: 0 0 6px; }
  h1 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(34px, 4vw, 52px); line-height: .95; margin: 0 0 12px; }
  h2 { font-family: var(--font-display); text-transform: uppercase; font-size: 22px; margin: 0 0 10px; }
  .lead { color: var(--nio-muted); line-height: 1.6; max-width: 760px; margin: 0 0 24px; }
  .state, .muted { color: var(--nio-muted); }
  .state { margin: 0 0 18px; }
  .summary { display: flex; gap: 12px; align-items: center; padding: 14px 16px; border-radius: 12px; border: 1px solid var(--nio-gold-border); background: var(--nio-gold-soft); margin-bottom: 18px; color: var(--nio-hit); }
  .summary.bad { color: var(--nio-miss); border-color: var(--nio-miss); }
  .summary p { margin: 0; color: var(--nio-ink); font-size: 14px; }
  .ledger { list-style: none; padding: 0; margin: 0 0 28px; display: grid; gap: 12px; }
  .seal { border: 1px solid var(--nio-border); border-radius: 14px; background: var(--nio-surface); padding: 16px; display: grid; gap: 10px; }
  .row { display: flex; align-items: center; gap: 12px; }
  .seq { font-family: var(--font-display); font-size: 22px; font-weight: 800; color: var(--nio-accent); min-width: 40px; }
  .what { display: grid; flex: 1; min-width: 0; }
  .what small { color: var(--nio-muted); }
  .badge { font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--nio-border); white-space: nowrap; }
  .badge.ok { color: var(--nio-hit); } .badge.fail { color: var(--nio-miss); }
  .meta { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin: 0; }
  dt { font-size: 13px; text-transform: uppercase; letter-spacing: .08em; color: var(--nio-muted); font-weight: 600; }
  dd { margin: 2px 0 0; font-size: 13px; overflow-wrap: anywhere; }
  code { font-size: 12px; overflow-wrap: anywhere; }
  .note { margin: 0; display: flex; gap: 6px; align-items: flex-start; font-size: 13px; color: var(--nio-muted); line-height: 1.5; }
  .note.fail { color: var(--nio-miss); }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .actions button, .actions a, .primary { display: inline-flex; align-items: center; gap: 6px; min-height: var(--tap, 44px); padding: 0 12px; border-radius: 9px; border: 1px solid var(--nio-border); background: var(--nio-raised); color: var(--nio-ink); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; text-decoration: none; }
  .primary { background: var(--nio-action); color: var(--nio-action-ink); border: 0; min-height: var(--tap, 44px); margin-top: 4px; justify-self: start; }
  .scroller { overflow-x: auto; border: 1px solid var(--nio-border); border-radius: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 8px 10px; text-align: left; border-bottom: 1px solid var(--nio-border); white-space: nowrap; }
  thead th { background: var(--nio-raised); color: var(--nio-muted); font-size: 13px; }
  .check { border: 1px solid var(--nio-border); border-radius: 14px; background: var(--nio-surface); padding: 18px; display: grid; gap: 8px; margin-bottom: 24px; }
  label { font-size: 12px; font-weight: 600; color: var(--nio-muted); }
  textarea, input { width: 100%; box-sizing: border-box; border: 1px solid var(--nio-border); border-radius: 10px; background: var(--nio-raised); color: var(--nio-ink); font: 12px/1.5 ui-monospace, monospace; padding: 10px; }
  .result { margin: 6px 0 0; font-size: 13px; line-height: 1.6; }
  .limits ul { margin: 0; padding-left: 20px; color: var(--nio-muted); line-height: 1.7; font-size: 14px; }
  .limits b { color: var(--nio-ink); }
  .limits a { color: var(--nio-accent); }
  button:focus-visible, a:focus-visible, textarea:focus-visible, input:focus-visible, .scroller:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  @media (max-width: 640px) { .page { padding: 24px 16px 100px; } .meta { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
