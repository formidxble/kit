// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: calendar-alt;

/*
 * CalendarioSemanal — tu semana en el fondo de la pantalla de bloqueo (Scriptable, iOS)
 *
 * Lee tu calendario y dibuja los eventos en columnas, una por día, sobre una imagen del
 * tamaño de tu pantalla. Deja libre la parte de arriba para la hora.
 *
 * - Dentro de la app: abre un menú para configurarlo todo (horarios, calendarios, colores,
 *   foto de fondo) y ver la vista previa. Los ajustes se guardan en el teléfono.
 * - Desde un atajo ("Run Script" de Scriptable): genera la imagen con esos ajustes y la entrega
 *   en base64 para que el atajo la ponga de fondo. También la guarda en
 *   iCloud Drive/Scriptable/CalendarioFondo.jpg.
 *
 * Horarios: cada uno empieza un día de la semana a una hora y dura hasta que empieza el
 * siguiente. Dice qué días se muestran mientras rige. Por ejemplo:
 *   desde domingo 20:00    → lun, mar, mié, jue
 *   desde miércoles 20:00  → jue, vie, sáb, dom
 */

// Pon true para usar eventos de ejemplo sin acceso al calendario (también hay un interruptor en el menú).
const DEBUG = false;

// Ajustes iniciales, antes de cambiar nada en el menú.
const AJUSTES_INICIALES = {
  horarios: [{ dia: 1, hora: 0, min: 0, dias: [1, 2, 3, 4, 5] }], // desde lunes 00:00 → lun a vie
  calendarios: null,       // null = todos; si no, lista de { id, titulo }
  coloresCalendario: true, // true = color de cada calendario; false = un solo color
  color: "#0A84FF",        // ese color único
  max: 6,                  // máximo de eventos por día
  y: 36,                   // inicio del calendario, en % del alto de la pantalla (arriba queda la hora)
  alto: 44,                // alto máximo del calendario, en % del alto de la pantalla
  colorFondo: "#111114",   // fondo si no hay foto
  oscurecer: 0.25,         // cuánto oscurecer la foto de fondo, de 0 a 1
  ejemplo: false,          // usar eventos de ejemplo
};

const DIAS_ABR = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const DIAS_NOMBRE = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const PALETA = [
  ["Azul", "#0A84FF"], ["Verde", "#30D158"], ["Naranja", "#FF9F0A"], ["Rojo", "#FF453A"],
  ["Morado", "#BF5AF2"], ["Rosa", "#FF375F"], ["Celeste", "#64D2FF"], ["Gris", "#8E8E93"],
];
const ARCHIVO_AJUSTES = "calendario-semanal-ajustes.json"; // en el almacenamiento local de Scriptable
const ARCHIVO_FOTO = "calendario-fondo-base.jpg";          // foto elegida, también local
const ARCHIVO_SALIDA = "CalendarioFondo.jpg";               // última imagen generada, en iCloud Drive/Scriptable

const BLANCO = new Color("#FFFFFF");
const GRIS = new Color("#A1A1A6");

