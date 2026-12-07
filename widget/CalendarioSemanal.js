// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: calendar-alt;

/*
 * CalendarioSemanal — widget de calendario semanal para Scriptable (iOS)
 *
 * Muestra tus eventos en columnas, una por cada día de la semana que elijas.
 *
 * Parámetro del widget (mantén presionado el widget → Editar widget → Parameter),
 * todo opcional, separado por ";":
 *   dias=1,3,5            días a mostrar: 1 = lun … 7 = dom (también "1-5" o "lun,mie,vie")
 *   max=5                 máximo de eventos por día
 *   cals=Trabajo,Personal calendarios a incluir (por nombre); vacío = todos
 *   debug=1               usa eventos de ejemplo en vez del calendario real
 *
 * Ejemplo: dias=1,3,5;max=5;cals=Trabajo,Personal
 */

// ============================ CONFIG ============================
// Valores por defecto. El parámetro del widget los reemplaza.
const CONFIG = {
  dias: [1, 2, 3, 4, 5], // 1 = lun, 2 = mar, 3 = mié, 4 = jue, 5 = vie, 6 = sáb, 7 = dom
  max: 6,                // máximo de eventos por día
  cals: [],              // nombres de calendarios, ej. ["Trabajo", "Personal"]; [] = todos
  vistaPrevia: "large",  // tamaño al ejecutarlo en la app: "small", "medium", "large" o "accessoryRectangular"
  refrescoMin: 30,       // minutos entre actualizaciones del widget
};

// Pon true para ver eventos de ejemplo sin acceso al calendario real.
const DEBUG = false;
// ================================================================

const DIAS_ABR = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const NOMBRES_DIA = { lun: 1, mar: 2, mie: 3, jue: 4, vie: 5, sab: 6, dom: 7 };

// Cuántos eventos caben como máximo en cada tamaño, aunque max sea mayor.
const CAPACIDAD = { small: 3, medium: 3, large: 7, extraLarge: 7 };

const COLORES = {
  fondo: Color.dynamic(new Color("#FFFFFF"), new Color("#1C1C1E")),
  texto: Color.dynamic(new Color("#1C1C1E"), new Color("#FFFFFF")),
  secundario: Color.dynamic(new Color("#6E6E73"), new Color("#98989F")),
  gris: new Color("#8E8E93"),
  hoy: Color.dynamic(new Color("#000000", 0.07), new Color("#FFFFFF", 0.16)),
};

// ---------------------------------------------------------------
// Parámetros
// ---------------------------------------------------------------

function normalizar(s) {
  return String(s).trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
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

function leerParametros(texto) {
  const op = {
    dias: CONFIG.dias.slice(),
    max: CONFIG.max,
    cals: CONFIG.cals.slice(),
    debug: DEBUG,
  };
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
  if (op.debug) {
    const eventos = eventosDeEjemplo(desde, hasta);
    return filtrarEjemplo(eventos, op.cals);
  }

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

// Eventos que tocan un día, ya listos para dibujar y en orden cronológico.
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
      color: e.calendar && e.calendar.color ? e.calendar.color : COLORES.gris,
    });
  }

  return lista.sort((a, b) => {
    if (a.todoElDia !== b.todoElDia) return a.todoElDia ? -1 : 1;
    return a.inicio - b.inicio || a.fin - b.fin || a.titulo.localeCompare(b.titulo, "es-CL");
  });
}

function limpiarTitulo(titulo) {
  const t = String(titulo || "").replace(/\s+/g, " ").trim() || "(Sin título)";
  return t.length > 80 ? t.slice(0, 79) + "…" : t;
}

// Deja espacio para "+N más" cuando no caben todos.
function recortar(lista, limite) {
  if (lista.length <= limite) return { visibles: lista, extra: 0 };
  const visibles = lista.slice(0, Math.max(limite - 1, 1));
  return { visibles, extra: lista.length - visibles.length };
}

// ---------------------------------------------------------------
// Tamaños
// ---------------------------------------------------------------

