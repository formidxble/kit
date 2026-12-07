// Modelo de datos: proyecto → materiales + muebles. Cada mueble tiene un volumen
// exterior fijo (W×H×D) y un árbol de espacios interiores que se subdivide hacia dentro.

export const uid = () => Math.random().toString(36).slice(2, 10);

export const SETTINGS = {
  kerf: 4,        // espesor de la sierra (mm)
  trim: 10,       // refilado de cada borde de la plancha (mm)
  gap: 3,         // holgura entre frentes (mm)
  slideGap: 13,   // holgura lateral por corredera (mm)
  snap: 1,        // paso al arrastrar repisas (mm)
  bandPrice: 0,   // precio del tapacanto por metro
  hingePrice: 0, slidePrice: 0, handlePrice: 0,
};

export function defaultMaterials() {
  return [
    { id: 'mel-bl-18', name: 'Melamina blanca 18', color: '#ecebe6', t: 18, L: 2440, W: 1830, grain: false, band: true, price: 0 },
    { id: 'mel-ro-18', name: 'Melamina roble 18', color: '#c49a6c', t: 18, L: 2440, W: 1830, grain: true, band: true, price: 0 },
    { id: 'mel-gr-18', name: 'Melamina grafito 18', color: '#55585e', t: 18, L: 2440, W: 1830, grain: false, band: true, price: 0 },
    { id: 'mel-bl-15', name: 'Melamina blanca 15', color: '#e6e4de', t: 15, L: 2440, W: 1830, grain: false, band: true, price: 0 },
    { id: 'hdf-3', name: 'HDF blanco 3', color: '#f6f4ef', t: 3, L: 2440, W: 1830, grain: false, band: false, price: 0 },
  ];
}

export function newProject(name = 'Proyecto nuevo') {
  const now = Date.now();
  return {
    format: 'kit-muebles', version: 1, id: uid(), name, created: now, updated: now,
    settings: { ...SETTINGS }, materials: defaultMaterials(), furniture: [], active: null,
  };
}

// Completa campos que falten (archivos viejos o editados a mano).
export function normalize(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.furniture)) throw new Error('El archivo no es un proyecto de muebles');
  p.format = 'kit-muebles';
  p.id ||= uid();
  p.name ||= 'Proyecto';
  p.settings = { ...SETTINGS, ...(p.settings || {}) };
  if (!Array.isArray(p.materials) || !p.materials.length) p.materials = defaultMaterials();
  for (const m of p.materials) {
    m.id ||= uid(); m.t = +m.t || 18; m.L = +m.L || 2440; m.W = +m.W || 1830;
    m.color ||= '#cccccc'; m.name ||= 'Material'; m.band ??= m.t > 6; m.grain ??= false; m.price = +m.price || 0;
  }
  const ids = new Set(p.materials.map(m => m.id));
  for (const f of p.furniture) {
    const c = f.carcass ||= {};
    const def = carcassDefaults(p);
    for (const k in def) if (c[k] === undefined) c[k] = def[k];
    for (const k of ['mat', 'backMat', 'frontMat', 'drawerMat', 'drawerBottomMat']) if (!ids.has(c[k])) c[k] = def[k];
    f.id ||= uid(); f.qty = Math.max(1, +f.qty || 1);
    f.root = fixNode(f.root || node());
  }
  if (!p.furniture.some(f => f.id === p.active)) p.active = p.furniture[0]?.id || null;
  return p;
}

function fixNode(n) {
  n.id ||= uid(); n.children ||= []; n.size ??= null; n.split ??= null;
  n.sepMat ??= null; n.sepVirtual ??= false; n.sepSetback ??= 0; n.front ??= null; n.rod ??= false;
  if (!n.split) n.children = [];
  n.children.forEach(fixNode);
  return n;
}

export const node = (o = {}) => ({
  id: uid(), size: null, split: null, children: [], sepMat: null, sepVirtual: false,
  sepSetback: 0, front: null, rod: false, ...o,
});

