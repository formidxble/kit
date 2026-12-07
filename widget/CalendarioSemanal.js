// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: calendar-alt;

/*
 * CalendarioSemanal — tu semana en el fondo de la pantalla de bloqueo (Scriptable, iOS)
 *
 * Lee tu calendario y dibuja los eventos en columnas, una por cada día que elijas,
 * sobre una imagen del tamaño de tu pantalla. Deja libre la parte de arriba para la hora.
 *
 * - Desde un atajo ("Run Script" de Scriptable): entrega la imagen en base64 para que el
 *   atajo la ponga de fondo de pantalla. También la guarda en iCloud Drive/Scriptable/CalendarioFondo.jpg.
 * - Dentro de la app: muestra un menú con vista previa y para elegir una foto de fondo.
 *
 * Parámetro (campo "Parameter" de la acción "Run Script"), todo opcional, separado por ";":
 *   dias=1,3,5            días a mostrar: 1 = lun … 7 = dom (también "1-5" o "lun,mie,vie")
 *   max=5                 máximo de eventos por día
 *   cals=Trabajo,Personal calendarios a incluir (por nombre); vacío = todos
 *   y=36                  dónde empieza el calendario, en % del alto de la pantalla
 *   debug=1               usa eventos de ejemplo en vez del calendario real
 *
 * Ejemplo: dias=1,3,5;max=5;cals=Trabajo,Personal
 */

// ============================ CONFIG ============================
// Valores por defecto. El parámetro del atajo los reemplaza.
const CONFIG = {
  dias: [1, 2, 3, 4, 5],   // 1 = lun, 2 = mar, 3 = mié, 4 = jue, 5 = vie, 6 = sáb, 7 = dom
  max: 6,                  // máximo de eventos por día
  cals: [],                // nombres de calendarios, ej. ["Trabajo", "Personal"]; [] = todos
  y: 36,                   // inicio del calendario, en % del alto de la pantalla (arriba queda la hora)
  alto: 44,                // alto máximo del calendario, en % del alto de la pantalla
  colorFondo: "#111114",   // color de fondo si no eliges una foto
  oscurecer: 0.25,         // cuánto oscurecer la foto de fondo, de 0 a 1
};

// Pon true para ver eventos de ejemplo sin acceso al calendario real.
const DEBUG = false;
// ================================================================

const DIAS_ABR = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const NOMBRES_DIA = { lun: 1, mar: 2, mie: 3, jue: 4, vie: 5, sab: 6, dom: 7 };
const ARCHIVO_FOTO = "calendario-fondo-base.jpg"; // foto elegida, en el almacenamiento local de Scriptable
const ARCHIVO_SALIDA = "CalendarioFondo.jpg";      // última imagen generada, en iCloud Drive/Scriptable

const BLANCO = new Color("#FFFFFF");
const GRIS = new Color("#A1A1A6");

// ---------------------------------------------------------------
// Parámetros
// ---------------------------------------------------------------

function normalizar(s) {
  return String(s).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function leerDias(valor) {
  const dias = [];
  for (const parte of valor.split(",")) {
    const p = normalizar(parte);
    if (!p) continue;
    const rango = p.match(/^(\d)\s*-\s*(\d)$/);
    if (rango) {
      const a = Number(rango[1]);
      const b = Number(rango[2]);
      for (let d = Math.min(a, b); d <= Math.max(a, b); d++) dias.push(d);
    } else if (NOMBRES_DIA[p.slice(0, 3)]) {
      dias.push(NOMBRES_DIA[p.slice(0, 3)]);
    } else {
      dias.push(Number(p));
    }
  }
  const validos = dias.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7);
  return Array.from(new Set(validos));
}

