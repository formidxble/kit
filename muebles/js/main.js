import {
  uid, newProject, normalize, newMueble, matById, find, walk, splitNode, makeDrawers, setChildCount,
  removeSeparator, removeChild, clearNode, cloneTree, door, drawerFront, TEMPLATES, carcassDefaults,
} from './model.js';
import { buildMueble, cutList, groupCuts, hardwareList, fmt, code } from './build.js';
import { nest } from './nest.js';
import { Iso, VIEW_NAMES, luminance } from './iso.js';
import { drive } from './drive.js';
import { $, h, icon, toast, modal, confirmBox, popMenu, num, text, seg, select, toggle, stepper, row, section, download } from './ui.js';

// ---------- estado ----------
const LS_INDEX = 'muebles.index', LS_LAST = 'muebles.last', LS_VIEW = 'muebles.view', LS_AUTO = 'muebles.drive.auto';
const LS_P = id => 'muebles.p.' + id;

let P = null;                  // proyecto abierto
let builds = new Map();        // mid → resultado de buildMueble
let sel = null;                // { mid, nid?, pid? }
let hover = null;
let tab = 'design';
let addCount = 1;
let drawerCount = 3;
const view = Object.assign({ vi: 0, fronts: 'closed', dims: true, all: false }, safeJSON(localStorage.getItem(LS_VIEW)) || {});
let hist = [], hi = -1;
let nestCache = null;

const iso = new Iso($('#cv'));

function safeJSON(s) { try { return JSON.parse(s); } catch { return null; } }
const curM = () => P.furniture.find(m => m.id === P.active) || null;
const mueble = id => P.furniture.find(m => m.id === id);
const mat = id => matById(P, id);

// ---------- guardar ----------
let saveTimer = null, driveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveLocal, 300);
  if (drive.connected && localStorage.getItem(LS_AUTO) === '1' && P.driveId) {
    clearTimeout(driveTimer);
    setSync('pending');
    driveTimer = setTimeout(() => saveDrive(true), 4000);
  }
}
function saveLocal() {
  try {
    localStorage.setItem(LS_P(P.id), JSON.stringify(P));
    const idx = (safeJSON(localStorage.getItem(LS_INDEX)) || []).filter(x => x.id !== P.id);
    idx.unshift({ id: P.id, name: P.name, updated: P.updated, n: P.furniture.length });
    localStorage.setItem(LS_INDEX, JSON.stringify(idx));
    localStorage.setItem(LS_LAST, P.id);
  } catch (e) { toast('No se pudo guardar en este dispositivo: ' + e.message); }
}
function saveView() { localStorage.setItem(LS_VIEW, JSON.stringify({ vi: view.vi, fronts: view.fronts, dims: view.dims, all: view.all })); }

function setSync(state) {
  const el = $('#sync');
  el.className = 'sync ' + (state || '');
  el.title = { ok: 'Guardado en Drive', pending: 'Cambios sin subir a Drive', err: 'Error al guardar en Drive', busy: 'Guardando en Drive…' }[state] || '';
  el.replaceChildren(state ? icon('cloud', 16) : '');
}

// ---------- historial ----------
function snapshot() {
  const s = JSON.stringify(P);
  if (hist[hi] === s) return;
  hist = hist.slice(0, hi + 1);
  hist.push(s);
  if (hist.length > 100) hist.shift();
  hi = hist.length - 1;
  updateUndo();
}
function commit() {
  P.updated = Date.now();
  nestCache = null;
  snapshot();
  scheduleSave();
  refresh();
}
function restore(i) {
  hi = i;
  P = JSON.parse(hist[hi]);
  nestCache = null;
  if (sel && !mueble(sel.mid)) sel = null;
  if (sel?.nid && !find(mueble(sel.mid).root, sel.nid)) sel = { mid: sel.mid };
  scheduleSave();
  refresh();
  updateUndo();
}
const undo = () => { if (hi > 0) restore(hi - 1); };
const redo = () => { if (hi < hist.length - 1) restore(hi + 1); };
function updateUndo() {
  $('#undo').disabled = hi <= 0;
  $('#redo').disabled = hi >= hist.length - 1;
}

function openProject(p, { fresh = true } = {}) {
  P = normalize(p);
  sel = null; hover = null; nestCache = null;
  hist = []; hi = -1; snapshot();
  saveLocal();
  $('#pname').value = P.name;
  setSync(P.driveId && drive.connected ? 'ok' : null);
  refresh();
  if (fresh) requestAnimationFrame(() => { iso.fit(); draw(); });
}

// ---------- escena ----------
function rebuild() {
  builds = new Map();
  for (const m of P.furniture) builds.set(m.id, buildMueble(m, P));
  const list = view.all ? P.furniture : P.furniture.filter(m => m.id === P.active);
  const items = [], spaces = [], groups = [];
  let ox = 0;
  for (const m of list) {
    const b = builds.get(m.id);
    const covered = new Set();
    walk(m.root, (n, parent) => { if (n.front || (parent && covered.has(parent.id))) covered.add(n.id); });
    for (const p of b.pieces) {
      const bx = p.box;
      items.push({ ...p, box: [bx[0] + ox, bx[1], bx[2], bx[3] + ox, bx[4], bx[5]], color: p.color || mat(p.mat).color });
    }
    for (const s of b.spaces) {
      const bx = s.box;
      spaces.push({ ...s, box: { ...bx, x0: bx.x0 + ox, x1: bx.x1 + ox }, covered: covered.has(s.nid),
        label: `${fmt(bx.x1 - bx.x0)} × ${fmt(bx.z1 - bx.z0)}` });
    }
    groups.push({ mid: m.id, ox, W: m.W, H: m.H, D: m.D, label: view.all ? m.name + (m.qty > 1 ? ` ×${m.qty}` : '') : null, active: m.id === P.active });
    ox += m.W + 450;
  }
  iso.setScene(items, spaces, groups);
}

function offsetOf(mid) { return iso.groups.find(g => g.mid === mid)?.ox ?? 0; }

function viewState(extra = {}) {
  const st = {
    fronts: view.fronts, dims: view.dims, labels: view.dims,
    selPiece: sel?.pid || null, selNode: !sel?.pid ? sel?.nid || null : null,
    hoverPiece: hover?.piece?.id || null, hoverSpaceObj: hover?.space || null,
    ...extra,
  };
  // espacio seleccionado (también nodos divididos): cara frontal de su caja
  if (sel?.nid && !sel.pid) {
    const L = builds.get(sel.mid)?.layout.get(sel.nid);
    if (L) {
      const ox = offsetOf(sel.mid), [, b] = iso.ab;
      const bx = L.box, yf = b > 0 ? bx.y1 : bx.y0;
      st.selSpaceObj = { face: [iso.P(bx.x0 + ox, yf, bx.z0), iso.P(bx.x1 + ox, yf, bx.z0), iso.P(bx.x1 + ox, yf, bx.z1), iso.P(bx.x0 + ox, yf, bx.z1)] };
    }
  }
  return st;
}

let raf = 0, dragState = null;
function draw() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    for (const s of iso.spaces) s.hidden = s.covered && view.fronts === 'closed';
    iso.draw(viewState({ drag: dragState }));
  });
}

function refresh() {
  rebuild();
  draw();
  renderChips();
  renderViewbar();
  if (tab === 'design') renderPanel();
  if (tab === 'materials') renderMaterials();
  if (tab === 'cuts') renderCuts();
  if (tab === 'list') renderList();
  $('#empty').hidden = P.furniture.length > 0;
}

// ---------- canvas: tocar, arrastrar, zoom ----------
const cv = $('#cv');
const pts = new Map();
let g = null;