export const matById = (p, id) => p.materials.find(m => m.id === id) || p.materials[0];

function pickMat(p, test, fallback) {
  return (p.materials.find(test) || fallback || p.materials[0]).id;
}

export function carcassDefaults(p) {
  const thick = p.materials.find(m => m.t >= 15) || p.materials[0];
  return {
    mat: thick.id,
    build: 'sides',          // 'sides' laterales enteros · 'top' techo y piso enteros
    top: true, bottom: true,
    plinth: 0,               // altura del zócalo (0 = sin zócalo)
    plinthSetback: 50,       // retranqueo del zócalo
    back: 'overlay',         // 'overlay' clavado atrás · 'inset' embutido · 'none'
    backMat: pickMat(p, m => m.t <= 6, thick),
    backInset: 10,           // distancia del fondo embutido al borde trasero
    groove: 0,               // profundidad de la ranura del fondo embutido
    fronts: 'overlay',       // 'overlay' sobrepuestos · 'inset' embutidos
    frontMat: thick.id,
    drawerMat: pickMat(p, m => m.t >= 12 && m.t <= 16, thick),
    drawerBottomMat: pickMat(p, m => m.t <= 6, thick),
  };
}

export const door = (leaves = 1, hinge = 'left') => ({ type: 'door', leaves, hinge, handle: true, mat: null });
export const drawerFront = () => ({ type: 'drawer', handle: true, mat: null });

// ---------- árbol ----------

export function walk(n, fn, parent = null, index = 0, depth = 0) {
  fn(n, parent, index, depth);
  n.children.forEach((c, i) => walk(c, fn, n, i, depth + 1));
}

export function find(root, id) {
  let res = null;
  const path = [];
  (function rec(n, parent, index) {
    if (res) return;
    path.push(n);
    if (n.id === id) res = { node: n, parent, index, path: path.slice() };
    else n.children.forEach((c, i) => rec(c, n, i));
    path.pop();
  })(root, null, 0);
  return res;
}

export function anyFront(n) {
  let has = false;
  walk(n, x => { if (x.front) has = true; });
  return has;
}

// Divide un espacio vacío en count+1 partes con count repisas ('h') o divisiones ('v').
export function splitNode(n, dir, count) {
  count = Math.max(1, Math.min(30, count | 0));
  if (n.front?.type === 'drawer') n.front = null;
  n.split = dir; n.sepVirtual = false;
  n.children = Array.from({ length: count + 1 }, () => node());
  if (n.rod) { n.children[dir === 'h' ? n.children.length - 1 : 0].rod = true; n.rod = false; }
}

// Llena el espacio con una cajonera de n cajones (sin piezas entre cajones).
export function makeDrawers(n, count) {
  count = Math.max(1, Math.min(12, count | 0));
  n.rod = false;
  if (n.front) n.front = null;
  if (count === 1) { n.split = null; n.children = []; n.front = drawerFront(); return; }
  n.split = 'h'; n.sepVirtual = true;
  n.children = Array.from({ length: count }, () => node({ front: drawerFront() }));
}

export function setChildCount(n, count) {
  count = Math.max(1, Math.min(30, count | 0));
  const tmpl = n.children[n.children.length - 1];
  while (n.children.length < count) {
    n.children.push(node(tmpl?.front?.type === 'drawer' ? { front: drawerFront() } : {}));
  }
  while (n.children.length > count) n.children.pop();
  if (n.children.length === 1) collapse(n);
}

// Quita la repisa/división i (entre los hijos i e i+1): el hijo i se queda con el espacio de ambos.
export function removeSeparator(n, i, sepThickness = 0) {
  const a = n.children[i], b = n.children[i + 1];
  if (!a || !b) return;
  const keep = (!a.split && !a.front && !a.rod) ? b : a;
  keep.size = a.size != null && b.size != null ? a.size + b.size + sepThickness : null;
  n.children.splice(i, 2, keep);
  if (n.children.length === 1) collapse(n);
}

