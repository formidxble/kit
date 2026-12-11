# Kit — contexto para Claude Code

Kit es una colección de mini apps en HTML para usar desde el iPhone como apps de pantalla de inicio. Se publica con GitHub Pages en https://formidxble.github.io/kit/ (rama `main`, raíz). El dueño habla español: escribe la interfaz, los commits y las respuestas en español.

## Estructura

```
index.html      Índice "Kit formidable": encabezado con el cohete, título y avatar, y una cuadrícula de íconos con su nombre (como la pantalla de inicio).
                Fondo blanco o negro según el tema del dispositivo (variables CSS + prefers-color-scheme).
                Ícono: icon.png (cohete, 180×180)
avatar.jpg      Retrato del dueño (zorro), 240×240, en el encabezado del índice
sw.js           Service worker compartido: hace que las apps abran sin internet
.nojekyll       Pages sirve los archivos tal cual
vidas/          Contador de vidas de Magic
  index.html    La app completa en un solo archivo (HTML + CSS + JS)
  icon.png      Ícono de corazón, 180×180
muebles/        Diseño de muebles con tableros y hojas de corte
  index.html    La app completa en un solo archivo (HTML + CSS + JS)
  icon.png      Ícono de mueble isométrico, 180×180
  README.md     Uso y cómo activar Google Drive
widget/         Calendario semanal en la pantalla de bloqueo: script de Scriptable + atajo (no es una web app)
  index.html    Página de instalación: vista previa, botón "Copiar código", atajo y parámetros
  CalendarioSemanal.js  Copia publicada del script
  icon.png      Ícono de columnas de calendario, 180×180
presupuesto/    Presupuesto mensual: muestra y edita la planilla de presupuesto del dueño, centrado en el mes actual
  index.html    La app completa en un solo archivo (HTML + CSS + JS)
  icon.png      Ícono de anillo con signo $, 180×180
  README.md     Uso, qué formato de planilla entiende y cómo activar Google Sheets
ropa/           Inventario de ropa: prendas con tipo, modo y lugar, metas por modo + tipo, guardado en Google Drive
  index.html    La app completa en un solo archivo (HTML + CSS + JS)
  icon.png      Ícono de colgador, 180×180
```

No hay build, framework ni dependencias: cada app es un `index.html` autocontenido. Un push a `main` publica en 1–2 minutos.

## Reglas para todas las apps

- **Un solo archivo por app**, sin recursos externos, para que funcione sin conexión.
- **Metaetiquetas de pantalla de inicio**: `apple-mobile-web-app-capable`, `apple-mobile-web-app-title`, `apple-touch-icon` y `apple-mobile-web-app-status-bar-style` = `black`.
  - **No usar `black-translucent`.** Hace que iOS dibuje un degradado oscuro sobre el contenido bajo la hora. Con `black`, la barra de estado es negra sólida y la app empieza debajo.
  - iOS lee el estilo de barra y el ícono **solo al agregar la app a la pantalla de inicio**. Si cambian, el usuario tiene que eliminar el ícono y volver a agregarlo.
- **Sin conexión**: cada página registra `sw.js` (desde una subcarpeta, `../sw.js`). El service worker responde con la copia guardada y la actualiza en segundo plano, así que un cambio se ve en la segunda apertura. Baja los archivos saltándose la caché del navegador (`cache: 'reload'` / `'no-cache'`), porque GitHub Pages la deja 10 minutos. El índice y Presupuesto se recargan solos (`controllerchange`) cuando se activa una versión nueva.
  - Al agregar una app, suma sus archivos a `FILES` en `sw.js`.
  - En cada cambio publicado, sube la versión de `CACHE` (`kit-v31` → `kit-v32`).
- **Agregar una app**: crea `<nombre>/index.html` (y `icon.png` de 180×180), agrega su ícono en `index.html` y su fila en `README.md`, y actualiza `sw.js`.

## `widget/` — calendario en la pantalla de bloqueo

- No es un widget de pantalla de inicio. Se configura con un menú (`UITable`) al abrirlo en Scriptable: horarios (desde qué día y hora rige cada uno y qué días muestra), calendarios, colores y apariencia; los ajustes van en `calendario-semanal-ajustes.json` (almacenamiento local). Al correr desde el atajo, el script lee el calendario, dibuja la semana con `DrawContext` sobre una imagen del tamaño de la pantalla y la entrega en base64 (`Script.setShortcutOutput`). Un atajo la decodifica y la pone de fondo de la pantalla de bloqueo; una automatización lo repite.