function local(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  const p = local(e);
  pts.set(e.pointerId, p);
  if (pts.size === 2) {
    const [a, b] = [...pts.values()];
    g = { type: 'pinch', d0: Math.hypot(a[0] - b[0], a[1] - b[1]), s0: iso.scale, m0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], px: iso.panX, py: iso.panY };
    dragState = null;
    return;
  }
  const hit = iso.pick(p[0], p[1], viewState(), e.pointerType !== 'mouse');
  g = { type: 'press', x0: p[0], y0: p[1], hit, moved: false, px: iso.panX, py: iso.panY };
  const pc = hit?.piece;
  if (pc && (pc.role === 'shelf' || pc.role === 'divider')) g.sep = prepSepDrag(pc);
});

cv.addEventListener('pointermove', e => {
  const p = local(e);
  if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
  if (!g) {
    if (e.pointerType === 'mouse') {
      const hit = iso.pick(p[0], p[1], viewState());
      const key = hit ? (hit.piece?.id || 's' + hit.space?.nid) : null;
      if (key !== (hover ? (hover.piece?.id || 's' + hover.space?.nid) : null)) {
        hover = hit; draw();
        cv.style.cursor = hit?.piece && (hit.piece.role === 'shelf' || hit.piece.role === 'divider') ? (hit.piece.role === 'shelf' ? 'ns-resize' : 'ew-resize') : hit ? 'pointer' : 'grab';
      }
    }
    return;
  }
  if (g.type === 'pinch' && pts.size >= 2) {
    const [a, b] = [...pts.values()];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    iso.scale = g.s0; iso.panX = g.px + (m[0] - g.m0[0]); iso.panY = g.py + (m[1] - g.m0[1]);
    iso.zoomAt(m[0], m[1], d / g.d0);
    draw();
    return;
  }
  if (g.type !== 'press') return;
  const dx = p[0] - g.x0, dy = p[1] - g.y0;
  if (!g.moved && Math.hypot(dx, dy) > (e.pointerType === 'mouse' ? 3 : 8)) g.moved = true;
  if (!g.moved) return;
  if (g.sep) { dragSep(g.sep, dx, dy, p); return; }
  iso.panX = g.px + dx; iso.panY = g.py + dy;
  cv.style.cursor = 'grabbing';
  draw();
});

function endPointer(e) {
  pts.delete(e.pointerId);
  if (!g) return;
  if (g.type === 'press') {
    if (g.sep && g.moved) { dragState = null; commit(); }
    else if (!g.moved) choose(g.hit);
    else draw();
  }
  if (pts.size === 0) g = null;
  else if (g.type === 'pinch') g = null;
  cv.style.cursor = '';
}
cv.addEventListener('pointerup', endPointer);
cv.addEventListener('pointercancel', e => { pts.delete(e.pointerId); g = null; dragState = null; draw(); });
cv.addEventListener('pointerleave', () => { if (hover && !g) { hover = null; draw(); } });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const [x, y] = local(e);
  // rueda o pellizco del trackpad (ctrlKey): zoom hacia el cursor
  const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  iso.zoomAt(x, y, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015)));
  draw();
}, { passive: false });
cv.addEventListener('dblclick', () => { iso.fit(); draw(); });

function choose(hit) {
  if (!hit) { sel = null; }
  else if (hit.piece) { const p = hit.piece; sel = { mid: p.mid, pid: p.id, nid: p.nid || null }; }
  else if (hit.space) sel = { mid: hit.space.mid, nid: hit.space.nid };
  if (sel && sel.mid !== P.active) { P.active = sel.mid; rebuild(); renderChips(); }
  draw();
  if (tab === 'design') renderPanel();
  if (sel && innerWidth < 820) $('#panel').scrollTop = 0;
}

function prepSepDrag(pc) {
  const m = mueble(pc.mid), f = find(m.root, pc.nid);
  if (!f) return null;
  const L = builds.get(m.id).layout.get(pc.nid);
  if (!L?.sizes) return null;
  const i = pc.sepIndex;
  return { mid: m.id, nid: pc.nid, i, axis: L.axis, a0: L.sizes[i], b0: L.sizes[i + 1], dir: iso.axisDir(L.axis), pid: pc.id };
}

function dragSep(d, dx, dy, at) {
  const m = mueble(d.mid), n = find(m.root, d.nid)?.node;
  if (!n) return;
  const dd = (dx * d.dir[0] + dy * d.dir[1]) / (d.dir[0] ** 2 + d.dir[1] ** 2);
  const sgn = d.axis === 'z' ? -1 : 1;
  const snap = Math.max(0.5, +P.settings.snap || 1), min = 20, tot = d.a0 + d.b0;
  let a = Math.round((d.a0 + sgn * dd) / snap) * snap;
  a = Math.max(min, Math.min(tot - min, a));
  const b = tot - a;
  n.children[d.i].size = a;
  n.children[d.i + 1].size = b;
  sel = { mid: d.mid, pid: d.pid, nid: d.nid };
  dragState = { at, text: d.axis === 'z' ? `↑ ${fmt(a)}   ↓ ${fmt(b)}` : `${fmt(a)}  |  ${fmt(b)}` };
  rebuild();
  draw();
}

new ResizeObserver(() => { if (iso.resize()) { iso.fit(); draw(); } }).observe(cv);

// ---------- barra de vista ----------
function renderViewbar() {
  const vb = $('#viewbar');
  const fr = { closed: ['eye', 'Frentes'], ghost: ['ghost', 'Transparentes'], hidden: ['eyeOff', 'Sin frentes'] }[view.fronts];
  vb.replaceChildren(
    h('button', { class: 'ib', title: 'Girar (R)', 'aria-label': 'Girar a la izquierda', onclick: () => rotate(-1) }, icon('rotL')),
    h('span', { class: 'vname' }, VIEW_NAMES[view.vi]),
    h('button', { class: 'ib', title: 'Girar (R)', 'aria-label': 'Girar a la derecha', onclick: () => rotate(1) }, icon('rotR')),
    h('i', { class: 'vsep' }),
    h('button', { class: 'ib tx', title: 'Frentes: cerrados, transparentes u ocultos (F)', onclick: cycleFronts }, icon(fr[0]), h('span', {}, fr[1])),
    h('button', { class: 'ib' + (view.dims ? ' on' : ''), title: 'Cotas', 'aria-label': 'Cotas', onclick: () => { view.dims = !view.dims; saveView(); renderViewbar(); draw(); } }, icon('ruler')),
    h('button', { class: 'ib' + (view.all ? ' on' : ''), title: 'Ver todos los muebles', 'aria-label': 'Ver todos', onclick: () => { view.all = !view.all; saveView(); rebuild(); renderViewbar(); iso.fit(); draw(); } }, icon('all')),
    h('button', { class: 'ib', title: 'Encuadrar', 'aria-label': 'Encuadrar', onclick: () => { iso.fit(); draw(); } }, icon('fit')),
  );
}
function rotate(d) { view.vi = (view.vi + d + 4) % 4; iso.vi = view.vi; saveView(); iso.prepare(); iso.fit(); renderViewbar(); draw(); }
function cycleFronts() { view.fronts = { closed: 'ghost', ghost: 'hidden', hidden: 'closed' }[view.fronts]; saveView(); renderViewbar(); draw(); }

// ---------- muebles (fichas arriba del canvas) ----------
function renderChips() {
  const el = $('#chips');
  el.replaceChildren(
    ...P.furniture.map((m, i) => h('button', { class: 'chip' + (m.id === P.active ? ' on' : ''), onclick: () => selectMueble(m.id) },
      h('b', {}, code(i)), h('span', {}, m.name), m.qty > 1 ? h('em', {}, '×' + m.qty) : null)),
    h('button', { class: 'chip add', onclick: newMuebleDialog }, icon('plus', 16), h('span', {}, 'Mueble')),
  );
}
function selectMueble(id) {
  P.active = id; sel = { mid: id };
  rebuild();
  if (!view.all) iso.fit();
  draw(); renderChips(); renderPanel();
  saveLocal();
}

