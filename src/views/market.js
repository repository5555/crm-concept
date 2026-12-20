// Market: how big the territory's wallet is (TAM), how much of it we win
// (share / penetration), and where the room to grow sits — by customer,
// distance ring, industry, category and rep. Model lives in ../tam.js.
import { h, ic, avatar, moneyK, esc } from '../ui.js?v=fd59c25f';
import { db, metrics, INDUSTRIES } from '../data.js?v=fd59c25f';
import { REPS, RINGS } from '../config.js?v=fd59c25f';
import { showTip, hideTip } from '../charts.js?v=fd59c25f';
import { dataTable } from './table.js?v=fd59c25f';
import { shareOf, rollup, leadMarket, CATEGORIES, shareBand, pctTxt, SHARE_BANDS } from '../tam.js?v=fd59c25f';

let openAccountFn = () => {};
export function registerMarketOpeners(fn) { openAccountFn = fn; }
const state = { rep: 'all', ring: 0, industry: '' };
export const BAND_VAR = { low: 'var(--bad)', some: 'var(--serious)', good: 'var(--info)', strong: 'var(--good)' };

/** A bar as long as the market, filled to our share; the rest is hatched room. */
export function shareBar(tam, ours, max = tam, { height = 12, cls = '' } = {}) {
  const w = max ? Math.max(2, (tam / max) * 100) : 0;
  const f = tam ? Math.min(100, (ours / tam) * 100) : 0;
  return h('div', { class: 'sbar ' + cls, style: `height:${height}px` },
    h('div', { class: 'sb-tam', style: `width:${w}%` }, h('i', { style: `width:${f}%` })));
}
export function shareRow({ label, sub, tam, ours, max, on, onclick, title }) {
  const pen = tam ? ours / tam : 0;
  return h(onclick ? 'button' : 'div', { class: 'sh-row' + (on ? ' on' : ''), onclick, title },
    h('div', { class: 'sh-l' }, h('b', null, label), sub ? h('span', null, sub) : null),
    shareBar(tam, ours, max),
    h('div', { class: 'sh-v' }, h('b', { style: `color:${BAND_VAR[shareBand(pen)]}` }, pctTxt(pen)), h('span', null, `${moneyK(Math.max(0, tam - ours))} room`)));
}

