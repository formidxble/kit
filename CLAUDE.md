# Kit — contexto para Claude Code

Kit es una colección de mini apps en HTML para usar desde el iPhone como apps de pantalla de inicio. Se publica con GitHub Pages en https://formidxble.github.io/kit/ (rama `main`, raíz). El dueño habla español: escribe la interfaz, los commits y las respuestas en español.

## Estructura

```
index.html      Índice "Kit formidable": encabezado con el cohete, título y avatar, y una tarjeta por app.
                Fondo blanco o negro según el tema del dispositivo (variables CSS + prefers-color-scheme).
                Ícono: icon.png (cohete, 180×180)
avatar.jpg      Retrato del dueño (zorro), 240×240, en el encabezado del índice
sw.js           Service worker compartido: hace que las apps abran sin internet
.nojekyll       Pages sirve los archivos tal cual
vidas/          Contador de vidas de Magic
  index.html    La app completa en un solo archivo (HTML + CSS + JS)
  icon.png      Ícono de corazón, 180×180
calendario/     Widget de calendario semanal para Scriptable (no es una web app)
  index.html    Página de instalación: vista previa, botón "Copiar código", parámetros
  CalendarioSemanal.js  Copia publicada del script
  icon.png      Ícono de columnas de calendario, 180×180
```

No hay build, framework ni dependencias: cada app es un `index.html` autocontenido. Un push a `main` publica en 1–2 minutos.

## Reglas para todas las apps

- **Un solo archivo por app**, sin recursos externos, para que funcione sin conexión.
- **Metaetiquetas de pantalla de inicio**: `apple-mobile-web-app-capable`, `apple-mobile-web-app-title`, `apple-touch-icon` y `apple-mobile-web-app-status-bar-style` = `black`.
  - **No usar `black-translucent`.** Hace que iOS dibuje un degradado oscuro sobre el contenido bajo la hora. Con `black`, la barra de estado es negra sólida y la app empieza debajo.
  - iOS lee el estilo de barra y el ícono **solo al agregar la app a la pantalla de inicio**. Si cambian, el usuario tiene que eliminar el ícono y volver a agregarlo.
- **Sin conexión**: cada página registra `sw.js` (desde una subcarpeta, `../sw.js`). El service worker responde con la copia guardada y la actualiza en segundo plano, así que un cambio se ve en la segunda apertura.
  - Al agregar una app, suma sus archivos a `FILES` en `sw.js`.
  - En cada cambio publicado, sube la versión de `CACHE` (`kit-v9` → `kit-v10`).
- **Agregar una app**: crea `<nombre>/index.html` (y `icon.png` de 180×180), agrega su tarjeta en `index.html` y su fila en `README.md`, y actualiza `sw.js`.

## `calendario/` — widget de Scriptable

- El script se desarrolla en el repo privado `formidxble/calendar-widget` (`CalendarioSemanal.js`, con su README). `calendario/CalendarioSemanal.js` es una copia: al cambiar el script, cópialo aquí y sube la versión de `CACHE`.
- La copia publicada es pública en `https://formidxble.github.io/kit/calendario/CalendarioSemanal.js`; el instalador de la página la descarga desde ahí.
- `index.html` carga el script con `fetch` al abrir la página, para que "Copiar código" copie dentro del toque (Safari no deja copiar después de una espera).
- La vista previa del widget es HTML y CSS a mano; si cambia el diseño del widget, actualízala.

## App `vidas/` — contador de vidas de Magic

### Qué hace

- **2, 3 o 4 jugadores**, con vidas iniciales configurables (20/30/40 o un número libre).
- **Disposición por jugadores** (`LAY` en el código; la fila de arriba va girada 180° para quien está enfrente):
  - 2 jugadores: uno arriba y otro abajo, a lo ancho.
  - 3 jugadores: uno arriba centrado, del mismo tamaño que los dos de abajo (clase `.row.solo`).
  - 4 jugadores: cuadrícula de 2×2.
- **Colores de Magic** por índice de jugador: 0 rojo, 1 azul, 2 verde, 3 blanco (clases `.c0`–`.c3`). Cada color define `--fg` (texto), `--lt` (tono claro al restar) y `--sat` (tono saturado al sumar).
- **Botones integrados**: cada panel es el botón. La mitad superior (relativa al jugador) suma una vida y la inferior resta una. Mantener presionado repite tras 500 ms, cada 110 ms. Bajo el número aparece un momento el cambio acumulado ("−3"), que se borra a los 1,8 s.
- **Paneles** con `border-radius: 46px`, parecido a las esquinas de la pantalla del iPhone, y 10 px de margen negro.
- **Engranaje (ajustes)** en el hueco negro entre paneles, ubicado por `placeCfg()`:
  - 4 jugadores: en el centro.
  - 3 jugadores: en el espacio negro junto al panel de arriba.
  - 2 jugadores: sobre la línea entre paneles, dentro de un círculo negro.
- **Ajustes**: jugadores, vidas, interruptor de Modo Commander y "Nueva partida", que reinicia todo.
- **Modo Commander**: daño de comandante **por cada rival**, del color de ese rival. Va de 0 a 21; en 21 el contador se pone negro con texto rojo. Cada punto de daño también resta 1 vida, y corregirlo con − la devuelve.
  - 2 jugadores: una píldora vertical a la derecha del número.
  - 3 jugadores: una píldora a cada lado.
  - 4 jugadores: tres fichas pequeñas sobre el número. Al tocar una se abre un contador grande (`.ed`) que se cierra a los 4 s sin uso, al tocar la misma ficha o al tocar fuera; ese toque para cerrar no cambia vidas.
  - Los botones de comandante tienen una zona táctil invisible más grande (`::after` con inset negativo) para evitar toques accidentales en el panel.
- **Pantalla siempre encendida**: usa `navigator.wakeLock` y, como respaldo, un video MP4 silencioso en bucle de 1 px. El engranaje se pone amarillo cuando está activo.
- **Guardado** en `localStorage`, clave `mtg2`:
  - `n`: número de jugadores.
  - `start`: vidas iniciales.
  - `life[4]`: vidas de cada jugador.
  - `cmd`: si el Modo Commander está activo.
  - `cd[4][4]`: `cd[i][j]` es el daño que el comandante de `j` le hizo a `i`.

### Cómo está escrito el código

- **Estado global** en `S`. `build()` arma los paneles según `S.n`, `size()` calcula el tamaño del número (variable CSS `--s`), `draw()` pinta los valores y guarda.
- **Funciones de cambio**: `change(i, v)` cambia vidas y `cmdChange(i, j, v)` cambia daño de comandante.
- **Botones de vida** (`.h.p1` suma, `.h.m` resta) usan `pointerdown`/`pointerup`, no `click`. Los de comandante se manejan con delegación en `#app` en fase de captura (`data-c`, `data-o`, `data-chip`).
- **Gestos bloqueados**: `touchmove` está bloqueado para que la pantalla no se desplace ni haga rebote.
- **Video en base64**: el `<video>` lleva el MP4 incrustado como un string base64 largo de una sola línea. No lo reescribas ni lo leas entero: edita el resto del archivo alrededor de él.

### Cómo probar

Abre `vidas/index.html` con Playwright (viewport 390×780, `has_touch=True`). Prueba 2, 3 y 4 jugadores, con y sin Modo Commander, y revisa que no haya errores de consola. Un cambio de diseño se confirma con una captura de pantalla.
