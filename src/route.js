// Route planning: pick the stops, put them in the best driving order, and
// time the day. Distances are straight-line miles × a road factor, driven at
// city / suburban / highway speeds — close enough to plan a day, no map API.
import { db, get, me, metrics, lastTouch } from './data.js?v=cc7bb090';
import { STORE } from './config.js?v=cc7bb090';
import { todayISO, moneyK } from './ui.js?v=cc7bb090';
import { loadRound, candidates } from './impact.js?v=cc7bb090';
import { shareOf } from './tam.js?v=cc7bb090';

const KEY = 'ironside-route';
export const VISIT_CHOICES = [15, 30, 45, 60];
export const START_CHOICES = ['07:00', '07:30', '08:00', '08:30', '09:00', '09:30', '10:00', '12:30', '13:00'];
export const MAX_STOPS = 12;
const ROAD = 1.3; // roads aren't straight lines
const PARK = 4; // minutes to park and walk in

export const HOME = { id: 'store', name: STORE.name, lat: STORE.lat, lng: STORE.lng, street: STORE.street, city: STORE.city, state: STORE.state, zip: STORE.zip };

// ---------- storage ----------
const blank = () => ({ day: todayISO(), stops: [], why: {}, done: {}, start: '08:00', visit: 30 });
export function loadRoute() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY));
    if (r && Array.isArray(r.stops)) return { ...blank(), ...r, stops: r.stops.filter((id) => stopOf(id)) };
  } catch { /* fall through */ }
  return blank();
}
export function saveRoute(r) {
  r.day = todayISO();
  localStorage.setItem(KEY, JSON.stringify(r));
  window.dispatchEvent(new Event('routechange'));
}
export const onRoute = (id) => loadRoute().stops.includes(id);
export const routeCount = () => loadRoute().stops.length;

/** Add or remove one stop; a new stop slots in where it adds the least driving. */
export function toggleStop(id, why = '') {
  const r = loadRoute();
  if (r.stops.includes(id)) { r.stops = r.stops.filter((x) => x !== id); delete r.why[id]; delete r.done[id]; }
  else {
    if (r.stops.length >= MAX_STOPS) return { full: true, r };
    r.stops = insertCheapest(r.stops, id);
    if (why) r.why[id] = why;
  }
  saveRoute(r);
  return { added: r.stops.includes(id), r };
}

