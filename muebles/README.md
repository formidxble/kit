# Muebles

Diseño de muebles hechos con tableros cortados a medida (melamina, MDF, terciado…). Todas las piezas son rectángulos ortogonales y se ven en vista isométrica.

## Cómo funciona

- **El volumen exterior manda.** Cada mueble parte de su ancho × alto × profundidad. Laterales, techo, piso, zócalo, fondo, repisas y frentes se descuentan *hacia dentro*: la medida exterior nunca cambia.
- **El interior se divide en espacios.** Toca un espacio y agrega repisas, divisiones, cajones o una barra de colgar. Cada espacio se puede volver a dividir.
- **Combinar en columna:** en cualquier espacio puedes sumar arriba o abajo una barra, cajones o un espacio con repisa sin perder lo que ya tiene (por ejemplo: barra arriba, repisas al medio y cajones abajo). *Subir* y *Bajar* reordenan.
- **Números y candado:** cada espacio tiene un número en el dibujo, igual que en la lista del panel; al seleccionar una columna se ve qué es cada parte y su alto. El candado 🔒 fija una medida: no cambia al arrastrar, con *Igualar* ni al cambiar el tamaño del mueble.
- **Ensamble:** en el panel del mueble, un esquema del frente muestra cada esquina; tócala para elegir si pasa entero el lateral o el techo/piso. También eliges la unión (confirmat, tarugos, minifix o tornillos) y si las repisas son fijas o regulables; la lista de herrajes cuenta los puntos de unión.
- **Transporte:** separa el mueble en módulos en cualquier repisa o división del primer nivel. Esa pieza pasa a ser dos tableros de estructura y laterales, techos, pisos, zócalo y fondo se cortan en dos; la medida exterior no cambia. El panel muestra la medida de cada módulo y la pieza más larga.
- **¿De dónde es este corte?** En *Cortes* y *Lista*, toca una pieza o su código: se abre su ficha con el mueble, el módulo, dónde va, sus medidas y un dibujo con la pieza resaltada. Cada hoja de corte tiene una leyenda impresa con código, pieza y mueble.
- **Cajones interiores:** los cajones pueden ir detrás de una puerta; su frente queda dentro del mueble.
- **Mover piezas:** arrastra las manillas azules para mover repisas, divisiones, la unión entre cajones y la barra de colgar. Al tocar una manilla se selecciona esa pieza. También puedes escribir la medida de cada espacio (o la distancia de la barra al techo) o dejarla en automático. Si agregas algo detrás de una puerta, los frentes se vuelven transparentes para que puedas verlo y moverlo.
- **Lo que sobra queda arriba.** Si todas las alturas son fijas y el mueble crece (o no cuadran), la diferencia queda como espacio libre en la parte de arriba; no se agranda el cajón ni el espacio de abajo. Si no caben, se descuenta desde arriba y la app avisa.
- **Frentes:** puertas de 1 o 2 hojas (bisagra a la izquierda o derecha) y cajones con su caja y corredera. Sobrepuestos (tapan los cantos y la caja retrocede su espesor) o embutidos (dentro del vano).
- **Materiales propios:** color, espesor, medida de plancha, veta y tapacanto.
- **Varios muebles por proyecto**, con cantidad. La optimización de cortes junta las piezas de todos.

## Pestañas

| Pestaña | Qué hace |
| --- | --- |
| Diseño | Vista isométrica (4 ángulos), frentes cerrados / transparentes / ocultos, cotas |
| Materiales | Tableros, ajustes de fabricación (sierra, refilado, holguras) y precios |
| Cortes | Hojas de corte optimizadas en guillotina, por material, con tapacantos marcados |
| Lista | Lista de corte agrupada (largo, ancho, tapacanto), herrajes y costo estimado; CSV e impresión |

Atajos en computador: `R` girar, `F` frentes, `Supr` quitar lo seleccionado, `Ctrl+Z` / `Ctrl+Shift+Z`, `Esc` deseleccionar. Doble clic encuadra.

## Guardar

- **En el equipo:** automático (localStorage). Menú `⋯ › Mis proyectos`.
- **Archivo:** `⋯ › Descargar archivo` / `Abrir archivo…` (`.muebles.json`). En el iPhone, `Compartir / Guardar en Archivos` permite elegir la carpeta de Google Drive.
- **Google Drive directo:** `⋯ › Google Drive…`. Guarda en *Mi unidad › kit › muebles*, la misma estructura del repositorio (`kit/muebles`); la ruta se puede cambiar y las carpetas que falten se crean. Usa el permiso `drive.file`: la app solo ve los archivos y carpetas que ella crea, así que si ya tenías una carpeta *kit* hecha a mano, la app crea otra con el mismo nombre. Los proyectos de la carpeta antigua *Kit Muebles* se mueven solos a la nueva la primera vez.

### Activar Google Drive

1. En [console.cloud.google.com](https://console.cloud.google.com) crea un proyecto.
2. *APIs y servicios › Biblioteca*: activa **Google Drive API**.
3. *Pantalla de consentimiento de OAuth*: tipo Externo, agrégate como usuario de prueba.
4. *Credenciales › Crear credenciales › ID de cliente OAuth › Aplicación web*.
5. En **Orígenes autorizados de JavaScript** agrega la dirección donde está publicada la app (por ejemplo `https://formidxble.github.io`).
6. Copia el ID de cliente y pégalo en `⋯ › Google Drive…`, o déjalo fijo en `DEFAULT_CLIENT_ID` (sección `drive.js` de `index.html`).

## Código

Como todas las apps de Kit, es un solo `index.html` sin dependencias ni compilación. El script está dividido en secciones:

| Sección | Contenido |
| --- | --- |
| `model.js` | Proyecto, materiales, árbol de espacios, plantillas |
| `build.js` | Genera las piezas, medidas de corte, tapacantos y herrajes |
| `nest.js` | Optimizador de cortes en guillotina |
| `iso.js` | Dibujo isométrico en canvas y selección |
| `drive.js` | Google Drive (`DEFAULT_CLIENT_ID` para dejar fijo el ID de cliente) |
| `ui.js`, `main.js` | Interfaz |