function leerParametros(entrada) {
  const op = {
    dias: CONFIG.dias.slice(),
    max: CONFIG.max,
    cals: CONFIG.cals.slice(),
    y: CONFIG.y,
    alto: CONFIG.alto,
    debug: DEBUG,
  };
  let texto = entrada;
  // Un atajo también puede mandar un diccionario: {"dias": "1,3,5", "max": 5}
  if (texto && typeof texto === "object") {
    texto = Object.keys(texto).map((k) => k + "=" + texto[k]).join(";");
  }
  if (!texto || typeof texto !== "string") return op;

  for (const parte of texto.split(/[;\n]/)) {
    const i = parte.indexOf("=");
    if (i < 0) continue;
    const clave = normalizar(parte.slice(0, i));
    const valor = parte.slice(i + 1).trim();

    if (clave === "dias") {
      const dias = leerDias(valor);
      if (dias.length) op.dias = dias;
    } else if (clave === "max") {
      const n = parseInt(valor, 10);
      if (n > 0) op.max = n;
    } else if (clave === "cals" || clave === "calendarios") {
      op.cals = valor.split(",").map((s) => s.trim()).filter(Boolean);
    } else if (clave === "y") {
      const n = parseFloat(valor);
      if (n >= 0 && n <= 90) op.y = n;
    } else if (clave === "alto") {
      const n = parseFloat(valor);
      if (n >= 10 && n <= 95) op.alto = n;
    } else if (clave === "debug") {
      op.debug = /^(1|si|sí|true)$/i.test(valor);
    }
  }
  return op;
}

// ---------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------

function inicioDelDia(fecha) {
  const d = new Date(fecha);
  d.setHours(0, 0, 0, 0);
  return d;
}

function sumarDias(fecha, n) {
  const d = new Date(fecha);
  d.setDate(d.getDate() + n);
  return d;
}

