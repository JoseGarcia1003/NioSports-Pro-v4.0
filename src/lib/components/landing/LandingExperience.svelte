<script>
  import { tr, link } from '$lib/i18n';
  import { ArrowDown, Check, ChevronDown } from 'lucide-svelte';
  import LanguageSwitch from '$lib/components/LanguageSwitch.svelte';
  import Logo from '$lib/components/Logo.svelte';
  import NbaTodayBoard from '$lib/components/NbaTodayBoard.svelte';
  import MatchAnalysis from './MatchAnalysis.svelte';

  /** Next real match with its estimate, or null. */
  export let featured = null;

  // `open`: visitors can use it without an account.
  const offer = [
    { title: 'NBA', open: true, text: tr('Partidos, estadísticas y clasificación, y quién crece cuando falta la figura: con los partidos que lo sostienen.'), href: link('/sports/nba/tendencias') },
    { title: tr('Fútbol'), open: true, text: tr('Probabilidad de cada resultado y goles esperados en nueve ligas, con enfrentamientos, casa y fuera y qué cambia sin el goleador.'), href: link('/deportes/futbol') },
    { title: tr('Tenis'), open: true, text: tr('Dos jugadores frente a frente en ATP y WTA: nivel en cada superficie, historial entre ellos y ranking.'), href: link('/deportes/tenis') },
    { title: tr('Béisbol'), open: true, text: tr('Ganador y carreras esperadas en la MLB según bateo, abridor, relevo y estadio, y qué bateador rinde contra quién.'), href: link('/deportes/mlb') },
    { title: tr('Props de jugadores NBA'), open: false, text: tr('Acierto L5/L10/L20 y de temporada frente a la línea, local/visitante, con y sin un compañero, y la defensa del rival. Cada pantalla dice hasta qué día llegan los datos.'), href: '/sports/nba/props' },
    { title: tr('Props de equipo y totales'), open: false, text: tr('Puntos de cada equipo y total del partido frente a la línea real de las casas, además de primera mitad y primer cuarto.'), href: '/sports/nba/puntos' },
    { title: tr('Tu bankroll'), open: false, text: tr('Capital disponible, comprometido y beneficio separados. Un registro, no una casa de apuestas.'), href: '/bankroll' }
  ];
</script>

