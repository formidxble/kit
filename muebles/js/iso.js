// Vista isométrica en canvas 2D. Las piezas son cajas alineadas a los ejes, así que se
// ordenan con el eje que las separa (orden topológico) y se pintan de atrás hacia adelante.

export const VIEWS = [[1, -1], [1, 1], [-1, 1], [-1, -1]]; // dirección horizontal de la cámara (x, y)
export const VIEW_NAMES = ['Frente · derecha', 'Atrás · derecha', 'Atrás · izquierda', 'Frente · izquierda'];
const K = Math.sqrt(3) / 2;

// ---------- color ----------
const hex = c => { c = c.replace('#', ''); if (c.length === 3) c = [...c].map(x => x + x).join(''); const n = parseInt(c, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const css = ([r, g, b], a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const luminance = c => { const [r, g, b] = hex(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const shadeCache = new Map();
function shades(color) {
  let s = shadeCache.get(color);
  if (s) return s;
  const c = hex(color), W = [255, 255, 255], B = [0, 0, 0];
  const L = luminance(color);
  s = { top: css(mix(c, W, 0.16)), front: css(c), side: css(mix(c, B, 0.16)), edge: L > 0.45 ? css(mix(c, B, 0.5)) : css(mix(c, W, 0.32)), ink: L > 0.5 ? '#222' : '#f4f4f4' };
  shadeCache.set(color, s);
  return s;
}

function inPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function distSeg(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

export class Iso {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.vi = 0; this.scale = 0.3; this.panX = 0; this.panY = 0;
    this.items = []; this.order = []; this.spaces = []; this.groups = [];
    this.w = 1; this.h = 1; this.dpr = 1;
  }

  get ab() { return VIEWS[this.vi]; }
  P(x, y, z) { const [a, b] = this.ab; return [(-b * x + a * y) * K, (a * x + b * y) / 2 - z]; }
  S([X, Y]) { return [this.w / 2 + this.panX + X * this.scale, this.h / 2 + this.panY + Y * this.scale]; }
  unS(sx, sy) { return [(sx - this.w / 2 - this.panX) / this.scale, (sy - this.h / 2 - this.panY) / this.scale]; }
  // píxeles de pantalla por mm a lo largo de un eje del mundo
  axisDir(axis) {
    const o = this.P(0, 0, 0), e = this.P(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
    return [(e[0] - o[0]) * this.scale, (e[1] - o[1]) * this.scale];
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (w !== this.w || h !== this.h || dpr !== this.dpr) {
      this.w = w; this.h = h; this.dpr = dpr;
      this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
      return true;
    }
    return false;
  }

  // items: [{ id, box:[x0,y0,z0,x1,y1,z1], color, front, ... }]; spaces: [{ nid, mid, box }]; groups: muebles con offset
  setScene(items, spaces, groups) {
    this.items = items; this.spaces = spaces; this.groups = groups;
    this.prepare();
  }

  prepare() {
    const [a, b] = this.ab;
    const dx = this.P(1, 0, 0), dy = this.P(0, 1, 0);
    const N = [[-dx[1], dx[0]], [-dy[1], dy[0]], [1, 0]];
    for (const it of this.items) {
      const [x0, y0, z0, x1, y1, z1] = it.box;
      const P = (x, y, z) => this.P(x, y, z);
      const xf = a > 0 ? x1 : x0, yf = b > 0 ? y1 : y0;
      it.fTop = [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)];
      it.fX = [P(xf, y0, z0), P(xf, y1, z0), P(xf, y1, z1), P(xf, y0, z1)];
      it.fY = [P(x0, yf, z0), P(x1, yf, z0), P(x1, yf, z1), P(x0, yf, z1)];
      const corners = [];
      for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) corners.push(P(x, y, z));
      it.iv = N.map(n => { let lo = Infinity, hi = -Infinity; for (const c of corners) { const d = c[0] * n[0] + c[1] * n[1]; if (d < lo) lo = d; if (d > hi) hi = d; } return [lo, hi]; });
      it.depth = a * (x0 + x1) / 2 + b * (y0 + y1) / 2 + (z0 + z1) / 2;
      it.corners = corners;
    }
    for (const s of this.spaces) {
      const [x0, y0, z0, x1, y1, z1] = [s.box.x0, s.box.y0, s.box.z0, s.box.x1, s.box.y1, s.box.z1];
      const yf = b > 0 ? y1 : y0;
      s.face = [this.P(x0, yf, z0), this.P(x1, yf, z0), this.P(x1, yf, z1), this.P(x0, yf, z1)];
    }
    this.sort();
  }

  sort() {
    const [a, b] = this.ab, items = this.items, n = items.length, e = 0.01, ei = 0.3;
    const adj = Array.from({ length: n }, () => []), indeg = new Array(n).fill(0);
    const before = (A, B) => { // ¿A se pinta antes que B? 1 sí, -1 no, 0 desconocido
      const p = A.box, q = B.box;
      if (p[3] <= q[0] + e) return a > 0 ? 1 : -1;
      if (q[3] <= p[0] + e) return a > 0 ? -1 : 1;
      if (p[4] <= q[1] + e) return b > 0 ? 1 : -1;
      if (q[4] <= p[1] + e) return b > 0 ? -1 : 1;
      if (p[5] <= q[2] + e) return 1;
      if (q[5] <= p[2] + e) return -1;
      return 0;
    };
    for (let i = 0; i < n; i++) {
      const A = items[i];
      for (let j = i + 1; j < n; j++) {
        const B = items[j];
        let ov = true;
        for (let k = 0; k < 3; k++) if (A.iv[k][1] <= B.iv[k][0] + ei || B.iv[k][1] <= A.iv[k][0] + ei) { ov = false; break; }
        if (!ov) continue;
        let o = before(A, B);
        if (!o) o = A.depth <= B.depth ? 1 : -1;
        if (o > 0) { adj[i].push(j); indeg[j]++; } else { adj[j].push(i); indeg[i]++; }
      }
    }
    const done = new Array(n).fill(false), out = [];
    for (let c = 0; c < n; c++) {
      let pick = -1;
      for (let i = 0; i < n; i++) if (!done[i] && indeg[i] === 0 && (pick < 0 || items[i].depth < items[pick].depth)) pick = i;
      if (pick < 0) for (let i = 0; i < n; i++) if (!done[i] && (pick < 0 || items[i].depth < items[pick].depth)) pick = i; // ciclo: rompe por profundidad
      done[pick] = true; out.push(items[pick]);
      for (const j of adj[pick]) indeg[j]--;
    }
    this.order = out;
  }

  bounds() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const it of this.items) for (const [x, y] of it.corners) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (!isFinite(x0)) return null;
    return { x0, y0, x1, y1 };
  }

  // encuadra todo dejando lugar arriba (fichas) y abajo (barra de vista)
  fit(pad = { t: 70, b: 86, l: 56, r: 56 }) {
    this.resize();
    const b = this.bounds();
    if (!b) return;
    const bw = Math.max(1, b.x1 - b.x0), bh = Math.max(1, b.y1 - b.y0);
    const aw = Math.max(40, this.w - pad.l - pad.r), ah = Math.max(40, this.h - pad.t - pad.b);
    this.scale = Math.max(0.02, Math.min(aw / bw, ah / bh, 2));
    this.panX = (pad.l - pad.r) / 2 - ((b.x0 + b.x1) / 2) * this.scale;
    this.panY = (pad.t - pad.b) / 2 - ((b.y0 + b.y1) / 2) * this.scale;
  }

  zoomAt(sx, sy, f) {
    const ns = Math.max(0.02, Math.min(6, this.scale * f));
    const [X, Y] = this.unS(sx, sy);
    this.scale = ns;
    this.panX = sx - this.w / 2 - X * ns;
    this.panY = sy - this.h / 2 - Y * ns;
  }

  visible(it, st) { return !(it.front && st.fronts === 'hidden'); }

  // Devuelve { piece } o { space } bajo el punto (px de pantalla).
  pick(sx, sy, st, touch = false) {
    const [X, Y] = this.unS(sx, sy);
    const hit = it => inPoly(X, Y, it.fTop) || inPoly(X, Y, it.fX) || inPoly(X, Y, it.fY);
    let piece = null, ghostFront = null;
    for (let i = this.order.length - 1; i >= 0; i--) {
      const it = this.order[i];
      if (!this.visible(it, st) || !hit(it)) continue;
      if (it.front && st.fronts === 'ghost') { ghostFront ||= it; continue; }
      piece = it; break;
    }
    if (piece?.front) return { piece };
    let space = null;
    for (const s of this.spaces) if (inPoly(X, Y, s.face)) { space = s; break; }
    const own = piece && space && piece.nid === space.nid && (piece.role === 'rod' || piece.role.startsWith('drawer'));
    if (own) return { piece };
    // repisas y divisiones: zona táctil más ancha alrededor del canto delantero (solo vistas de frente)
    if (this.ab[1] < 0) {
      const tol = (touch ? 16 : 7) / this.scale;
      let sep = null, sd = Infinity;
      for (const it of this.order) {
        if (it.role !== 'shelf' && it.role !== 'divider') continue;
        const f = it.fY;
        const m = it.role === 'shelf'
          ? [[(f[0][0] + f[3][0]) / 2, (f[0][1] + f[3][1]) / 2], [(f[1][0] + f[2][0]) / 2, (f[1][1] + f[2][1]) / 2]]
          : [[(f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2], [(f[3][0] + f[2][0]) / 2, (f[3][1] + f[2][1]) / 2]];
        const d = distSeg(X, Y, m[0], m[1]);
        if (d < tol && d < sd) { sd = d; sep = it; }
      }
      if (sep) return { piece: sep };
    }
    if (space) return { space };
    if (piece) return { piece };
    if (ghostFront) return { piece: ghostFront };
    return null;
  }

  // ---------- dibujo ----------
  poly(pts) {
    const c = this.ctx;
    c.beginPath();
    pts.forEach((p, i) => { const [x, y] = this.S(p); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.closePath();
  }

  draw(st) {
    this.resize();
    const c = this.ctx, [a, b] = this.ab;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.lineJoin = 'round';

    // sombra en el piso
    for (const g of this.groups) {
      const { ox, W, D } = g, o = 14;
      c.fillStyle = 'rgba(0,0,0,.35)';
      this.poly([this.P(ox - o, -o, 0), this.P(ox + W + o, -o, 0), this.P(ox + W + o, D + o, 0), this.P(ox - o, D + o, 0)]);
      c.fill();
    }

    const selId = st.selPiece, hovId = st.hoverPiece;
    for (const it of this.order) {
      if (!this.visible(it, st)) continue;
      const sh = shades(it.color);
      const ghost = it.front && st.fronts === 'ghost';
      c.globalAlpha = ghost ? 0.16 : (st.dim && !it.focus ? 0.35 : 1);
      c.lineWidth = 1;
      for (const [f, fill] of [[it.fTop, sh.top], [it.fX, sh.side], [it.fY, sh.front]]) {
        this.poly(f); c.fillStyle = fill; c.fill();
      }
      c.globalAlpha = ghost ? 0.55 : (st.dim && !it.focus ? 0.35 : 1);
      c.strokeStyle = sh.edge;
      for (const f of [it.fTop, it.fX, it.fY]) { this.poly(f); c.stroke(); }
      if (it.front && b < 0) this.decorate(it, sh, ghost);
      c.globalAlpha = 1;
      // resaltado dentro del orden de pintado: respeta lo que tapa a la pieza
      const isSel = it.id === selId || (st.selNode && it.nid === st.selNode && it.front && st.fronts !== 'hidden');
      const isHov = it.id === hovId && !isSel;
      if (isSel || isHov) {
        c.lineWidth = isSel ? 2 : 1.5;
        c.strokeStyle = isSel ? '#0a84ff' : 'rgba(10,132,255,.6)';
        c.fillStyle = isSel ? 'rgba(10,132,255,.28)' : 'rgba(10,132,255,.10)';
        for (const f of [it.fTop, it.fX, it.fY]) { this.poly(f); c.fill(); c.stroke(); }
      }
    }

    // espacios
    const sp = s => {
      if (!s) return;
      this.poly(s.face);
      c.fillStyle = s === st.selSpaceObj ? 'rgba(10,132,255,.22)' : 'rgba(10,132,255,.10)';
      c.fill();
      c.setLineDash([5, 4]); c.lineWidth = 1.5; c.strokeStyle = '#0a84ff'; c.stroke(); c.setLineDash([]);
    };
    sp(st.hoverSpaceObj !== st.selSpaceObj ? st.hoverSpaceObj : null);
    sp(st.selSpaceObj);

    // contorno punteado de la selección por encima, por si está tapada
    for (const it of this.order) {
      if (it.id !== selId || !this.visible(it, st)) continue;
      c.setLineDash([4, 4]); c.lineWidth = 1; c.strokeStyle = 'rgba(10,132,255,.7)';
      for (const f of [it.fTop, it.fX, it.fY]) { this.poly(f); c.stroke(); }
      c.setLineDash([]);
    }

    if (st.labels) this.drawLabels(st);
    if (st.dims) for (const g of this.groups) this.drawDims(g);
    if (st.drag) this.drawDrag(st.drag);
  }

  // tirador y símbolo de apertura en la cara frontal
  decorate(it, sh, ghost) {
    const c = this.ctx, [x0, y0, z0, x1, , z1] = it.box, y = y0;
    const w = x1 - x0, h = z1 - z0;
    if (it.role === 'door' && !ghost) {
      // líneas de apertura: desde las esquinas del lado de la bisagra al centro del lado opuesto
      const hx = it.hinge === 'right' ? x1 : x0, ox = it.hinge === 'right' ? x0 : x1;
      c.save();
      c.setLineDash([6, 5]); c.lineWidth = 1; c.strokeStyle = sh.edge; c.globalAlpha = 0.5;
      c.beginPath();
      const p1 = this.S(this.P(hx, y, z1)), p2 = this.S(this.P(ox, y, (z0 + z1) / 2)), p3 = this.S(this.P(hx, y, z0));
      c.moveTo(...p1); c.lineTo(...p2); c.lineTo(...p3); c.stroke();
      c.restore();
    }
    if (!it.handle) return;
    let a, bpt;
    if (it.handle === 'door') {
      const len = Math.min(160, h * 0.4), hx = it.hinge === 'right' ? x0 + 35 : x1 - 35;
      const zc = z0 + h / 2 > 1100 ? z0 + Math.min(h / 2, 80 + len / 2) : z1 - Math.min(h / 2, 80 + len / 2);
      a = [hx, y, zc - len / 2]; bpt = [hx, y, zc + len / 2];
    } else {
      const len = Math.min(w * 0.5, w > 600 ? 192 : 128), zc = z1 - Math.min(h / 2, 45);
      a = [x0 + w / 2 - len / 2, y, zc]; bpt = [x0 + w / 2 + len / 2, y, zc];
    }
    c.lineCap = 'round';
    c.lineWidth = Math.max(2, 10 * this.scale);
    c.strokeStyle = ghost ? 'rgba(160,160,160,.6)' : (luminance(it.color) > 0.5 ? '#3b3d42' : '#c9ccd1');
    c.beginPath(); c.moveTo(...this.S(this.P(...a))); c.lineTo(...this.S(this.P(...bpt))); c.stroke();
    c.lineCap = 'butt';
  }

  pill(x, y, text, opt = {}) {
    const c = this.ctx;
    c.font = `${opt.bold ? 600 : 500} ${opt.size || 11}px -apple-system,system-ui,sans-serif`;
    const w = c.measureText(text).width + 10, h = (opt.size || 11) + 7;
    c.fillStyle = opt.bg || 'rgba(20,20,22,.82)';
    c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); c.fill();
    c.fillStyle = opt.fg || '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, x, y + 0.5);
    return w;
  }

  drawLabels(st) {
    for (const s of this.spaces) {
      if (s.hidden) continue;
      const pts = s.face.map(p => this.S(p));
      const cx = pts.reduce((a, p) => a + p[0], 0) / 4, cy = pts.reduce((a, p) => a + p[1], 0) / 4;
      const wpx = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), hpx = Math.abs(pts[3][1] - pts[0][1]);
      if (wpx < 64 || hpx < 22) continue;
      this.pill(cx, cy, s.label, { bg: s.nid === st.selNode ? '#0a84ff' : 'rgba(20,20,22,.7)' });
    }
  }

  dimLine(p1, p2, text, side) {
    const c = this.ctx;
    const A = this.S(this.P(...p1)), B = this.S(this.P(...p2));
    let dx = B[0] - A[0], dy = B[1] - A[1];
    const len = Math.hypot(dx, dy);
    if (len < 30) return;
    let nx = -dy / len, ny = dx / len;
    if (nx * side[0] + ny * side[1] < 0) { nx = -nx; ny = -ny; }
    const off = 22;
    const a = [A[0] + nx * off, A[1] + ny * off], b = [B[0] + nx * off, B[1] + ny * off];
    c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 1;
    c.beginPath();
    c.moveTo(A[0] + nx * 6, A[1] + ny * 6); c.lineTo(a[0] + nx * 5, a[1] + ny * 5);
    c.moveTo(B[0] + nx * 6, B[1] + ny * 6); c.lineTo(b[0] + nx * 5, b[1] + ny * 5);
    c.moveTo(...a); c.lineTo(...b); c.stroke();
    // marcas
    c.fillStyle = 'rgba(255,255,255,.7)';
    for (const p of [a, b]) { c.beginPath(); c.arc(p[0], p[1], 2, 0, 7); c.fill(); }
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    let ang = Math.atan2(dy, dx);
    if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
    c.save(); c.translate(mx, my); c.rotate(ang);
    this.pill(0, 0, text, { size: 11, bold: true, bg: 'rgba(0,0,0,.75)' });
    c.restore();
  }

  drawDims(g) {
    const [a, b] = this.ab, { ox, W, H, D } = g;
    const fy = b < 0 ? 0 : D, sx = a > 0 ? ox + W : ox;
    const cen = this.S(this.P(ox + W / 2, D / 2, H / 2));
    const side = (p1, p2) => { const A = this.S(this.P(...p1)), B = this.S(this.P(...p2)); return [(A[0] + B[0]) / 2 - cen[0], (A[1] + B[1]) / 2 - cen[1]]; };
    const wx = [[ox, fy, 0], [ox + W, fy, 0]];
    this.dimLine(...wx, fmtmm(W), side(...wx));
    const dy = [[sx, 0, 0], [sx, D, 0]];
    this.dimLine(...dy, fmtmm(D), side(...dy));
    // alto en la arista vertical más a la izquierda en pantalla
    let best = null;
    for (const x of [ox, ox + W]) for (const y of [0, D]) { const p = this.P(x, y, 0); if (!best || p[0] < best.p[0]) best = { x, y, p }; }
    const hz = [[best.x, best.y, 0], [best.x, best.y, H]];
    this.dimLine(...hz, fmtmm(H), [-1, 0]);
    if (g.label) {
      const top = this.S(this.P(ox + W / 2, D / 2, H));
      this.pill(top[0], top[1] - 26, g.label, { size: 12, bold: true, bg: g.active ? '#0a84ff' : 'rgba(40,40,44,.9)' });
    }
  }

  drawDrag(d) {
    const [x, y] = d.at;
    this.pill(x, y - 28, d.text, { size: 13, bold: true, bg: '#0a84ff' });
  }
}

const fmtmm = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