function newMuebleDialog() {
  let tpl = TEMPLATES[1];
  const dims = { W: tpl.W, H: tpl.H, D: tpl.D };
  let name = '';
  modal('Nuevo mueble', (close) => {
    const wrap = h('div', { class: 'col' });
    const paint = () => {
      wrap.replaceChildren(
        h('div', { class: 'tpls' }, TEMPLATES.map(t => h('button', { class: 'tpl' + (t === tpl ? ' on' : ''), onclick: () => { tpl = t; Object.assign(dims, { W: t.W, H: t.H, D: t.D }); paint(); } },
          tplIcon(t.id), h('b', {}, t.name), h('small', {}, t.desc)))),
        h('h4', {}, 'Volumen exterior'),
        h('div', { class: 'dims3' },
          h('label', {}, h('span', {}, 'Ancho'), num(dims.W, v => { dims.W = v; }, { min: 100, max: 6000 })),
          h('label', {}, h('span', {}, 'Alto'), num(dims.H, v => { dims.H = v; }, { min: 100, max: 3500 })),
          h('label', {}, h('span', {}, 'Prof.'), num(dims.D, v => { dims.D = v; }, { min: 60, max: 1500 }))),
        h('label', { class: 'stack' }, h('span', {}, 'Nombre'), text(name || tpl.name, v => { name = v; })),
        h('p', { class: 'muted small' }, 'Las medidas exteriores no cambian al agregar piezas: todo se descuenta hacia dentro.'),
        h('div', { class: 'btns' },
          h('button', { class: 'btn', onclick: close }, 'Cancelar'),
          h('button', { class: 'btn primary', onclick: () => {
            document.activeElement?.blur?.();
            setTimeout(() => {
              const m = newMueble(P, { template: tpl.id, ...dims, name: name || tpl.name });
              P.furniture.push(m); P.active = m.id; sel = { mid: m.id };
              close(); commit(); iso.fit(); draw();
            }, 0);
          } }, 'Crear mueble')));
    };
    paint();
    return wrap;
  }, { wide: true });
}

function tplIcon(id) {
  const ic = { vacio: 'door', librero: 'shelf', bajo: 'drawers', alacena: 'door', cajonera: 'drawers', velador: 'drawers', closet: 'rod', rack: 'divider' }[id] || 'door';
  return h('span', { class: 'tpl-ic' }, icon(ic, 26));
}

// ---------- panel lateral ----------
function nodeName(n, parent) {
  if (!parent) return 'Interior';
  if (n.split === 'h') return n.sepVirtual ? 'Cajonera' : 'Repisas';
  if (n.split === 'v') return 'Divisiones';
  if (n.front?.type === 'drawer') return 'Cajón';
  if (n.front?.type === 'door') return 'Con puerta';
  if (n.rod) return 'Colgador';
  return 'Espacio';
}

function renderPanel() {
  const el = $('#panel');
  const keep = el.scrollTop;
  el.replaceChildren();
  const m = curM();
  if (!m) { el.append(h('div', { class: 'empty-panel' }, h('p', {}, 'Todavía no hay muebles en este proyecto.'), h('button', { class: 'btn primary', onclick: newMuebleDialog }, 'Crear mueble'))); return; }
  const b = builds.get(m.id);
  const s = sel && sel.mid === m.id ? sel : null;
  const piece = s?.pid ? b.pieces.find(p => p.id === s.pid) : null;
  const nid = piece ? piece.nid : s?.nid;
  const f = nid ? find(m.root, nid) : null;

  // migas
  const crumbs = h('nav', { class: 'crumbs' }, h('button', { class: !f && !piece ? 'on' : '', onclick: () => { sel = { mid: m.id }; draw(); renderPanel(); } }, m.name));
  if (f) f.path.forEach((n, i) => {
    crumbs.append(h('i', {}, '›'), h('button', { class: i === f.path.length - 1 && !piece ? 'on' : '', onclick: () => { sel = { mid: m.id, nid: n.id }; draw(); renderPanel(); } }, nodeName(n, f.path[i - 1])));
  });
  if (piece) crumbs.append(h('i', {}, '›'), h('button', { class: 'on' }, piece.name));
  el.append(crumbs);

  if (piece) el.append(pieceCard(piece, m));
  if (!f) el.append(...muebleSections(m, b));
  else if (piece && (piece.role === 'shelf' || piece.role === 'divider')) el.append(...splitSections(m, f.node, piece.sepIndex), ...frontSections(m, f));
  else el.append(...nodeSections(m, f, b));
  if (b.warnings.length) el.append(section('Avisos', h('ul', { class: 'warn' }, [...new Set(b.warnings)].map(w => h('li', {}, w)))));
  el.scrollTop = keep;
}

function pieceCard(p, m) {
  if (p.kind === 'hw') return h('div', { class: 'card' }, h('b', {}, p.name), h('small', {}, 'Herraje, no va en la lista de corte'));
  const r = cutList(P, builds).find(x => x.pid === p.id);
  const mt = mat(p.mat);
  return h('div', { class: 'card' },
    h('div', { class: 'card-h' }, h('span', { class: 'sw-c', style: `background:${mt.color}` }), h('b', {}, p.name), h('em', {}, p.code)),
    h('div', { class: 'big' }, `${fmt(r.L)} × ${fmt(r.A)}`, h('small', {}, ` × ${fmt(r.E)} mm`)),
    h('small', { class: 'muted' }, mt.name + (r.bL || r.bA ? ` · tapacanto ${bandTxt(r)}` : '') + (m.qty > 1 ? ` · ×${m.qty}` : '')));
}
const bandTxt = r => [r.bL ? `${r.bL} largo${r.bL > 1 ? 's' : ''}` : '', r.bA ? `${r.bA} ancho${r.bA > 1 ? 's' : ''}` : ''].filter(Boolean).join(' + ');

const matOptions = (filter) => P.materials.filter(filter || (() => true)).map(x => [x.id, `${x.name} · ${fmt(x.t)} mm`]);
function setC(m, k, v) { m.carcass[k] = v; commit(); }

function muebleSections(m, b) {
  const c = m.carcass, t = mat(c.mat).t;
  const out = [];
  out.push(section('Mueble',
    row('Nombre', text(m.name, v => { m.name = v || 'Mueble'; commit(); })),
    row('Cantidad', stepper(m.qty, v => { m.qty = v; commit(); }, 1, 99)),
  ));
  out.push(section('Volumen exterior',
    h('div', { class: 'dims3' },
      h('label', {}, h('span', {}, 'Ancho'), num(m.W, v => { m.W = v; commit(); }, { min: 2 * t + 20, max: 6000 })),
      h('label', {}, h('span', {}, 'Alto'), num(m.H, v => { m.H = v; commit(); }, { min: 2 * t + 20 + (+c.plinth || 0), max: 3500 })),
      h('label', {}, h('span', {}, 'Prof.'), num(m.D, v => { m.D = v; commit(); }, { min: 60, max: 1500 }))),
    h('p', { class: 'muted small' }, 'Medida final del mueble. Repisas, frentes y fondo se descuentan hacia dentro.'),
  ));
  out.push(section('Estructura',
    row('Material', select(matOptions(x => x.t >= 9), c.mat, v => setC(m, 'mat', v))),
    seg([['sides', 'Laterales enteros'], ['top', 'Techo y piso enteros']], c.build, v => setC(m, 'build', v)),
    row('Techo', toggle(c.top, v => setC(m, 'top', v))),
    row('Piso', toggle(c.bottom, v => setC(m, 'bottom', v))),
    row('Zócalo (alto)', num(c.plinth, v => setC(m, 'plinth', v), { max: 400 })),
    +c.plinth > 0 ? row('Retranqueo zócalo', num(c.plinthSetback, v => setC(m, 'plinthSetback', v), { max: 200 })) : null,
  ));
  out.push(section('Fondo',
    seg([['overlay', 'Clavado'], ['inset', 'Embutido'], ['none', 'Sin fondo']], c.back, v => setC(m, 'back', v)),
    c.back !== 'none' ? row('Material', select(matOptions(), c.backMat, v => setC(m, 'backMat', v))) : null,
    c.back === 'inset' ? row('Retranqueo', num(c.backInset, v => setC(m, 'backInset', v), { max: 200 })) : null,
    c.back === 'inset' ? row('Ranura (por lado)', num(c.groove, v => setC(m, 'groove', v), { max: 20 })) : null,
  ));
  out.push(section('Frentes y cajones',
    seg([['overlay', 'Sobrepuestos'], ['inset', 'Embutidos']], c.fronts, v => setC(m, 'fronts', v)),
    row('Material frentes', select(matOptions(x => x.t >= 9), c.frontMat, v => setC(m, 'frontMat', v))),
    row('Caja de cajón', select(matOptions(x => x.t >= 9), c.drawerMat, v => setC(m, 'drawerMat', v))),
    row('Fondo de cajón', select(matOptions(), c.drawerBottomMat, v => setC(m, 'drawerBottomMat', v))),
    h('p', { class: 'muted small' }, c.fronts === 'overlay' ? 'Los frentes tapan los cantos y la caja retrocede su espesor para no salirse del volumen.' : 'Los frentes quedan dentro del vano, a ras con la estructura.'),
  ));
  out.push(section(null, h('button', { class: 'btn wide primary', onclick: () => { sel = { mid: m.id, nid: m.root.id }; draw(); renderPanel(); } }, 'Editar el interior →')));
  const panels = b.pieces.filter(p => p.kind !== 'hw');
  const area = panels.reduce((a, p) => { const d = [p.box[3] - p.box[0], p.box[4] - p.box[1], p.box[5] - p.box[2]]; d.sort((x, y) => x - y); return a + d[1] * d[2]; }, 0) / 1e6;
  out.push(section('Resumen', h('p', { class: 'muted' }, `${panels.length} piezas · ${area.toFixed(2).replace('.', ',')} m² de tablero${m.qty > 1 ? ` (por unidad)` : ''}`),
    h('div', { class: 'btns' },
      h('button', { class: 'btn', onclick: () => duplicateMueble(m) }, icon('copy', 16), 'Duplicar'),
      h('button', { class: 'btn danger', onclick: () => deleteMueble(m) }, icon('trash', 16), 'Eliminar'))));
  return out;
}