// Ancho aproximado del widget en puntos según la pantalla del iPhone.
function anchoWidget(familia) {
  const pantalla = Device.screenSize();
  const w = Math.round(Math.min(pantalla.width, pantalla.height));
  const alto = Math.round(Math.max(pantalla.width, pantalla.height));
  // [ancho de pantalla, pequeño, mediano/grande]
  const tabla = [
    [440, 170, 364], [430, 170, 364], [428, 170, 364], [414, alto > 800 ? 169 : 159, alto > 800 ? 360 : 348],
    [402, 162, 346], [393, 158, 338], [390, 158, 338], [375, alto > 700 ? 155 : 148, alto > 700 ? 329 : 321],
    [360, 155, 329], [320, 141, 292],
  ];
  const fila = tabla.find((f) => f[0] === w);
  const pequeno = fila ? fila[1] : Math.round(w * 0.4);
  const mediano = fila ? fila[2] : Math.round(w * 0.865);
  if (familia === "small") return pequeno;
  if (familia === "extraLarge") return mediano * 2 + 16;
  return mediano;
}

// ---------------------------------------------------------------
// Dibujo
// ---------------------------------------------------------------

function textoAlineado(stack, texto, centrado) {
  const fila = stack.addStack();
  fila.layoutHorizontally();
  if (centrado) fila.addSpacer();
  const t = fila.addText(texto);
  fila.addSpacer();
  return t;
}

function urlDelDia(dia) {
  // calshow: usa segundos desde el 1 de enero de 2001
  return "calshow:" + Math.round(dia.getTime() / 1000 - 978307200);
}

function dibujarEncabezado(col, dia, esHoy, ancho, f) {
  const h = col.addStack();
  h.layoutVertically();
  h.size = new Size(ancho, 0);
  h.setPadding(f.margen, 0, f.margen, 0);
  h.cornerRadius = 8;
  if (esHoy) h.backgroundColor = COLORES.hoy;

  const nombre = textoAlineado(h, DIAS_ABR[dia.getDay()], true);
  nombre.font = f.nombre;
  nombre.textColor = esHoy ? COLORES.texto : COLORES.secundario;
  nombre.lineLimit = 1;

  const num = textoAlineado(h, String(dia.getDate()), true);
  num.font = f.numero;
  num.textColor = COLORES.texto;
  num.lineLimit = 1;
}

function dibujarEvento(col, ev, ancho, f, lineasTitulo, compacto) {
  const b = col.addStack();
  b.layoutVertically();
  b.size = new Size(ancho, 0);
  b.setPadding(f.margen, 4, f.margen, 4);
  b.cornerRadius = 6;
  b.backgroundColor = new Color(ev.color.hex, 0.3);

  const hora = textoAlineado(b, compacto ? ev.horaInicio : ev.hora, false);
  hora.font = f.hora;
  hora.textColor = ev.todoElDia ? COLORES.gris : COLORES.texto;
  hora.lineLimit = 1;
  hora.minimumScaleFactor = 0.6;

  const titulo = textoAlineado(b, ev.titulo, false);
  titulo.font = f.titulo;
  titulo.textColor = COLORES.texto;
  titulo.lineLimit = lineasTitulo;
}

function dibujarMas(col, extra, f) {
  const t = textoAlineado(col, "+" + extra + " más", false);
  t.font = f.hora;
  t.textColor = COLORES.secundario;
  t.lineLimit = 1;
}

function dibujarColumna(fila, dia, eventos, hoy, ancho, familia, op, f, compacto) {
  const col = fila.addStack();
  col.layoutVertically();
  col.size = new Size(ancho, 0);
  col.spacing = 3;
  col.url = urlDelDia(dia);

  dibujarEncabezado(col, dia, mismoDia(dia, hoy), ancho, f);
  col.addSpacer(2);

  const limite = Math.min(op.max, CAPACIDAD[familia] || CAPACIDAD.large);
  const { visibles, extra } = recortar(eventos, limite);
  const grande = familia === "large" || familia === "extraLarge";
  const lineas = grande && visibles.length <= 4 ? 2 : 1;

  for (const ev of visibles) dibujarEvento(col, ev, ancho, f, lineas, compacto);
  if (extra > 0) dibujarMas(col, extra, f);

  col.addSpacer(); // empuja todo hacia arriba; un día sin eventos queda como columna vacía
}

