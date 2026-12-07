// Convierte un mueble (volumen exterior + árbol de espacios) en piezas rectangulares.
// Ejes: x = ancho (izq→der), y = profundidad (0 = frente), z = alto (0 = piso). Todo en mm.
// Todas las piezas quedan dentro de [0,W]×[0,D]×[0,H]: lo que se agrega reduce el interior.

import { matById, anyFront, walk } from './model.js';

const SLIDES = [250, 300, 350, 400, 450, 500, 550, 600, 650];

export function hingesFor(h) { return h <= 900 ? 2 : h <= 1500 ? 3 : h <= 2000 ? 4 : 5; }

export function buildMueble(m, P) {
  const S = P.settings, c = m.carcass;
  const mat = id => matById(P, id);
  const cm = mat(c.mat), t = cm.t;
  const W = m.W, H = m.H, D = m.D;
  const overlay = c.fronts === 'overlay';
  const pieces = [], spaces = [], layout = new Map(), hw = [], warnings = [];

  // espesor máximo de frentes: con frentes sobrepuestos la caja retrocede ese espesor
  let tfMax = 0;
  walk(m.root, n => { if (n.front) tfMax = Math.max(tfMax, mat(n.front.mat || c.frontMat).t); });
  const hasFronts = anyFront(m.root);
  const back = c.back !== 'none' ? mat(c.backMat) : null;
  const tb = back ? back.t : 0;
  const cy0 = overlay && hasFronts ? tfMax : 0;
  const cy1 = c.back === 'overlay' ? D - tb : D;
  const zp = Math.max(0, +c.plinth || 0);
  const ps = Math.max(0, +c.plinthSetback || 0);

  const add = (o) => {
    const b = o.box;
    if (b[3] - b[0] <= 0.05 || b[4] - b[1] <= 0.05 || b[5] - b[2] <= 0.05) {
      warnings.push(`${o.name}: no cabe (medida ≤ 0)`);
      return null;
    }
    const p = { kind: 'panel', bands: [], mid: m.id, ...o };
    p.id = m.id + ':' + o.key;
    pieces.push(p);
    return p;
  };

  // ---------- estructura ----------
  const zb = zp + (c.bottom ? t : 0);           // cara superior del piso
  const zt = H - (c.top ? t : 0);               // cara inferior del techo
  if (c.build === 'top') {
    if (c.top) add({ key: 'top', role: 'top', name: 'Techo', mat: c.mat, box: [0, cy0, H - t, W, cy1, H], thin: 'z', grain: 'x', bands: ['y0', 'x0', 'x1'] });
    if (c.bottom) add({ key: 'bottom', role: 'bottom', name: 'Piso', mat: c.mat, box: [0, cy0, zp, W, cy1, zp + t], thin: 'z', grain: 'x', bands: ['y0', 'x0', 'x1'] });
    add({ key: 'sideL', role: 'side', name: 'Lateral izquierdo', mat: c.mat, box: [0, cy0, zb, t, cy1, zt], thin: 'x', grain: 'z', bands: ['y0'] });
    add({ key: 'sideR', role: 'side', name: 'Lateral derecho', mat: c.mat, box: [W - t, cy0, zb, W, cy1, zt], thin: 'x', grain: 'z', bands: ['y0'] });
    if (zp > 0) add({ key: 'plinth', role: 'plinth', name: 'Zócalo', mat: c.mat, box: [0, cy0 + ps, 0, W, cy0 + ps + t, zp], thin: 'y', grain: 'x', bands: [] });
  } else {
    add({ key: 'sideL', role: 'side', name: 'Lateral izquierdo', mat: c.mat, box: [0, cy0, 0, t, cy1, H], thin: 'x', grain: 'z', bands: c.top ? ['y0', 'z1'] : ['y0'] });
    add({ key: 'sideR', role: 'side', name: 'Lateral derecho', mat: c.mat, box: [W - t, cy0, 0, W, cy1, H], thin: 'x', grain: 'z', bands: c.top ? ['y0', 'z1'] : ['y0'] });
    if (c.top) add({ key: 'top', role: 'top', name: 'Techo', mat: c.mat, box: [t, cy0, H - t, W - t, cy1, H], thin: 'z', grain: 'x', bands: ['y0'] });
    if (c.bottom) add({ key: 'bottom', role: 'bottom', name: 'Piso', mat: c.mat, box: [t, cy0, zp, W - t, cy1, zp + t], thin: 'z', grain: 'x', bands: ['y0'] });
    if (zp > 0) add({ key: 'plinth', role: 'plinth', name: 'Zócalo', mat: c.mat, box: [t, cy0 + ps, 0, W - t, cy0 + ps + t, zp], thin: 'y', grain: 'x', bands: [] });
  }

  let yIn = cy1; // cara trasera del interior
  if (c.back === 'overlay') {
    add({ key: 'back', role: 'back', name: 'Fondo', mat: c.backMat, box: [0, D - tb, zp, W, D, H], thin: 'y', grain: 'z' });
  } else if (c.back === 'inset') {
    const g = Math.max(0, +c.groove || 0), bi = Math.max(0, +c.backInset || 0);
    yIn = D - bi - tb;
    add({ key: 'back', role: 'back', name: 'Fondo', mat: c.backMat, box: [t - g, yIn, zb - (c.bottom ? g : 0), W - t + g, D - bi, zt + (c.top ? g : 0)], thin: 'y', grain: 'z' });
  }

  // ---------- interior ----------
  const ext = th => ({ t: th, ext: true });
  const rootBox = { x0: t, x1: W - t, y0: cy0, y1: yIn, z0: zb, z1: zt };
  const rootBounds = { l: ext(t), r: ext(t), b: ext(c.bottom ? t : 0), t: ext(c.top ? t : 0) };
  layoutNode(m.root, rootBox, rootBounds);

  function layoutNode(n, box, bounds) {
    const fm = n.front ? mat(n.front.mat || c.frontMat) : null;
    // con frente embutido el interior empieza detrás del frente
    const iy0 = box.y0 + (fm && !overlay ? fm.t : 0);
    const inner = { ...box, y0: iy0 };
    const L = { box, inner, bounds, sizes: null, axis: null, sep: 0 };
    layout.set(n.id, L);
    if (n.front) makeFront(n, box, bounds, fm);

    if (n.split && n.children.length) {
      const axis = n.split === 'h' ? 'z' : 'x';
      const sm = n.sepVirtual ? null : mat(n.sepMat || c.mat);
      const s = sm ? sm.t : 0;
      const k = n.children.length;
      const extent = axis === 'z' ? box.z1 - box.z0 : box.x1 - box.x0;
      const avail = extent - s * (k - 1);
      let fixed = 0, autos = 0;
      n.children.forEach(ch => { if (ch.size != null) fixed += +ch.size; else autos++; });
      let sizes;
      if (autos) {
        const a = (avail - fixed) / autos;
        if (a < 0) warnings.push('Las medidas fijas superan el espacio disponible');
        sizes = n.children.map(ch => ch.size != null ? +ch.size : Math.max(0, a));
      } else {
        // todas fijas: el último absorbe la diferencia
        sizes = n.children.map(ch => +ch.size);
        sizes[k - 1] = avail - (fixed - sizes[k - 1]);
        if (sizes[k - 1] < 0) { warnings.push('Las medidas fijas superan el espacio disponible'); sizes[k - 1] = 0; }
      }
      L.sizes = sizes; L.axis = axis; L.sep = s;
      const between = { t: s, ext: false };
      if (axis === 'z') {
        let cur = box.z1;
        n.children.forEach((ch, i) => {
          const z1 = cur, z0 = cur - sizes[i];
          layoutNode(ch, { ...inner, z0, z1 }, { ...bounds, t: i === 0 ? bounds.t : between, b: i === k - 1 ? bounds.b : between });
          if (i < k - 1 && s > 0) {
            add({ key: 'sep-' + n.id + '-' + i, role: 'shelf', name: 'Repisa', mat: n.sepMat || c.mat, nid: n.id, sepIndex: i,
              box: [box.x0, iy0 + (+n.sepSetback || 0), z0 - s, box.x1, box.y1, z0], thin: 'z', grain: 'x', bands: ['y0'] });
          }
          cur = z0 - s;
        });
      } else {
        let cur = box.x0;
        n.children.forEach((ch, i) => {
          const x0 = cur, x1 = cur + sizes[i];
          layoutNode(ch, { ...inner, x0, x1 }, { ...bounds, l: i === 0 ? bounds.l : between, r: i === k - 1 ? bounds.r : between });
          if (i < k - 1 && s > 0) {
            add({ key: 'sep-' + n.id + '-' + i, role: 'divider', name: 'División', mat: n.sepMat || c.mat, nid: n.id, sepIndex: i,
              box: [x1, iy0 + (+n.sepSetback || 0), box.z0, x1 + s, box.y1, box.z1], thin: 'x', grain: 'z', bands: ['y0'] });
          }
          cur = x1 + s;
        });
      }
    } else {
      spaces.push({ nid: n.id, mid: m.id, box: inner });
      if (n.rod) {
        const len = inner.x1 - inner.x0;
        const zc = inner.z1 - 60, yc = (inner.y0 + inner.y1) / 2;
        pieces.push({ id: m.id + ':rod-' + n.id, key: 'rod-' + n.id, kind: 'hw', role: 'rod', name: 'Barra de colgar', mid: m.id, nid: n.id, color: '#a9adb3',
          box: [inner.x0, yc - 12, zc - 12, inner.x1, yc + 12, zc + 12] });
        hw.push({ key: 'rod', name: 'Barra de colgar (tubo)', qty: 1, len: Math.round(len), unit: 'mm' });
        hw.push({ key: 'rodsup', name: 'Soporte de barra', qty: 2 });
      }
    }
  }

  function makeFront(n, box, bounds, fm) {
    const f = n.front, g = +S.gap || 0, tf = fm.t;
    let x0, x1, z0, z1, y0, y1;
    if (overlay) {
      // cubre el canto de la pieza vecina: entera si es exterior, la mitad si es interior
      const e = s => bounds[s].ext ? bounds[s].t : bounds[s].t / 2 - g / 2;
      x0 = box.x0 - e('l'); x1 = box.x1 + e('r'); z0 = box.z0 - e('b'); z1 = box.z1 + e('t');
      y0 = cy0 - tf; y1 = cy0;
    } else {
      const e = s => bounds[s].t > 0 ? g : g / 2;
      x0 = box.x0 + e('l'); x1 = box.x1 - e('r'); z0 = box.z0 + e('b'); z1 = box.z1 - e('t');
      y0 = box.y0; y1 = box.y0 + tf;
    }
    const fmat = f.mat || c.frontMat;
    const bands = ['x0', 'x1', 'z0', 'z1'];
    if (f.type === 'door') {
      const leaves = f.leaves === 2 ? 2 : 1;
      const rects = leaves === 2
        ? [[x0, (x0 + x1) / 2 - g / 2, 'left'], [(x0 + x1) / 2 + g / 2, x1, 'right']]
        : [[x0, x1, f.hinge === 'right' ? 'right' : 'left']];
      rects.forEach(([a, b, hinge], i) => {
        const p = add({ key: 'door-' + n.id + '-' + i, role: 'door', name: leaves === 2 ? (i ? 'Puerta derecha' : 'Puerta izquierda') : 'Puerta',
          mat: fmat, nid: n.id, box: [a, y0, z0, b, y1, z1], thin: 'y', grain: 'z', bands, front: true, hinge, handle: f.handle !== false ? 'door' : null });
        if (p) {
          hw.push({ key: 'hinge', name: 'Bisagra cazoleta 35 mm', qty: hingesFor(z1 - z0) });
          if (f.handle !== false) hw.push({ key: 'handle', name: 'Tirador', qty: 1 });
        }
      });
    } else if (f.type === 'drawer') {
      const p = add({ key: 'dfront-' + n.id, role: 'drawerFront', name: 'Frente de cajón', mat: fmat, nid: n.id,
        box: [x0, y0, z0, x1, y1, z1], thin: 'y', grain: 'x', bands, front: true, handle: f.handle !== false ? 'drawer' : null });
      if (p && f.handle !== false) hw.push({ key: 'handle', name: 'Tirador', qty: 1 });
      // caja del cajón
      const bm = mat(c.drawerMat), bt = bm.t, bot = mat(c.drawerBottomMat), bbt = bot.t;
      const by0 = overlay ? box.y0 : box.y0 + tf;
      const depth = box.y1 - by0 - 10;
      let len = SLIDES.filter(v => v <= depth).pop();
      if (!len) { len = Math.floor(depth / 10) * 10; warnings.push(`Cajón con poca profundidad (${Math.round(depth)} mm): no hay corredera estándar`); }
      const bw = box.x1 - box.x0 - 2 * (+S.slideGap || 0);
      const bh = Math.min(box.z1 - box.z0 - 40, 250);
      if (len < 100 || bw < 60 || bh < 50) { warnings.push('Un cajón es demasiado pequeño para su caja'); return; }
      const bx0 = (box.x0 + box.x1) / 2 - bw / 2, bx1 = bx0 + bw, bz0 = box.z0 + 12, bz1 = bz0 + bh;
      const k = n.id;
      add({ key: 'dside-' + k + '-0', role: 'drawerSide', name: 'Lateral de cajón', mat: c.drawerMat, nid: n.id, box: [bx0, by0, bz0 + bbt, bx0 + bt, by0 + len, bz1], thin: 'x', grain: 'y', bands: ['z1'] });
      add({ key: 'dside-' + k + '-1', role: 'drawerSide', name: 'Lateral de cajón', mat: c.drawerMat, nid: n.id, box: [bx1 - bt, by0, bz0 + bbt, bx1, by0 + len, bz1], thin: 'x', grain: 'y', bands: ['z1'] });
      add({ key: 'dfi-' + k, role: 'drawerBox', name: 'Contrafrente de cajón', mat: c.drawerMat, nid: n.id, box: [bx0 + bt, by0, bz0 + bbt, bx1 - bt, by0 + bt, bz1], thin: 'y', grain: 'x', bands: ['z1'] });
      add({ key: 'dback-' + k, role: 'drawerBox', name: 'Trasera de cajón', mat: c.drawerMat, nid: n.id, box: [bx0 + bt, by0 + len - bt, bz0 + bbt, bx1 - bt, by0 + len, bz1], thin: 'y', grain: 'x', bands: ['z1'] });
      add({ key: 'dbot-' + k, role: 'drawerBottom', name: 'Fondo de cajón', mat: c.drawerBottomMat, nid: n.id, box: [bx0, by0, bz0, bx1, by0 + len, bz0 + bbt], thin: 'z', grain: 'x', bands: [] });
      hw.push({ key: 'slide-' + len, name: `Corredera telescópica ${len} mm (par)`, qty: 1 });
    }
  }

  // códigos de pieza: letra del mueble + número
  const letter = code(P.furniture.indexOf(m));
  let i = 0;
  for (const p of pieces) if (p.kind !== 'hw') p.code = letter + (++i);

  return { m, pieces, spaces, layout, hw, warnings, overlay, cy0 };
}