function duplicateMueble(m) {
  const c = JSON.parse(JSON.stringify(m));
  c.id = uid(); c.name = m.name + ' (copia)'; c.root = cloneTree(m.root);
  P.furniture.splice(P.furniture.indexOf(m) + 1, 0, c);
  P.active = c.id; sel = { mid: c.id };
  commit(); iso.fit(); draw();
}
async function deleteMueble(m) {
  if (!await confirmBox(`¿Eliminar "${m.name}"?`)) return;
  const i = P.furniture.indexOf(m);
  P.furniture.splice(i, 1);
  P.active = P.furniture[Math.max(0, i - 1)]?.id || null;
  sel = P.active ? { mid: P.active } : null;
  commit(); iso.fit(); draw();
}

function nodeSections(m, f, b) {
  const { node: n, parent, index } = f;
  const L = b.layout.get(n.id), bx = L.inner;
  const out = [];
  const dims = `${fmt(bx.x1 - bx.x0)} × ${fmt(bx.z1 - bx.z0)} × ${fmt(bx.y1 - bx.y0)} mm`;
  out.push(h('div', { class: 'card' }, h('div', { class: 'card-h' }, h('b', {}, nodeName(n, parent)), h('em', {}, 'ancho × alto × prof.')), h('div', { class: 'big' }, dims)));

  if (parent) out.push(sizeSection(m, n, parent, index, b));

  if (!n.split) {
    const busy = n.front?.type === 'drawer';
    out.push(section('Agregar',
      h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Cantidad'), h('div', { class: 'ctl' }, stepper(addCount, v => { addCount = v; renderPanel(); }, 1, 12))),
      h('div', { class: 'acts' },
        actBtn('shelf', addCount > 1 ? `${addCount} repisas` : 'Repisa', () => { splitNode(n, 'h', addCount); sel = { mid: m.id, nid: n.id }; commit(); }, busy),
        actBtn('divider', addCount > 1 ? `${addCount} divisiones` : 'División', () => { splitNode(n, 'v', addCount); sel = { mid: m.id, nid: n.id }; commit(); }, busy),
      ),
      h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Cajones'), h('div', { class: 'ctl' }, stepper(drawerCount, v => { drawerCount = v; renderPanel(); }, 1, 10))),
      h('div', { class: 'acts' },
        actBtn('drawers', drawerCount > 1 ? `${drawerCount} cajones` : '1 cajón', () => {
          if (hasFrontAbove(f)) return toast('Este espacio está detrás de una puerta: quítala primero');
          makeDrawers(n, drawerCount); sel = { mid: m.id, nid: n.id }; commit();
        }),
        actBtn('rod', n.rod ? 'Quitar barra' : 'Barra de colgar', () => { n.rod = !n.rod; commit(); }, busy),
      ),
      (n.rod || busy) ? h('button', { class: 'btn wide', onclick: () => { clearNode(n); commit(); } }, 'Vaciar espacio') : null,
    ));
  } else {
    out.push(...splitSections(m, n, null));
  }
  out.push(...frontSections(m, f));
  return out;
}

function actBtn(ic, label, run, disabled) {
  return h('button', { class: 'act', disabled, onclick: run }, icon(ic, 22), h('span', {}, label));
}

function sizeSection(m, n, parent, index, b) {
  const PL = b.layout.get(parent.id);
  const cur = PL.sizes ? PL.sizes[index] : 0;
  const isH = parent.split === 'h';
  const k = parent.children.length;
  const move = d => { const j = index + d; [parent.children[index], parent.children[j]] = [parent.children[j], parent.children[index]]; commit(); };
  return section(isH ? 'Alto del espacio' : 'Ancho del espacio',
    h('div', { class: 'row' }, h('span', { class: 'lbl' }, n.size == null ? 'Automático' : 'Fijo'),
      h('div', { class: 'ctl' }, num(cur, v => { n.size = v; commit(); }, { min: 10, max: 6000 }),
        h('button', { class: 'pill' + (n.size == null ? ' on' : ''), onclick: () => { n.size = n.size == null ? Math.round(cur) : null; commit(); } }, 'Auto'))),
    h('div', { class: 'btns' },
      h('button', { class: 'btn', disabled: index === 0, onclick: () => move(-1) }, icon(isH ? 'up1' : 'left1', 16), isH ? 'Subir' : 'Izquierda'),
      h('button', { class: 'btn', disabled: index === k - 1, onclick: () => move(1) }, icon(isH ? 'down1' : 'right1', 16), isH ? 'Bajar' : 'Derecha'),
      h('button', { class: 'btn danger', title: 'Quitar este espacio y la pieza que lo separa', onclick: () => { removeChild(parent, index); sel = { mid: m.id, nid: parent.id }; commit(); } }, icon('trash', 16))),
  );
}

function splitSections(m, n, sepIndex) {
  const b = builds.get(m.id), L = b.layout.get(n.id);
  const virt = n.sepVirtual, isH = n.split === 'h';
  const title = virt ? 'Cajonera' : isH ? 'Repisas' : 'Divisiones';
  const unit = virt ? 'Cajón' : 'Espacio';
  const sizes = L.sizes || [];
  const out = [];
  out.push(section(title,
    row(virt ? 'Cajones' : 'Espacios', stepper(n.children.length, v => { setChildCount(n, v); commit(); }, 1, 30)),
    !virt ? row('Material', select(matOptions(x => x.t >= 9), n.sepMat || m.carcass.mat, v => { n.sepMat = v === m.carcass.mat ? null : v; commit(); })) : null,
    !virt ? row('Retranqueo delantero', num(n.sepSetback, v => { n.sepSetback = v; commit(); }, { max: 300 })) : null,
    h('div', { class: 'sizes' }, n.children.map((ch, i) => h('div', { class: 'row' },
      h('button', { class: 'lbl link', onclick: () => { sel = { mid: m.id, nid: ch.id }; draw(); renderPanel(); } }, `${unit} ${i + 1}${isH && i === 0 ? ' (arriba)' : ''}`),
      h('div', { class: 'ctl' }, num(sizes[i], v => { ch.size = v; commit(); }, { min: 10, max: 6000 }),
        h('button', { class: 'pill' + (ch.size == null ? ' on' : ''), onclick: () => { ch.size = ch.size == null ? Math.round(sizes[i]) : null; commit(); } }, 'Auto'))))),
    h('div', { class: 'btns' },
      h('button', { class: 'btn', onclick: () => { n.children.forEach(c => { c.size = null; }); commit(); } }, 'Igualar'),
      sepIndex != null ? h('button', { class: 'btn', onclick: () => { removeSeparator(n, sepIndex, L.sep); sel = { mid: m.id, nid: n.id }; commit(); } }, isH ? 'Quitar esta repisa' : 'Quitar esta división') : null,
      h('button', { class: 'btn danger', onclick: () => { clearNode(n); sel = { mid: m.id, nid: n.id }; commit(); } }, 'Quitar todo')),
    !virt ? h('p', { class: 'muted small' }, `Arrastra ${isH ? 'una repisa' : 'una división'} en el dibujo para moverla.`) : null,
  ));
  return out;
}

