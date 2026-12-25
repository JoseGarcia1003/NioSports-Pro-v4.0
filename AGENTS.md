# NioSports Pro: acuerdos vigentes

## Producto

- **Solo NBA** (decisión del propietario, 25/12/2026). Fútbol, tenis y béisbol se retiraron: no volver a añadir otros deportes ni código que no sirva a la predicción de la NBA. Se conservan el bankroll y los dos idiomas.
- Los pronósticos de fútbol sellados antes de esa fecha siguen en la cadena pública. El registro sellado no se edita, reordena ni borra jamás; tampoco se borran tablas o datos guardados sin consultar al propietario.
- No mostrar comparación de cuotas entre casas ni «mejor cuota». La línea de mercado (mediana entre casas) es solo una referencia.
- El modelo lleva el aviso «Modelo en prueba» mientras no supere a las casas con una muestra amplia. No publicar probabilidades de un modelo sin evaluación fuera de muestra registrada.
- La IA redacta solo sobre datos verificados entregados por el sistema; nunca aporta cifras propias.
- Aspiración del propietario: ser la mejor página de predicción de la NBA. Es una exigencia de calidad, no una afirmación publicitaria.

## Datos

- No inventar partidos, lesiones, estadísticas, cuotas, acierto, rentabilidad, clientes ni conexiones.
- Los servidores de la NBA rechazan peticiones desde la nube. No disfrazar peticiones ni usar proxies para sortear el bloqueo de un proveedor: se documenta y se busca una fuente con licencia.
- Claves solo como variables de entorno en Vercel; nunca en el chat, documentos ni repositorio. Las compras y credenciales nuevas las decide el propietario.

## Diseño

- Oscuro por defecto: grafito casi negro, un único acento dorado propio; verde y rojo solo con significado (supera / no supera la línea). Titulares y cifras grandes en Barlow Condensed; texto en DM Sans. Colores en `src/lib/styles/brand.css`.
- Equipos y jugadores se muestran con dibujos propios: `TeamMark` (emblema), `JerseyMark` (camiseta pequeña) y `PlayerFigure` (jugador de espaldas). Sin logos oficiales ni fotos mientras no haya licencia. Los dorsales salen de `src/lib/nba/jerseys.json`; si falta uno, no se inventa.
- Revisar escritorio, móvil, ambos temas y las acciones reales en el navegador. La aceptación estética es del propietario.

## Código y entregas

- Todo texto visible va en español e inglés: `tr('Texto en español')` y su traducción en `src/lib/i18n/en/`. Fechas, números y dinero, con las funciones de `$lib/i18n`. Guía: `docs/I18N.md`.
- No poner `export const config` en una ruta (rompe las direcciones `/en/…` en Vercel).
- Planes, identidad y datos privados se protegen en el servidor; ocultarlos en la interfaz no basta.
- Al retirar algo, quitar también sus textos, estilos, pruebas, dependencias y documentos. Si una dirección pública cambia, añadir la redirección en `src/lib/product/redirects.js`.
- Cambios funcionales con pruebas de comportamiento. No omitir pruebas para que pase la revisión.
- Actualizar `docs/WORK_STATE.md` en cada entrega: solo lo vigente; el historial está en Git.
- Distinguir archivos locales, commit, rama remota, vista previa y producción. Explicar al propietario en español sencillo qué cambió y qué puede revisar.
- No declarar listo para cobrar mientras acceso, pagos, datos y revisión legal sigan sin validarse.