- El script se desarrolla en el repo privado `formidxble/calendar-widget` (`CalendarioSemanal.js`, con su README). `widget/CalendarioSemanal.js` es una copia: al cambiar el script, cópialo aquí y sube la versión de `CACHE`.
- La copia publicada es pública en `https://formidxble.github.io/kit/widget/CalendarioSemanal.js`; la página la carga para el botón "Copiar código".
- `index.html` carga el script con `fetch` al abrir la página, para que "Copiar código" copie dentro del toque (Safari no deja copiar después de una espera).
- La vista previa de la página es un JPEG en base64 dentro de `index.html`; si cambia el diseño, genérala de nuevo.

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

## App `muebles/` — diseño de muebles con tableros

### Qué hace

- **Volumen exterior fijo**: cada mueble parte de ancho × alto × profundidad (mm). Estructura, zócalo, fondo, repisas, divisiones y frentes se descuentan hacia dentro; ninguna pieza sale de `[0,W]×[0,D]×[0,H]`.
- **Árbol de espacios**: el interior es un nodo que se divide en hijos con repisas (`split: 'h'`, hijos de arriba hacia abajo) o divisiones (`split: 'v'`, de izquierda a derecha). `size: null` es automático. `sepVirtual: true` divide sin pieza (cajoneras).
- **Frentes** en cualquier nodo: puerta (1 o 2 hojas, bisagra) o cajón (solo en hojas del árbol, con caja y corredera). Sobrepuestos (`fronts: 'overlay'`, la caja retrocede el espesor del frente) o embutidos.
- **Combinar en columna** (`stackFor`, `addModule` en `model.js`): suma barra, cajonera o espacio arriba o abajo de lo que ya tiene un nodo; si el nodo no es una columna de repisas, su contenido pasa a un hijo y la puerta queda en el nodo.
- **Candado** (`n.lock`): fija la medida de un hijo. `prepDrag` salta los bloqueados (el bloque se mueve entero y ceden los vecinos sin candado), Igualar no los toca y, si no caben las medidas, ceden al final.
- **Etiquetas numeradas** en el dibujo: cada espacio lleva su número en el padre; `focusTags()` etiqueta las partes de la columna seleccionada ("2 · Colgador · 1008", 🔒 si tiene candado), igual que la lista del panel.
- **Esquinas y ensamble**: `c.corners` ({ tl, tr, bl, br }: `'side'` pasa el lateral, `'top'` pasa techo/piso; `null` usa el preset `c.build`, ver `cornersOf`). `c.joint` (confirmat, tarugo, minifix, tornillo) y `c.shelfFix` (fija o regulable) definen los herrajes de unión; `buildMueble` devuelve `assembly` con uniones y puntos. En el panel, `cornerDiagram` dibuja el frente y cada esquina se toca.
- **Módulos para transporte**: un hijo de la raíz con `modStart` empieza un módulo nuevo; esa repisa o división pasa a ser dos tableros de estructura (`role: 'join'`) y la estructura se corta ahí (`cutPiece`). `buildMueble` devuelve `modules` y cada pieza lleva `mod` (nombre con " · M2").
- **Ficha de pieza** (`pieceInfo(pid)`): desde las hojas de corte, su leyenda y los códigos de la lista; muestra mueble, módulo, ubicación (`piecePath`), medidas y una miniatura isométrica con la pieza resaltada. "Ver en el diseño" usa `showPiece`.
- **Cajones interiores**: un cajón con una puerta en un antepasado (`covered`) lleva el frente dentro del vano, detrás de la puerta, aunque los frentes sean sobrepuestos.
- **Vista isométrica** en canvas: 4 ángulos (`VIEWS`), frentes cerrados/transparentes/ocultos, cotas, y "todos" para ver los muebles lado a lado.
- **Tiradores azules** (`handles` de `buildMueble`, solo en vistas de frente): mueven repisas, divisiones, la junta entre cajones y la barra (`n.rodZ`, distancia al techo). `prepDrag` / `dragSep` / `dragRod` en `main.js`; tocar un tirador selecciona su pieza. Al agregar algo detrás de una puerta, `reveal()` pone los frentes transparentes.
- **Medidas que no cuadran**: en divisiones verticales (`split: 'h'`) con todas las medidas fijas, lo que sobra queda como espacio libre arriba (`layout.gap`; con repisas, una repisa extra `sepIndex: -1` lo cierra) y lo que falta se descuenta desde el espacio de arriba. En `split: 'v'` el último absorbe la diferencia.
- **Materiales** del proyecto (color, espesor, plancha, veta, tapacanto, precio), **cortes** optimizados en guillotina por material, **lista** agrupada con tapacantos, herrajes y costo, CSV e impresión.
- **Guardado**: `localStorage` (`muebles.p.<id>`, índice `muebles.index`, último `muebles.last`, vista `muebles.view`), archivo `.muebles.json` y Google Drive opcional (`drive.file`, con el ID de cliente OAuth `DEFAULT_CLIENT_ID` del proyecto `formidxble-server`, que necesita Google Drive API activa; carga `accounts.google.com/gsi/client` solo si está configurado). En Drive guarda en la ruta `kit/muebles` desde Mi unidad (`drive.folder()` recorre y crea las carpetas; la ruta se cambia en `⋯ › Google Drive…`); `moveOld()` mueve una vez lo de la carpeta antigua "Kit Muebles".