function mismoDia(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

// 1 = lunes … 7 = domingo
function diaIso(fecha) {
  return fecha.getDay() === 0 ? 7 : fecha.getDay();
}

// Fechas a mostrar. Un día que ya pasó esta semana se toma de la semana siguiente.
function fechasAMostrar(dias, hoy) {
  const lunes = sumarDias(hoy, 1 - diaIso(hoy));
  return dias
    .map((n) => {
      const d = sumarDias(lunes, n - 1);
      return d < hoy ? sumarDias(d, 7) : d;
    })
    .sort((a, b) => a - b);
}

function hhmm(fecha) {
  return String(fecha.getHours()).padStart(2, "0") + ":" + String(fecha.getMinutes()).padStart(2, "0");
}

// ---------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------

async function cargarEventos(desde, hasta, op) {
  if (op.debug) return filtrarEjemplo(eventosDeEjemplo(desde, hasta), op.cals);

  let calendarios = await Calendar.forEvents();
  let faltantes = [];
  if (op.cals.length) {
    const buscados = op.cals.map(normalizar);
    faltantes = op.cals.filter((n) => !calendarios.some((c) => normalizar(c.title) === normalizar(n)));
    calendarios = calendarios.filter((c) => buscados.includes(normalizar(c.title)));
  }
  if (!calendarios.length) return { eventos: [], faltantes };

  const eventos = await CalendarEvent.between(desde, hasta, calendarios);
  return { eventos, faltantes };
}

function filtrarEjemplo(eventos, cals) {
  if (!cals.length) return { eventos, faltantes: [] };
  const buscados = cals.map(normalizar);
  const nombres = Array.from(new Set(eventos.map((e) => normalizar(e.calendar.title))));
  return {
    eventos: eventos.filter((e) => buscados.includes(normalizar(e.calendar.title))),
    faltantes: cals.filter((n) => !nombres.includes(normalizar(n))),
  };
}

// Eventos que tocan un día, listos para dibujar y en orden cronológico.
function eventosDelDia(eventos, dia) {
  const ini = dia;
  const fin = sumarDias(dia, 1);
  const vistos = new Set();
  const lista = [];

  for (const e of eventos) {
    const s = e.startDate;
    const t = e.endDate;
    const toca = t > s ? s < fin && t > ini : s >= ini && s < fin;
    if (!toca) continue;

    const clave = (e.identifier || e.title) + "|" + s.getTime();
    if (vistos.has(clave)) continue;
    vistos.add(clave);

    // Un evento con hora que cubre el día completo se muestra como de todo el día.
    const todoElDia = e.isAllDay || (s <= ini && t >= fin);
    let hora = "00:00";
    let horaInicio = "00:00";
    if (!todoElDia) {
      const desde = s < ini ? ini : s;
      const hasta = t > fin ? fin : t;
      horaInicio = hhmm(desde);
      const horaFin = hasta >= fin ? "24:00" : hhmm(hasta);
      hora = horaInicio === horaFin ? horaInicio : horaInicio + " - " + horaFin;
    }

    lista.push({
      titulo: limpiarTitulo(e.title),
      hora,
      horaInicio,
      todoElDia,
      inicio: todoElDia ? ini : s < ini ? ini : s,
      fin: t,
      color: e.calendar && e.calendar.color ? e.calendar.color : GRIS,
    });
  }

  return lista.sort((a, b) => {
    if (a.todoElDia !== b.todoElDia) return a.todoElDia ? -1 : 1;
    return a.inicio - b.inicio || a.fin - b.fin || a.titulo.localeCompare(b.titulo, "es-CL");
  });
}

function limpiarTitulo(titulo) {
  return String(titulo || "").replace(/\s+/g, " ").trim() || "(Sin título)";
}

// ---------------------------------------------------------------
// Texto: DrawContext no corta con "…", así que se estima el ancho y se corta aquí.
// ---------------------------------------------------------------

function anchoTexto(texto, tam, negrita) {
  let w = 0;
  for (const ch of Array.from(texto)) {
    const cp = ch.codePointAt(0);
    if (cp === 0xfe0f || cp === 0x200d || (cp >= 0x1f3fb && cp <= 0x1f3ff)) continue; // partes de emoji
    if (/[iljI.,:;'|!·]/.test(ch)) w += 0.27;
    else if (ch === " ") w += 0.27;
    else if (/[mwMW]/.test(ch)) w += 0.86;
    else if (/[A-ZÁÉÍÓÚÑ]/.test(ch)) w += 0.67;
    else if (/[0-9]/.test(ch)) w += 0.6;
    else if (cp > 0x2100) w += 1.2; // emoji y símbolos
    else w += 0.54;
  }
  return w * tam * (negrita ? 1.14 : 1.08); // algo de holgura: mejor cortar antes que pasarse
}

function cortar(texto, ancho, tam, negrita) {
  if (anchoTexto(texto, tam, negrita) <= ancho) return texto;
  let chars = Array.from(texto);
  while (chars.length > 1 && anchoTexto(chars.join("").trimEnd() + "…", tam, negrita) > ancho) chars.pop();
  return chars.join("").trimEnd() + "…";
}

// Reparte un título en líneas. La última, o una palabra más ancha que la columna, se corta con "…".
function envolver(texto, ancho, tam, maxLineas) {
  const palabras = texto.split(" ");
  const lineas = [];
  let actual = "";
  for (let i = 0; i < palabras.length; i++) {
    const prueba = actual ? actual + " " + palabras[i] : palabras[i];
    if (anchoTexto(prueba, tam) <= ancho) {
      actual = prueba;
      continue;
    }
    if (actual && lineas.length < maxLineas - 1) {
      lineas.push(actual);
      actual = "";
      if (anchoTexto(palabras[i], tam) <= ancho) {
        actual = palabras[i];
        continue;
      }
    }
    lineas.push(cortar((actual ? actual + " " : "") + palabras.slice(i).join(" "), ancho, tam));
    return lineas;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

// ---------------------------------------------------------------
// Dibujo (medidas en puntos; se multiplican por la escala de la pantalla)
// ---------------------------------------------------------------

function tipografia(anchoCol, columnas) {
  const denso = anchoCol < 62;
  const t = {
    nombre: denso ? 12 : 13,
    numero: denso ? 20 : 23,
    hora: denso ? 10 : 11,
    titulo: denso ? 12 : 13.5,
    bpad: denso ? 5 : 6,     // margen interno de cada evento
    sep: 4,                  // espacio entre eventos
    lineas: columnas <= 3 ? 3 : 2,
  };
  t.altoEnc = 6 + t.nombre * 1.25 + t.numero * 1.2 + 6;
  t.altoMas = t.hora * 1.5;
  // Columnas angostas: solo la hora de inicio.
  t.compacto = anchoTexto("09:30 - 10:30", t.hora, true) > anchoCol - 2 * t.bpad;
  return t;
}

// Decide qué eventos caben en la columna y dónde va cada uno.
function maquetarColumna(lista, anchoCol, altoMax, max, t) {
  const bloques = [];
  let y = t.altoEnc + 6;
  for (let i = 0; i < lista.length && bloques.length < max; i++) {
    const ev = lista[i];
    const lineas = envolver(ev.titulo, anchoCol - 2 * t.bpad, t.titulo, t.lineas);
    const h = t.bpad * 2 + t.hora * 1.3 + 1 + lineas.length * t.titulo * 1.25;
    const reserva = i < lista.length - 1 ? t.altoMas : 0; // lugar para "+N más"
    if (y + h + reserva > altoMax) break;
    bloques.push({ ev, lineas, y, h });
    y += h + t.sep;
  }
  const extra = lista.length - bloques.length;
  let masY = 0;
  if (extra > 0) {
    masY = y;
    y += t.altoMas;
  } else if (bloques.length) {
    y -= t.sep;
  }
  return { bloques, extra, masY, alto: y };
}

function rellenar(tam, W, H) {
  const e = Math.max(W / tam.width, H / tam.height);
  const w = tam.width * e;
  const h = tam.height * e;
  return new Rect((W - w) / 2, (H - h) / 2, w, h);
}

function tamPantalla() {
  const r = Device.screenResolution(); // píxeles
  return { W: Math.round(Math.min(r.width, r.height)), H: Math.round(Math.max(r.width, r.height)), k: Device.screenScale() };
}

function dibujarFondo(dias, eventos, faltantes, hoy, op, foto) {
  const { W, H, k } = tamPantalla();
  const ctx = new DrawContext();
  ctx.size = new Size(W, H);
  ctx.opaque = true;
  ctx.respectScreenScale = false;

  const R = (x, y, w, h) => new Rect(x * k, y * k, w * k, h * k);
  const caja = (r, radio, color) => {
    const p = new Path();
    p.addRoundedRect(r, radio * k, radio * k);
    ctx.addPath(p);
    ctx.setFillColor(color);
    ctx.fillPath();
  };
  const texto = (s, r, tam, peso, color, centrado) => {
    const f = peso === 700 ? Font.boldSystemFont(tam * k) : peso === 600 ? Font.semiboldSystemFont(tam * k)
      : peso === 500 ? Font.mediumSystemFont(tam * k) : Font.systemFont(tam * k);
    ctx.setFont(f);
    ctx.setTextColor(color);
    if (centrado) ctx.setTextAlignedCenter();
    else ctx.setTextAlignedLeft();
    ctx.drawTextInRect(s, r);
  };

  // Fondo: color y, si hay, la foto elegida (un poco oscurecida para leer mejor).
  ctx.setFillColor(new Color(CONFIG.colorFondo));
  ctx.fillRect(new Rect(0, 0, W, H));
  if (foto) {
    ctx.drawImageInRect(foto, rellenar(foto.size, W, H));
    if (CONFIG.oscurecer > 0) {
      ctx.setFillColor(new Color("#000000", CONFIG.oscurecer));
      ctx.fillRect(new Rect(0, 0, W, H));
    }
  }

  const Wp = W / k;
  const Hp = H / k;
  const margen = 14;
  const pad = 10;
  const n = dias.length;
  const sepCol = n >= 6 ? 4 : 6;
  const panelW = Wp - 2 * margen;
  const anchoCol = (panelW - 2 * pad - sepCol * (n - 1)) / n;
  const t = tipografia(anchoCol, n);
  const altoMax = (Hp * op.alto) / 100 - 2 * pad;

  const columnas = dias.map((d) => maquetarColumna(eventosDelDia(eventos, d), anchoCol, altoMax, op.max, t));
  const altoContenido = Math.max(t.altoEnc, ...columnas.map((c) => c.alto));
  const panelY = (Hp * op.y) / 100;
  caja(R(margen, panelY, panelW, altoContenido + 2 * pad), 24, new Color(foto ? "#000000" : "#FFFFFF", foto ? 0.35 : 0.06));

  dias.forEach((dia, i) => {
    const x = margen + pad + i * (anchoCol + sepCol);
    const y0 = panelY + pad;
    const col = columnas[i];
    const esHoy = mismoDia(dia, hoy);

    // Encabezado: "lun" y el número debajo; hoy con fondo claro.
    if (esHoy) caja(R(x, y0, anchoCol, t.altoEnc), 10, new Color("#FFFFFF", 0.2));
    texto(DIAS_ABR[dia.getDay()], R(x, y0 + 6, anchoCol, t.nombre * 1.4), t.nombre, 500,
      esHoy ? BLANCO : new Color("#FFFFFF", 0.7), true);
    texto(String(dia.getDate()), R(x, y0 + 6 + t.nombre * 1.25, anchoCol, t.numero * 1.35), t.numero, 700, BLANCO, true);

    // Eventos
    const anchoTxt = anchoCol - 2 * t.bpad;
    for (const b of col.bloques) {
      const ev = b.ev;
      const yb = y0 + b.y;
      caja(R(x, yb, anchoCol, b.h), 8, new Color(ev.color.hex, 0.5));
      const hora = cortar(t.compacto ? ev.horaInicio : ev.hora, anchoTxt, t.hora, true);
      texto(hora, R(x + t.bpad, yb + t.bpad, anchoTxt, t.hora * 1.45), t.hora, 600, ev.todoElDia ? GRIS : BLANCO, false);
      b.lineas.forEach((linea, j) => {
        const yl = yb + t.bpad + t.hora * 1.3 + 1 + j * t.titulo * 1.25;
        texto(linea, R(x + t.bpad, yl, anchoTxt + 4, t.titulo * 1.45), t.titulo, 400, BLANCO, false);
      });
    }
    if (col.extra > 0) {
      texto("+" + col.extra + " más", R(x + 2, y0 + col.masY + 1, anchoCol, t.altoMas), t.hora, 600, new Color("#FFFFFF", 0.7), false);
    }
  });

  if (faltantes.length) {
    const yN = panelY + altoContenido + 2 * pad + 6;
    texto(cortar("No encontrado: " + faltantes.join(", "), panelW, 11), R(margen + 4, yN, panelW, 16), 11, 400, new Color("#FFFFFF", 0.7), false);
  }
  return ctx.getImage();
}

// ---------------------------------------------------------------
// Foto de fondo (opcional)
// ---------------------------------------------------------------

function rutaFoto() {
  const fm = FileManager.local();
  return fm.joinPath(fm.documentsDirectory(), ARCHIVO_FOTO);
}

function cargarFoto() {
  const fm = FileManager.local();
  return fm.fileExists(rutaFoto()) ? fm.readImage(rutaFoto()) : null;
}

// Guarda la foto ya recortada al tamaño de la pantalla: así el atajo usa menos memoria.
async function elegirFoto() {
  const original = await Photos.fromLibrary();
  const { W, H } = tamPantalla();
  const ctx = new DrawContext();
  ctx.size = new Size(W, H);
  ctx.opaque = true;
  ctx.respectScreenScale = false;
  ctx.drawImageInRect(original, rellenar(original.size, W, H));
  FileManager.local().write(rutaFoto(), Data.fromJPEG(ctx.getImage()));
}

// ---------------------------------------------------------------
// Datos de ejemplo (DEBUG)
// ---------------------------------------------------------------

function eventosDeEjemplo(desde, hasta) {
  const cal = (title, hex) => ({ title, color: new Color(hex) });
  const trabajo = cal("Trabajo", "#0A84FF");
  const personal = cal("Personal", "#30D158");
  const familia = cal("Familia", "#FF9F0A");
  const salud = cal("Salud", "#FF375F");

  const a = (dia, h, m) => {
    const d = new Date(dia);
    d.setHours(h, m, 0, 0);
    return d;
  };
  const ev = (calendar, title, startDate, endDate, isAllDay) => ({
    title, startDate, endDate, isAllDay: !!isAllDay, calendar, identifier: title + startDate.getTime(),
  });

  // Plantillas por posición del día dentro del rango (0 = primer día).
  const plantillas = [
    (d) => [
      ev(familia, "Cumpleaños de Ana 🎂", a(d, 0, 0), a(d, 23, 59), true),
      ev(salud, "Tomar remedio", a(d, 7, 0), a(d, 7, 0)),
      ev(trabajo, "Reunión de equipo semanal", a(d, 9, 30), a(d, 10, 30)),
      ev(trabajo, "Llamada con cliente", a(d, 10, 0), a(d, 11, 0)), // se solapa con la anterior
      ev(personal, "Almuerzo con Diego", a(d, 13, 0), a(d, 14, 0)),
      ev(trabajo, "Revisión del presupuesto trimestral con finanzas y operaciones", a(d, 15, 0), a(d, 16, 30)),
      ev(personal, "Gimnasio 💪", a(d, 19, 0), a(d, 20, 0)),
      ev(familia, "Llamar a la abuela", a(d, 21, 0), a(d, 21, 30)),
    ],
    () => [], // día sin eventos
    (d) => [
      ev(trabajo, "1:1 con jefatura", a(d, 9, 0), a(d, 9, 30)),
      ev(trabajo, "Planificación del sprint", a(d, 11, 0), a(d, 12, 30)),
      ev(personal, "Vuelo a Santiago ✈️", a(d, 22, 0), a(sumarDias(d, 1), 2, 0)), // cruza la medianoche
    ],
    (d) => [
      ev(salud, "Dentista", a(d, 8, 15), a(d, 9, 0)),
      ev(familia, "Recoger a los niños", a(d, 17, 30), a(d, 18, 0)),
    ],
    (d) => [ev(trabajo, "Demo del producto 🚀", a(d, 16, 0), a(d, 17, 0))],
  ];

  const lista = [];
  let i = 0;
  for (let d = inicioDelDia(desde); d < hasta; d = sumarDias(d, 1), i++) {
    lista.push(...plantillas[i % plantillas.length](d));
  }
  return lista;
}

// ---------------------------------------------------------------
// Principal
// ---------------------------------------------------------------

async function generar(op) {
  const hoy = inicioDelDia(new Date());
  const dias = fechasAMostrar(op.dias, hoy);
  const { eventos, faltantes } = await cargarEventos(dias[0], sumarDias(dias[dias.length - 1], 1), op);
  return dibujarFondo(dias, eventos, faltantes, hoy, op, cargarFoto());
}

// Para el atajo: la imagen en base64 (el atajo la decodifica y la pone de fondo).
function entregar(img) {
  const datos = Data.fromJPEG(img);
  try {
    const fm = FileManager.iCloud();
    fm.write(fm.joinPath(fm.documentsDirectory(), ARCHIVO_SALIDA), datos);
  } catch (e) {
    // Sin iCloud Drive: el atajo igual recibe la imagen.
  }
  Script.setShortcutOutput(datos.toBase64String());
}

async function menu(op) {
  const hayFoto = FileManager.local().fileExists(rutaFoto());
  const a = new Alert();
  a.title = "Calendario en la pantalla de bloqueo";
  a.message = "Para cambiar el fondo solo, ejecuta este script desde un atajo con \"Run Script\". Las instrucciones están en el README.";
  a.addAction("Vista previa");
  a.addAction(hayFoto ? "Cambiar foto de fondo" : "Elegir foto de fondo");
  if (hayFoto) a.addDestructiveAction("Quitar foto de fondo");
  a.addCancelAction("Cancelar");
  const i = await a.presentSheet();
  if (i === -1) return;
  if (i === 1) await elegirFoto();
  if (i === 2) FileManager.local().remove(rutaFoto());
  await QuickLook.present(await generar(op), true);
}

async function main() {
  const op = leerParametros(args.shortcutParameter || args.widgetParameter);
  const enApp = config.runsInApp && !config.runsWithSiri;
  if (enApp) await menu(op);
  else entregar(await generar(op)); // un error aquí detiene el atajo y no cambia el fondo
  Script.complete();
}

await main();