function normalizar(s) {
  return String(s).trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

// ---------------------------------------------------------------
// Ajustes (se guardan en un archivo JSON local)
// ---------------------------------------------------------------

function rutaLocal(nombre) {
  const fm = FileManager.local();
  return fm.joinPath(fm.documentsDirectory(), nombre);
}

function horarioValido(h) {
  return h && h.dia >= 1 && h.dia <= 7 && h.hora >= 0 && h.hora <= 23 && h.min >= 0 && h.min <= 59 &&
    Array.isArray(h.dias) && h.dias.length > 0 && h.dias.every((d) => d >= 1 && d <= 7);
}

function cargarAjustes() {
  const aj = JSON.parse(JSON.stringify(AJUSTES_INICIALES));
  try {
    const fm = FileManager.local();
    if (fm.fileExists(rutaLocal(ARCHIVO_AJUSTES))) {
      Object.assign(aj, JSON.parse(fm.readString(rutaLocal(ARCHIVO_AJUSTES))));
    }
  } catch (e) {
    console.error("Ajustes dañados, uso los iniciales: " + e);
  }
  aj.horarios = (aj.horarios || []).filter(horarioValido);
  if (!aj.horarios.length) aj.horarios = JSON.parse(JSON.stringify(AJUSTES_INICIALES.horarios));
  return aj;
}

function guardarAjustes(aj) {
  FileManager.local().writeString(rutaLocal(ARCHIVO_AJUSTES), JSON.stringify(aj, null, 2));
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

function hhmm(fecha) {
  return String(fecha.getHours()).padStart(2, "0") + ":" + String(fecha.getMinutes()).padStart(2, "0");
}

// ---------------------------------------------------------------
// ---------------------------------------------------------------
// Horarios: qué días se muestran según el momento
// ---------------------------------------------------------------

// Último momento (≤ ahora) en que empezó un horario.
function ultimoInicio(h, ahora) {
  const d = inicioDelDia(ahora);
  d.setDate(d.getDate() - ((diaIso(d) - h.dia + 7) % 7));
  d.setHours(h.hora, h.min, 0, 0);
  if (d > ahora) d.setDate(d.getDate() - 7);
  return d;
}

// El horario que rige ahora es el que empezó más recientemente. Sus días se cuentan desde
// el día en que empezó: "desde domingo 20:00 → lun a jue" muestra el lunes a jueves siguientes,
// y los sigue mostrando hasta que empiece otro horario.
function vistaActual(horarios, ahora) {
  let mejor = null;
  horarios.forEach((h, i) => {
    const inicio = ultimoInicio(h, ahora);
    if (!mejor || inicio > mejor.inicio) mejor = { h, i, inicio };
  });
  const ancla = inicioDelDia(mejor.inicio);
  const fechas = Array.from(new Set(mejor.h.dias))
    .map((n) => sumarDias(ancla, (n - diaIso(ancla) + 7) % 7))
    .sort((a, b) => a - b);
  return { fechas, indice: mejor.i };
}

function textoHora(h) {
  return String(h.hora).padStart(2, "0") + ":" + String(h.min).padStart(2, "0");
}

function textoInicio(h) {
  return "Desde " + DIAS_NOMBRE[h.dia % 7] + " " + textoHora(h);
}

// "lun a jue" si son seguidos; si no, "lun, mié, vie".
function textoDias(dias) {
  const d = Array.from(new Set(dias)).sort((a, b) => a - b);
  const seguidos = d.length >= 3 && d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  if (seguidos) return DIAS_ABR[d[0] % 7] + " a " + DIAS_ABR[d[d.length - 1] % 7];
  return d.map((x) => DIAS_ABR[x % 7]).join(", ");
}

function textoFechas(fechas) {
  return fechas.map((f) => DIAS_ABR[f.getDay()] + " " + f.getDate()).join(", ");
}

// Eventos
// ---------------------------------------------------------------

async function cargarEventos(desde, hasta, aj) {
  const elegidos = aj.calendarios && aj.calendarios.length ? aj.calendarios : null;

  if (aj.ejemplo || DEBUG) {
    let eventos = eventosDeEjemplo(desde, hasta);
    if (!elegidos) return { eventos, faltantes: [] };
    const titulos = elegidos.map((c) => normalizar(c.titulo));
    const existentes = eventos.map((e) => normalizar(e.calendar.title));
    return {
      eventos: eventos.filter((e) => titulos.includes(normalizar(e.calendar.title))),
      faltantes: elegidos.filter((c) => !existentes.includes(normalizar(c.titulo))).map((c) => c.titulo),
    };
  }

  let calendarios = await Calendar.forEvents();
  let faltantes = [];
  if (elegidos) {
    // Se busca por identificador; si cambió (por ejemplo, al volver a agregar la cuenta), por nombre.
    const seleccion = [];
    for (const c of elegidos) {
      const encontrado = calendarios.find((k) => k.identifier === c.id) ||
        calendarios.find((k) => normalizar(k.title) === normalizar(c.titulo));
      if (encontrado) seleccion.push(encontrado);
      else faltantes.push(c.titulo);
    }
    calendarios = seleccion;
  }
  if (!calendarios.length) return { eventos: [], faltantes };

  const eventos = await CalendarEvent.between(desde, hasta, calendarios);
  return { eventos, faltantes };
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

function dibujarFondo(dias, eventos, faltantes, hoy, aj, foto) {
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
  ctx.setFillColor(new Color(aj.colorFondo));
  ctx.fillRect(new Rect(0, 0, W, H));
  if (foto) {
    ctx.drawImageInRect(foto, rellenar(foto.size, W, H));
    if (aj.oscurecer > 0) {
      ctx.setFillColor(new Color("#000000", aj.oscurecer));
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
  const altoMax = (Hp * aj.alto) / 100 - 2 * pad;

  const columnas = dias.map((d) => maquetarColumna(eventosDelDia(eventos, d), anchoCol, altoMax, aj.max, t));
  const altoContenido = Math.max(t.altoEnc, ...columnas.map((c) => c.alto));
  const panelY = (Hp * aj.y) / 100;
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
      caja(R(x, yb, anchoCol, b.h), 8, new Color(aj.coloresCalendario ? ev.color.hex : aj.color, 0.5));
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

function cargarFoto() {
  const fm = FileManager.local();
  return fm.fileExists(rutaLocal(ARCHIVO_FOTO)) ? fm.readImage(rutaLocal(ARCHIVO_FOTO)) : null;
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
  FileManager.local().write(rutaLocal(ARCHIVO_FOTO), Data.fromJPEG(ctx.getImage()));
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

async function generar(aj) {
  const ahora = new Date();
  const { fechas } = vistaActual(aj.horarios, ahora);
  const { eventos, faltantes } = await cargarEventos(fechas[0], sumarDias(fechas[fechas.length - 1], 1), aj);
  return dibujarFondo(fechas, eventos, faltantes, inicioDelDia(ahora), aj, cargarFoto());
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

// ---------------------------------------------------------------
// Menú (UITable) para configurarlo todo sin escribir texto
// ---------------------------------------------------------------

function filaEncabezado(tabla, texto) {
  const r = new UITableRow();
  r.isHeader = true;
  r.height = 46;
  const c = r.addText(texto.toUpperCase());
  c.titleFont = Font.semiboldSystemFont(13);
  c.titleColor = Color.gray();
  tabla.addRow(r);
}

function filaNota(tabla, texto, alto) {
  const r = new UITableRow();
  r.height = alto || 44;
  const c = r.addText(texto);
  c.titleFont = Font.systemFont(13);
  c.titleColor = Color.gray();
  tabla.addRow(r);
}

// Fila que se puede tocar. "accion" puede ser async; al terminar se guarda y se redibuja el menú.
function filaAccion(tabla, titulo, detalle, accion, opciones) {
  const o = opciones || {};
  const r = new UITableRow();
  r.height = o.alto || (detalle ? 60 : 48);
  r.dismissOnSelect = false;
  const c = r.addText(titulo, detalle || null);
  c.widthWeight = 80;
  c.titleFont = o.negrita ? Font.semiboldSystemFont(16) : Font.systemFont(16);
  if (o.color) c.titleColor = o.color;
  c.subtitleFont = Font.systemFont(13);
  c.subtitleColor = Color.gray();
  const marca = r.addText(o.marca || (accion ? "›" : ""));
  marca.widthWeight = 20;
  marca.rightAligned();
  marca.titleColor = o.marcaColor || Color.gray();
  if (accion) r.onSelect = () => o.ejecutar(accion);
  tabla.addRow(r);
}

async function elegirDeLista(titulo, mensaje, opciones) {
  const a = new Alert();
  a.title = titulo;
  if (mensaje) a.message = mensaje;
  opciones.forEach((o) => a.addAction(o));
  a.addCancelAction("Cancelar");
  return a.presentSheet(); // -1 = cancelar
}

async function avisar(titulo, mensaje) {
  const a = new Alert();
  a.title = titulo;
  a.message = mensaje;
  a.addAction("OK");
  await a.present();
}

async function elegirDiaSemana(titulo, actual) {
  const orden = [1, 2, 3, 4, 5, 6, 7];
  const i = await elegirDeLista(titulo, null, orden.map((d) => DIAS_NOMBRE[d % 7] + (d === actual ? "  ✓" : "")));
  return i < 0 ? null : orden[i];
}

async function elegirHora(h) {
  const dp = new DatePicker();
  const d = new Date();
  d.setHours(h.hora, h.min, 0, 0);
  dp.initialDate = d;
  dp.minuteInterval = 5;
  try {
    const r = await dp.pickTime();
    return { hora: r.getHours(), min: r.getMinutes() };
  } catch (e) {
    return null; // cancelado
  }
}

// Tabla con los 7 días para marcar y desmarcar. Se cierra con "Listo".
async function elegirDias(actuales) {
  const sel = new Set(actuales);
  const t = new UITable();
  t.showSeparators = true;
  const pintar = () => {
    t.removeAllRows();
    filaEncabezado(t, "Días que se muestran");
    filaNota(t, "Toca para marcar o desmarcar. Cierra con «Listo» arriba.");
    for (const d of [1, 2, 3, 4, 5, 6, 7]) {
      filaAccion(t, DIAS_NOMBRE[d % 7], null, () => {
        if (sel.has(d)) sel.delete(d);
        else sel.add(d);
      }, {
        marca: sel.has(d) ? "✓" : "",
        marcaColor: Color.blue(),
        ejecutar: (f) => { f(); pintar(); t.reload(); },
      });
    }
  };
  pintar();
  await t.present(false);
  return sel.size ? Array.from(sel).sort((a, b) => a - b) : actuales;
}

async function editarHorario(aj, i) {
  const h = aj.horarios[i];
  const opciones = ["Cambiar días que se muestran", "Cambiar día de inicio", "Cambiar hora de inicio"];
  if (aj.horarios.length > 1) opciones.push("Eliminar este horario");
  const r = await elegirDeLista(textoInicio(h), "Muestra " + textoDias(h.dias) + " hasta que empiece otro horario.", opciones);
  if (r === 0) h.dias = await elegirDias(h.dias);
  if (r === 1) h.dia = (await elegirDiaSemana("Día en que empieza", h.dia)) || h.dia;
  if (r === 2) Object.assign(h, (await elegirHora(h)) || {});
  if (r === 3) aj.horarios.splice(i, 1);
  ordenarHorarios(aj);
}

async function agregarHorario(aj) {
  const dia = await elegirDiaSemana("¿Qué día empieza el nuevo horario?", null);
  if (!dia) return;
  const h = { dia, hora: 20, min: 0, dias: [] };
  Object.assign(h, (await elegirHora(h)) || {});
  h.dias = await elegirDias([]);
  if (!h.dias.length) return avisar("Horario no agregado", "Marca al menos un día para mostrar.");
  aj.horarios.push(h);
  ordenarHorarios(aj);
}

function ordenarHorarios(aj) {
  aj.horarios.sort((a, b) => a.dia - b.dia || a.hora - b.hora || a.min - b.min);
}

async function elegirCalendarios(aj) {
  const r = await elegirDeLista("Calendarios", "Elige cuáles aparecen en el fondo.", ["Elegir calendarios…", "Mostrar todos"]);
  if (r === 0) {
    const cals = await Calendar.presentPicker(true);
    if (cals && cals.length) aj.calendarios = cals.map((c) => ({ id: c.identifier, titulo: c.title }));
  }
  if (r === 1) aj.calendarios = null;
}

async function elegirColores(aj) {
  const opciones = ["Usar el color de cada calendario"].concat(PALETA.map((p) => "Todos en " + p[0].toLowerCase()));
  const r = await elegirDeLista("Color de los eventos", null, opciones);
  if (r === 0) aj.coloresCalendario = true;
  if (r > 0) {
    aj.coloresCalendario = false;
    aj.color = PALETA[r - 1][1];
  }
}

function nombreColor(hex) {
  const p = PALETA.find((x) => x[1].toLowerCase() === String(hex).toLowerCase());
  return p ? p[0] : hex;
}

async function elegirNumero(titulo, valores, sufijo) {
  const i = await elegirDeLista(titulo, null, valores.map((v) => v + sufijo));
  return i < 0 ? null : valores[i];
}

async function elegirFondo(aj) {
  const hayFoto = FileManager.local().fileExists(rutaLocal(ARCHIVO_FOTO));
  const r = await elegirDeLista("Fondo", null, [hayFoto ? "Cambiar foto" : "Elegir foto"].concat(hayFoto ? ["Quitar foto (fondo oscuro)"] : []));
  if (r === 0) await elegirFoto();
  if (r === 1) FileManager.local().remove(rutaLocal(ARCHIVO_FOTO));
}

// Horas en que conviene crear automatizaciones en Atajos: el inicio de cada horario y medianoche.
function automatizaciones(aj) {
  const lista = [];
  const vistos = new Set();
  for (const h of aj.horarios) {
    const clave = h.dia + "-" + textoHora(h);
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    lista.push({ titulo: DIAS_NOMBRE[h.dia % 7] + " " + textoHora(h), detalle: "Semanal: empieza un horario", h });
  }
  lista.push({ titulo: "Todos los días 00:05", detalle: "Para que cambie el día resaltado" });
  lista.push({ titulo: "Al cerrar la app Calendario", detalle: "Para ver de inmediato los eventos que cambies" });
  return lista;
}

function pasosAutomatizacion(a) {
  if (a.h) {
    return "En Atajos → Automatización → + → Hora del día: elige " + textoHora(a.h) + ", Semanalmente y marca solo " +
      DIAS_NOMBRE[a.h.dia % 7] + ". Luego «Ejecutar inmediatamente» y el atajo «Fondo calendario».";
  }
  if (a.titulo.indexOf("00:05") >= 0) {
    return "En Atajos → Automatización → + → Hora del día: 00:05, Diariamente. Luego «Ejecutar inmediatamente» y el atajo «Fondo calendario».";
  }
  return "En Atajos → Automatización → + → App: elige Calendario y marca «Se cierra». Luego «Ejecutar inmediatamente» y el atajo «Fondo calendario».";
}

async function menu() {
  const aj = cargarAjustes();
  const tabla = new UITable();
  tabla.showSeparators = true;

  const pintar = () => {
    tabla.removeAllRows();
    const ahora = new Date();
    const vista = vistaActual(aj.horarios, ahora);
    // Cada acción guarda los ajustes y redibuja el menú al terminar.
    const ejecutar = async (accion) => {
      try {
        await accion();
      } catch (e) {
        console.error(e);
        await avisar("Algo falló", String(e && e.message ? e.message : e));
      }
      guardarAjustes(aj);
      pintar();
      tabla.reload();
    };
    const fila = (titulo, detalle, accion, o) => filaAccion(tabla, titulo, detalle, accion, Object.assign({ ejecutar }, o || {}));

    const r = new UITableRow();
    r.height = 80;
    const c = r.addText("Calendario en la pantalla de bloqueo", "Ahora se muestra: " + textoFechas(vista.fechas));
    c.titleFont = Font.boldSystemFont(20);
    c.subtitleFont = Font.systemFont(14);
    c.subtitleColor = Color.gray();
    tabla.addRow(r);

    fila("Ver vista previa", null, async () => QuickLook.present(await generar(aj), true), { color: Color.blue(), negrita: true });

    filaEncabezado(tabla, "Qué días se muestran");
    filaNota(tabla, "Cada horario empieza un día a una hora y dura hasta que empieza el siguiente.", 52);
    aj.horarios.forEach((h, i) => {
      fila(textoInicio(h), "Muestra " + textoDias(h.dias) + (i === vista.indice ? "  ·  rige ahora" : ""),
        () => editarHorario(aj, i));
    });
    fila("+ Agregar horario", null, () => agregarHorario(aj), { color: Color.blue() });

    filaEncabezado(tabla, "Calendarios y colores");
    const cals = aj.calendarios && aj.calendarios.length ? aj.calendarios.map((x) => x.titulo).join(", ") : "Todos";
    fila("Calendarios", cals, () => elegirCalendarios(aj));
    fila("Color de los eventos", aj.coloresCalendario ? "El de cada calendario" : "Todos en " + nombreColor(aj.color).toLowerCase(),
      () => elegirColores(aj));

    filaEncabezado(tabla, "Apariencia");
    fila("Máximo de eventos por día", String(aj.max), async () => {
      aj.max = (await elegirNumero("Máximo de eventos por día", [2, 3, 4, 5, 6, 7, 8, 10], "")) || aj.max;
    });
    fila("Posición", aj.y + " % desde arriba (súbelo si tapa la hora)", async () => {
      aj.y = (await elegirNumero("¿Dónde empieza el calendario?", [28, 32, 36, 40, 44, 48], " % desde arriba")) || aj.y;
    });
    fila("Fondo", FileManager.local().fileExists(rutaLocal(ARCHIVO_FOTO)) ? "Foto elegida" : "Color oscuro", () => elegirFondo(aj));

    filaEncabezado(tabla, "Actualización automática");
    filaNota(tabla, "El fondo cambia cuando corre el atajo. Crea en Atajos una automatización para cada una:", 52);
    for (const a of automatizaciones(aj)) fila(a.titulo, a.detalle, () => avisar(a.titulo, pasosAutomatizacion(a)));

    filaEncabezado(tabla, "Pruebas");
    fila("Eventos de ejemplo", aj.ejemplo ? "Activados: el fondo no usa tu calendario" : "Desactivados", () => {
      aj.ejemplo = !aj.ejemplo;
    }, { marca: aj.ejemplo ? "Sí" : "No" });
  };

  pintar();
  await tabla.present(false);
}

async function main() {
  const enApp = config.runsInApp && !config.runsWithSiri;
  if (enApp) await menu();
  else entregar(await generar(cargarAjustes())); // un error aquí detiene el atajo y no cambia el fondo
  Script.complete();
}

await main();
