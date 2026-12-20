// Small, dependency-free charts: monthly bars, sparklines, a stacked share
// bar and diverging "movers" bars. One shared hover tooltip.
import { h, moneyK } from './ui.js?v=fd59c25f';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (iso, withYear = false) => { const [y, m] = iso.split('-').map(Number); return MON[m - 1] + (withYear ? ` ’${String(y).slice(2)}` : ''); };

// ---------- tooltip ----------
let tipEl = null;
export function showTip(e, ...content) {
  if (!tipEl) { tipEl = h('div', { class: 'viz-tip' }); document.body.append(tipEl); }
  tipEl.replaceChildren(...content);
  tipEl.style.display = 'block';
  const r = tipEl.getBoundingClientRect();
  let x = e.clientX + 14, y = e.clientY - r.height - 12;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
  if (y < 8) y = e.clientY + 16;
  tipEl.style.left = x + 'px';
  tipEl.style.top = y + 'px';
}
export function hideTip() { if (tipEl) tipEl.style.display = 'none'; }
const tipRow = (label, value) => h('div', { class: 'tr' }, h('span', null, label), h('b', null, value));

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/**
 * Monthly bar chart. values/labels oldest → newest; the last bar is the
 * month in progress and is drawn hatched.
 */
export function barChart(values, labels, { height = 170, fmt = moneyK, partialLast = true, compare = null, unit = 'Revenue', labelFmt = null, compareLabel = 'Same month last year' } = {}) {
  const max = niceMax(Math.max(...values, ...(compare || []), 1));
  const ticks = [max, max / 2, 0];
  const n = values.length;
  const every = n > 18 ? 3 : n > 9 ? 2 : 1;
  const plot = h('div', { class: 'bc-plot', style: `height:${height}px` },
    ticks.map((t) => h('div', { class: 'bc-grid', style: `bottom:${(t / max) * 100}%` }, h('span', null, fmt(t)))),
    h('div', { class: 'bc-bars' }, values.map((v, i) => {
      const partial = partialLast && i === n - 1;
      const bar = h('div', { class: 'bc-col' + (partial ? ' partial' : '') },
        h('div', { class: 'bc-bar', style: `height:${Math.max(v > 0 ? 1.5 : 0, (v / max) * 100)}%` }));
      bar.addEventListener('pointermove', (e) => showTip(e,
        h('div', { class: 'th' }, (labelFmt ? labelFmt(labels[i], true) : monthName(labels[i], true)) + (partial ? (labelFmt ? ' · so far' : ' · month to date') : '')),
        tipRow(unit, fmt(v)),
        compare ? tipRow(compareLabel, fmt(compare[i])) : null));
      bar.addEventListener('pointerleave', hideTip);
      return bar;
    })));
  const axis = h('div', { class: 'bc-axis' }, labels.map((l, i) => h('span', null, i % every === (n - 1) % every ? (labelFmt ? labelFmt(l, false) : monthName(l, l.slice(5, 7) === '01' || i === n - 1)) : '')));
  return h('div', { class: 'bar-chart' }, plot, axis);
}

/** Tiny trend line (no axes). Values oldest → newest. */
export function sparkline(values, { w = 92, h: ht = 26, cls = '' } = {}) {
  const max = Math.max(...values, 1);
  const n = values.length;
  const pts = values.map((v, i) => [((i / (n - 1)) * (w - 4) + 2).toFixed(1), (ht - 3 - (v / max) * (ht - 6)).toFixed(1)]);
  const line = pts.map((p) => p.join(',')).join(' ');
  const area = `2,${ht - 1} ${line} ${w - 2},${ht - 1}`;
  const last = pts[n - 1];
  const svg = `<svg class="spark ${cls}" viewBox="0 0 ${w} ${ht}" width="${w}" height="${ht}" aria-hidden="true"><polygon points="${area}" class="sp-area"/><polyline points="${line}" class="sp-line"/><circle cx="${last[0]}" cy="${last[1]}" r="2.4" class="sp-dot"/></svg>`;
  return h('span', { class: 'spark-wrap', html: svg });
}

/** Mini monthly bars for cards and tables, with hover values. */
export function miniBars(values, labels, { w = 160, h: ht = 34, fmt = moneyK } = {}) {
  const max = Math.max(...values, 1);
  const wrap = h('div', { class: 'mini-bars', style: `height:${ht}px;width:${w}px` });
  values.forEach((v, i) => {
    const b = h('i', { class: i === values.length - 1 ? 'partial' : '', style: `height:${Math.max(v > 0 ? 6 : 2, (v / max) * 100)}%` + (v > 0 ? '' : ';opacity:.35') });
    b.addEventListener('pointermove', (e) => showTip(e, h('div', { class: 'th' }, monthName(labels[i], true)), tipRow('Spend', fmt(v))));
    b.addEventListener('pointerleave', hideTip);
    wrap.append(b);
  });
  return wrap;
}

/**
 * 100% stacked bar + legend. parts: [{ key, label, value, cls }]
 * `cls` picks the colour (CSS class), so identity never depends on rank.
 */
export function stackBar(parts, { fmt = (v) => v, total = null, onPick = null, picked = null, height = 14, legend = true } = {}) {
  const sum = total ?? parts.reduce((s, p) => s + p.value, 0);
  const bar = h('div', { class: 'stack', style: `height:${height}px` });
  for (const p of parts) {
    if (!p.value) continue;
    const seg = h('div', { class: 'st-seg ' + p.cls + (picked && picked !== p.key ? ' dim' : ''), style: `flex:${p.value} 0 0` });
    seg.addEventListener('pointermove', (e) => showTip(e, h('div', { class: 'th' }, p.label), tipRow('Share', Math.round((p.value / (sum || 1)) * 100) + '%'), tipRow('Value', fmt(p.value))));
    seg.addEventListener('pointerleave', hideTip);
    if (onPick) { seg.style.cursor = 'pointer'; seg.onclick = () => onPick(p.key); }
    bar.append(seg);
  }
  const leg = legend ? h('div', { class: 'st-legend' }, parts.map((p) => h(onPick ? 'button' : 'span', { class: 'st-key' + (picked === p.key ? ' on' : ''), onclick: onPick ? () => onPick(p.key) : null },
    h('i', { class: p.cls }), p.label, h('b', null, fmt(p.value))))) : null;
  return h('div', { class: 'stack-wrap' }, bar, leg);
}

/** Diverging bars around a zero line. rows: [{ label, sub, value, onclick }] */
export function divergingBars(rows, { fmt = moneyK } = {}) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return h('div', { class: 'diverge' }, rows.map((r) => {
    const w = (Math.abs(r.value) / max) * 100;
    const row = h('div', { class: 'dv-row', onclick: r.onclick || null },
      h('div', { class: 'dv-label' }, h('span', { class: 'n' }, r.label), r.sub ? h('span', { class: 's' }, r.sub) : null),
      h('div', { class: 'dv-neg' }, r.value < 0 ? h('i', { style: `width:${w}%` }) : null),
      h('div', { class: 'dv-pos' }, r.value > 0 ? h('i', { style: `width:${w}%` }) : null),
      h('div', { class: 'dv-val' }, (r.value > 0 ? '+' : r.value < 0 ? '−' : '') + fmt(Math.abs(r.value))));
    return row;
  }));
}