// El mediano tiene poca altura: letras y márgenes más chicos para que quepan 3 eventos.
function fuentes(columnas, familia) {
  const denso = columnas >= 5;
  if (familia === "medium") {
    return {
      nombre: Font.mediumSystemFont(10),
      numero: Font.boldSystemFont(15),
      hora: Font.semiboldSystemFont(denso ? 8 : 9),
      titulo: Font.systemFont(denso ? 10 : 11),
      margen: 2,
    };
  }
  return {
    nombre: Font.mediumSystemFont(denso ? 11 : 12),
    numero: Font.boldSystemFont(denso ? 16 : 18),
    hora: Font.semiboldSystemFont(denso ? 8 : 9.5),
    titulo: Font.systemFont(denso ? 10 : 11.5),
    margen: 3,
  };
}

function nota(w, texto) {
  const t = w.addText(texto);
  t.font = Font.systemFont(9);
  t.textColor = COLORES.secundario;
  t.lineLimit = 1;
}

function widgetSemana(familia, dias, eventos, faltantes, hoy, op) {
  const w = new ListWidget();
  w.backgroundColor = COLORES.fondo;
  const pad = 10;
  w.setPadding(pad, pad, pad, pad);
  w.url = "calshow://";

  const sep = dias.length >= 6 ? 3 : 4;
  const ancho = Math.floor((anchoWidget(familia) - pad * 2 - sep * (dias.length - 1)) / dias.length);
  const compacto = ancho < 50; // columnas muy angostas: solo la hora de inicio
  const f = fuentes(dias.length, familia);

  const fila = w.addStack();
  fila.layoutHorizontally();
  fila.topAlignContent();
  fila.spacing = sep;
  for (const dia of dias) {
    dibujarColumna(fila, dia, eventosDelDia(eventos, dia), hoy, ancho, familia, op, f, compacto);
  }

  if (faltantes.length) nota(w, "No encontrado: " + faltantes.join(", "));
  return w;
}

function widgetHoy(eventos, faltantes, hoy, op) {
  const w = new ListWidget();
  w.backgroundColor = COLORES.fondo;
  const pad = 10;
  w.setPadding(pad, pad, pad, pad);
  w.url = urlDelDia(hoy);

  const ancho = anchoWidget("small") - pad * 2;
  const f = {
    nombre: Font.mediumSystemFont(12),
    numero: Font.boldSystemFont(18),
    hora: Font.semiboldSystemFont(10),
    titulo: Font.systemFont(12),
    margen: 3,
  };

  const col = w.addStack();
  col.layoutVertically();
  col.size = new Size(ancho, 0);
  col.spacing = 3;

  // Encabezado en una línea: "lun 7"
  const h = col.addStack();
  h.layoutHorizontally();
  h.size = new Size(ancho, 0);
  h.setPadding(3, 6, 3, 6);
  h.cornerRadius = 8;
  h.backgroundColor = COLORES.hoy;
  h.centerAlignContent();
  const nom = h.addText(DIAS_ABR[hoy.getDay()]);
  nom.font = f.nombre;
  nom.textColor = COLORES.texto;
  h.addSpacer(4);
  const num = h.addText(String(hoy.getDate()));
  num.font = f.numero;
  num.textColor = COLORES.texto;
  h.addSpacer();

  col.addSpacer(2);
  const lista = eventosDelDia(eventos, hoy);
  const { visibles, extra } = recortar(lista, Math.min(op.max, CAPACIDAD.small));
  for (const ev of visibles) dibujarEvento(col, ev, ancho, f, 1, false);
  if (extra > 0) dibujarMas(col, extra, f);
  if (!lista.length) {
    const t = textoAlineado(col, "Sin eventos", false);
    t.font = f.titulo;
    t.textColor = COLORES.secundario;
  }

  if (faltantes.length) nota(col, "No encontrado: " + faltantes.join(", "));
  w.addSpacer();
  return w;
}

// Pantalla de bloqueo: eventos de hoy que aún no terminan.
function pendientesDeHoy(eventos, hoy, ahora) {
  return eventosDelDia(eventos, hoy).filter((ev) => ev.todoElDia || ev.fin > ahora);
}

