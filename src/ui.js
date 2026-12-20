// Small DOM + formatting helpers shared by every view.

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export const frag = (...kids) => { const f = document.createDocumentFragment(); append(f, kids); return f; };
export const svgIcon = (name, cls = '') => { const s = document.createElement('span'); s.style.display = 'contents'; s.innerHTML = icon(name, cls); return s.firstChild; };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- icons (stroke icons, 24px grid) ----------
const P = {
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14M15 6v14"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  magic: '<path d="m4 20 10-10M14 4l.9 2.1L17 7l-2.1.9L14 10l-.9-2.1L11 7l2.1-.9ZM19 11l.6 1.4L21 13l-1.4.6L19 15l-.6-1.4L17 13l1.4-.6Z"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  funnel: '<path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5L20 16M20 20v-4h-4"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  store: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6M3 10c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3M10 20v-5h4v5"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  crosshair: '<circle cx="12" cy="12" r="8"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  convert: '<path d="M4 7h13l-3-3M20 17H7l3 3"/>',
  board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 10v10"/>',
  cart: '<path d="M3 4h2l2.4 11h10.2L20 8H6.2"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6l1-7Z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.2 4.2-6.5 8-6.5s7 2.3 8 6.5"/>',
  dollar: '<path d="M12 3v18M16.5 7.5c-.7-1.4-2.4-2.3-4.5-2.3-2.6 0-4.5 1.4-4.5 3.3 0 4.6 9.5 2.4 9.5 7 0 2-2 3.3-4.8 3.3-2.3 0-4.2-1-4.9-2.6"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  chat: '<path d="M4 5h16v11H9l-5 4V5Z"/><path d="M8 9.5h8M8 12.5h5"/>',
  truck: '<path d="M2.5 6h11v10h-11zM13.5 9.5h4l3 3.2V16h-7"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  note: '<path d="M5 3.5h10l4 4v13H5z"/><path d="M14.5 3.5v4.5H19M8.5 12h7M8.5 15.5h5"/>',
  inbox: '<path d="M3.5 13.5 6 5h12l2.5 8.5V19h-17z"/><path d="M3.5 13.5h5l1.2 2.5h4.6l1.2-2.5h5"/>',
  tag: '<path d="M3.5 12.2V4h8.2l8.8 8.8-8.2 8.2z"/><circle cx="8" cy="8.5" r="1.6"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  pulse: '<path d="M3 13h4l2.5-6 4 11 2.5-5H21"/>',
  route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="1.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  megaphone: '<path d="M3 10v4a1 1 0 0 0 1 1h2l5 4V5L6 9H4a1 1 0 0 0-1 1z"/><path d="M15 8.5a4 4 0 0 1 0 7"/><path d="M18 6a7.5 7.5 0 0 1 0 12"/>',
  postcard: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M13 8v8"/><path d="M16 8.5h2.5v3H16z"/><path d="M5.5 10h5M5.5 13h5"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  ff: '<path d="M4 5v14l8-7zM12 5v14l8-7z"/>',
  pie: '<path d="M11 3.5a8.5 8.5 0 1 0 9.5 9.5H11z"/><path d="M14 2.8a8 8 0 0 1 7.2 7.2H14z"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  flat: '<path d="M5 12h14M15 8l4 4-4 4"/>',
  sparkle: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M19 16v4M17 18h4"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  more: '<circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/>',
  square: '<rect x="4.5" y="4.5" width="15" height="15" rx="2.5"/>',
  checksq: '<rect x="4.5" y="4.5" width="15" height="15" rx="2.5"/><path d="m8.5 12.2 2.5 2.5 4.8-5"/>',
  activity: '<path d="M4 6h3M4 12h3M4 18h3M10 6h10M10 12h10M10 18h6"/>',
  log: '<path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="9.5"/>',
  gauge: '<path d="M3.5 17a8.5 8.5 0 1 1 17 0"/><path d="m12 17 4.2-5.2"/><circle cx="12" cy="17" r="1.3" fill="currentColor"/><path d="M6.2 11.2l1.2.8M12 6v1.5M17.8 11.2l-1.2.8"/>',
  news: '<path d="M4 5h12.5v14H6a2 2 0 0 1-2-2z"/><path d="M16.5 9H20v8a2 2 0 0 1-2 2h-1.5"/><path d="M7.5 9h5.5M7.5 12.5h5.5M7.5 16h3.5"/>',
};
export function icon(name, cls = '') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
}
export const ic = (name) => h('span', { style: 'display:contents', html: icon(name) });