export function marketView(root) {
  const page = h('div', { class: 'page market' });
  root.append(page);
  let table = null;
  let ro = null;

  const inRing = (a) => { if (!state.ring) return true; const i = RINGS.indexOf(state.ring); const lo = i ? RINGS[i - 1] : 0; const d = metrics(a).distance; return d > lo && d <= state.ring; };
  const accounts = () => db.accounts.filter((a) => (state.rep === 'all' || a.owner === state.rep) && (!state.industry || a.industry === state.industry) && inRing(a));
  const leads = () => db.leads.filter((l) => (state.rep === 'all' || l.owner === state.rep) && (!state.industry || l.industry === state.industry));

  function render() {
    if (ro) { ro.disconnect(); ro = null; }
    const accs = accounts();
    const tot = rollup(accs);
    const pros = leadMarket(leads());
    const whole = tot.tam + pros.tam;
    const slice = [state.rep !== 'all' ? state.rep.split(' ')[0] + '’s' : null, state.industry ? state.industry.toLowerCase() : null].filter(Boolean).join(' ');

    // ---- filters ----
    const repSel = h('select', { class: 'input', style: 'width:auto;height:34px' }, h('option', { value: 'all' }, 'All reps'), REPS.map((r) => h('option', { value: r, selected: state.rep === r ? true : null }, r)));
    repSel.onchange = () => { state.rep = repSel.value; render(); };
    const indSel = h('select', { class: 'input', style: 'width:auto;height:34px' }, h('option', { value: '' }, 'All industries'), INDUSTRIES.map((i) => h('option', { value: i, selected: state.industry === i ? true : null }, i)));
    indSel.onchange = () => { state.industry = indSel.value; render(); };
    const ringSeg = h('div', { class: 'seg' }, [[0, 'All distances'], ...RINGS.map((r, i) => [r, `${i ? RINGS[i - 1] : 0}–${r} mi`])].map(([v, l]) => h('button', { class: state.ring === v ? 'on' : '', onclick: () => { state.ring = v; render(); } }, l)));

    // ---- hero: the whole wallet in one bar ----
    const seg = (cls, v, label, sub) => v > 0 ? h('div', { class: 'mh-seg ' + cls, style: `flex:${v} 1 0` }, h('span', { class: 'mh-fill' }), h('div', { class: 'mh-cap' }, h('b', null, moneyK(v)), h('span', null, label), sub ? h('small', null, sub) : null)) : null;
    const hero = h('section', { class: 'mk-hero' },
      h('div', { class: 'mh-text' },
        h('div', { class: 'eyebrow' }, 'Total addressable market · yearly'),
        h('h2', null, `We win ${pctTxt(tot.pen)} of what our ${slice ? slice + ' ' : ''}customers spend on tools.`),
        h('p', null, `Our ${tot.n} customers${state.ring ? ` ${RINGS.indexOf(state.ring) ? RINGS[RINGS.indexOf(state.ring) - 1] : 0}–${state.ring} miles out` : ''} spend an estimated `, h('b', null, moneyK(tot.tam)), ' a year on the tools, equipment and supplies we sell. We get ', h('b', null, moneyK(tot.ours)), '. That leaves ', h('b', { class: 'hl' }, moneyK(tot.room)), ' going to someone else — from people who already buy from us.',
          !state.ring && pros.n ? h('span', null, ' Our ', h('b', null, pros.n), ' open leads add about ', h('b', null, moneyK(pros.tam)), ' more.') : null)),
      h('div', { class: 'mh-bar', role: 'img', 'aria-label': `Market ${moneyK(whole)}: ours ${moneyK(tot.ours)}, room ${moneyK(tot.room)}, prospects ${moneyK(pros.tam)}` },
        seg('ours', tot.ours, 'Ours', pctTxt(tot.pen) + ' share'),
        seg('room', tot.room, 'Room with customers', 'they buy it elsewhere'),
        !state.ring ? seg('pros', pros.tam, 'Open leads', `${pros.n} prospects`) : null),
      h('div', { class: 'kpi-row mk-kpis' },
        tile('Market (TAM)', moneyK(state.ring ? tot.tam : whole), state.ring ? `${tot.n} customers` : `${tot.n} customers + ${pros.n} leads`),
        tile('Our sales · 12 mo', moneyK(tot.ours), `${moneyK(tot.n ? tot.ours / tot.n : 0)} per customer`),
        tile('Share of wallet', pctTxt(tot.pen), `median customer: ${pctTxt(median(accs.map((a) => shareOf(a).pen)))}`),
        tile('Room to grow', moneyK(tot.room), 'with customers we already have', 'hot')));

    // ---- breakdowns ----
    const ringRows = RINGS.map((r, i) => {
      const lo = i ? RINGS[i - 1] : 0;
      const sub = db.accounts.filter((a) => (state.rep === 'all' || a.owner === state.rep) && (!state.industry || a.industry === state.industry)).filter((a) => { const d = metrics(a).distance; return d > lo && d <= r; });
      return { r, lo, ...rollup(sub) };
    });
    const ringMax = Math.max(1, ...ringRows.map((x) => x.tam));
    const byInd = INDUSTRIES.map((ind) => ({ ind, ...rollup(accs.filter((a) => a.industry === ind)) })).filter((x) => x.n).sort((x, y) => y.room - x.room);
    const indMax = Math.max(1, ...byInd.map((x) => x.tam));
    const byRep = REPS.map((r) => ({ r, ...rollup(accs.filter((a) => a.owner === r)) })).filter((x) => x.n);
    const repMax = Math.max(1, ...byRep.map((x) => x.tam));
    const byCat = CATEGORIES.map((cat) => {
      let tam = 0, ours = 0;
      for (const a of accs) { const c = shareOf(a).cats.find((x) => x.cat === cat); tam += c.tam; ours += c.ours; }
      return { cat, tam, ours, room: Math.max(0, tam - ours) };
    }).sort((x, y) => y.room - x.room);
    const catMax = Math.max(1, ...byCat.map((x) => x.tam));

    const plot = h('div', { class: 'quad' });
    table = dataTable([
      { key: 'name', label: 'Customer', sort: (a) => a.name, render: (a) => h('div', { class: 'cell-main' }, avatar(a.name), h('div', { style: 'min-width:0' }, h('div', { class: 't' }, a.name), h('div', { class: 's' }, `${a.industry} · ${a.employees} people`))) },
      { key: 'tam', label: 'Market', right: true, defaultDir: 'desc', sort: (a) => shareOf(a).tam, render: (a) => moneyK(shareOf(a).tam) },
      { key: 'ours', label: 'Ours · 12 mo', right: true, hideSm: true, defaultDir: 'desc', sort: (a) => shareOf(a).ours, render: (a) => moneyK(shareOf(a).ours) },
      { key: 'pen', label: 'Share', defaultDir: 'desc', sort: (a) => shareOf(a).pen, render: (a) => { const s = shareOf(a); return h('div', { class: 'pen-cell' }, shareBar(s.tam, s.ours, s.tam, { height: 8 }), h('b', { style: `color:${BAND_VAR[shareBand(s.pen)]}` }, pctTxt(s.pen))); } },
      { key: 'room', label: 'Room', right: true, defaultDir: 'desc', sort: (a) => shareOf(a).room, render: (a) => h('b', null, moneyK(shareOf(a).room)) },
      { key: 'gap', label: 'Biggest gap', hideSm: true, sort: (a) => (shareOf(a).gaps[0] || {}).room || 0, defaultDir: 'desc', render: (a) => { const g = shareOf(a).gaps[0]; return g ? h('span', { class: 'muted' }, `${g.cat} · ${moneyK(g.room)}`) : h('span', { class: 'faint' }, '—'); } },
      { key: 'owner', label: 'Owner', hideSm: true, sort: (a) => a.owner, render: (a) => h('span', { class: 'muted' }, a.owner) },
    ], { rows: accounts, sortKey: 'room', sortDir: 'desc', onOpen: (a) => openAccountFn(a.id) });

    page.replaceChildren(
      h('div', { class: 'toolbar' },
        h('div', { class: 'muted' }, 'Market = crew size × what that kind of business typically spends per person each year on what we sell. Share = our last 12 months ÷ market.'),
        h('div', { class: 'spacer' }), ringSeg, repSel, indSel),
      hero,
      h('div', { class: 'pulse-grid' },
        h('section', { class: 'panel span2' },
          h('div', { class: 'panel-head' }, h('h3', null, ic('crosshair'), 'Where the room is'), h('span', { class: 'faint' }, 'each dot is a customer · right = bigger market · up = more of it is ours')),
          plot,
          h('div', { class: 'legend' }, SHARE_BANDS.map((b) => h('span', null, h('span', { class: 'dot', style: `background:${BAND_VAR[b.id]}` }), b.label + ' share')))),
        h('section', { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h3', null, 'By distance ring'), h('span', { class: 'faint' }, 'tap to focus')),
          h('div', { class: 'sh-rows' }, ringRows.map((x) => shareRow({ label: `${x.lo}–${x.r} mi`, sub: `${x.n} customers · ${moneyK(x.tam)}`, tam: x.tam, ours: x.ours, max: ringMax, on: state.ring === x.r, onclick: () => { state.ring = state.ring === x.r ? 0 : x.r; render(); } }))),
          h('p', { class: 'mk-note' }, nearFar(ringRows))),
        h('section', { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h3', null, 'Category white space'), h('span', { class: 'faint' }, 'what they buy elsewhere')),
          h('div', { class: 'sh-rows' }, byCat.slice(0, 8).map((x) => shareRow({ label: x.cat, sub: `${moneyK(x.tam)} market`, tam: x.tam, ours: x.ours, max: catMax })))),
        h('section', { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h3', null, 'By industry'), h('span', { class: 'faint' }, 'most room first')),
          h('div', { class: 'sh-rows' }, byInd.slice(0, 8).map((x) => shareRow({ label: x.ind, sub: `${x.n} customer${x.n === 1 ? '' : 's'} · ${moneyK(x.tam)}`, tam: x.tam, ours: x.ours, max: indMax, on: state.industry === x.ind, onclick: () => { state.industry = state.industry === x.ind ? '' : x.ind; render(); } })))),
        h('section', { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h3', null, 'By rep'), h('span', { class: 'faint' }, 'their book’s market')),
          h('div', { class: 'sh-rows' }, byRep.map((x) => shareRow({ label: x.r, sub: `${x.n} customers · ${moneyK(x.tam)}`, tam: x.tam, ours: x.ours, max: repMax, on: state.rep === x.r, onclick: () => { state.rep = state.rep === x.r ? 'all' : x.r; render(); } }))))),
      h('section', { class: 'panel', style: 'margin-top:16px' },
        h('div', { class: 'panel-head' }, h('h3', null, 'Every customer, by room to grow'), h('span', { class: 'faint' }, `${accs.length} shown · click a row for the account`)),
        table.el));

    drawQuad(plot, accs);
    ro = new ResizeObserver(() => drawQuad(plot, accs));
    ro.observe(plot);
  }

  render();
  return { refresh: render, onKey: (e) => (table ? table.onKey(e) : false), destroy: () => { if (ro) ro.disconnect(); hideTip(); } };
}

function tile(l, v, sub, k = '') { return h('div', { class: 'kpi-tile ' + k }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v), sub ? h('div', { class: 's' }, sub) : null); }
function median(xs) { if (!xs.length) return 0; const s = xs.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; }
function nearFar(rows) {
  const best = rows.filter((x) => x.n).sort((a, b) => b.pen - a.pen);
  if (best.length < 2) return '';
  const hi = best[0], lo = best[best.length - 1];
  return `We’re strongest ${hi.lo}–${hi.r} miles out (${pctTxt(hi.pen)}) and weakest ${lo.lo}–${lo.r} miles out (${pctTxt(lo.pen)}).`;
}

/** Place name labels beside their dots, nudged apart so none overlap. */
function labels(items, W, bottom) {
  const out = items.map((it) => { const end = it.x > W - 170; return { ...it, end, tx: end ? it.x - 12 : it.x + 12, ty: it.y + 4 }; }).sort((a, b) => a.ty - b.ty);
  for (let i = 1; i < out.length; i++) for (let j = 0; j < i; j++) {
    const a = out[j], b = out[i];
    if (a.end === b.end && b.ty - a.ty < 15) b.ty = a.ty + 15;
  }
  for (const side of [true, false]) {
    const grp = out.filter((l) => l.end === side);
    const over = grp.length ? grp[grp.length - 1].ty - bottom : 0;
    if (over > 0) grp.forEach((l) => { l.ty -= over; });
  }
  out.forEach((l) => { l.moved = Math.abs(l.ty - (l.y + 4)) > 3; });
  return out;
}

/** Scatter: market size (x, square-root scale) against our share (y). */
function drawQuad(el, accs) {
  const W = el.clientWidth;
  if (!W) return;
  const H = Math.max(300, Math.min(440, Math.round(W * 0.56)));
  const L = 46, R = 14, T = 14, B = 34;
  const pts = accs.map((a) => ({ a, s: shareOf(a) }));
  const maxT = Math.max(1, ...pts.map((p) => p.s.tam));
  const maxO = Math.max(1, ...pts.map((p) => p.s.ours));
  const X = (t) => L + Math.sqrt(t / maxT) * (W - L - R);
  // square-root share axis: most customers sit under 30%, so give that range room
  const Y = (p) => T + (1 - Math.sqrt(Math.min(1, Math.max(0, p)))) * (H - T - B);
  const midT = median(pts.map((p) => p.s.tam)), midP = 0.3;
  const xm = X(midT), ym = Y(midP);
  const ticks = [10000, 25000, 50000, 100000, 200000, 400000].filter((t) => t <= maxT * 1.02);
  const grow = pts.filter((p) => p.s.tam >= midT && p.s.pen < midP).sort((a, b) => b.s.room - a.s.room).slice(0, W < 520 ? 3 : 5);
  const named = new Set(grow.map((p) => p.a.id));
  const short = (n) => (n.length > 22 ? n.slice(0, 21) + '…' : n);
  const svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Customers by market size and our share">
    <rect class="q-hot" x="${xm}" y="${ym}" width="${W - R - xm}" height="${H - B - ym}"/>
    ${[0, 0.05, 0.15, 0.3, 0.5, 0.75, 1].map((p) => `<line class="q-grid" x1="${L}" x2="${W - R}" y1="${Y(p)}" y2="${Y(p)}"/><text class="q-ax" x="${L - 8}" y="${Y(p) + 4}" text-anchor="end">${Math.round(p * 100)}%</text>`).join('')}
    ${ticks.map((t) => `<text class="q-ax" x="${X(t)}" y="${H - 12}" text-anchor="middle">${esc(moneyK(t))}</text>`).join('')}
    <line class="q-mid" x1="${xm}" x2="${xm}" y1="${T}" y2="${H - B}"/><line class="q-mid" x1="${L}" x2="${W - R}" y1="${ym}" y2="${ym}"/>
    <text class="q-lbl" x="${W - R - 6}" y="${T + 14}" text-anchor="end">PROTECT</text>
    <text class="q-lbl hot" x="${xm + 8}" y="${ym + 16}">GROW SHARE</text>
    <text class="q-lbl" x="${L + 6}" y="${T + 14}">KEEP HAPPY</text>
    <text class="q-lbl" x="${L + 6}" y="${H - B - 8}">LIGHT TOUCH</text>
    ${pts.sort((a, b) => b.s.ours - a.s.ours).map((p) => { const r = 3.5 + Math.sqrt(p.s.ours / maxO) * 7; return `<circle class="q-dot ${shareBand(p.s.pen)}${named.has(p.a.id) ? ' named' : ''}" data-id="${esc(p.a.id)}" cx="${X(p.s.tam).toFixed(1)}" cy="${Y(p.s.pen).toFixed(1)}" r="${r.toFixed(1)}"/>`; }).join('')}
    ${labels(grow.map((p) => ({ p, x: X(p.s.tam), y: Y(p.s.pen) })), W, H - B - 6).map((l) => `${l.moved ? `<line class="q-lead" x1="${l.x}" y1="${l.y}" x2="${l.tx + (l.end ? 4 : -4)}" y2="${l.ty - 4}"/>` : ''}<text class="q-name" x="${l.tx}" y="${l.ty}" text-anchor="${l.end ? 'end' : 'start'}">${esc(short(l.p.a.name))}</text>`).join('')}
  </svg>`;
  el.innerHTML = svg;
  el.style.height = H + 'px';
  el.onpointermove = (e) => {
    const id = e.target.dataset && e.target.dataset.id;
    if (!id) { hideTip(); return; }
    const a = db.accounts.find((x) => x.id === id);
    const s = shareOf(a);
    showTip(e, h('b', null, a.name), h('div', { class: 'tr' }, h('span', null, 'Market'), h('b', null, moneyK(s.tam))), h('div', { class: 'tr' }, h('span', null, 'Ours'), h('b', null, `${moneyK(s.ours)} · ${pctTxt(s.pen)}`)), h('div', { class: 'tr' }, h('span', null, 'Room'), h('b', null, moneyK(s.room))));
  };
  el.onpointerleave = hideTip;
  el.onclick = (e) => { const id = e.target.dataset && e.target.dataset.id; if (id) { hideTip(); openAccountFn(id); } };
}
