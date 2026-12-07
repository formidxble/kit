# Muebles

Diseño de muebles hechos con tableros cortados a medida (melamina, MDF, terciado…). Todas las piezas son rectángulos ortogonales y se ven en vista isométrica.

## Cómo funciona

- **El volumen exterior manda.** Cada mueble parte de su ancho × alto × profundidad. Laterales, techo, piso, zócalo, fondo, repisas y frentes se descuentan *hacia dentro*: la medida exterior nunca cambia.
- **El interior se divide en espacios.** Toca un espacio y agrega repisas, divisiones, cajones o una barra de colgar. Cada espacio se puede volver a dividir.
- **Mover piezas:** arrastra una repisa o división en el dibujo. También puedes escribir la medida de cada espacio o dejarla en automático.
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
- **Google Drive directo:** `⋯ › Google Drive…`. Guarda en la carpeta *Kit Muebles* de Mi unidad (configurable) con el permiso `drive.file`: la app solo ve los archivos que ella crea.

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