// ---------- formatting ----------
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });
export const money = (n) => usd0.format(n || 0);
export const money2 = (n) => usd2.format(n || 0);
export function moneyK(n) {
  n = n || 0;
  if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.0+$/, '') + 'M';
  if (Math.abs(n) >= 1e4) return '$' + Math.round(n / 1e3) + 'k';
  if (Math.abs(n) >= 1e3) return '$' + (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
  return '$' + Math.round(n);
}
export const num = (n) => (n || 0).toLocaleString('en-US');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function parseDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function fmtDate(s, withYear = true) {
  if (!s) return '—';
  const d = parseDate(s);
  return `${MON[d.getMonth()]} ${d.getDate()}${withYear ? ', ' + d.getFullYear() : ''}`;
}
export function todayISO() { const d = new Date(); return toISO(d); }
export function toISO(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 86400000); }
export function addDays(s, n) { const d = parseDate(s); d.setDate(d.getDate() + n); return toISO(d); }
export function ago(s) {
  if (!s) return 'never';
  const d = daysBetween(s, todayISO());
  if (d < 0) { const f = -d; return f === 1 ? 'tomorrow' : f < 30 ? `in ${f}d` : `in ${Math.round(f / 30)}mo`; }
  if (d === 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 45) return `${d}d ago`;
  if (d < 365) return `${Math.round(d / 30.4)}mo ago`;
  const y = d / 365; return `${y.toFixed(y < 2 ? 1 : 0).replace(/\.0$/, '')}y ago`;
}
export const miles = (m) => (m < 10 ? m.toFixed(1) : Math.round(m)) + ' mi';
export const initials = (s) => s.replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const AV = ['#e2582c', '#d99a00', '#2f9e5b', '#1f8fa6', '#3b6fd1', '#7a5bd6', '#c2477f', '#c43c32', '#1c9488', '#5262c9', '#6f9a1c', '#b8642a'];
export function hue(s) { let x = 0; for (const c of s) x = (x * 31 + c.charCodeAt(0)) >>> 0; return AV[x % AV.length]; }
export function avatar(name, cls = '') {
  return h('div', { class: 'avatar ' + cls, style: `--av:${hue(name)}` }, initials(name));
}

// Brand colours used for chips and map markers.
export const BRAND_COLORS = {
  Milwaukee: '#e5262f', DeWalt: '#f5b400', Makita: '#00a0a8', Bosch: '#2f6fd6', Hilti: '#c8102e', 'Ingersoll Rand': '#d94f1e',
  Quincy: '#2e7d32', 'California Air Tools': '#1e88e5', 'Campbell Hausfeld': '#d32f2f', Bostitch: '#ffb300', 'Lincoln Electric': '#d22630',
  Miller: '#0b5fa5', Graco: '#3b5ba5', 'Klein Tools': '#f28c28', Stanley: '#ffcc00', Ridgid: '#e65100', Generac: '#ff7a00', Honda: '#cc0000',
  '3M': '#ff0000', 'Simpson Strong-Tie': '#3c8d2f', Diablo: '#d81b60', Norton: '#1565c0',
  'Simpson Cleaning': '#0057a8', 'Kärcher': '#ffd400', Champion: '#c8a200', Vestil: '#2b4c9a', Magliner: '#8a8f99', 'Harper Trucks': '#d0342c',
  'Little Giant': '#1d6f42', Wesco: '#e86b1c',
};
export const brandColor = (b) => BRAND_COLORS[b] || '#8a93a6';
export const brandChip = (b, extra) => h('span', { class: 'chip' }, h('span', { class: 'sw', style: { background: brandColor(b) } }), b, extra ? h('span', { class: 'faint' }, extra) : null);
export const STATUS_LABEL = { active: 'Active', cooling: 'Cooling', lapsed: 'Lapsed', new: 'New · no orders yet' };
export const statusChip = (s) => h('span', { class: 'chip ' + ({ active: 'good', cooling: 'warn', lapsed: 'bad', new: 'info' }[s]) }, h('span', { class: 'dot ' + s, style: 'box-shadow:none;width:6px;height:6px' }), STATUS_LABEL[s]);

// ---------- toast ----------
export function toast(msg, iconName = 'check', action = null) {
  const root = document.getElementById('toast-root');
  const t = h('div', { class: 'toast' }, ic(iconName), h('span', null, msg),
    action ? h('button', { class: 'toast-act', onclick: () => { t.remove(); action.run(); } }, action.label) : null);
  root.append(t);
  const life = action ? 5200 : 2400;
  setTimeout(() => { t.style.transition = 'opacity .3s, transform .3s'; t.style.opacity = '0'; t.style.transform = 'translateY(6px)'; }, life);
  setTimeout(() => t.remove(), life + 400);
}