function hasFrontAbove(f) { return f.path.slice(0, -1).some(x => x.front); }
function hasFrontBelow(n) { let r = false; n.children.forEach(c => walk(c, x => { if (x.front) r = true; })); return r; }

function frontSections(m, f) {
  const n = f.node;
  const fr = n.front;
  const type = fr?.type || 'none';
  const opts = [['none', 'Sin frente'], ['door', 'Puerta']];
  if (!n.split) opts.push(['drawer', 'Cajón']);
  const setType = v => {
    if (v !== 'none' && hasFrontAbove(f)) return toast('Ya hay un frente que cubre este espacio');
    if (v !== 'none' && hasFrontBelow(n)) return toast('Hay frentes dentro de este espacio: quítalos primero');
    if (v === 'none') n.front = null;
    else if (v === 'door') { const w = builds.get(m.id).layout.get(n.id).box; n.front = door(w.x1 - w.x0 > 600 ? 2 : 1); n.rod = n.rod; }
    else { n.front = drawerFront(); n.rod = false; }
    commit();
  };
  const sets = (k, v) => { n.front[k] = v; commit(); };
  return [section('Frente',
    seg(opts, type, setType),
    type === 'door' ? seg([[1, '1 hoja'], [2, '2 hojas']], fr.leaves, v => sets('leaves', v)) : null,
    type === 'door' && fr.leaves !== 2 ? row('Bisagras', seg([['left', 'Izquierda'], ['right', 'Derecha']], fr.hinge, v => sets('hinge', v))) : null,
    type !== 'none' ? row('Tirador', toggle(fr.handle !== false, v => sets('handle', v))) : null,
    type !== 'none' ? row('Material', select(matOptions(x => x.t >= 9), fr.mat || m.carcass.frontMat, v => sets('mat', v === m.carcass.frontMat ? null : v))) : null,
  )];
}

// ---------- materiales ----------
function renderMaterials() {
  const el = $('#tab-materials');
  const used = new Map();
  for (const b of builds.values()) for (const p of b.pieces) if (p.mat) used.set(p.mat, (used.get(p.mat) || 0) + 1);
  const S = P.settings;
  const setS = (k, v) => { S[k] = v; commit(); };
  el.replaceChildren(h('div', { class: 'page' },
    h('h2', {}, 'Materiales'),
    h('p', { class: 'muted' }, 'Define los tableros que usas: color, espesor y medida de la plancha. Con veta, las piezas no se giran al optimizar.'),
    h('div', { class: 'mats' }, P.materials.map(x => h('div', { class: 'mat' },
      h('div', { class: 'mat-h' },
        h('label', { class: 'color', style: `background:${x.color}` }, h('input', { type: 'color', value: x.color, onchange: e => { x.color = e.target.value; commit(); } })),
        text(x.name, v => { x.name = v || 'Material'; commit(); }),
        h('button', { class: 'ib', title: 'Eliminar', 'aria-label': 'Eliminar material', onclick: () => deleteMaterial(x, used.get(x.id)) }, icon('trash', 18))),
      h('div', { class: 'grid2' },
        h('label', {}, h('span', {}, 'Espesor'), num(x.t, v => { x.t = v; commit(); }, { min: 1, max: 80 })),
        h('label', {}, h('span', {}, 'Precio plancha'), num(x.price, v => { x.price = v; commit(); }, { max: 1e9, suffix: '$' })),
        h('label', {}, h('span', {}, 'Largo plancha'), num(x.L, v => { x.L = v; commit(); }, { min: 100, max: 6000 })),
        h('label', {}, h('span', {}, 'Ancho plancha'), num(x.W, v => { x.W = v; commit(); }, { min: 100, max: 3000 }))),
      h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Tiene veta (no girar)'), h('div', { class: 'ctl' }, toggle(x.grain, v => { x.grain = v; commit(); }))),
      h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Lleva tapacanto'), h('div', { class: 'ctl' }, toggle(x.band, v => { x.band = v; commit(); }))),
      h('small', { class: 'muted' }, used.get(x.id) ? `${used.get(x.id)} piezas lo usan` : 'Sin usar'),
    ))),
    h('button', { class: 'btn', onclick: () => { P.materials.push({ id: uid(), name: 'Nuevo material', color: '#b08d6a', t: 18, L: 2440, W: 1830, grain: false, band: true, price: 0 }); commit(); } }, icon('plus', 16), 'Agregar material'),
    h('h2', {}, 'Fabricación'),
    h('div', { class: 'grid3' },
      h('label', {}, h('span', {}, 'Espesor de sierra'), num(S.kerf, v => setS('kerf', v), { max: 10 })),
      h('label', {}, h('span', {}, 'Refilado por borde'), num(S.trim, v => setS('trim', v), { max: 50 })),
      h('label', {}, h('span', {}, 'Holgura entre frentes'), num(S.gap, v => setS('gap', v), { max: 10 })),
      h('label', {}, h('span', {}, 'Holgura corredera (por lado)'), num(S.slideGap, v => setS('slideGap', v), { max: 30 })),
      h('label', {}, h('span', {}, 'Paso al arrastrar'), num(S.snap, v => setS('snap', v), { min: 0.5, max: 100 }))),
    h('h2', {}, 'Precios'),
    h('div', { class: 'grid3' },
      h('label', {}, h('span', {}, 'Tapacanto (metro)'), num(S.bandPrice, v => setS('bandPrice', v), { max: 1e7, suffix: '$' })),
      h('label', {}, h('span', {}, 'Bisagra'), num(S.hingePrice, v => setS('hingePrice', v), { max: 1e7, suffix: '$' })),
      h('label', {}, h('span', {}, 'Corredera (par)'), num(S.slidePrice, v => setS('slidePrice', v), { max: 1e7, suffix: '$' })),
      h('label', {}, h('span', {}, 'Tirador'), num(S.handlePrice, v => setS('handlePrice', v), { max: 1e7, suffix: '$' }))),
  ));
}

async function deleteMaterial(x, n) {
  if (P.materials.length <= 1) return toast('Debe quedar al menos un material');
  if (!await confirmBox(n ? `"${x.name}" lo usan ${n} piezas. Se cambiarán al primer material de la lista.` : `¿Eliminar "${x.name}"?`)) return;
  P.materials = P.materials.filter(y => y !== x);
  const def = carcassDefaults(P);
  const fb = P.materials[0].id;
  for (const m of P.furniture) {
    for (const k of ['mat', 'backMat', 'frontMat', 'drawerMat', 'drawerBottomMat']) if (m.carcass[k] === x.id) m.carcass[k] = def[k] || fb;
    walk(m.root, nd => { if (nd.sepMat === x.id) nd.sepMat = null; if (nd.front?.mat === x.id) nd.front.mat = null; });
  }
  commit();
}

