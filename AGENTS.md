# NioSports Pro — acuerdos persistentes

## Dirección vigente del 1 de noviembre de 2026 (sustituye órdenes anteriores donde choquen)

- Referencia: `docs/AUDIT_2026-11-01.md`, secciones 6 (plan E0–E8), 9 (decisiones del propietario) y 11 (fuentes gratuitas).
- Producto: props de jugadores completas + props de equipo/totales + análisis que fundamente cada pronóstico. La IA redacta solo sobre datos verificados entregados por el sistema; nunca aporta cifras propias. Tenis con el mismo enfoque de contexto (superficie, temporada, saque/resto).
- Datos: sin presupuesto de pago por ahora. Desarrollar con niveles gratuitos (The Odds API, balldontlie) y datasets descargados. Esto sustituye «API solo en Fase 19». Claves solo como variables de entorno; nunca en chat, documentos ni repositorio.
- Interfaz: el sistema de diseño único (E2) y la navegación (E3) avanzan ya; sustituye «interfaz solo en Fase 17». La reconstrucción F8+ del modelo queda pausada hasta tener datos reales; F0–F7 se conservan.
- Público: español primero, desde Ecuador; inglés nativo planificado. Revisión legal por jurisdicción antes de cobrar.
- Ramas: integración en `main` autorizada por el propietario cuando mejore el producto. Trabajo en `claude/focused-ramanujan-9avptc`.
- Identidad visual (1/11, autoridad delegada por el propietario tras rechazar el azul marino por «básico»): oscuro por defecto; grafito casi negro (`--nio-page #0a0c10`), un único acento dorado propio (`#f5c04a`), verde/rojo SOLO con significado (supera/no supera: `--nio-hit`/`--nio-miss`). Titulares y cifras grandes en Barlow Condensed (mayúsculas, 800); texto en DM Sans. Tokens en `src/lib/styles/brand.css`. Referencia de calidad: props.cash, sin copiarlo (sin su verde, sin logos de liga/equipos: monogramas con color de equipo). Esta sección sustituye las indicaciones de color del 10/10.

- Misión del 7/11 (autonomía técnica total): plataforma multideporte (fútbol, NBA, tenis, MLB) con adaptadores de proveedores, sellado SHA-256 verificable, calibración pública, trazabilidad, incertidumbre, analista IA verificado, bankroll responsable y seguridad en servidor. Referencias: `docs/ARCHITECTURE.md` y `docs/API_INTEGRATION_CHECKLIST.md`. Nunca marcar un adaptador `verified: true` sin comprobar respuestas reales en producción; nunca publicar probabilidades de un modelo sin evaluación fuera de muestra registrada; el ledger de sellos no se edita ni se reescribe jamás.
- Hallazgo del 13/11: los servidores de la NBA (stats.nba.com, cdn.nba.com) rechazan peticiones desde la nube. No disfrazar peticiones (User-Agent o Referer falsos, proxies) para sortear bloqueos de un proveedor: si una fuente no admite servidores, se documenta y se busca una con licencia. Referencia de esta misión: `docs/NIOSPORTS_PRO_FINAL_AUDIT.md`.
- Decisión del 2/11: no mostrar comparación de cuotas entre casas ni «mejor cuota/mejor línea». La línea de mercado (mediana entre casas) se usa solo como referencia de la prop.

## Dirección de producto del 10 de octubre de 2026

- Última petición: dejar los colores a un lado y centrarse en funcionalidad y diseño de uso. Conservar los tokens actuales; priorizar encontrar → comparar → consultar detalle, especialmente en móvil. Esta entrega mejora Match Studio sin habilitar datos reales ni certificar las fases técnicas pendientes.
- El propietario pidió potenciar NioSports con autonomía e inspiración en Props.Cash, sin copiar. Primera entrega y continuidad: `docs/MATCH_STUDIO_2026-10-10.md`. La vista Match Studio adelanta exploración visual aislada con ejemplos identificados; no certifica F17 ni habilita modelos, recomendaciones, props de jugadores o API pagada.
- No repetir F0–F7 ni confundir esta preview de producto con validación predictiva. Conservar las correcciones urgentes y la secuencia pendientes de la revisión del 10/10.
- Si los documentos de continuidad no están en `docs/`, buscarlos en `docs/carpeta/`: el propietario los ha movido localmente. Conservar esa reorganización sin descartarla ni incluirla indiscriminadamente en una entrega de código.

## Mandato vigente de reconstrucción (27 de septiembre de 2026)