// ---------- time helpers for activities + to-dos ----------
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function fmtTime(at) {
  if (!at || at.length < 16) return '';
  let hh = Number(at.slice(11, 13)); const mm = at.slice(14, 16);
  const ap = hh >= 12 ? 'PM' : 'AM'; hh = hh % 12 || 12;
  return `${hh}:${mm} ${ap}`;
}
export function fmtWhen(at) {
  const day = at.slice(0, 10);
  const d = daysBetween(day, todayISO());
  const t = fmtTime(at);
  if (d === 0) return `Today ${t}`;
  if (d === 1) return `Yesterday ${t}`;
  if (d > 1 && d < 7) return `${DOW[parseDate(day).getDay()]} ${t}`;
  return fmtDate(day, d > 300);
}
export function dueLabel(due) {
  const d = daysBetween(todayISO(), due);
  if (d < 0) return { t: `${-d}d overdue`, k: 'over' };
  if (d === 0) return { t: 'Today', k: 'today' };
  if (d === 1) return { t: 'Tomorrow', k: 'soon' };
  if (d < 7) return { t: DOW[parseDate(due).getDay()], k: 'week' };
  return { t: fmtDate(due, false), k: 'later' };
}

// ---------- tags + performance chips ----------
export const TAG_COLORS = ['blue', 'orange', 'aqua', 'yellow', 'magenta', 'green', 'violet', 'red', 'gray'];
export const tagChip = (t, opts = {}) => h(opts.onclick ? 'button' : 'span', { class: 'tag' + (opts.sm ? ' sm' : '') + (opts.on ? ' on' : ''), style: `--tg:var(--c-${t.color || 'gray'})`, onclick: opts.onclick || null, title: t.about || null }, t.name, opts.count != null ? h('b', null, opts.count) : null);
const SEG_ICON = { grower: 'up', steady: 'flat', shrinker: 'down', new: 'sparkle', lapsed: 'x' };
const SEG_LABEL = { grower: 'Growing', steady: 'Steady', shrinker: 'Shrinking', new: 'New', lapsed: 'Lapsed' };
export function segChip(seg, change) {
  const showPct = change != null && ['grower', 'steady', 'shrinker'].includes(seg);
  return h('span', { class: 'seg-chip s-' + seg, title: 'Last 6 months vs the same months a year ago' }, ic(SEG_ICON[seg]), SEG_LABEL[seg],
    showPct ? h('span', { class: 'pct' }, `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(Math.round(change * 100))}%`) : null);
}

// ---------- overlays: drawer + modal ----------
const stack = [];
export function closeTop() { const top = stack.pop(); if (top) top.close(true); return !!top; }
export function hasOverlay() { return stack.length > 0; }

export function openDrawer(build) {
  const root = document.getElementById('drawer-root');
  closeDrawer();
  const scrim = h('div', { class: 'scrim', onclick: () => closeDrawer() });
  const panel = h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true' });
  const entry = { kind: 'drawer', close: () => { scrim.remove(); panel.remove(); } };
  stack.push(entry);
  root.append(scrim, panel);
  const render = () => { panel.replaceChildren(build(render)); };
  render();
  entry.render = render;
  return entry;
}
export function closeDrawer() {
  for (let i = stack.length - 1; i >= 0; i--) if (stack[i].kind === 'drawer') { stack[i].close(); stack.splice(i, 1); }
}
export function rerenderDrawer() { const d = stack.find((s) => s.kind === 'drawer'); if (d && d.render) d.render(); }

export function openModal(title, body, { wide = false, onClose } = {}) {
  const root = document.getElementById('modal-root');
  const wrap = h('div', { class: 'modal-wrap' });
  const scrim = h('div', { class: 'scrim', style: 'z-index:60', onclick: () => close() });
  const box = h('div', { class: 'modal', style: wide ? 'width:min(760px,100%)' : '' },
    h('div', { class: 'modal-head' }, h('h2', null, title), h('button', { class: 'btn ghost sm icon x', onclick: () => close(), 'aria-label': 'Close' }, ic('x'))),
    h('div', { class: 'modal-body' }, body));
  wrap.append(box);
  root.append(scrim, wrap);
  const entry = { kind: 'modal', close: () => { scrim.remove(); wrap.remove(); onClose && onClose(); } };
  stack.push(entry);
  function close() { const i = stack.indexOf(entry); if (i >= 0) stack.splice(i, 1); entry.close(); }
  setTimeout(() => { const f = box.querySelector('input,select,textarea'); f && f.focus(); }, 30);
  return { close, box };
}
export function pushOverlay(entry) { stack.push(entry); }
export function removeOverlay(entry) { const i = stack.indexOf(entry); if (i >= 0) stack.splice(i, 1); }

export function confirmDialog(title, text, okLabel = 'Delete') {
  return new Promise((resolve) => {
    let done = false;
    const m = openModal(title, h('div', null,
      h('p', { class: 'muted', style: 'margin:0' }, text),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn ghost', onclick: () => { done = true; m.close(); resolve(false); } }, 'Cancel'),
        h('button', { class: 'btn primary', onclick: () => { done = true; m.close(); resolve(true); } }, okLabel))), { onClose: () => { if (!done) resolve(false); } });
  });
}

export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