// ---------- cortes ----------
function computeNest() {
  if (nestCache) return nestCache;
  const rows = cutList(P, builds);
  const byMat = new Map();
  for (const r of rows) {
    const mt = mat(r.mat);
    if (!byMat.has(mt.id)) byMat.set(mt.id, []);
    for (let q = 0; q < r.qty; q++) byMat.get(mt.id).push({ w: r.L, h: r.A, rot: !mt.grain, code: r.code, name: r.name, mueble: r.mueble, bL: r.bL, bA: r.bA });
  }
  const res = [];
  for (const [id, parts] of byMat) {
    const mt = mat(id);
    const n = nest(parts, mt, P.settings);
    const band = parts.reduce((a, p) => a + p.bL * p.w + p.bA * p.h, 0) / 1000;
    res.push({ mat: mt, ...n, parts: parts.length, band });
  }
  res.sort((a, b) => b.mat.t - a.mat.t || a.mat.name.localeCompare(b.mat.name));
  nestCache = res;
  return res;
}

const money = v => '$' + Math.round(v).toLocaleString('es-CL');

function renderCuts() {
  const el = $('#tab-cuts');
  if (!P.furniture.length) { el.replaceChildren(h('div', { class: 'page' }, h('h2', {}, 'Hojas de corte'), h('p', { class: 'muted' }, 'Agrega un mueble para ver el despiece.'))); return; }
  const res = computeNest();
  const S = P.settings;
  const totalSheets = res.reduce((a, r) => a + r.sheets.length, 0);
  const cost = res.reduce((a, r) => a + r.sheets.length * (r.mat.price || 0) + r.band * (S.bandPrice || 0), 0);
  el.replaceChildren(h('div', { class: 'page' },
    h('div', { class: 'page-h' },
      h('h2', {}, 'Hojas de corte'),
      h('div', { class: 'btns noprint' },
        h('button', { class: 'btn', onclick: () => window.print() }, icon('print', 16), 'Imprimir / PDF'),
        h('button', { class: 'btn', onclick: exportCSV }, icon('down', 16), 'CSV'))),
    h('p', { class: 'muted print-only' }, `${P.name} · ${new Date().toLocaleDateString('es-CL')}`),
    h('div', { class: 'grid3 noprint' },
      h('label', {}, h('span', {}, 'Espesor de sierra'), num(S.kerf, v => { S.kerf = v; commit(); }, { max: 10 })),
      h('label', {}, h('span', {}, 'Refilado por borde'), num(S.trim, v => { S.trim = v; commit(); }, { max: 50 }))),
    h('div', { class: 'stats' },
      stat(totalSheets, totalSheets === 1 ? 'plancha' : 'planchas'),
      stat(res.reduce((a, r) => a + r.parts, 0), 'piezas'),
      stat(fmt(res.reduce((a, r) => a + r.band, 0)) + ' m', 'tapacanto'),
      cost > 0 ? stat(money(cost), 'tableros + tapacanto') : null),
    res.map(r => h('div', { class: 'matblock' },
      h('div', { class: 'mat-title' }, h('span', { class: 'sw-c', style: `background:${r.mat.color}` }), h('b', {}, r.mat.name),
        h('span', { class: 'muted' }, `${r.sheets.length} × ${r.mat.L}×${r.mat.W} · ${Math.round(r.util * 100)}% aprovechado · ${r.parts} piezas${r.band ? ` · ${fmt(r.band)} m tapacanto` : ''}${r.mat.grain ? ' · con veta' : ''}`)),
      r.unplaced.length ? h('p', { class: 'warn' }, `No caben en la plancha: ${r.unplaced.map(p => `${p.code} (${fmt(p.w)}×${fmt(p.h)})`).join(', ')}`) : null,
      h('div', { class: 'sheets' }, r.sheets.map((s, i) => sheetSVG(r, s, i))),
    )),
  ));
}
const stat = (v, l) => h('div', { class: 'stat' }, h('b', {}, v), h('span', {}, l));

function sheetSVG(r, s, i) {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };
  const { L, W, trim } = r;
  const svg = el('svg', { viewBox: `-20 -20 ${L + 40} ${W + 40}`, class: 'sheet-svg' });
  svg.append(el('rect', { x: 0, y: 0, width: L, height: W, class: 'board' }));
  if (r.mat.grain) for (let y = 60; y < W; y += 60) svg.append(el('line', { x1: 0, y1: y, x2: L, y2: y, class: 'grain' }));
  const fg = luminance(r.mat.color) > 0.5 ? '#222' : '#f2f2f2';
  for (const p of s.placed) {
    const x = p.x + trim, y = p.y + trim;
    const gEl = el('g', {});
    gEl.append(el('rect', { x, y, width: p.w, height: p.h, fill: r.mat.color, class: 'part' }));
    // tapacantos: cantos largos (horizontales si no está girada)
    const lw = Math.max(6, Math.min(p.w, p.h) * 0.04);
    const pl = p.part;
    const longH = !p.rot; // el largo de la pieza va en x
    const edges = [];
    for (let k = 0; k < pl.bL; k++) edges.push(longH ? (k ? 'b' : 't') : (k ? 'r' : 'l'));
    for (let k = 0; k < pl.bA; k++) edges.push(longH ? (k ? 'r' : 'l') : (k ? 'b' : 't'));
    for (const e of edges) {
      const a = { t: [x, y + lw / 2, x + p.w, y + lw / 2], b: [x, y + p.h - lw / 2, x + p.w, y + p.h - lw / 2], l: [x + lw / 2, y, x + lw / 2, y + p.h], r: [x + p.w - lw / 2, y, x + p.w - lw / 2, y + p.h] }[e];
      gEl.append(el('line', { x1: a[0], y1: a[1], x2: a[2], y2: a[3], class: 'band', 'stroke-width': lw }));
    }
    const fs = Math.max(18, Math.min(70, Math.min(p.w / 7, p.h / 3)));
    if (p.w > fs * 2.2 && p.h > fs * 1.2) {
      const lw2 = p.rot ? `${fmt(pl.w)}×${fmt(pl.h)}` : `${fmt(pl.w)}×${fmt(pl.h)}`;
      const t1 = el('text', { x: x + p.w / 2, y: y + p.h / 2 - (p.h > fs * 2.6 ? fs * 0.45 : 0), 'font-size': fs, fill: fg, 'font-weight': 700 }, pl.code);
      gEl.append(t1);
      if (p.h > fs * 2.6 && p.w > fs * 4.5) gEl.append(el('text', { x: x + p.w / 2, y: y + p.h / 2 + fs * 0.75, 'font-size': fs * 0.8, fill: fg }, lw2 + (p.rot ? ' ↻' : '')));
    }
    gEl.append(el('title', {}, `${pl.code} · ${pl.name} (${pl.mueble}) · ${fmt(pl.w)} × ${fmt(pl.h)}${p.rot ? ' · girada' : ''}`));
    svg.append(gEl);
  }
  return h('figure', { class: 'sheet-card' }, svg, h('figcaption', {}, h('b', {}, `Plancha ${i + 1}`), ` · ${s.placed.length} piezas · ${Math.round(s.util * 100)}%`));
}