function widgetBloqueo(familia, eventos, hoy, ahora) {
  const w = new ListWidget();
  w.url = urlDelDia(hoy);
  const lista = pendientesDeHoy(eventos, hoy, ahora);

  if (familia === "accessoryInline") {
    const ev = lista.find((e) => !e.todoElDia) || lista[0];
    w.addText(ev ? (ev.todoElDia ? "" : ev.horaInicio + " ") + ev.titulo : "Sin eventos hoy");
    return w;
  }

  if (familia === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const n = w.addText(String(lista.length));
    n.font = Font.boldSystemFont(22);
    n.centerAlignText();
    const t = w.addText(DIAS_ABR[hoy.getDay()]);
    t.font = Font.systemFont(10);
    t.centerAlignText();
    return w;
  }

  // accessoryRectangular: encabezado + hasta 2 eventos, primero los que tienen hora.
  // Los que no caben se cuentan en el encabezado ("· +3").
  const ordenados = lista.filter((e) => !e.todoElDia).concat(lista.filter((e) => e.todoElDia));
  const visibles = ordenados.slice(0, 2);
  const extra = ordenados.length - visibles.length;
  const enc = w.addText(DIAS_ABR[hoy.getDay()] + " " + hoy.getDate() + (extra > 0 ? "  · +" + extra : ""));
  enc.font = Font.boldSystemFont(13);
  enc.lineLimit = 1;

  if (!lista.length) {
    const t = w.addText("Sin más eventos hoy");
    t.font = Font.systemFont(12);
    t.textOpacity = 0.7;
  }
  for (const ev of visibles) {
    const t = w.addText((ev.todoElDia ? "Todo el día" : ev.horaInicio) + "  " + ev.titulo);
    t.font = Font.systemFont(12);
    t.lineLimit = 1;
  }
  w.addSpacer();
  return w;
}

function widgetError(mensaje) {
  const w = new ListWidget();
  w.backgroundColor = COLORES.fondo;
  const t = w.addText(mensaje);
  t.font = Font.systemFont(12);
  t.textColor = COLORES.texto;
  return w;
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

async function presentar(w, familia) {
  const metodos = {
    small: "presentSmall",
    medium: "presentMedium",
    large: "presentLarge",
    extraLarge: "presentExtraLarge",
    accessoryRectangular: "presentAccessoryRectangular",
    accessoryInline: "presentAccessoryInline",
    accessoryCircular: "presentAccessoryCircular",
  };
  const m = metodos[familia];
  if (m && typeof w[m] === "function") await w[m]();
  else await w.presentLarge();
}

async function main() {
  const op = leerParametros(args.widgetParameter);
  const familia = config.runsInWidget ? config.widgetFamily || "medium" : CONFIG.vistaPrevia;
  const ahora = new Date();
  const hoy = inicioDelDia(ahora);
  let w;

  try {
    if (familia === "small" || familia.indexOf("accessory") === 0) {
      const { eventos, faltantes } = await cargarEventos(hoy, sumarDias(hoy, 1), op);
      w = familia === "small" ? widgetHoy(eventos, faltantes, hoy, op) : widgetBloqueo(familia, eventos, hoy, ahora);
    } else {
      const dias = fechasAMostrar(op.dias, hoy);
      const desde = dias[0];
      const hasta = sumarDias(dias[dias.length - 1], 1);
      const { eventos, faltantes } = await cargarEventos(desde, hasta, op);
      w = widgetSemana(familia, dias, eventos, faltantes, hoy, op);
    }
  } catch (e) {
    console.error(e);
    const msg = String(e && e.message ? e.message : e);
    w = widgetError(
      /permiso|permission|access|denied|autoriz/i.test(msg)
        ? "Abre el script en Scriptable y permite el acceso al calendario."
        : "Error: " + msg
    );
  }

  w.refreshAfterDate = new Date(Date.now() + CONFIG.refrescoMin * 60 * 1000);

  if (config.runsInWidget) Script.setWidget(w);
  else await presentar(w, familia);
  Script.complete();
}

await main();