<div class="landing">
  <header class="masthead">
    <a href={link('/')} class="brand" aria-label={tr('NioSports Pro, inicio')}><Logo size={34} /></a>
    <nav aria-label={tr('Secciones')}>
      <a href="#ofrece">{tr('Qué incluye')}</a>
      <a href="#principios">{tr('Cómo trabajamos')}</a>
      <a href={link('/deportes')}>{tr('Deportes')}</a>
      <a href={link('/transparencia')}>{tr('Transparencia')}</a>
      <a href="#preguntas">{tr('Preguntas')}</a>
    </nav>
    <div class="access"><LanguageSwitch compact /><a class="sign-in" href="/login">{tr('Entrar')}</a><a class="join" href="/login?modo=registro">{tr('Crear cuenta')}</a></div>
  </header>

  <section class="hero" aria-labelledby="landing-title">
    <h1 id="landing-title">{tr('El partido,')}<br />{tr('explicado')}<br /><span>{tr('con datos.')}</span></h1>
    <div class="copy">
      <p class="intro">{tr('Qué cambia cuando falta la figura, quién domina a quién y qué probabilidad tiene cada resultado, en cuatro deportes. Cada cifra dice su fuente y su fecha; si un dato falta, lo decimos.')}</p>
      <div class="actions">
        <a class="primary" href="/login?modo=registro">{tr('Crear cuenta gratis')}</a>
        <a class="secondary" href="#ofrece">{tr('Qué incluye')} <ArrowDown size={16} /></a>
      </div>
    </div>
  </section>

  <div class="live"><NbaTodayBoard insight cta={{ href: link('/sports/nba/tendencias'), label: tr('Ver las tendencias de este partido') }} /></div>

  {#if featured}<div><MatchAnalysis match={featured} /></div>{/if}

  <section class="offer" id="ofrece" aria-labelledby="offer-title">
    <h2 id="offer-title">{tr('Todo lo que puedes hacer hoy')}</h2>
    <ul>
      {#each offer as item}
        <li><h3><a href={item.href}>{item.title}</a></h3><p>{item.text}</p><span class="chip" class:on={item.open}>{item.open ? tr('Abierto a todos') : tr('Con cuenta gratis')}</span></li>
      {/each}
    </ul>
  </section>

  <section class="principles" id="principios" aria-label={tr('Principios')}>
    <p><Check size={17} /> {tr('Datos con fuente y hora de corte')}</p>
    <p><Check size={17} /> {tr('Sin pronóstico si la evidencia no alcanza')}</p>
    <p><Check size={17} /> {tr('Ejemplos siempre rotulados')}</p>
    <p><Check size={17} /> {tr('Sin promesas de ganancias')}</p>
  </section>

  <section class="questions" id="preguntas" aria-labelledby="questions-title">
    <h2 id="questions-title">{tr('Preguntas claras.')}</h2>
    <div>
      <details><summary>{tr('¿Los pronósticos garantizan ganancias?')}<ChevronDown size={18} /></summary><p>{tr('No. Son estimaciones con incertidumbre. Sellamos los pronósticos antes de cada partido y publicamos los aciertos y los fallos con su muestra; con pocos partidos, ese porcentaje todavía no prueba nada.')} <a href={link('/transparencia')}>{tr('Ver el historial')}</a></p></details>
      <details><summary>{tr('¿De dónde salen los datos?')}<ChevronDown size={18} /></summary><p>{tr('De proveedores deportivos externos, citados en cada pantalla junto con la hora de consulta. Si un proveedor falla, la pantalla lo indica.')}</p></details>
      <details><summary>{tr('¿NioSports guarda o mueve mi dinero?')}<ChevronDown size={18} /></summary><p>{tr('No. El bankroll es un registro personal. No custodia fondos, no hace transferencias ni envía apuestas.')}</p></details>
    </div>
  </section>

  <footer>
    <span>{tr('NioSports Pro · Versión en desarrollo')}</span>
    <nav aria-label={tr('Más información')}><a href={link('/methodology')}>{tr('Metodología')}</a><a href={link('/transparencia')}>{tr('Transparencia')}</a><a href={link('/pricing')}>{tr('Planes')}</a><a href={link('/legal/terms')}>{tr('Términos')}</a><a href={link('/legal/privacy')}>{tr('Privacidad')}</a><a href={link('/legal/responsible-gambling')}>{tr('Juego responsable')}</a></nav>
  </footer>
</div>

<style>
  :global(html) { scroll-behavior: smooth; }
  .landing [id] { scroll-margin-top: 24px; }
  .landing { position: relative; min-height: 100vh; background: var(--nio-page); color: var(--nio-ink); font-family: var(--font-sans); font-variant-numeric: lining-nums tabular-nums; }
  .landing > * { max-width: 1368px; margin-inline: auto; padding-inline: 24px; }

  .masthead { position: relative; z-index: 1; display: flex; align-items: center; justify-content: space-between; gap: 20px; padding-block: 18px; }
  .brand { text-decoration: none; color: inherit; }
  .masthead nav { display: flex; gap: 26px; align-items: center; }
  .masthead nav a { display: inline-flex; align-items: center; min-height: var(--tap, 44px); }
  .masthead nav a, footer a { color: var(--nio-muted); text-decoration: none; font-size: 14px; font-weight: 500; }
  .masthead nav a:hover, footer a:hover { color: var(--nio-ink); }
  .access { display: flex; gap: 8px; align-items: center; }
  .join { min-height: var(--tap, 44px); display: inline-flex; align-items: center; padding: 0 16px; border-radius: 10px; background: var(--nio-action); color: var(--nio-action-ink); text-decoration: none; font-size: 14px; font-weight: 700; }
  .join:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; }
  .sign-in { min-height: var(--tap, 44px); display: inline-flex; align-items: center; padding: 0 16px; border: 1px solid var(--nio-border); border-radius: 10px; background: var(--nio-surface); color: var(--nio-ink); text-decoration: none; font-size: 14px; font-weight: 600; }

  .hero { display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr); gap: 40px; align-items: end; padding-block: 44px 48px; }
  .live { padding-bottom: 72px; }
  h1 { font-family: var(--font-display); text-transform: uppercase; font-size: clamp(58px, 9.4vw, 142px); line-height: .84; letter-spacing: -.012em; font-weight: 800; margin: 0; color: var(--nio-ink); }
  h1 span { color: var(--nio-accent); }
  .intro { font-size: 17px; line-height: 1.6; color: var(--nio-muted); max-width: 440px; margin: 0 0 24px; }
  .actions { display: flex; flex-wrap: wrap; gap: 12px 22px; align-items: center; }
  .primary { min-height: 52px; transition: filter .18s, transform .18s; display: inline-flex; align-items: center; gap: 10px; padding: 0 22px; border-radius: 12px; background: var(--nio-action); color: var(--nio-action-ink); text-decoration: none; font-weight: 600; font-size: 15px; }
  .primary:hover { filter: brightness(1.08); } .primary:active { transform: scale(.97); }
  .secondary { display: inline-flex; align-items: center; gap: 8px; color: var(--nio-ink); text-decoration: none; font-weight: 600; font-size: 15px; min-height: 44px; }
  .primary:focus-visible, .secondary:focus-visible, .sign-in:focus-visible, summary:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; }


  .offer { padding-block: 24px 56px; }
  .offer h2, .questions h2 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: clamp(36px, 4.6vw, 64px); letter-spacing: -.005em; margin: 0 0 24px; line-height: .95; text-wrap: balance; }
  .offer ul { list-style: none; margin: 0; padding: 0; }
  .offer li { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) 150px; gap: 32px; align-items: center; padding: 24px 0; border-top: 1px solid var(--nio-border); }
  .offer h3 { font-family: var(--font-display); text-transform: uppercase; font-weight: 700; font-size: 30px; line-height: 1; margin: 0; transition: transform .25s var(--ease-out), color .25s; }
  .offer li:hover h3 { transform: translateX(8px); color: var(--nio-accent); }
  .offer h3 a { color: inherit; text-decoration: none; }
  .offer h3 a::after { content: ''; position: absolute; inset: 0; }
  .offer h3 a:focus-visible, details p a:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 3px; }
  details p a { color: var(--nio-accent); }
  .offer p { font-size: 16px; line-height: 1.6; color: var(--nio-muted); margin: 0; }
  .chip { justify-self: end; font-size: 14px; font-weight: 600; color: var(--nio-muted); }
  .chip.on { color: var(--nio-accent); }

  .principles { display: flex; flex-wrap: wrap; gap: 12px 30px; padding-block: 26px; border-block: 1px solid var(--nio-border); }
  .principles p { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 14px; font-weight: 500; }
  .principles :global(svg) { color: var(--nio-accent); }

  .questions { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr); gap: 40px; padding-block: 64px; }
  details { border-bottom: 1px solid var(--nio-border); }
  summary { list-style: none; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 18px 0; cursor: pointer; font-weight: 600; font-size: 16px; }
  summary::-webkit-details-marker { display: none; }
  details[open] summary :global(svg) { transform: rotate(180deg); }
  details p { margin: 0 0 18px; color: var(--nio-muted); line-height: 1.7; font-size: 15px; }

  footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 14px; padding-block: 28px 40px; border-top: 1px solid var(--nio-border); font-size: 13px; color: var(--nio-muted); }
  footer nav { display: flex; flex-wrap: wrap; gap: 18px; }

  @media (max-width: 900px) { .hero { grid-template-columns: 1fr; gap: 26px; padding-block: 24px 36px; } .live { padding-bottom: 52px; } .offer li { grid-template-columns: minmax(0, 1fr) auto; gap: 10px 16px; } .offer p { grid-column: 1 / -1; grid-row: 2; } .questions { grid-template-columns: 1fr; gap: 8px; } }
  @media (max-width: 640px) {
    .access .join { display: none; } .access .sign-in { white-space: nowrap; }
    .landing > * { padding-inline: 16px; }
    .masthead nav { display: none; }
  }
  @media (prefers-reduced-motion: reduce) { .offer li:hover h3, .primary:active { transform: none; } details[open] summary :global(svg) { transform: none; } }
</style>