### Cómo está escrito el código

El `<script type="module">` está dividido en secciones con comentarios `// ===== x.js =====`:

- `model.js`: datos, operaciones del árbol (`splitNode`, `makeDrawers`, `removeSeparator`, `collapse`…) y `TEMPLATES`.
- `build.js`: `buildMueble(m, P)` devuelve `pieces` (cajas `[x0,y0,z0,x1,y1,z1]`, ejes x ancho, y profundidad con 0 al frente, z alto), `spaces`, `layout` por nodo, `hw` y `warnings`. `cutDims` da largo (sigue la veta), ancho y tapacantos.
- `nest.js`: `nest(parts, plancha, ajustes)` prueba varias heurísticas de guillotina y elige la de menos planchas.
- `iso.js`: clase `Iso`. Ordena las cajas por el eje que las separa (orden topológico) y las pinta de atrás hacia adelante. `pick()` decide entre pieza, espacio o repisa (con zona táctil ampliada).
- `drive.js`, `ui.js` (helper `h()` para crear DOM, controles), `main.js` (estado `P`, historial para deshacer, paneles y pestañas).
- Cada cambio pasa por `commit()`: guarda una instantánea para deshacer, guarda en `localStorage` y vuelve a dibujar.
- `window.__muebles` expone `P`, `iso`, `builds`, `sel` y `select(nid)` para depurar.

### Cómo probar

Abre `muebles/index.html` con Playwright (servido por HTTP o con `page.route`, porque es un módulo). Prueba en 1400×860 y en 390×844 con toque: seleccionar un espacio, agregar repisas/divisiones/cajones, arrastrar una repisa, las cuatro pestañas, deshacer y recargar. Revisa que no haya errores de consola.

## App `presupuesto/` — presupuesto mensual

### Qué hace

- **Lee la planilla de presupuesto del dueño tal como está armada** (Google Sheets) y no guarda datos propios: la planilla es la base de datos. Sin planilla conectada, pide el enlace.
- **Formato que entiende**: cada pestaña tiene un bloque por mes en columnas (nombre | monto | columna vacía). En la fila 1 va el nombre del mes (`DICIEMBRE`) y, a su derecha, lo que sobra (una fórmula como `=SUM(I2;-I7;-I23;-I35)`). Debajo, filas "nombre | monto".
  - `blocksOf()` busca los meses en la fila 1 y deduce el año por el orden (el primero es el más reciente que no está en el futuro; cuando el mes retrocede, empieza otro año).
  - `parseBlock()` arma el árbol desde las fórmulas: las celdas que suma la fórmula de la fila 1 son las **secciones** (con su signo: ingreso o salida); cada `=SUM(...)` es un **grupo** de las filas que suma; lo que no cae en ningún grupo cuelga de la sección de arriba. Una fila vacía dentro del rango de un `=SUM(X:Y)` es donde "+ Agregar" escribe.
  - Pestañas: usa las que tienen al menos 2 meses en la fila 1; elige la de Ajustes o la primera que tiene el mes actual.
- **Pantalla**: el mes actual primero (con "Volver a <mes>" arriba si miras otro). "Te sobran / Te faltan" es la celda de la fila 1; Ingresos · Salidas y una barra por sección; cada sección con sus filas y la diferencia con el mes anterior (por nombre); en los últimos 5 días, un vistazo al mes siguiente; "Mes a mes" con lo que sobra en cada bloque (un mes muy distinto se corta para no aplastar al resto).
- **Editar**: tocar una fila abre nombre + teclado y escribe esas dos celdas (`writeRow`, `USER_ENTERED`); la planilla recalcula y la app vuelve a leer. Las filas con fórmula ("auto" y los grupos) no se editan: muestran la fórmula. "Quitar esta fila" deja las dos celdas vacías.
- **Google**: ID de cliente OAuth `CLIENT_ID` del proyecto `formidxble-server` (origen `https://formidxble.github.io`, Google Sheets API activa, la cuenta del dueño como usuario de prueba), permiso `spreadsheets`, token de 1 h en `presupuesto.token`. Lee al abrir y al volver a la app; si no hay permiso aparece un aviso con "Entrar".
- **Guardado local**: `presupuesto.planilla` ({id, tab}) y la última lectura en `presupuesto.cache` (`forms` con fórmulas, `vals` con valores), para abrir sin conexión.
- **Privacidad**: el repo es público. No subas la planilla, su ID ni cifras del dueño (tampoco en pruebas).