// ---------- lista ----------
function renderList() {
  const el = $('#tab-list');
  if (!P.furniture.length) { el.replaceChildren(h('div', { class: 'page' }, h('h2', {}, 'Lista de piezas'), h('p', { class: 'muted' }, 'Agrega un mueble para ver la lista.'))); return; }
  const groups = groupCuts(cutList(P, builds), P.materials.map(x => x.id));
  const hw = hardwareList(P, builds);
  const S = P.settings;
  const byMat = new Map();
  for (const g of groups) { if (!byMat.has(g.mat)) byMat.set(g.mat, []); byMat.get(g.mat).push(g); }
  const res = computeNest();
  const hwPrice = x => x.key === 'hinge' ? S.hingePrice : x.key.startsWith('slide') ? S.slidePrice : x.key === 'handle' ? S.handlePrice : 0;
  const boardCost = res.reduce((a, r) => a + r.sheets.length * (r.mat.price || 0), 0);
  const bandM = res.reduce((a, r) => a + r.band, 0);
  const hwCost = hw.reduce((a, x) => a + x.qty * (hwPrice(x) || 0), 0);
  el.replaceChildren(h('div', { class: 'page' },
    h('div', { class: 'page-h' }, h('h2', {}, 'Lista de corte'),
      h('div', { class: 'btns noprint' },
        h('button', { class: 'btn', onclick: () => window.print() }, icon('print', 16), 'Imprimir'),
        h('button', { class: 'btn', onclick: exportCSV }, icon('down', 16), 'CSV'))),
    h('p', { class: 'muted' }, 'Largo sigue la veta. Tapacanto: cuántos cantos del largo y del ancho van enchapados.'),
    [...byMat].map(([mid, list]) => {
      const mt = mat(mid);
      return h('div', { class: 'matblock' },
        h('div', { class: 'mat-title' }, h('span', { class: 'sw-c', style: `background:${mt.color}` }), h('b', {}, mt.name), h('span', { class: 'muted' }, `${fmt(mt.t)} mm · ${list.reduce((a, g) => a + g.qty, 0)} piezas`)),
        h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
          h('thead', {}, h('tr', {}, ['Cant.', 'Largo', 'Ancho', 'Tapacanto', 'Pieza', 'Códigos'].map(x => h('th', {}, x)))),
          h('tbody', {}, list.map(g => h('tr', {},
            h('td', { class: 'n' }, g.qty), h('td', { class: 'n' }, fmt(g.L)), h('td', { class: 'n' }, fmt(g.A)),
            h('td', {}, bandCell(g)), h('td', {}, [...g.names].join(', '), h('small', {}, [...g.muebles].join(', '))), h('td', { class: 'codes' }, g.codes.join(' ')))))))
      );
    }),
    h('h2', {}, 'Herrajes'),
    hw.length ? h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, ['Cant.', 'Herraje', 'Detalle'].map(x => h('th', {}, x)))),
      h('tbody', {}, hw.map(x => h('tr', {}, h('td', { class: 'n' }, x.qty), h('td', {}, x.name), h('td', {}, x.len ? `${x.len} mm` : '')))))) : h('p', { class: 'muted' }, 'Sin herrajes.'),
    h('h2', {}, 'Costo estimado'),
    h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' }, h('tbody', {},
      res.map(r => h('tr', {}, h('td', {}, `${r.mat.name}`), h('td', { class: 'n' }, `${r.sheets.length} × ${money(r.mat.price || 0)}`), h('td', { class: 'n' }, money(r.sheets.length * (r.mat.price || 0))))),
      h('tr', {}, h('td', {}, 'Tapacanto'), h('td', { class: 'n' }, `${fmt(bandM)} m × ${money(S.bandPrice || 0)}`), h('td', { class: 'n' }, money(bandM * (S.bandPrice || 0)))),
      h('tr', {}, h('td', {}, 'Herrajes'), h('td', {}), h('td', { class: 'n' }, money(hwCost))),
      h('tr', { class: 'total' }, h('td', {}, 'Total'), h('td', {}), h('td', { class: 'n' }, money(boardCost + bandM * (S.bandPrice || 0) + hwCost)))))),
    h('p', { class: 'muted small noprint' }, 'Los precios se editan en Materiales.'),
  ));
}
function bandCell(g) {
  if (!g.bL && !g.bA) return '—';
  return h('span', { class: 'bands' }, g.bL ? h('i', { title: 'Cantos del largo' }, `L${g.bL}`) : null, g.bA ? h('i', { title: 'Cantos del ancho' }, `A${g.bA}`) : null);
}

function exportCSV() {
  const groups = groupCuts(cutList(P, builds), P.materials.map(x => x.id));
  const q = s => `"${String(s).replace(/"/g, '""')}"`;
  const lines = [['Material', 'Espesor', 'Cantidad', 'Largo', 'Ancho', 'Tapacanto largo', 'Tapacanto ancho', 'Pieza', 'Mueble', 'Códigos'].join(';')];
  for (const g of groups) {
    const mt = mat(g.mat);
    lines.push([q(mt.name), fmt(mt.t), g.qty, fmt(g.L), fmt(g.A), g.bL, g.bA, q([...g.names].join(', ')), q([...g.muebles].join(', ')), q(g.codes.join(' '))].join(';'));
  }
  download(fileBase() + ' - corte.csv', '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
}
const fileBase = () => (P.name || 'Proyecto').replace(/[\\/:*?"<>|]/g, '-');

// ---------- pestañas ----------
function setTab(t) {
  tab = t;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  document.querySelectorAll('.tab').forEach(s => { s.hidden = s.id !== 'tab-' + t; });
  document.body.dataset.tab = t;
  refresh();
  if (t === 'design') requestAnimationFrame(() => { iso.resize(); draw(); });
}
document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

// ---------- archivo / proyectos / drive ----------
function fileMenu(anchor) {
  const items = [
    { icon: 'plus', label: 'Nuevo proyecto', run: newProjectDialog },
    { icon: 'folder', label: 'Mis proyectos', hint: 'en este equipo', run: projectsDialog },
    '-',
    { icon: 'up', label: 'Abrir archivo…', run: () => $('#fileIn').click() },
    { icon: 'down', label: 'Descargar archivo', run: () => download(fileBase() + '.muebles.json', JSON.stringify(P, null, 1)) },
  ];
  if (navigator.canShare) items.push({ icon: 'share', label: 'Compartir / Guardar en Archivos', run: shareFile });
  items.push('-');
  if (drive.configured) {
    items.push({ icon: 'cloud', label: 'Guardar en Drive', hint: P.driveId ? 'actualiza' : 'nuevo', run: () => saveDrive(false) });
    items.push({ icon: 'folder', label: 'Abrir desde Drive', run: driveDialog });
  }
  items.push({ icon: 'cog', label: 'Google Drive…', run: driveSetupDialog });
  popMenu(anchor, items);
}

async function shareFile() {
  const f = new File([JSON.stringify(P, null, 1)], fileBase() + '.muebles.json', { type: 'application/json' });
  try {
    if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: P.name });
    else download(f.name, f);
  } catch (e) { if (e.name !== 'AbortError') toast(e.message); }
}

$('#fileIn').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const p = JSON.parse(await f.text());
    const exists = safeJSON(localStorage.getItem(LS_P(p.id)));
    if (exists && exists.updated > (p.updated || 0) && !await confirmBox('Ya tienes una versión más nueva de este proyecto en el equipo. ¿Reemplazarla con el archivo?', 'Reemplazar')) return;
    openProject(p);
    toast('Proyecto abierto');
  } catch (err) { toast('No se pudo abrir: ' + err.message); }
});

function newProjectDialog() {
  let name = 'Proyecto nuevo';
  modal('Nuevo proyecto', (close) => h('div', { class: 'col' },
    h('label', { class: 'stack' }, h('span', {}, 'Nombre'), text(name, v => { name = v; })),
    h('label', { class: 'row' }, h('span', { class: 'lbl' }, 'Copiar materiales del proyecto actual'), h('div', { class: 'ctl' }, h('input', { type: 'checkbox', id: 'copyMats', checked: true }))),
    h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: close }, 'Cancelar'),
      h('button', { class: 'btn primary', onclick: () => {
        document.activeElement?.blur?.();
        setTimeout(() => {
          const p = newProject(name || 'Proyecto nuevo');
          if ($('#copyMats').checked) { p.materials = JSON.parse(JSON.stringify(P.materials)); p.settings = { ...P.settings }; }
          close(); openProject(p);
        }, 0);
      } }, 'Crear'))));
}