- Leer primero `docs/RECONSTRUCTION_MASTER_PLAN.md` y el acta de fase indicada en WORK_STATE. La solicitud íntegra está en `docs/reconstruction/REQUEST_2026-09-27.md`; sustituye el orden anterior de diseño y mejoras.
- Ejecutar una sola fase a la vez: anunciar problema, importancia, archivos, propuesta, riesgos, comprobación y criterio de cierre; implementar, verificar y emitir acta APROBADA / REQUIERE CORRECCIÓN antes de avanzar. Una aprobación técnica no demuestra rendimiento predictivo.
- La entrega inicial se limita a Fase 0. No iniciar Fase 1 dentro de esa entrega. Una continuación posterior retoma la siguiente fase registrada, sin repetir el diagnóstico.
- API deportiva de pago solo en Fase 19; interfaz solo en Fase 17 tras estabilizar lógica. No inventar evidencia ni aprobar gates fallidos por falta de datos. Conservar pendientes empíricos separados de pruebas de software.

## Continuidad

- Al comenzar o reanudar, lee `docs/WORK_STATE.md` y `docs/EXCELLENCE_PLAN.md`. «Continúa» significa retomar la primera acción pendiente verificable, no rehacer la auditoría general.
- Comprueba rama, cambios locales, último commit y estado remoto. Un comando interrumpido puede haber completado su efecto: verifícalo antes de repetirlo, especialmente migraciones, publicación y operaciones externas.
- Conserva los cambios sin confirmar. No descartes trabajo ajeno ni el de agentes. Consulta los agentes activos y sus archivos antes de editar su área.
- Actualiza WORK_STATE después de cada hito y antes de cerrar: hecho, pruebas, pendiente, bloqueo concreto, siguiente acción y estado de Git/publicación. Guarda cambios coherentes en commits y verifica el push antes de decir «guardado en GitHub».
- No prometas memoria perfecta, ejecución mientras el servicio esté pausado, ni recuperación de una operación que nunca llegó a escribirse. Usa los archivos y resultados como evidencia.

## Prioridades del propietario

Identidad visual indicada expresamente el 10/10/2026: azul marino con detalles dorados, negro y blanco. Adaptar fondos, textos y contraste al tema oscuro/claro. Usar los tokens compartidos de `src/lib/styles/brand.css`; no volver a introducir verde/menta como identidad de marca. En tema claro, el dorado de texto es más oscuro para mantener legibilidad. Colores semánticos de errores/estados no son colores de marca.

Última corrección del mismo día: el propietario rechazó la propuesta de grandes superficies negras y oro metálico. Pide jugar con blancos. Esta instrucción sustituye la interpretación anterior: blanco protagonista en navegación, cabecera, tarjetas y gráfico, marino para jerarquía/estructura, dorado puntual sin brillo artificial. Claro inicial salvo preferencia guardada; oscuro en tonos marinos, sin negro impuesto en ambos temas. La aceptación estética corresponde al propietario; una verificación técnica no implica que le guste.

El usuario quiere un producto excelente y visible: diseño elegante, tipografía y pesos coherentes, lectura clara de cifras, fluidez, buen móvil, datos deportivos verificables y bankroll fiable. La calidad visual es una tarea de producto, no un retoque final que se pospone indefinidamente.

Autoriza las mejoras técnicas razonables del repositorio sin pedir aprobación por cada archivo. Avanza y prueba. Las compras, nuevas credenciales y decisiones externas que no puedas completar requieren intervención concreta; no inventes conexiones ni servicios contratados. Su aspiración «11/10» es una exigencia de calidad, nunca una afirmación publicitaria que debas dar por demostrada.

## Calidad y entregas

- Todo texto visible va en español e inglés: `tr('Texto en español')` y su traducción en `src/lib/i18n/en/`. Fechas, números y dinero con las funciones de `$lib/i18n`. Guía: `docs/I18N.md`.
- No inventar partidos, lesiones, estadísticas, cuotas, acierto, rentabilidad, clientes ni conexiones. Demostraciones explícitas y aisladas de producción.
- Planes, identidad y datos privados se protegen en servidor. No basta con ocultarlos o difuminarlos en la interfaz.
- Cada entrega debe incluir una mejora utilizable o cerrar un problema concreto con evidencia. Evitar jornadas enteras de análisis sin editar.
- Para cambios funcionales: pruebas de comportamiento y regresión pertinentes. Para interfaz: revisar escritorio, móvil, temas y acciones reales en navegador.
- Distinguir archivos locales, commit, rama remota, vista previa y producción principal. Incluir enlaces comprobados.
- Explicar al usuario en español sencillo qué cambió y qué puede revisar. No presentar un plan o una nota como sustituto del producto.
- No dar notas de calidad nuevas sin medición; no declarar listo para vender si autenticación, pagos, datos o aislamiento siguen sin validarse.
