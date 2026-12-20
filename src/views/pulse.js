// Pulse: performance of the whole book (or a slice of it).
import { h, ic, avatar, moneyK, money, debounce, segChip, todayISO, addDays, parseDate } from '../ui.js?v=cc7bb090';
import { db, metrics, SEGMENTS, monthLabels, productBySku, INDUSTRIES } from '../data.js?v=cc7bb090';
import { REPS, RINGS } from '../config.js?v=cc7bb090';
import { barChart, sparkline, stackBar, divergingBars } from '../charts.js?v=cc7bb090';
import { dataTable } from './table.js?v=cc7bb090';
import { pct } from '../nlq/segment.js?v=cc7bb090';
import { go } from '../router.js?v=cc7bb090';

let openAccountFn = () => {};
export function registerPulseOpeners(fn) { openAccountFn = fn; }
const state = { rep: 'all', ring: 0, industry: '', seg: '' };

export function pulseView(root, route) {
  if (route.query.seg) state.seg = route.query.seg;
  const page = h('div', { class: 'page pulse' });
  root.append(page);
  let table = null;

  function accounts() {
    return db.accounts.filter((a) => {
      if (state.rep !== 'all' && a.owner !== state.rep) return false;
      if (state.industry && a.industry !== state.industry) return false;
      if (state.ring) { const i = RINGS.indexOf(state.ring); const lo = i ? RINGS[i - 1] : 0; const d = metrics(a).distance; if (d <= lo || d > state.ring) return false; }
      return true;
    });
  }

  function render() {
    const accs = accounts();
    const ms = accs.map((a) => metrics(a));
    const labels = monthLabels(24);
    const monthly = new Array(24).fill(0);
    ms.forEach((m) => m.monthly.forEach((v, i) => { monthly[i] += v; }));
    const today = todayISO();
    const sum = (f) => ms.reduce((s, m) => s + f(m), 0);
    const rev12 = sum((m) => m.spend12);
    // previous 12 months from the series (months 0..11 vs 12..23, excluding partial current month on both sides for fairness)
    const prev12 = monthly.slice(0, 12).reduce((s, v) => s + v, 0);
    const last12 = monthly.slice(12).reduce((s, v) => s + v, 0);
    const last30 = sum((m) => m.last30), usual30 = sum((m) => m.usual30);
    const buying = ms.filter((m) => m.daysSince != null && m.daysSince <= 90).length;
    const segCount = Object.fromEntries(SEGMENTS.map((s) => [s.id, ms.filter((m) => m.segment === s.id).length]));
    const segSpend = Object.fromEntries(SEGMENTS.map((s) => [s.id, ms.filter((m) => m.segment === s.id).reduce((x, m) => x + m.spend12, 0)]));
    const segParts = (vals) => SEGMENTS.map((s) => ({ key: s.id, label: s.label, value: vals[s.id], cls: 's-' + s.id }));

    // movers: dollar change, last 6 months vs the comparison 6 months
    const movers = accs.map((a) => { const m = metrics(a); return { a, m, d: m.recent6 - m.prior6 }; }).filter((x) => x.m.prior6 > 0 || x.m.recent6 > 0);
    const up = movers.filter((x) => x.d > 0).sort((x, y) => y.d - x.d).slice(0, 6);
    const down = movers.filter((x) => x.d < 0).sort((x, y) => x.d - y.d).slice(0, 6);

    // category momentum (12 monthly points per category)
    const cats = new Map();
    const firstMonth = labels[12];
    const d183 = addDays(today, -183), d365 = addDays(today, -365), d548 = addDays(today, -548);
    for (const a of accs) for (const o of a.orders) {
      if (o.date < d548) continue;
      for (const it of o.items) {
        const p = productBySku.get(it.sku); if (!p) continue;
        const e = cats.get(p.category) || { cat: p.category, months: new Array(12).fill(0), spend12: 0, recent: 0, yoy: 0 };
        const amt = it.qty * it.price;
        if (o.date >= firstMonth) { const d = parseDate(o.date), t = parseDate(today); const k = (t.getFullYear() - d.getFullYear()) * 12 + (t.getMonth() - d.getMonth()); if (k >= 0 && k < 12) e.months[11 - k] += amt; }
        if (o.date >= d365) e.spend12 += amt;
        if (o.date >= d183) e.recent += amt; else if (o.date >= d548 && o.date < d365) e.yoy += amt;
        cats.set(p.category, e);
      }
    }
    const catRows = [...cats.values()].filter((c) => c.spend12 > 0).sort((x, y) => y.spend12 - x.spend12);

    // rings
    const ringRows = RINGS.map((r, i) => {
      const lo = i ? RINGS[i - 1] : 0;
      const inR = accs.filter((a) => { const d = metrics(a).distance; return d > lo && d <= r; });
      const rm = inR.map((a) => metrics(a));
      const rec = rm.reduce((s, m) => s + m.recent6, 0), pri = rm.reduce((s, m) => s + m.prior6, 0);
      return { r, lo, n: inR.length, spend: rm.reduce((s, m) => s + m.spend12, 0), chg: pri ? (rec - pri) / pri : null, seg: Object.fromEntries(SEGMENTS.map((s) => [s.id, rm.filter((m) => m.segment === s.id).length])) };
    });

    const repSel = h('select', { class: 'input', style: 'width:auto;height:34px' }, h('option', { value: 'all' }, 'All reps'), REPS.map((r) => h('option', { value: r, selected: state.rep === r ? true : null }, r)));
    repSel.onchange = () => { state.rep = repSel.value; render(); };
    const indSel = h('select', { class: 'input', style: 'width:auto;height:34px' }, h('option', { value: '' }, 'All industries'), INDUSTRIES.map((i) => h('option', { value: i, selected: state.industry === i ? true : null }, i)));
    indSel.onchange = () => { state.industry = indSel.value; render(); };
    const ringSeg = h('div', { class: 'seg' }, [[0, 'All distances'], ...RINGS.map((r, i) => [r, `${i ? RINGS[i - 1] : 0}–${r} mi`])].map(([v, l]) => h('button', { class: state.ring === v ? 'on' : '', onclick: () => { state.ring = v; render(); } }, l)));

    const tile = (l, v, sub, k = '') => h('div', { class: 'kpi-tile ' + k }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v), sub ? h('div', { class: 's' }, sub) : null);
    const chgSpan = (x) => (x == null || !isFinite(x) ? h('span', { class: 'faint' }, '—') : h('span', { class: 'delta ' + (x >= 0 ? 'up' : 'down') }, ic(x >= 0 ? 'up' : 'down'), pct(x)));

    const segRows = () => accs.filter((a) => !state.seg || metrics(a).segment === state.seg);
    table = dataTable([
      { key: 'name', label: 'Account', sort: (a) => a.name, render: (a) => h('div', { class: 'cell-main' }, avatar(a.name), h('div', { style: 'min-width:0' }, h('div', { class: 't' }, a.name), h('div', { class: 's' }, `${a.industry} · ${a.city}`))) },
      { key: 'seg', label: 'Trend', sort: (a) => metrics(a).change ?? -9, defaultDir: 'desc', render: (a) => segChip(metrics(a).segment, metrics(a).change) },
      { key: 'spark', label: '12 months', hideSm: true, render: (a) => sparkline(metrics(a).monthly.slice(12), { cls: 's-' + metrics(a).segment }) },
      { key: 'spend', label: '12-mo', right: true, defaultDir: 'desc', sort: (a) => metrics(a).spend12, render: (a) => moneyK(metrics(a).spend12) },
      { key: 'delta', label: '6-mo change', right: true, hideSm: true, defaultDir: 'desc', sort: (a) => metrics(a).recent6 - metrics(a).prior6, render: (a) => { const m = metrics(a); const d = m.recent6 - m.prior6; return h('span', { class: 'num ' + (d >= 0 ? 'pos' : 'neg') }, (d >= 0 ? '+' : '−') + moneyK(Math.abs(d))); } },
      { key: 'owner', label: 'Owner', hideSm: true, sort: (a) => a.owner, render: (a) => h('span', { class: 'muted' }, a.owner) },
    ], { rows: segRows, sortKey: 'spend', sortDir: 'desc', onOpen: (a) => openAccountFn(a.id) });

    page.replaceChildren(
      h('div', { class: 'toolbar' },
        h('div', { class: 'muted' }, h('b', { style: 'color:var(--text)' }, accs.length), ` accounts · trend = last 6 months vs the same months a year ago`),
        h('div', { class: 'spacer' }), ringSeg, repSel, indSel),
      h('div', { class: 'kpi-row' },
        tile('Revenue · 12 months', moneyK(rev12), h('span', null, chgSpan(prev12 ? (last12 - prev12) / prev12 : null), ' vs prior 12')),
        tile('Last 30 days', moneyK(last30), h('span', null, chgSpan(usual30 ? last30 / usual30 - 1 : null), ' vs a usual month')),
        tile('Buying (90 days)', `${buying}/${accs.length}`, `${Math.round((buying / (accs.length || 1)) * 100)}% of accounts ordered recently`),
        tile('Growing vs shrinking', h('span', null, h('span', { class: 'pos' }, segCount.grower), h('small', null, ' / '), h('span', { class: 'neg' }, segCount.shrinker)), `${segCount.steady} steady · ${segCount.new} new · ${segCount.lapsed} lapsed`)),
      h('div', { class: 'pulse-grid' },
        h('section', { class: 'panel span2' },
          h('div', { class: 'panel-head' }, h('h3', null, 'Revenue by month'), h('span', { class: 'faint' }, 'last 24 months · striped bar = month to date')),
          barChart(monthly, labels, { height: 190, compare: monthly.map((_, i) => (i >= 12 ? monthly[i - 12] : null)).map((v) => v ?? 0) })),
        h('section', { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h3', null, 'Book by trend'), state.seg ? h('a', { class: 'link', href: '#', onclick: (e) => { e.preventDefault(); state.seg = ''; render(); } }, 'Clear filter') : h('span', { class: 'faint' }, 'tap to filter')),
          h('div', { class: 'f-lbl' }, 'Accounts'),
          stackBar(segParts(segCount), { onPick: (k) => { state.seg = state.seg === k ? '' : k; render(); }, picked: state.seg, height: 18 }),
          h('div', { class: 'f-lbl', style: 'margin-top:14px' }, '12-month revenue'),
          stackBar(segParts(segSpend), { fmt: moneyK, onPick: (k) => { state.seg = state.seg === k ? '' : k; render(); }, picked: state.seg, height: 18 }),
          h('div', { class: 'seg-defs' }, SEGMENTS.map((s) => h('div', null, h('i', { class: 's-' + s.id }), h('b', null, s.label), ' ', h('span', { class: 'faint' }, s.about))))),
        h('section', { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h3', null, 'Biggest movers'), h('span', { class: 'faint' }, '$ change, 6 months vs a year ago')),
          divergingBars([...up, ...down.reverse()].sort((x, y) => y.d - x.d).map((x) => ({ label: x.a.name, sub: x.a.city, value: x.d, onclick: () => openAccountFn(x.a.id) })))),
        h('section', { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h3', null, 'Category momentum'), h('span', { class: 'faint' }, '12-mo · trend · 6-mo vs year ago')),
          h('div', { class: 'cat-rows' }, catRows.map((c) => h('div', { class: 'cat-row' },
            h('span', { class: 'cn' }, c.cat), sparkline(c.months, { w: 80, h: 22 }), h('span', { class: 'cv num' }, moneyK(c.spend12)), chgSpan(c.yoy ? (c.recent - c.yoy) / c.yoy : null))))),
        h('section', { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h3', null, 'By distance ring'), h('a', { class: 'link', href: '#/map' }, 'Open map')),
          h('div', { class: 'ring-perf' }, ringRows.map((r) => h('div', { class: 'rp-row' + (state.ring === r.r ? ' on' : ''), onclick: () => { state.ring = state.ring === r.r ? 0 : r.r; render(); } },
            h('div', { class: 'rp-top' }, h('b', null, `${r.lo}–${r.r} mi`), h('span', { class: 'faint' }, `${r.n} accts`), h('span', { class: 'num', style: 'margin-left:auto' }, moneyK(r.spend)), chgSpan(r.chg)),
            stackBar(segParts(r.seg), { height: 8, legend: false })))))),
      h('section', { class: 'panel', style: 'margin-top:16px' },
        h('div', { class: 'panel-head' }, h('h3', null, state.seg ? `${SEGMENTS.find((s) => s.id === state.seg).label} accounts` : 'All accounts'), h('span', { class: 'faint' }, `${segRows().length} shown`)),
        table.el));
  }
  render();
  return { refresh: render, onKey: (e) => (table ? table.onKey(e) : false) };
}