// ---------- places ----------
/** An account or lead as a place on the route. */
export function stopOf(id) {
  if (!id) return null;
  if (id.startsWith('lead')) {
    const l = get('leads', id);
    return l && l.lat != null ? { id, kind: 'lead', name: l.company, lat: l.lat, lng: l.lng, street: l.street, city: l.city, state: l.state, zip: l.zip, rec: l } : null;
  }
  const a = get('accounts', id);
  return a && a.lat != null ? { id, kind: 'account', name: a.name, lat: a.lat, lng: a.lng, street: a.street, city: a.city, state: a.state, zip: a.zip, rec: a } : null;
}
export const address = (p) => [p.street, p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');

export function crow(a, b) {
  const R = 3958.8, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
/** One drive: road miles and minutes. */
export function leg(a, b) {
  const mi = crow(a, b) * ROAD;
  if (mi < 0.05) return { mi: 0, min: 0 };
  const mph = mi < 4 ? 24 : mi < 12 ? 33 : 46;
  return { mi, min: Math.round((mi / mph) * 60 + PARK) };
}
const cost = (a, b) => leg(a, b).min;

// ---------- ordering ----------
const tourCost = (pts) => pts.reduce((t, p, i) => (i ? t + cost(pts[i - 1], p) : t), 0);
/** Best order for a loop out of the store and back: nearest-neighbour, then 2-opt. */
export function bestOrder(ids) {
  const pts = ids.map(stopOf).filter(Boolean);
  if (pts.length < 3) return pts.length === 2 && tourCost([HOME, pts[1], pts[0], HOME]) < tourCost([HOME, ...pts, HOME]) ? [pts[1].id, pts[0].id] : pts.map((p) => p.id);
  const left = pts.slice(), order = [];
  let at = HOME;
  while (left.length) {
    let bi = 0;
    left.forEach((p, i) => { if (cost(at, p) < cost(at, left[bi])) bi = i; });
    at = left.splice(bi, 1)[0];
    order.push(at);
  }
  let tour = [HOME, ...order, HOME], better = true;
  while (better) {
    better = false;
    for (let i = 1; i < tour.length - 2; i++) for (let k = i + 1; k < tour.length - 1; k++) {
      const next = [...tour.slice(0, i), ...tour.slice(i, k + 1).reverse(), ...tour.slice(k + 1)];
      if (tourCost(next) < tourCost(tour) - 0.01) { tour = next; better = true; }
    }
  }
  return tour.slice(1, -1).map((p) => p.id);
}
/** Where a new stop costs the least extra driving. */
export function detour(ids, id) {
  const pts = [HOME, ...ids.map(stopOf).filter(Boolean), HOME], p = stopOf(id);
  let best = { at: 0, min: Infinity };
  for (let i = 0; i < pts.length - 1; i++) {
    const extra = cost(pts[i], p) + cost(p, pts[i + 1]) - cost(pts[i], pts[i + 1]);
    if (extra < best.min) best = { at: i, min: extra };
  }
  return best;
}
function insertCheapest(ids, id) {
  const { at } = detour(ids, id);
  const out = ids.slice();
  out.splice(at, 0, id);
  return out;
}
export const isBestOrder = (ids) => ids.length < 2 || tourCost([HOME, ...ids.map(stopOf), HOME]) <= tourCost([HOME, ...bestOrder(ids).map(stopOf), HOME]) + 0.5;

// ---------- the day ----------
const toMin = (hhmm) => { const [hh, mm] = hhmm.split(':').map(Number); return hh * 60 + mm; };
export const clock = (min) => { const hh = Math.floor(min / 60) % 24, mm = Math.round(min % 60); return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`; };
export const dur = (min) => (min < 60 ? `${Math.round(min)} min` : `${Math.floor(min / 60)} hr${Math.round(min % 60) ? ` ${Math.round(min % 60)} min` : ''}`);

/** The timed day: each stop's drive in, arrival and leave time, then the drive home. */
export function plan(r = loadRoute()) {
  let t = toMin(r.start), at = HOME, miles = 0, drive = 0;
  const stops = r.stops.map(stopOf).filter(Boolean).map((p, i) => {
    const l = leg(at, p);
    miles += l.mi; drive += l.min; t += l.min;
    const s = { ...p, n: i + 1, leg: l, arrive: t, leave: t + r.visit, why: r.why[p.id] || '', done: !!r.done[p.id] };
    t += r.visit; at = p;
    return s;
  });
  const back = stops.length ? leg(at, HOME) : { mi: 0, min: 0 };
  miles += back.mi; drive += back.min;
  return { stops, back, miles, drive, visit: stops.length * r.visit, start: toMin(r.start), end: t + back.min };
}

// ---------- building a route ----------
/** Today's Impact 10 moves that have a place to drive to, best first. */
export function impactStops(who = me()) {
  const st = loadRound(who);
  let items = st.items.filter((i) => !st.status[i.key]);
  if (!items.length) items = candidates(who).slice(0, 15);
  const seen = new Set(), out = [];
  for (const it of items) {
    const id = it.accountId || it.leadId;
    if (!id || seen.has(id) || !stopOf(id)) continue;
    seen.add(id);
    out.push({ id, why: `${it.label} — ${(it.why && it.why[0]) || it.title}` });
  }
  return out;
}
export function fillFromImpact(who = me(), max = 8) {
  const picks = impactStops(who).slice(0, max);
  const r = loadRoute();
  r.stops = bestOrder(picks.map((p) => p.id));
  r.why = Object.fromEntries(picks.map((p) => [p.id, p.why]));
  r.done = {};
  saveRoute(r);
  return r;
}

/** Why a customer is worth a stop, if it is. */
function worth(a) {
  const m = metrics(a);
  const lt = lastTouch(a.id);
  const days = lt ? Math.round((Date.now() - new Date(lt.at || lt).getTime()) / 864e5) : 999;
  const s = shareOf(a);
  if (m.segment === 'shrinker' && m.spend12 > 3000) return { w: 3, why: `Orders slipping — ${moneyK(m.spend12)} a year at risk` };
  if (s.room >= 25000 && s.pen < 0.3) return { w: 2.5, why: `Only ${Math.round(s.pen * 100)}% of their spend — ${moneyK(s.room)}/yr room` };
  if (a.tier === 'A' && days > 30) return { w: 2.2, why: `Top-tier customer, no touch in ${days > 365 ? 'over a year' : days + ' days'}` };
  if (m.segment === 'grower') return { w: 1.5, why: `Growing — see what's next` };
  if (days > 60 && m.spend12 > 5000) return { w: 1.4, why: `No touch in ${days > 365 ? 'over a year' : days + ' days'}` };
  return null;
}
/** Customers worth a stop that sit close to the current route. */
export function onTheWay(r = loadRoute(), who = me(), n = 4) {
  const ids = r.stops;
  const out = [];
  for (const a of db.accounts) {
    if (a.lat == null || ids.includes(a.id) || (who !== 'all' && a.owner !== who)) continue;
    const w = worth(a);
    if (!w) continue;
    const d = detour(ids, a.id).min;
    if (d > (ids.length ? 25 : 40)) continue;
    out.push({ id: a.id, name: a.name, city: a.city, why: w.why, extra: d, score: w.w / Math.max(4, d) });
  }
  return out.sort((x, y) => y.score - x.score).slice(0, n);
}

// ---------- hand-offs ----------
/** Google Maps directions (store → stops → store). Google allows 9 stops in between. */
export function mapsLink(r = loadRoute()) {
  const pts = r.stops.map(stopOf).filter(Boolean).slice(0, 9);
  const q = new URLSearchParams({ api: '1', origin: address(HOME), destination: address(HOME), travelmode: 'driving' });
  if (pts.length) q.set('waypoints', pts.map(address).join('|'));
  return 'https://www.google.com/maps/dir/?' + q.toString();
}
export function routeText(r = loadRoute()) {
  const p = plan(r);
  const day = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  return [`Route · ${day} · ${p.stops.length} stops · ${Math.round(p.miles)} mi · back by ${clock(p.end)}`,
    `Leave ${STORE.short} ${clock(p.start)}`,
    ...p.stops.map((s) => `${s.n}. ${clock(s.arrive)}  ${s.name} — ${address(s)}${s.why ? `\n   ${s.why}` : ''}`),
    `Back at the store ${clock(p.end)}`].join('\n');
}
