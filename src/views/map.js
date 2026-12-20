// Territory map: store at the centre, distance rings, every account plotted.
import { h, ic, icon, moneyK, money, ago, fmtDate, miles, brandColor, brandChip, statusChip, num, segChip, tagChip } from '../ui.js?v=cc7bb090';
import { db, metrics, get, milesFromStore, SEGMENTS, contactsFor } from '../data.js?v=cc7bb090';
import { tagRows, tagsForAccount } from '../tags.js?v=cc7bb090';
import { stackBar } from '../charts.js?v=cc7bb090';
import { pct } from '../nlq/segment.js?v=cc7bb090';
import { openLog } from './activity.js?v=cc7bb090';
import { STORE, RINGS } from '../config.js?v=cc7bb090';
import { SlippyMap, metersPerPixel, project, unproject } from '../slippymap.js?v=cc7bb090';
import { openAccount, openLead } from './records.js?v=cc7bb090';
import { evaluate } from '../nlq/segment.js?v=cc7bb090';
import { go } from '../router.js?v=cc7bb090';
import { shareOf, rollup, shareBand, SHARE_BANDS, pctTxt } from '../tam.js?v=cc7bb090';
import { shareBar, BAND_VAR } from './market.js?v=cc7bb090';
import {
  loadRoute, saveRoute, toggleStop, stopOf, plan, bestOrder, isBestOrder, fillFromImpact, impactStops, onTheWay,
  mapsLink, routeText, clock, dur, crow, HOME, VISIT_CHOICES, START_CHOICES, MAX_STOPS,
} from '../route.js?v=cc7bb090';
import { me } from '../data.js?v=cc7bb090';
import { toast } from '../ui.js?v=cc7bb090';

const MI = 1609.344;
const state = { colorBy: 'trend', showLeads: false, ring: null, listId: '', tagId: '', view: null, panel: 'territory' };
const SEG_COLORS = { grower: 'var(--s-grower)', steady: 'var(--s-steady)', shrinker: 'var(--s-shrinker)', new: 'var(--s-new)', lapsed: 'var(--s-lapsed)' };
const STATUS_COLORS = { active: '#34d399', cooling: '#fbbf24', lapsed: '#f87171', new: '#60a5fa' };
const TIER_COLORS = { A: '#ff6b35', B: '#60a5fa', C: '#8a93a6' };

function tileUrl() {
  // OpenStreetMap standard tiles; dark mode is a CSS filter (see --tile-filter).
  return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
}