function projectsDialog() {
  modal('Mis proyectos', (close) => {
    const wrap = h('div', { class: 'col' });
    const paint = () => {
      const idx = (safeJSON(localStorage.getItem(LS_INDEX)) || []).filter(x => localStorage.getItem(LS_P(x.id)));
      wrap.replaceChildren(
        idx.length ? h('div', { class: 'plist' }, idx.map(x => h('div', { class: 'pitem' + (x.id === P.id ? ' on' : '') },
          h('button', { class: 'pmain', onclick: () => { const p = safeJSON(localStorage.getItem(LS_P(x.id))); if (p) { close(); openProject(p); } } },
            h('b', {}, x.name), h('small', {}, `${x.n ?? '?'} muebles · ${new Date(x.updated).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' })}`)),
          h('button', { class: 'ib', title: 'Eliminar', 'aria-label': 'Eliminar proyecto', onclick: async () => {
            if (x.id === P.id) return toast('No puedes borrar el proyecto abierto');
            if (!await confirmBox(`¿Eliminar "${x.name}" de este equipo? (No borra copias en Drive ni archivos descargados)`)) return projectsDialog();
            localStorage.removeItem(LS_P(x.id));
            localStorage.setItem(LS_INDEX, JSON.stringify(idx.filter(y => y.id !== x.id)));
            projectsDialog();
          } }, icon('trash', 18))))) : h('p', { class: 'muted' }, 'No hay proyectos guardados.'),
        h('p', { class: 'muted small' }, 'Se guardan automáticamente en este navegador. Para respaldarlos usa Drive o descarga el archivo.'));
    };
    paint();
    return wrap;
  });
}

async function saveDrive(silent) {
  try {
    setSync('busy');
    const id = await drive.save(P);
    if (P.driveId !== id) { P.driveId = id; saveLocal(); }
    setSync('ok');
    if (!silent) toast(`Guardado en Drive › ${drive.folderName}`);
  } catch (e) {
    setSync('err');
    if (!silent) toast(e.message, 4000);
  }
}

function driveDialog() {
  modal('Abrir desde Drive', (close) => {
    const wrap = h('div', { class: 'col' }, h('p', { class: 'muted' }, 'Cargando…'));
    drive.list().then(files => {
      wrap.replaceChildren(
        files.length ? h('div', { class: 'plist' }, files.map(f => h('div', { class: 'pitem' },
          h('button', { class: 'pmain', onclick: async () => {
            try { const p = await drive.open(f.id); p.driveId = f.id; close(); openProject(p); setSync('ok'); toast('Abierto desde Drive'); }
            catch (e) { toast(e.message); }
          } }, h('b', {}, f.name.replace(/\.muebles\.json$|\.json$/, '')), h('small', {}, new Date(f.modifiedTime).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' }))),
          h('button', { class: 'ib', title: 'Mover a la papelera', 'aria-label': 'Eliminar de Drive', onclick: async () => {
            if (!await confirmBox(`¿Mover "${f.name}" a la papelera de Drive?`)) return driveDialog();
            try { await drive.remove(f.id); } catch (e) { toast(e.message); }
            driveDialog();
          } }, icon('trash', 18))))) : h('p', { class: 'muted' }, `La carpeta "${drive.folderName}" está vacía.`),
        h('p', { class: 'muted small' }, `Carpeta: Mi unidad › ${drive.folderName}`));
    }).catch(e => wrap.replaceChildren(h('p', { class: 'warn' }, e.message)));
    return wrap;
  });
}

function driveSetupDialog() {
  modal('Google Drive', (close) => {
    let cid = drive.clientId, folder = drive.folderName;
    return h('div', { class: 'col' },
      h('p', { class: 'muted' }, 'Los proyectos se guardan como archivos .json en una carpeta de tu Google Drive. La app solo puede ver los archivos que ella misma crea.'),
      h('label', { class: 'stack' }, h('span', {}, 'ID de cliente OAuth'), text(cid, v => { cid = v; }, { placeholder: '1234…apps.googleusercontent.com' })),
      h('label', { class: 'stack' }, h('span', {}, 'Carpeta en Drive'), text(folder, v => { folder = v; })),
      h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Guardar automáticamente'), h('div', { class: 'ctl' }, toggle(localStorage.getItem(LS_AUTO) === '1', v => localStorage.setItem(LS_AUTO, v ? '1' : '0')))),
      h('p', { class: 'muted small' }, drive.connected ? 'Conectado.' : 'Sin conectar. Al guardar se abrirá la ventana de Google para dar permiso.'),
      h('details', {}, h('summary', {}, '¿Cómo obtengo el ID de cliente?'),
        h('ol', { class: 'small muted' },
          h('li', {}, 'Entra a console.cloud.google.com y crea un proyecto.'),
          h('li', {}, 'Activa "Google Drive API" (APIs y servicios › Biblioteca).'),
          h('li', {}, 'Configura la pantalla de consentimiento (tipo Externo) y agrégate como usuario de prueba.'),
          h('li', {}, 'Credenciales › Crear › ID de cliente OAuth › Aplicación web.'),
          h('li', {}, `En "Orígenes autorizados de JavaScript" agrega ${location.origin}`),
          h('li', {}, 'Copia el ID de cliente y pégalo aquí.'))),
      h('div', { class: 'btns' },
        drive.connected ? h('button', { class: 'btn', onclick: () => { drive.disconnect(); setSync(null); close(); toast('Desconectado de Drive'); } }, 'Desconectar') : null,
        h('button', { class: 'btn primary', onclick: () => {
          document.activeElement?.blur?.();
          setTimeout(() => {
            drive.clientId = cid; drive.folderName = folder;
            drive.preload().catch(() => {});
            close();
            toast(cid ? 'Listo. Usa "Guardar en Drive" en el menú.' : 'Drive desactivado');
          }, 0);
        } }, 'Guardar')));
  });
}

// ---------- encabezado ----------
$('#pname').addEventListener('change', e => { P.name = e.target.value.trim() || 'Proyecto'; e.target.value = P.name; commit(); });
$('#pname').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
$('#undo').append(icon('undo')); $('#redo').append(icon('redo')); $('#more').append(icon('more'));
$('#undo').addEventListener('click', undo);
$('#redo').addEventListener('click', redo);
$('#more').addEventListener('click', e => fileMenu(e.currentTarget));
$('#emptyBtn').addEventListener('click', newMuebleDialog);

document.addEventListener('keydown', e => {
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) || $('#modal').classList.contains('on');
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redo(); return; }
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); if (drive.configured) saveDrive(false); else { saveLocal(); toast('Guardado en este equipo'); } return; }
  if (typing || mod || tab !== 'design') return;
  if (e.key === 'r' || e.key === 'R') rotate(e.shiftKey ? -1 : 1);
  else if (e.key === 'f' || e.key === 'F') cycleFronts();
  else if (e.key === 'Escape') { sel = null; draw(); renderPanel(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') deleteSelection();
});

function deleteSelection() {
  if (!sel) return;
  const m = mueble(sel.mid), b = builds.get(sel.mid);
  const piece = sel.pid ? b.pieces.find(p => p.id === sel.pid) : null;
  const f = sel.nid ? find(m.root, sel.nid) : null;
  if (!f) return;
  if (piece && (piece.role === 'shelf' || piece.role === 'divider')) { removeSeparator(f.node, piece.sepIndex, b.layout.get(f.node.id).sep); sel = { mid: m.id, nid: f.node.id }; }
  else if (f.node.front) f.node.front = null;
  else if (f.node.split || f.node.rod) clearNode(f.node);
  else return;
  commit();
}

// ---------- inicio ----------
function start() {
  iso.vi = view.vi;
  let p = null;
  const last = localStorage.getItem(LS_LAST);
  if (last) p = safeJSON(localStorage.getItem(LS_P(last)));
  if (!p) {
    p = newProject('Mi primer proyecto');
    const m = newMueble(p, { template: 'bajo' });
    p.furniture.push(m); p.active = m.id;
  }
  try { openProject(p); } catch (e) { toast(e.message); openProject(newProject()); }
  setTab('design');
  drive.preload().catch(() => {});
  requestAnimationFrame(() => { iso.fit(); draw(); });
}
start();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js').catch(() => {});

// para depurar desde la consola
window.__muebles = { get P() { return P; }, iso, get builds() { return builds; }, get sel() { return sel; } };