export function code(i) {
  let s = '';
  i = Math.max(0, i);
  do { s = String.fromCharCode(65 + (i % 26)) + s; i = Math.floor(i / 26) - 1; } while (i >= 0);
  return s;
}

// Medidas de corte de una pieza: L (largo, sigue la veta), A (ancho), E (espesor) y tapacantos.
export function cutDims(p, mat) {
  const b = p.box;
  const d = { x: b[3] - b[0], y: b[4] - b[1], z: b[5] - b[2] };
  const la = p.grain, wa = ['x', 'y', 'z'].find(a => a !== p.thin && a !== la);
  let L = d[la], A = d[wa], bL = 0, bA = 0;
  for (const f of p.bands || []) {
    const ax = f[0];
    const along = ['x', 'y', 'z'].find(a => a !== p.thin && a !== ax);
    if (along === la) bL++; else bA++;
  }
  if (!mat.band) { bL = 0; bA = 0; }
  if (!mat.grain && A > L) { [L, A] = [A, L]; [bL, bA] = [bA, bL]; }
  return { L: r1(L), A: r1(A), E: r1(d[p.thin]), bL, bA };
}

export const r1 = v => Math.round(v * 10) / 10;
export const fmt = v => {
  const r = r1(v);
  return Number.isInteger(r) ? String(r) : r.toFixed(1).replace('.', ',');
};