export function removeChild(n, i) {
  n.children.splice(i, 1);
  if (n.children.length === 1) collapse(n);
}

// Un nodo dividido con un solo hijo se vuelve ese hijo (conserva el frente del padre si lo tiene).
export function collapse(n) {
  const c = n.children[0];
  n.split = c ? c.split : null;
  n.children = c ? c.children : [];
  n.sepVirtual = c ? c.sepVirtual : false;
  n.sepMat = c ? c.sepMat : n.sepMat;
  n.sepSetback = c ? c.sepSetback : 0;
  if (c) { n.rod = n.rod || c.rod; if (!n.front) n.front = c.front; }
}

export function clearNode(n) {
  n.split = null; n.children = []; n.rod = false;
  if (n.front?.type === 'drawer') n.front = null;
}

export function cloneTree(n) {
  const c = JSON.parse(JSON.stringify(n));
  walk(c, x => { x.id = uid(); });
  return c;
}

// ---------- plantillas ----------

const L = (o) => node(o);
const H = (children, o) => node({ split: 'h', children, ...o });
const V = (children, o) => node({ split: 'v', children, ...o });
const DR = (n, o) => node({ split: 'h', sepVirtual: true, children: Array.from({ length: n }, () => node({ front: drawerFront() })), ...o });

export const TEMPLATES = [
  { id: 'vacio', name: 'Caja vacía', W: 800, H: 900, D: 400, desc: 'Solo estructura', make: () => ({ root: L() }) },
  { id: 'librero', name: 'Librero', W: 800, H: 1800, D: 300, desc: '4 repisas, sin puertas',
    make: () => ({ root: H([L(), L(), L(), L(), L()]) }) },
  { id: 'bajo', name: 'Mueble bajo', W: 600, H: 870, D: 560, desc: 'Cajón arriba, puerta y repisa',
    make: (w) => ({ carcass: { plinth: 100 }, root: H([L({ size: 140, front: drawerFront() }), H([L(), L()], { front: door(w > 600 ? 2 : 1) })]) }) },
  { id: 'alacena', name: 'Alacena', W: 800, H: 700, D: 330, desc: '2 puertas y 1 repisa',
    make: (w) => ({ root: H([L(), L()], { front: door(w > 500 ? 2 : 1) }) }) },
  { id: 'cajonera', name: 'Cajonera', W: 500, H: 800, D: 450, desc: '4 cajones', make: () => ({ carcass: { plinth: 60 }, root: DR(4) }) },
  { id: 'velador', name: 'Velador', W: 450, H: 550, D: 400, desc: '2 cajones y nicho', make: () => ({ root: H([DR(2, { size: 300 }), L()]) }) },
  { id: 'closet', name: 'Clóset', W: 1200, H: 2000, D: 580, desc: 'Barra, repisas y cajones',
    make: () => ({ carcass: { plinth: 80 }, root: V([
      H([L({ size: 330 }), L({ rod: true })], { front: door(1, 'left') }),
      H([H([L(), L(), L()], { front: door(1, 'right') }), DR(3, { size: 540 })]),
    ]) }) },
  { id: 'rack', name: 'Rack TV', W: 1600, H: 500, D: 400, desc: 'Puertas a los lados, nicho al centro',
    make: () => ({ root: V([L({ front: door(1, 'left') }), H([L(), L()]), L({ front: door(1, 'right') })]) }) },
];

export function newMueble(p, { name, W, H: h, D, template = 'vacio' } = {}) {
  const t = TEMPLATES.find(x => x.id === template) || TEMPLATES[0];
  W = +W || t.W; h = +h || t.H; D = +D || t.D;
  const made = t.make(W, h, D);
  return {
    id: uid(), name: name || t.name, qty: 1, W, H: h, D,
    carcass: { ...carcassDefaults(p), ...(made.carcass || {}) },
    root: made.root,
  };
}
