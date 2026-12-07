// Optimizador de cortes en guillotina (cortes de lado a lado, como en una seccionadora).
// Prueba varias heurísticas y se queda con la que usa menos planchas y deja el sobrante más concentrado.
// La plancha se dibuja con x = largo (veta) e y = ancho.

const ORDERS = [
  (a, b) => b.w * b.h - a.w * a.h,
  (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h,
  (a, b) => (b.w + b.h) - (a.w + a.h),
  (a, b) => b.h - a.h || b.w - a.w,
  (a, b) => b.w - a.w || b.h - a.h,
  (a, b) => Math.min(b.w, b.h) - Math.min(a.w, a.h) || b.w * b.h - a.w * a.h,
];
const FITS = ['baf', 'bssf', 'blsf'];
const SPLITS = ['slas', 'llas', 'sas', 'las', 'minas', 'maxas'];

function score(fit, f, w, h) {
  const dw = f.w - w, dh = f.h - h;
  if (fit === 'baf') return (f.w * f.h - w * h) * 1e4 + Math.min(dw, dh);
  if (fit === 'bssf') return Math.min(dw, dh) * 1e6 + Math.max(dw, dh);
  return Math.max(dw, dh) * 1e6 + Math.min(dw, dh);
}

function splitHorizontal(rule, f, w, h) {
  const dw = f.w - w, dh = f.h - h;
  switch (rule) {
    case 'slas': return dw <= dh;
    case 'llas': return dw > dh;
    case 'sas': return f.w <= f.h;
    case 'las': return f.w > f.h;
    case 'minas': return dh * w > dw * h ? false : true;
    default: return dh * w > dw * h;
  }
}

function run(parts, SW, SH, kerf, fit, rule) {
  const sheets = [];
  const newSheet = () => { const s = { free: [{ x: 0, y: 0, w: SW, h: SH }], placed: [], used: 0 }; sheets.push(s); return s; };
  for (const p of parts) {
    let best = null;
    const tryIn = (s) => {
      s.free.forEach((f, fi) => {
        const opts = p.rot && p.w !== p.h ? [[p.w, p.h, false], [p.h, p.w, true]] : [[p.w, p.h, false]];
        for (const [w, h, r] of opts) {
          if (w <= f.w + 1e-6 && h <= f.h + 1e-6) {
            const sc = score(fit, f, w, h);
            if (!best || sc < best.sc) best = { s, fi, w, h, r, sc };
          }
        }
      });
    };
    sheets.forEach(tryIn);
    if (!best) tryIn(newSheet());
    if (!best) continue; // no cabe (se filtra antes)
    const { s, fi, w, h, r } = best;
    const f = s.free[fi];
    s.free.splice(fi, 1);
    s.placed.push({ x: f.x, y: f.y, w, h, rot: r, part: p });
    s.used += w * h;
    const rw = f.w - w - kerf, bh = f.h - h - kerf;
    let R, B;
    if (splitHorizontal(rule, f, w, h)) {
      B = { x: f.x, y: f.y + h + kerf, w: f.w, h: bh };
      R = { x: f.x + w + kerf, y: f.y, w: rw, h };
    } else {
      R = { x: f.x + w + kerf, y: f.y, w: rw, h: f.h };
      B = { x: f.x, y: f.y + h + kerf, w, h: bh };
    }
    if (R.w > 0 && R.h > 0) s.free.push(R);
    if (B.w > 0 && B.h > 0) s.free.push(B);
  }
  return sheets;
}

// parts: [{ w: largo, h: ancho, rot: puede girar, ...datos }]
export function nest(parts, sheet, settings) {
  const trim = Math.max(0, +settings.trim || 0), kerf = Math.max(0, +settings.kerf || 0);
  const SW = sheet.L - 2 * trim, SH = sheet.W - 2 * trim;
  const fits = p => (p.w <= SW && p.h <= SH) || (p.rot && p.h <= SW && p.w <= SH);
  const ok = parts.filter(fits), bad = parts.filter(p => !fits(p));
  let best = null, bestFit = -1;
  for (const order of ORDERS) {
    const sorted = ok.slice().sort(order);
    for (const fit of FITS) for (const rule of SPLITS) {
      const sh = run(sorted, SW, SH, kerf, fit, rule);
      const fitness = sh.reduce((a, s) => a + (s.used / (SW * SH)) ** 2, 0);
      if (!best || sh.length < best.length || (sh.length === best.length && fitness > bestFit)) { best = sh; bestFit = fitness; }
    }
  }
  best ||= [];
  // la plancha más llena primero
  best.sort((a, b) => b.used - a.used);
  const area = sheet.L * sheet.W;
  const used = best.reduce((a, s) => a + s.used, 0);
  return {
    sheets: best.map(s => ({ placed: s.placed, used: s.used, util: s.used / area })),
    unplaced: bad, trim, kerf, L: sheet.L, W: sheet.W,
    util: best.length ? used / (best.length * area) : 0,
    area: used,
  };
}