// Lista de corte de todo el proyecto (cada mueble multiplicado por su cantidad).
export function cutList(P, builds) {
  const rows = [];
  for (const m of P.furniture) {
    const b = builds.get(m.id);
    if (!b) continue;
    for (const p of b.pieces) {
      if (p.kind === 'hw') continue;
      const mat = matById(P, p.mat);
      rows.push({ ...cutDims(p, mat), mat: mat.id, code: p.code, name: p.name, mueble: m.name, mid: m.id, qty: m.qty, pid: p.id });
    }
  }
  return rows;
}

// Agrupa piezas iguales (material, medidas y tapacantos).
export function groupCuts(rows, matOrder = []) {
  const map = new Map();
  for (const r of rows) {
    const k = [r.mat, r.L, r.A, r.bL, r.bA].join('|');
    let g = map.get(k);
    if (!g) map.set(k, g = { ...r, qty: 0, codes: [], names: new Set(), muebles: new Set() });
    g.qty += r.qty;
    g.codes.push(r.qty > 1 ? `${r.code}×${r.qty}` : r.code);
    g.names.add(r.name); g.muebles.add(r.mueble);
  }
  const oi = id => { const i = matOrder.indexOf(id); return i < 0 ? 1e9 : i; };
  return [...map.values()].sort((a, b) => oi(a.mat) - oi(b.mat) || a.mat.localeCompare(b.mat) || b.L - a.L || b.A - a.A);
}

export function hardwareList(P, builds) {
  const map = new Map();
  for (const m of P.furniture) {
    const b = builds.get(m.id);
    if (!b) continue;
    for (const h of b.hw) {
      const k = h.key + (h.len ? '-' + h.len : '');
      let g = map.get(k);
      if (!g) map.set(k, g = { ...h, qty: 0 });
      g.qty += h.qty * m.qty;
    }
  }
  return [...map.values()];
}
