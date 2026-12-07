// Pequeñas utilidades de interfaz sin dependencias.

export const $ = (s, el = document) => el.querySelector(s);

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const k in props || {}) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}

const P = {
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  rotL: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  rotR: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  ghost: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M10.7 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.2M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.5-.6 4.9-1.4"/><path d="m2 2 20 20"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  ruler: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2"/>',
  fit: '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  all: '<rect x="2" y="6" width="6" height="12" rx="1"/><rect x="9" y="4" width="6" height="16" rx="1"/><rect x="16" y="8" width="6" height="10" rx="1"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  up: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>',
  folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>',
  file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><path d="M14 2v6h6"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  up1: '<path d="m18 15-6-6-6 6"/>', down1: '<path d="m6 9 6 6 6-6"/>',
  left1: '<path d="m15 18-6-6 6-6"/>', right1: '<path d="m9 18 6-6-6-6"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  shelf: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M4 9h16M4 15h16"/>',
  divider: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M12 3v18"/>',
  drawers: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M4 9h16M4 15h16M10 6h4M10 12h4M10 18h4"/>',
  rod: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M6 8h12"/><path d="M12 8v3l-3 3h6l-3-3"/>',
  door: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M15 11v2"/>',
};

export function icon(name, size = 20) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  s.innerHTML = P[name] || '';
  return s;
}

let toastTimer;
export function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}

// Ventana modal. content: nodo o función (close) => nodo
export function modal(title, content, { wide = false, onclose } = {}) {
  const root = $('#modal');
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    root.classList.remove('on'); root.replaceChildren(); document.removeEventListener('keydown', esc);
    onclose?.();
  };
  const esc = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc);
  const box = h('div', { class: 'sheet' + (wide ? ' wide' : '') },
    h('div', { class: 'sheet-h' }, h('b', {}, title), h('button', { class: 'ib', 'aria-label': 'Cerrar', onclick: close }, icon('x'))),
    h('div', { class: 'sheet-b' }, typeof content === 'function' ? content(close) : content));
  root.replaceChildren(h('div', { class: 'scrim', onclick: close }), box);
  root.classList.add('on');
  return close;
}

export function confirmBox(text, okLabel = 'Eliminar') {
  return new Promise(res => {
    let ok = false;
    modal('Confirmar', (c) => h('div', { class: 'col' },
      h('p', { class: 'muted' }, text),
      h('div', { class: 'btns' },
        h('button', { class: 'btn', onclick: c }, 'Cancelar'),
        h('button', { class: 'btn danger', onclick: () => { ok = true; c(); } }, okLabel))), { onclose: () => res(ok) });
  });
}

// Menú desplegable anclado a un botón
export function popMenu(anchor, items) {
  const root = $('#menu');
  const close = () => { root.classList.remove('on'); root.replaceChildren(); };
  const list = h('div', { class: 'menu-list' }, items.map(it => it === '-' ? h('hr') :
    h('button', { class: 'menu-it', disabled: it.disabled, onclick: () => { close(); it.run(); } }, icon(it.icon || 'file', 18), h('span', {}, it.label), it.hint ? h('small', {}, it.hint) : null)));
  root.replaceChildren(h('div', { class: 'scrim clear', onclick: close }), list);
  root.classList.add('on');
  const r = anchor.getBoundingClientRect();
  const w = 260;
  list.style.top = (r.bottom + 6) + 'px';
  list.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
}

// ---------- controles de formulario ----------
const parseNum = s => parseFloat(String(s).replace(',', '.'));
export const fmtIn = v => v == null ? '' : String(Math.round(v * 10) / 10).replace('.', ',');

export function num(value, onset, { min = 0, max = 100000, suffix = 'mm', placeholder } = {}) {
  const inp = h('input', {
    type: 'text', inputmode: 'decimal', value: fmtIn(value), placeholder: placeholder || '', enterkeyhint: 'done',
    onfocus: () => inp.select(),
    onkeydown: e => { if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.value = fmtIn(value); inp.blur(); } },
    onchange: () => {
      const v = parseNum(inp.value);
      if (!isFinite(v)) { inp.value = fmtIn(value); return; }
      const c = Math.max(min, Math.min(max, v));
      inp.value = fmtIn(c);
      onset(c);
    },
  });
  return h('span', { class: 'num' }, inp, suffix ? h('i', {}, suffix) : null);
}

export function text(value, onset, opts = {}) {
  const inp = h('input', { type: 'text', value: value || '', placeholder: opts.placeholder || '', onkeydown: e => { if (e.key === 'Enter') inp.blur(); }, onchange: () => onset(inp.value.trim()) });
  return inp;
}

export function seg(options, value, onset) {
  return h('div', { class: 'seg' }, options.map(([v, label, ic]) =>
    h('button', { class: v === value ? 'on' : '', type: 'button', onclick: () => { if (v !== value) onset(v); } }, ic ? icon(ic, 16) : null, label)));
}

export function select(options, value, onset) {
  const s = h('select', { onchange: () => onset(s.value) }, options.map(([v, label]) => h('option', { value: v, selected: v === value }, label)));
  return s;
}

export function toggle(checked, onset) {
  return h('label', { class: 'sw' }, h('input', { type: 'checkbox', checked, onchange: e => onset(e.target.checked) }), h('span'));
}

export function stepper(value, onset, min = 1, max = 30) {
  return h('div', { class: 'step' },
    h('button', { type: 'button', disabled: value <= min, onclick: () => onset(Math.max(min, value - 1)), 'aria-label': 'Menos' }, icon('minus', 16)),
    h('b', {}, value),
    h('button', { type: 'button', disabled: value >= max, onclick: () => onset(Math.min(max, value + 1)), 'aria-label': 'Más' }, icon('plus', 16)));
}

export const row = (label, ...ctrl) => h('div', { class: 'row' }, h('span', { class: 'lbl' }, label), h('div', { class: 'ctl' }, ...ctrl));
export const section = (title, ...kids) => h('section', { class: 'sec' }, title ? h('h3', {}, title) : null, ...kids);

export function download(name, data, type = 'application/json') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