export function mapView(root, route) {
  if (route.query.list) { state.listId = route.query.list; state.tagId = ''; }
  if (route.query.tag) { state.tagId = route.query.tag; state.listId = ''; }
  let fitRoute = false;
  if (route.query.route || route.query.panel === 'route') {
    state.panel = 'route'; fitRoute = true;
    if (route.query.route === 'impact') { const r = fillFromImpact(); if (!r.stops.length) toast('None of your Impact 10 moves has an address to drive to yet.'); }
    history.replaceState(null, '', '#/map');
  }
  const wrap = h('div', { class: 'map-view' });
  const mapEl = h('div', { class: 'map' }, h('div', { class: 'map-grid' }));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'map-svg');
  const markers = h('div', { class: 'map-markers' });
  const tip = h('div', { class: 'map-tip', style: 'display:none' });
  const storeMk = h('div', { class: 'store-mk', title: STORE.name }, h('div', { class: 'store-pin', html: icon('store') }));
  mapEl.append(svg, markers, storeMk, tip,
    h('div', { class: 'map-controls' },
      h('button', { class: 'btn icon', title: 'Zoom in', onclick: () => map.flyTo(map.center, map.zoom + 1, 250) }, ic('plus')),
      h('button', { class: 'btn icon', title: 'Zoom out', onclick: () => map.flyTo(map.center, map.zoom - 1, 250) }, ic('minus')),
      h('button', { class: 'btn icon', title: 'Back to store', onclick: () => home() }, ic('crosshair'))),
    h('div', { class: 'map-attrib', html: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }));
  const panel = h('div', { class: 'map-panel' });
  wrap.append(mapEl, panel);
  root.append(wrap);

  let selected = route.query.focus || null;
  let card = null;
  const mkEls = new Map();

  const map = new SlippyMap(mapEl, {
    center: { lat: STORE.lat, lng: STORE.lng }, zoom: 9.6, minZoom: 6, maxZoom: 17, tileUrl: tileUrl(),
    onRender: () => place(),
    onClick: () => { select(null); },
  });
  state.view = map;
  const home = () => map.flyTo({ lat: STORE.lat, lng: STORE.lng }, map.fitRadius(STORE, (state.ring || 27) * MI, 30));
  requestAnimationFrame(() => {
    map.setView({ lat: STORE.lat, lng: STORE.lng }, map.fitRadius(STORE, 27 * MI, 20));
    if (fitRoute) setTimeout(() => fitTo(), 80);
    if (selected) setTimeout(() => select(selected, true), 60);
  });

  // ----- data for the current filters -----
  function segmentIds() {
    if (state.tagId) { const t = get('tags', state.tagId); return t ? new Set(tagRows(t).map((r) => r.account.id)) : null; }
    if (!state.listId) return null;
    const l = db.lists.find((x) => x.id === state.listId);
    return l ? new Set(evaluate(l.spec || {}).map((r) => r.account.id)) : null;
  }
  function colorFor(a) {
    const m = metrics(a);
    if (state.colorBy === 'tier') return TIER_COLORS[a.tier];
    if (state.colorBy === 'brand') return brandColor(m.brands[0] ? m.brands[0].key : '');
    if (state.colorBy === 'trend') return SEG_COLORS[m.segment];
    if (state.colorBy === 'share') return BAND_VAR[shareBand(shareOf(a).pen)];
    return STATUS_COLORS[m.status];
  }
  let visible = new Set();

  function buildMarkers() {
    markers.replaceChildren();
    mkEls.clear();
    const seg = segmentIds();
    const maxS = Math.max(1, ...db.accounts.map((a) => metrics(a).spend12));
    const maxT = Math.max(1, ...db.accounts.map((a) => shareOf(a).tam));
    visible = new Set();
    const rmode = state.panel === 'route';
    const rStops = rmode ? loadRoute().stops : [];
    const rIdx = new Map(rStops.map((id, i) => [id, i + 1]));
    // smaller markers on top
    const accs = db.accounts.slice().sort((a, b) => metrics(b).spend12 - metrics(a).spend12);
    for (const a of accs) {
      if (a.lat == null) continue;
      const m = metrics(a);
      // share mode: pin size = their market; otherwise = what they spend with us
      let size = state.colorBy === 'share' ? Math.round(9 + Math.sqrt(shareOf(a).tam / maxT) * 22) : Math.round(11 + Math.sqrt(m.spend12 / maxS) * 15);
      const inRing = !state.ring || m.distance <= state.ring;
      const inSeg = !seg || seg.has(a.id);
      const on = inRing && inSeg;
      if (on) visible.add(a.id);
      const n = rmode ? rIdx.get(a.id) : null;
      if (n) size = Math.max(size, 24);
      const el = h('div', {
        class: 'mk' + (on ? '' : ' dim') + (selected === a.id ? ' on' : '') + (rmode ? (n ? ' rt-stop' : ' rt-off') : ''),
        style: { width: size + 'px', height: size + 'px', marginLeft: -size / 2 + 'px', marginTop: -size / 2 + 'px', background: colorFor(a) },
        onclick: (e) => { e.stopPropagation(); select(a.id); },
        onpointerenter: () => showTip(n ? `${n}. ${a.name}` : a.name, a.lat, a.lng, size),
        onpointerleave: () => { tip.style.display = 'none'; },
      }, n ? h('b', { class: 'mk-n' }, n) : null);
      el.lat = a.lat; el.lng = a.lng;
      mkEls.set(a.id, el);
      markers.append(el);
    }
    if (state.showLeads || rStops.some((id) => id.startsWith('lead'))) {
      for (const l of db.leads) {
        const n = rIdx.get(l.id);
        if (!n && !state.showLeads) continue;
        if (l.lat == null || (!n && (l.status === 'Converted' || l.status === 'Unqualified'))) continue;
        if (state.ring && milesFromStore(l.lat, l.lng) > state.ring) continue;
        const el = h('div', {
          class: 'mk lead' + (n ? ' rt-stop' : rmode ? ' rt-off' : ''), style: n ? { width: '24px', height: '24px', marginLeft: '-12px', marginTop: '-12px' } : { width: '12px', height: '12px', marginLeft: '-6px', marginTop: '-6px' },
          onclick: (e) => { e.stopPropagation(); openLead(l.id); },
          onpointerenter: () => showTip(`${n ? n + '. ' : ''}Lead · ${l.company}`, l.lat, l.lng, n ? 24 : 12),
          onpointerleave: () => { tip.style.display = 'none'; },
        }, n ? h('b', { class: 'mk-n' }, n) : null);
        el.lat = l.lat; el.lng = l.lng;
        markers.append(el);
      }
    }
    place();
  }
  function showTip(text, lat, lng, size) {
    const p = map.toScreen(lat, lng);
    tip.textContent = text;
    tip.style.display = '';
    tip.style.left = p.x + 'px';
    tip.style.top = p.y - size / 2 + 'px';
  }

  // ----- per-frame placement -----
  function place() {
    for (const el of markers.children) {
      const p = map.toScreen(el.lat, el.lng);
      el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    }
    const s = map.toScreen(STORE.lat, STORE.lng);
    storeMk.style.transform = `translate(${s.x}px, ${s.y}px)`;
    drawRings(s);
    if (state.panel === 'route') drawRoute();
    placeCard();
  }
  function drawRings(s) {
    const mpp = metersPerPixel(STORE.lat, map.zoom);
    const ns = 'http://www.w3.org/2000/svg';
    svg.replaceChildren();
    const big = RINGS[RINGS.length - 1] * MI / mpp;
    const fill = document.createElementNS(ns, 'circle');
    fill.setAttribute('class', 'ring-fill'); fill.setAttribute('cx', s.x); fill.setAttribute('cy', s.y); fill.setAttribute('r', big);
    svg.append(fill);
    for (const r of RINGS) {
      const px = (r * MI) / mpp;
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('class', 'ring' + (state.ring === r ? ' focus' : ''));
      c.setAttribute('cx', s.x); c.setAttribute('cy', s.y); c.setAttribute('r', px);
      svg.append(c);
      if (px > 26) {
        const t = document.createElementNS(ns, 'text');
        t.setAttribute('class', 'ring-label'); t.setAttribute('x', s.x); t.setAttribute('y', s.y - px - 6); t.setAttribute('text-anchor', 'middle');
        t.textContent = `${r} mi`;
        svg.append(t);
      }
    }
  }
  /** The day's loop: store → stops → store, with drive times on the longer legs. */
  function drawRoute() {
    const p = plan();
    if (!p.stops.length) return;
    const ns = 'http://www.w3.org/2000/svg';
    const pts = [HOME, ...p.stops, HOME].map((x) => map.toScreen(x.lat, x.lng));
    const d = pts.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' ');
    for (const cls of ['rt-case', 'rt-line']) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('class', cls); path.setAttribute('d', d);
      svg.append(path);
    }
    const legs = [...p.stops.map((x) => x.leg), p.back];
    legs.forEach((l, i) => {
      const a = pts[i], b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 90) return;
      const g = document.createElementNS(ns, 'g');
      g.setAttribute('class', 'rt-leg');
      g.setAttribute('transform', `translate(${((a.x + b.x) / 2).toFixed(1)} ${((a.y + b.y) / 2).toFixed(1)})`);
      const txt = `${l.min} min`;
      const w = txt.length * 6.4 + 10;
      g.innerHTML = `<rect x="${-w / 2}" y="-9" width="${w}" height="18" rx="2"/><text y="4" text-anchor="middle">${txt}</text>`;
      svg.append(g);
    });
  }
  /** Zoom to show the whole route beside the panel. */
  function fitTo() {
    const pts = [HOME, ...loadRoute().stops.map(stopOf).filter(Boolean)];
    if (pts.length < 2) { home(); return; }
    const lats = pts.map((p) => p.lat), lngs = pts.map((p) => p.lng);
    const c = { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 };
    const meters = Math.max(0.6, ...pts.map((p) => crow(c, p))) * MI;
    const mob = innerWidth <= 720;
    const pw = mob ? 0 : panel.offsetWidth + 14, ph = mob ? Math.min(panel.offsetHeight, map.size().h * 0.45) : 0;
    const { w, h: hh } = map.size();
    const px = Math.max(70, Math.min(w - pw, hh - ph) / 2 - 44);
    const z = Math.max(8, Math.min(15, Math.log2((156543.03392 * Math.cos((c.lat * Math.PI) / 180) * px) / meters)));
    const q = project(c.lat, c.lng, z);
    map.flyTo(unproject(q.x - pw / 2, q.y + ph / 2, z), z);
  }

  // ----- selection card -----
  function select(id, fly = false) {
    selected = id;
    for (const [aid, el] of mkEls) el.classList.toggle('on', aid === id);
    panel.querySelectorAll('.acc-row').forEach((r) => r.classList.toggle('on', r.dataset.id === id));
    if (card) { card.remove(); card = null; }
    if (!id) return;
    const a = get('accounts', id);
    if (!a) return;
    const m = metrics(a);
    card = h('div', { class: 'map-card' },
      h('div', { class: 'mh' },
        h('div', { style: 'min-width:0' }, h('div', { class: 't' }, a.name), h('div', { class: 's' }, `${a.industry} · ${a.city} · ${miles(m.distance)} from store`), h('div', { style: 'margin-top:6px;display:flex;gap:6px;flex-wrap:wrap' }, segChip(m.segment, m.change), h('span', { class: 'tier ' + a.tier }, a.tier), tagsForAccount(a.id).slice(0, 3).map((x) => tagChip(x.tag, { sm: true })))),
        h('button', { class: 'btn ghost sm icon x', onclick: () => select(null) }, ic('x'))),
      h('div', { class: 'mstats' },
        h('div', null, h('div', { class: 'l' }, 'Last purchase'), h('div', { class: 'v' }, m.lastDate ? fmtDate(m.lastDate, false) : '—'), h('div', { class: 'faint', style: 'font-size:11px' }, ago(m.lastDate))),
        h('div', null, h('div', { class: 'l' }, '12 months'), h('div', { class: 'v' }, moneyK(m.spend12))),
        h('div', null, h('div', { class: 'l' }, 'Lifetime'), h('div', { class: 'v' }, moneyK(m.lifetime)), h('div', { class: 'faint', style: 'font-size:11px' }, `${m.orderCount} orders`))),
      h('div', { class: 'mb' },
        (() => { const s = shareOf(a); return h('div', null, h('div', { class: 'lbl' }, 'Share of wallet', h('span', { class: 'r' }, h('b', { style: `color:${BAND_VAR[shareBand(s.pen)]}` }, pctTxt(s.pen)), ` of ${moneyK(s.tam)} · ${moneyK(s.room)} room`)), shareBar(s.tam, s.ours, s.tam, { height: 10 })); })(),
        h('div', null, h('div', { class: 'lbl' }, 'Brands they buy'), h('div', { class: 'crit-row' }, m.brands.slice(0, 4).map((b) => brandChip(b.key, moneyK(b.spend))))),
        h('div', null, h('div', { class: 'lbl' }, 'Top products'), m.products.slice(0, 4).map((p) => h('div', { class: 'prod' }, h('span', { class: 'dot', style: `background:${brandColor(p.product.brand)};margin-top:6px;width:6px;height:6px` }), h('span', { class: 'n' }, `${p.product.brand} ${p.product.name}`), h('span', { class: 'q' }, `${num(p.qty)} × · ${fmtDate(p.last, false)}`))))),
      h('div', { class: 'mf' },
        h('button', { class: 'btn primary', onclick: () => openAccount(a.id) }, 'Open profile', ic('arrow')),
        h('button', { class: 'btn', onclick: () => openAccount(a.id, 'purchases') }, ic('cart'), 'Purchases'),
        h('button', { class: 'btn icon', title: 'Log a call or visit', onclick: () => openLog({ accountId: a.id, contactId: (contactsFor(a.id)[0] || {}).id }) }, ic('log'))),
      routeBtn(a));
    wrap.append(card);
    if (fly) map.flyTo({ lat: a.lat, lng: a.lng }, Math.max(map.zoom, 11));
    placeCard();
  }
  function placeCard() {
    if (!card || !selected) return;
    const a = get('accounts', selected);
    if (!a) return;
    const p = map.toScreen(a.lat, a.lng);
    const W = wrap.clientWidth, H = wrap.clientHeight, cw = 330, ch = card.offsetHeight || 330;
    let x = p.x + 22, y = p.y - ch / 2;
    if (x + cw > W - 12) x = p.x - cw - 22;
    x = Math.max(panel.offsetWidth + 26, Math.min(x, W - cw - 12));
    y = Math.max(12, Math.min(y, H - ch - 12));
    card.style.left = x + 'px';
    card.style.top = y + 'px';
  }

  function routeBtn(a) {
    const stops = loadRoute().stops, n = stops.indexOf(a.id) + 1;
    return h('button', { class: 'rt-add' + (n ? ' on' : ''), onclick: () => {
      const res = toggleStop(a.id);
      if (res.full) { toast(`A route holds ${MAX_STOPS} stops — take one off first.`); return; }
      if (res.added && state.panel !== 'route') { state.panel = 'route'; refresh(); }
      toast(res.added ? `Added ${a.name} — stop ${res.r.stops.indexOf(a.id) + 1} of ${res.r.stops.length}` : `Took ${a.name} off the route`);
    } }, ic(n ? 'check' : 'route'), n ? h('span', null, `Stop ${n} on today's route`, h('small', null, 'Tap to take it off')) : h('span', null, 'Add to today\'s route', h('small', null, 'We\'ll slot it in where it adds the least driving')));
  }

  // ----- side panel -----
  function head(sub) {
    const rn = loadRoute().stops.length;
    return h('div', { class: 'ph', onclick: (e) => { if (innerWidth <= 720 && !e.target.closest('.map-tabs')) panel.classList.toggle('collapsed'); } },
      h('h2', null, h('span', { class: 'brand-mark', style: 'width:22px;height:22px;border-radius:6px;box-shadow:none', html: icon('store') }), STORE.name),
      h('div', { class: 'sub' }, sub),
      h('div', { class: 'map-tabs', role: 'tablist' },
        [['territory', 'Territory', 'map'], ['route', 'Route', 'route']].map(([v, l, i]) => h('button', {
          role: 'tab', 'aria-selected': state.panel === v ? 'true' : 'false', class: state.panel === v ? 'on' : '',
          onclick: () => { if (state.panel === v) return; state.panel = v; panel.classList.remove('collapsed'); refresh(); if (v === 'route') fitTo(); else home(); },
        }, ic(i), l, v === 'route' && rn ? h('b', null, rn) : null))));
  }
  function routePanel() {
    const r = loadRoute(), p = plan(r), who = me();
    const best = isBestOrder(r.stops);
    const saved = best ? 0 : p.drive - plan({ ...r, stops: bestOrder(r.stops) }).drive;
    const set = (patch) => saveRoute(Object.assign(r, patch));
    const move = (i, d) => { const s = r.stops.slice(); [s[i], s[i + d]] = [s[i + d], s[i]]; set({ stops: s }); };
    const sel = (label, val, opts, fmt, on) => h('label', { class: 'rt-opt' }, h('span', null, label),
      (() => { const e = h('select', { class: 'input' }, opts.map((o) => h('option', { value: o, selected: String(o) === String(val) ? true : null }, fmt(o)))); e.onchange = () => on(e.value); return e; })());
    const fromImpact = impactStops(who).length;
    const near = onTheWay(r, who);
    const open = (s) => { if (s.kind === 'lead') openLead(s.id); else select(s.id, true); };

    const empty = !p.stops.length;
    const body = h('div', { class: 'pb rt-pb' },
      empty ? h('div', { class: 'rt-empty' },
        h('div', { class: 'rt-empty-t' }, 'Plan today\'s drive'),
        h('p', null, 'Pick who to see, and we\'ll put them in the shortest loop out of the store and back — with arrival times, so you can tell people when you\'ll be there.'),
        fromImpact ? h('button', { class: 'btn primary rt-big', onclick: () => { fillFromImpact(who); fitTo(); } }, ic('bolt'), `Build it from my Impact 10`, h('small', null, `${Math.min(8, fromImpact)} stops with an address`)) : null,
        h('p', { class: 'faint' }, 'Or tap any pin on the map and choose ', h('b', null, 'Add to today\'s route'), '.'))
      : h('div', { class: 'rt-sum' },
        h('div', null, h('b', null, p.stops.length), h('span', null, p.stops.length === 1 ? 'stop' : 'stops')),
        h('div', null, h('b', null, Math.round(p.miles)), h('span', null, 'miles')),
        h('div', null, h('b', null, dur(p.drive).replace(' min', 'm').replace(' hr', 'h')), h('span', null, 'driving')),
        h('div', { class: 'hot' }, h('b', null, clock(p.end).replace(/ (AM|PM)/, ''), h('small', null, clock(p.end).slice(-2).toLowerCase())), h('span', null, 'back by'))),
      h('div', { class: 'rt-opts' },
        sel('Leave at', r.start, START_CHOICES, (o) => clock(+o.slice(0, 2) * 60 + +o.slice(3)), (v) => set({ start: v })),
        sel('Each visit', r.visit, VISIT_CHOICES, (o) => `${o} min`, (v) => set({ visit: +v }))),
      !best ? h('button', { class: 'rt-fix', onclick: () => set({ stops: bestOrder(r.stops) }) }, ic('sparkle'), h('span', null, h('b', null, `Reorder to save ${dur(saved)}`), ' — same stops, shortest drive')) : null,
      empty ? null : h('ol', { class: 'rt-stops' },
        h('li', { class: 'rt-home' }, h('span', { class: 'rt-n', html: icon('store') }), h('div', null, h('b', null, `Leave the store`), h('span', null, STORE.street)), h('time', null, clock(p.start))),
        p.stops.map((s, i) => h('li', { class: 'rt-stop' + (s.done ? ' done' : '') + (selected === s.id ? ' on' : '') },
          h('div', { class: 'rt-drive' }, ic('truck'), `${s.leg.min} min · ${s.leg.mi.toFixed(1)} mi`),
          h('div', { class: 'rt-row' },
            h('button', { class: 'rt-n', title: s.done ? 'Visited — tap to undo' : 'Mark visited', onclick: () => { r.done[s.id] = !s.done; if (!r.done[s.id]) delete r.done[s.id]; set({}); } }, s.done ? ic('check') : s.n),
            h('div', { class: 'rt-main', onclick: () => open(s) },
              h('b', null, s.name, s.kind === 'lead' ? h('em', null, 'lead') : null),
              h('span', null, s.city, s.why ? ' · ' : '', s.why ? h('i', null, s.why) : null)),
            h('time', null, clock(s.arrive))),
          h('div', { class: 'rt-acts' },
            s.kind === 'account' ? h('button', { onclick: () => { openLog({ accountId: s.id, contactId: (contactsFor(s.id)[0] || {}).id, type: 'visit' }); r.done[s.id] = true; set({}); } }, ic('log'), 'Log visit') : null,
            h('button', { disabled: i === 0 ? true : null, title: 'Earlier', onclick: () => move(i, -1) }, ic('up')),
            h('button', { disabled: i === p.stops.length - 1 ? true : null, title: 'Later', onclick: () => move(i, 1) }, ic('down')),
            h('button', { title: 'Take off the route', onclick: () => toggleStop(s.id) }, ic('x'))))),
        h('li', { class: 'rt-home' }, h('div', { class: 'rt-drive' }, ic('truck'), `${p.back.min} min · ${p.back.mi.toFixed(1)} mi`), h('div', { class: 'rt-row' }, h('span', { class: 'rt-n', html: icon('store') }), h('div', null, h('b', null, 'Back at the store'), h('span', null, `${dur(p.visit)} with customers · ${dur(p.drive)} on the road`)), h('time', null, clock(p.end))))),
      empty ? null : h('div', { class: 'rt-go' },
        h('a', { class: 'btn primary', href: mapsLink(r), target: '_blank', rel: 'noopener' }, ic('route'), r.stops.length > 9 ? 'Directions (first 9)' : 'Directions'),
        h('button', { class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(routeText(r)); toast('Route copied — paste it in a text or your calendar'); } catch { toast('Couldn\'t copy here'); } } }, ic('copy'), 'Copy'),
        h('button', { class: 'btn ghost', onclick: () => { const keep = { ...r }; saveRoute({ ...r, stops: [], why: {}, done: {} }); toast('Route cleared', 'x', { label: 'Undo', run: () => saveRoute(keep) }); } }, 'Clear')),
      near.length ? h('div', { class: 'rt-near' },
        h('div', { class: 'lbl' }, empty ? 'Worth a visit' : 'Worth a stop on the way', h('span', { class: 'r' }, empty ? 'closest first' : 'extra drive time')),
        near.map((x) => h('div', { class: 'rt-nrow' },
          h('div', { class: 'rt-main', onclick: () => select(x.id, true) }, h('b', null, x.name), h('span', null, `${x.city} · `, h('i', null, x.why))),
          h('button', { class: 'rt-plus', title: 'Add to route', onclick: () => { const res = toggleStop(x.id, x.why); if (res.full) toast(`A route holds ${MAX_STOPS} stops — take one off first.`); } }, h('span', null, `+${x.extra} min`), ic('plus'))))) : null,
      !empty && fromImpact ? h('button', { class: 'ip-link rt-rebuild', onclick: () => { fillFromImpact(who); fitTo(); } }, ic('bolt'), 'Start over from my Impact 10') : null,
      h('div', { class: 'faint rt-note' }, 'Drive times are estimates from distance — good for planning the day, not turn-by-turn.'));
    const keep = panel.querySelector('.pb');
    const top = keep ? keep.scrollTop : 0;
    panel.replaceChildren(head(empty ? 'Plan a loop out of the store and back' : `${who === 'all' ? 'Team' : who.split(' ')[0] + '\'s'} route · today`), body);
    body.scrollTop = top;
  }
  function renderPanel() {
    if (state.panel === 'route') { routePanel(); return; }
    const seg = segmentIds();
    const accs = db.accounts.filter((a) => a.lat != null);
    const bands = RINGS.map((r, i) => {
      const lo = i ? RINGS[i - 1] : 0;
      const inBand = accs.filter((a) => { const d = metrics(a).distance; return d > lo && d <= r && (!seg || seg.has(a.id)); });
      const rec = inBand.reduce((s, a) => s + metrics(a).recent6, 0), pri = inBand.reduce((s, a) => s + metrics(a).prior6, 0);
      const segs = Object.fromEntries(SEGMENTS.map((x) => [x.id, inBand.filter((a) => metrics(a).segment === x.id).length]));
      return { r, lo, ...rollup(inBand), count: inBand.length, spend: inBand.reduce((s, a) => s + metrics(a).spend12, 0), chg: pri ? (rec - pri) / pri : null, segs };
    });
    const beyond = accs.filter((a) => metrics(a).distance > RINGS[RINGS.length - 1] && (!seg || seg.has(a.id))).length;
    const maxSpend = Math.max(1, ...bands.map((b) => b.spend));
    const list = accs.filter((a) => visible.has(a.id)).sort((a, b) => metrics(a).distance - metrics(b).distance);
    const listSel = h('select', { class: 'input', style: 'height:32px' },
      h('option', { value: '' }, 'All accounts'),
      h('optgroup', { label: 'Tags' }, db.tags.map((t) => h('option', { value: 'tag:' + t.id, selected: t.id === state.tagId ? true : null }, `${t.name} (${tagRows(t).length})`))),
      h('optgroup', { label: 'Saved lists' }, db.lists.map((l) => h('option', { value: l.id, selected: l.id === state.listId ? true : null }, l.name))));
    listSel.onchange = () => { const v = listSel.value; if (v.startsWith('tag:')) { state.tagId = v.slice(4); state.listId = ''; } else { state.listId = v; state.tagId = ''; } refresh(); };
    const colorSeg = h('div', { class: 'seg', style: 'width:100%' }, [['trend', 'Trend'], ['share', 'Share'], ['recency', 'Recency'], ['tier', 'Tier'], ['brand', 'Brand']].map(([v, l]) => h('button', { style: 'flex:1', class: state.colorBy === v ? 'on' : '', onclick: () => { state.colorBy = v; refresh(); } }, l)));
    const share = state.colorBy === 'share';
    const legend = share
      ? h('div', { class: 'legend' }, SHARE_BANDS.map((b) => h('span', null, h('span', { class: 'dot', style: `background:${BAND_VAR[b.id]}` }), b.label)), h('span', { class: 'faint' }, 'bigger pin = bigger market'))
      : state.colorBy === 'trend'
      ? h('div', { class: 'legend' }, SEGMENTS.map((x) => h('span', { title: x.about }, h('span', { class: 'dot', style: `background:${SEG_COLORS[x.id]}` }), x.label)))
      : state.colorBy === 'recency'
      ? h('div', { class: 'legend' }, h('span', null, h('span', { class: 'dot active' }), 'Bought ≤60d'), h('span', null, h('span', { class: 'dot cooling' }), '60–180d'), h('span', null, h('span', { class: 'dot lapsed' }), '180d+'))
      : state.colorBy === 'tier'
        ? h('div', { class: 'legend' }, Object.entries(TIER_COLORS).map(([t, c]) => h('span', null, h('span', { class: 'dot', style: `background:${c}` }), 'Tier ' + t)))
        : h('div', { class: 'legend' }, ['Milwaukee', 'DeWalt', 'Makita', 'Lincoln Electric', 'Graco', 'Ridgid'].map((b) => h('span', null, h('span', { class: 'dot', style: `background:${brandColor(b)}` }), b)));

    panel.replaceChildren(
      head(`${STORE.street}, ${STORE.city}, ${STORE.state} · ${accs.length} accounts on the map`),
      h('div', { class: 'pb' },
        h('div', null,
          h('div', { class: 'lbl' }, 'Distance rings', h('span', { class: 'r' }, state.ring ? h('a', { href: '#', onclick: (e) => { e.preventDefault(); state.ring = null; refresh(); home(); }, class: 'link' }, 'Clear focus') : 'tap a ring to focus')),
          h('div', { class: 'ring-rows' }, bands.map((b) => h('div', { class: 'ring-row' + (state.ring === b.r ? ' on' : ''), onclick: () => { state.ring = state.ring === b.r ? null : b.r; refresh(); home(); } },
            h('span', { class: 'rl' }, `${b.lo}–${b.r} mi`),
            share ? h('span', { class: 'rb' }, h('i', { style: `width:${Math.min(100, b.pen * 100)}%` })) : h('span', { class: 'rb' }, h('i', { style: `width:${(b.spend / maxSpend) * 100}%` })),
            share ? h('span', { class: 'rv' }, h('b', { style: `color:${BAND_VAR[shareBand(b.pen)]}` }, pctTxt(b.pen)), ` of ${moneyK(b.tam)} · ${moneyK(b.room)} room`)
              : h('span', { class: 'rv' }, h('b', null, b.count), ` · ${moneyK(b.spend)}`, b.chg != null ? h('span', { class: 'delta ' + (b.chg >= 0 ? 'up' : 'down') }, pct(b.chg)) : null),
            h('div', { class: 'ring-mix' }, stackBar(SEGMENTS.map((x) => ({ key: x.id, label: x.label, value: b.segs[x.id], cls: 's-' + x.id })), { height: 5, legend: false }))))),
          beyond ? h('div', { class: 'faint', style: 'font-size:11.5px;margin-top:4px;padding-left:8px' }, `${beyond} beyond ${RINGS[RINGS.length - 1]} mi`) : null,
          h('div', { class: 'faint', style: 'font-size:11px;margin-top:4px;padding-left:8px' }, share ? 'Our share of each ring’s market · room left to win · trend mix' : 'Accounts · 12-mo spend · 6-mo trend vs a year ago · trend mix')),
        h('div', null, h('div', { class: 'lbl' }, 'Show a tag or list', state.listId ? h('span', { class: 'r' }, h('a', { href: `#/lists/${state.listId}`, class: 'link' }, 'Open list')) : state.tagId ? h('span', { class: 'r' }, h('a', { href: `#/tags/${state.tagId}`, class: 'link' }, 'Open tag')) : null), listSel),
        h('div', null, h('div', { class: 'lbl' }, 'Color pins by'), colorSeg, h('div', { style: 'margin-top:8px' }, legend)),
        h('label', { class: 'toggle' }, (() => { const c = h('input', { type: 'checkbox', checked: state.showLeads }); c.onchange = () => { state.showLeads = c.checked; refresh(); }; return c; })(), 'Show open leads ', h('span', { class: 'dot', style: 'background:var(--violet);border-radius:2px' })),
        h('div', null,
          h('div', { class: 'lbl' }, 'Accounts by distance', h('span', { class: 'r' }, `${list.length} shown`)),
          h('div', { class: 'acc-rows' }, list.map((a) => {
            const m = metrics(a);
            return h('div', { class: 'acc-row' + (selected === a.id ? ' on' : ''), dataset: { id: a.id }, onclick: () => select(a.id, true) },
              h('span', { class: 'dot', style: `background:${colorFor(a)}` }),
              h('div', { style: 'min-width:0' }, h('div', { class: 'n' }, a.name), h('div', { class: 'm' }, `${a.city} · ${ago(m.lastDate)}`)),
              h('span', { class: 'd' }, miles(m.distance)));
          })))));
  }
  function refresh() { buildMarkers(); renderPanel(); if (selected) select(selected); }
  refresh();

  const onTheme = () => map.setTileUrl(tileUrl());
  window.addEventListener('themechange', onTheme);
  const onRouteChange = () => { buildMarkers(); renderPanel(); if (selected) select(selected); };
  window.addEventListener('routechange', onRouteChange);
  return {
    refresh,
    destroy: () => { map.destroy(); window.removeEventListener('themechange', onTheme); window.removeEventListener('routechange', onRouteChange); },
    onKey: (e) => {
      if (e.key === '+' || e.key === '=') { map.flyTo(map.center, map.zoom + 1, 200); return true; }
      if (e.key === '-') { map.flyTo(map.center, map.zoom - 1, 200); return true; }
      if (e.key === '0') { home(); return true; }
      return false;
    },
  };
}