### Cómo probar

Abre `presupuesto/index.html` servido por HTTP con Playwright (390×844, con toque). Simula `accounts.google.com/gsi/client` y `sheets.googleapis.com` con `context.route`: metadatos (`?fields=`), `values:batchGet` (fila 1 de cada pestaña con `FORMULA`; la pestaña entera con `FORMULA` y `UNFORMATTED_VALUE`) y el `PUT` de `values/{rango}`. Usa una planilla inventada con el mismo formato (bloques por mes, fórmulas con `;`). Prueba conectar por enlace, el mes actual, editar una fila, una fila con fórmula, "+ Agregar", otro mes y "Volver", Ajustes y modo oscuro, sin errores de consola.

## App `ropa/` — inventario de ropa

### Qué hace

- **Prendas sueltas** (`D.items`): `qty` (null = sin contar, se muestra "?"), `name`, `tipo` (Boxer, Camisas…), `modo` (Interior, Trabajo, Calle…), `lugar` (vacío = en uso; si no, dónde está guardada), `size`, `color` (emoji ⚫️⚪️🔵🟤…), `note`.
- **Agrupar por** modo, tipo, familia, lugar, color o talla (`UI.by`, guardado en `ropa.by`). Cada sección se divide por un segundo campo: tipo, o modo si se agrupa por tipo. Por modo no aparece lo guardado (eso se ve por lugar); en las otras vistas, lo guardado se ve con 📦.
- **Metas por modo + tipo** (`D.goals["modo␁tipo"]`) que cuentan solo lo que está en uso. `combo(modo, tipo)` da el estado; si hay prendas sin cantidad, manda `D.marks` (completo a mano). "Comprar" lista lo que falta, la lista de deseos y "Mis tallas".
- **Familias** (`D.fam`: `[{ id, name, tipos: [] }]`): agrupan tipos (ej. Interior = Boxer + Calcetines); un tipo está en una sola (`famOf`, `setFam`). `val(it, 'familia')` la deduce del tipo. Por familia, cada tipo suma sus metas de todos los modos (`comboT`) y su hoja muestra una meta por modo.
- **Organizar** (hoja `org`, desde "✎ Organizar" o el menú ⋯): pestañas Modos, Tipos (agrupados por familia), Familias y Lugares; agregar (un modo vacío queda en `D.order` y aparece al elegirlo en una prenda). Cada uno abre la hoja `attr` (también al tocar el título de una sección): cambiar nombre (`rename`, junta si ya existe), descripción (`D.desc["campo␁valor"]`, se muestra bajo la sección), familia de un tipo, tipos de una familia, orden y eliminar moviendo sus prendas a otro (o a "sin …"; `rename(a, v, '')` borra sus metas).
- **Guía**: colores, tallas, niveles y reglas de uso (`GUIDE`), con una nota por sección.
- **Importar**: el `.md` antiguo del dueño (`parseMD` arma grupos › categorías › prendas y `fromMD` los pasa a prendas: grupo → modo, categoría → tipo; "Pies" → tipo Calzado; lo guardado → lugar, con el tipo adivinado por la primera palabra) o un respaldo `.json`.
- **Guardado**: `localStorage` (`ropa.data`, `ropa.dirty` si hay cambios sin subir) y Google Drive en `Mi unidad › kit › ropa › ropa.json` (permiso `drive.file`, mismo ID de cliente que Muebles y Presupuesto; token de 1 h en `ropa.token`). `sync()` corre al abrir, al volver a la app y 1,5 s después de cada cambio: si hay cambios locales sube; si no, baja lo de Drive cuando es más nuevo (`D.at`). La primera vez en un equipo con datos pregunta cuál usar.
- **Privacidad**: el repo es público. No subas el inventario del dueño (ni en pruebas): usa datos inventados.

### Cómo probar

Abre `ropa/index.html` con Playwright (390×844, con toque). Importa un `.md` inventado con el mismo formato (encabezados con ✅/⛔️ y número, viñetas "- 6 Marca L", una tabla, una sección guardada). Prueba las seis agrupaciones, Organizar (crear una familia y asignarle tipos, renombrar y eliminar un modo moviendo sus prendas), una meta, editar una prenda, renombrar una sección, buscar, Comprar y Guía. Para Drive simula `accounts.google.com/gsi/client` y `www.googleapis.com` con `context.route` y revisa que suba, que un segundo contexto vacío baje el archivo y que no haya errores de consola.
