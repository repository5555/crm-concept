// In-browser data store. Loads the generated seed once, keeps edits in
// localStorage, and computes per-account purchase + performance metrics.

import { STORE, REPS } from './config.js?v=249a1024';
import { todayISO, daysBetween, addDays, parseDate } from './ui.js?v=249a1024';

const KEY = 'ironside-crm-v2';
const listeners = new Set();
export const db = {
  products: [], accounts: [], contacts: [], leads: [], opportunities: [], lists: [],
  activities: [], tasks: [], tags: [], alertState: {}, asOf: null,
};
export const productBySku = new Map();
let metricsCache = new Map();
let touchIndex = null;
let version = 0;
export const dataVersion = () => version;

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(kind) { version++; metricsCache = new Map(); touchIndex = null; for (const fn of listeners) fn(kind); }

export async function loadData() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { saved = null; }
  if (saved && saved.version === 2) {
    Object.assign(db, saved.data);
  } else {
    const res = await fetch('data/seed.json');
    const seed = await res.json();
    Object.assign(db, {
      products: seed.products, accounts: seed.accounts, contacts: seed.contacts, leads: seed.leads, opportunities: seed.opportunities,
      lists: seed.lists, activities: seed.activities || [], tasks: seed.tasks || [], tags: seed.tags || [], alertState: {}, asOf: seed.meta.asOf,
    });
  }
  db.alertState ||= {};
  shiftDatesToToday();
  productBySku.clear();
  for (const p of db.products) productBySku.set(p.sku, p);
  persist();
}

// Keep the demo "fresh": slide every date forward so the data always
// looks as if it was generated today.
function shiftDatesToToday() {
  const today = todayISO();
  const delta = db.asOf ? daysBetween(db.asOf, today) : 0;
  if (delta <= 0) { db.asOf = db.asOf || today; return; }
  const sh = (s) => (s ? addDays(s.slice(0, 10), delta) + s.slice(10) : s);
  for (const a of db.accounts) {
    a.createdAt = sh(a.createdAt);
    if (a.enrichment) a.enrichment.updatedAt = sh(a.enrichment.updatedAt);
    for (const o of a.orders) o.date = sh(o.date);
  }
  for (const c of db.contacts) c.createdAt = sh(c.createdAt);
  for (const l of db.leads) l.createdAt = sh(l.createdAt);
  for (const o of db.opportunities) { o.closeDate = sh(o.closeDate); o.createdAt = sh(o.createdAt); }
  for (const l of db.lists) l.createdAt = sh(l.createdAt);
  for (const x of db.activities) x.at = sh(x.at);
  for (const t of db.tasks) { t.due = sh(t.due); t.doneAt = sh(t.doneAt); t.createdAt = sh(t.createdAt); }
  for (const v of Object.values(db.alertState)) v.at = sh(v.at);
  for (const c of db.campaigns || []) { c.launchedAt = sh(c.launchedAt); c.createdAt = sh(c.createdAt); }
  db.asOf = today;
}

let saveTimer;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ version: 2, data: db })); } catch (e) { console.warn('Could not save', e); }
  }, 150);
}
export function resetData() { localStorage.removeItem(KEY); localStorage.removeItem('ironside-crm-v1'); location.hash = '#/today'; location.reload(); }
export function touch(kind = 'misc') { persist(); emit(kind); }

// ---------- who is using the app ("me") ----------
export function me() { const v = localStorage.getItem('ironside-me'); return v === 'all' ? 'all' : REPS.includes(v) ? v : REPS[0]; }
export function setMe(v) { localStorage.setItem('ironside-me', v); emit('me'); }
export const mine = (owner) => me() === 'all' || owner === me();

// ---------- CRUD ----------
const PREFIX = { accounts: 'acc', contacts: 'con', leads: 'lead', opportunities: 'opp', lists: 'list', activities: 'act', tasks: 'task', tags: 'tag' };
export function newId(kind) {
  const nums = db[kind].map((r) => Number(String(r.id).split('_').pop()) || 0);
  return `${PREFIX[kind]}_${String(Math.max(0, ...nums) + 1).padStart(3, '0')}`;
}
export function get(kind, id) { return db[kind].find((r) => r.id === id); }
export function create(kind, rec) {
  const r = { id: newId(kind), createdAt: todayISO(), ...rec };
  if (kind === 'accounts') r.orders ||= [];
  db[kind].unshift(r);
  persist(); emit(kind);
  return r;
}
export function update(kind, id, patch) {
  const r = get(kind, id);
  if (!r) return null;
  Object.assign(r, patch);
  persist(); emit(kind);
  return r;
}
export function remove(kind, id) {
  db[kind] = db[kind].filter((r) => r.id !== id);
  if (kind === 'accounts') {
    db.contacts = db.contacts.filter((c) => c.accountId !== id);
    db.opportunities = db.opportunities.filter((o) => o.accountId !== id);
    db.activities = db.activities.filter((x) => x.accountId !== id);
    db.tasks = db.tasks.filter((x) => x.accountId !== id);
  }
  persist(); emit(kind);
}

// ---------- relations ----------
export const accountOf = (rec) => (rec && rec.accountId ? get('accounts', rec.accountId) : null);
export const contactsFor = (accountId) => db.contacts.filter((c) => c.accountId === accountId).sort((a, b) => (b.primary ? 1 : 0) - (a.primary ? 1 : 0));
export const oppsFor = (accountId) => db.opportunities.filter((o) => o.accountId === accountId);
export const fullName = (p) => `${p.firstName} ${p.lastName}`.trim();

// ---------- activities + to-dos ----------
export const ACTIVITY_TYPES = [
  { id: 'call', label: 'Call', icon: 'phone' },
  { id: 'email', label: 'Email', icon: 'mail' },
  { id: 'text', label: 'Text', icon: 'chat' },
  { id: 'visit', label: 'Visit', icon: 'truck' },
  { id: 'note', label: 'Note', icon: 'note' },
];
export const TASK_TYPES = [...ACTIVITY_TYPES.filter((t) => t.id !== 'note'), { id: 'todo', label: 'To-do', icon: 'check' }];
export const typeMeta = (id) => [...ACTIVITY_TYPES, ...TASK_TYPES].find((t) => t.id === id) || TASK_TYPES[4];
export const activitiesFor = ({ accountId, contactId }) => db.activities
  .filter((x) => (contactId ? x.contactId === contactId : x.accountId === accountId))
  .sort((a, b) => (a.at < b.at ? 1 : -1));
export const openTasksFor = ({ accountId, contactId }) => db.tasks
  .filter((t) => !t.done && (contactId ? t.contactId === contactId : t.accountId === accountId))
  .sort((a, b) => (a.due < b.due ? -1 : 1));
export function lastTouch(accountId) {
  if (!touchIndex) {
    touchIndex = new Map();
    for (const x of db.activities) { const cur = touchIndex.get(x.accountId); if (!cur || x.at > cur) touchIndex.set(x.accountId, x.at); }
  }
  return touchIndex.get(accountId) || null;
}
export function nowStamp() {
  const d = new Date();
  return `${todayISO()}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ---------- geo ----------
export function milesFromStore(lat, lng) {
  const R = 3958.8, t = Math.PI / 180;
  const dLat = (lat - STORE.lat) * t, dLng = (lng - STORE.lng) * t;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(STORE.lat * t) * Math.cos(lat * t) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// Approximate coordinates for new records, by town name (no geocoder offline).
export const TOWN_CENTERS = {
  Columbus: [39.9612, -82.9988], Dublin: [40.0992, -83.1141], Westerville: [40.1262, -82.9291], Hilliard: [40.0334, -83.1588],
  'Grove City': [39.8815, -83.093], Gahanna: [40.0192, -82.8793], Reynoldsburg: [39.9548, -82.8121], Worthington: [40.0931, -83.018],
  'Upper Arlington': [40.027, -83.0624], Pickerington: [39.8842, -82.7535], Groveport: [39.8784, -82.8838], Obetz: [39.879, -82.9507],
  Whitehall: [39.9667, -82.8855], 'Canal Winchester': [39.8429, -82.8046], 'New Albany': [40.0812, -82.8088], Powell: [40.1578, -83.0752],
  'Lewis Center': [40.1984, -83.0102], 'Plain City': [40.1073, -83.2674], 'West Jefferson': [39.9445, -83.2688], Delaware: [40.2987, -83.068],
  Sunbury: [40.2425, -82.8591], Johnstown: [40.1537, -82.6852], Pataskala: [39.9956, -82.6743], Ashville: [39.7156, -82.953],
  Marysville: [40.2364, -83.3671], London: [39.8865, -83.4483], Circleville: [39.6006, -82.946], Lancaster: [39.7137, -82.5993],
  Newark: [40.0581, -82.4013], Heath: [40.0228, -82.4446], 'Mount Vernon': [40.3934, -82.4857], Chillicothe: [39.3331, -82.9824],
  Springfield: [39.9242, -83.8088],
};
export function geocodeTown(city) {
  const key = Object.keys(TOWN_CENTERS).find((k) => k.toLowerCase() === String(city || '').trim().toLowerCase());
  const [lat, lng] = key ? TOWN_CENTERS[key] : [STORE.lat, STORE.lng];
  const j = () => (Math.random() - 0.5) * 0.03;
  return { lat: +(lat + j()).toFixed(6), lng: +(lng + j() * 1.3).toFixed(6) };
}

// ---------- account metrics ----------
export function statusFor(daysSince) {
  if (daysSince == null) return 'new';
  return daysSince <= 60 ? 'active' : daysSince <= 180 ? 'cooling' : 'lapsed';
}
// Performance segment: how the last 6 months compare with the 6 before.
export const SEGMENTS = [
  { id: 'grower', label: 'Growing', short: 'Growing', icon: 'up', about: 'Last 6 months up 35%+ on the same months a year ago' },
  { id: 'steady', label: 'Steady', short: 'Steady', icon: 'flat', about: 'Within ±35% of the same months a year ago' },
  { id: 'shrinker', label: 'Shrinking', short: 'Shrinking', icon: 'down', about: 'Last 6 months down 35%+ on the same months a year ago' },
  { id: 'new', label: 'New', short: 'New', icon: 'sparkle', about: 'First order in the last 6 months' },
  { id: 'lapsed', label: 'Lapsed', short: 'Lapsed', icon: 'x', about: 'No order in 6+ months' },
];
export const segmentMeta = (id) => SEGMENTS.find((s) => s.id === id) || SEGMENTS[1];

const MONTHS_BACK = 24;
/** First day of the month `k` months before the current one (k=0 → this month). */
export function monthStart(k, today = todayISO()) {
  const d = parseDate(today); d.setDate(1); d.setMonth(d.getMonth() - k);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function metrics(a) {
  let m = metricsCache.get(a.id);
  if (m) return m;
  const today = todayISO();
  const d30 = addDays(today, -30), d210 = addDays(today, -210), d183 = addDays(today, -183), d365 = addDays(today, -365), d548 = addDays(today, -548);
  // Trend compares the last 6 months with the same 6 months a year earlier
  // (so the winter slowdown doesn't look like decline). Younger accounts
  // compare with the 6 months just before.
  const firstOrder = a.orders.reduce((x, o) => (!x || o.date < x ? o.date : x), null);
  const yoy = firstOrder && firstOrder <= d548;
  let prevLo = yoy ? d548 : d365, prevHi = yoy ? addDays(today, -365) : d183;
  const firstMonth = monthStart(MONTHS_BACK - 1, today);
  let lifetime = 0, spend12 = 0, lastDate = null, firstDate = null, units = 0, recent6 = 0, prior6 = 0, last30 = 0, usualBase = 0;
  const brands = new Map(), cats = new Map(), prods = new Map();
  const firstBrand = new Map(), firstCat = new Map(), firstSku = new Map();
  const monthly = new Array(MONTHS_BACK).fill(0);
  const ordersSorted = a.orders.slice().sort((x, y) => (x.date < y.date ? -1 : 1));
  // For the trend, cap one-off big-ticket orders so a single compressor
  // doesn't make an account look like it's booming.
  const totals = ordersSorted.map((o) => o.items.reduce((s, it) => s + it.qty * it.price, 0)).sort((x, y) => x - y);
  const capAt = totals.length ? Math.max(500, totals[Math.floor(totals.length / 2)] * 2.5) : Infinity;
  let trendRecent = 0, trendPrior = 0;
  for (const o of ordersSorted) {
    if (!lastDate || o.date > lastDate) lastDate = o.date;
    if (!firstDate || o.date < firstDate) firstDate = o.date;
    let tot = 0;
    for (const it of o.items) {
      const p = productBySku.get(it.sku) || { name: it.sku, brand: 'Other', category: 'Other', sku: it.sku };
      const amt = it.qty * it.price;
      tot += amt;
      lifetime += amt; units += it.qty;
      bump(brands, p.brand, amt, it.qty, o.date);
      bump(cats, p.category, amt, it.qty, o.date);
      const e = bump(prods, it.sku, amt, it.qty, o.date); e.product = p;
      // consumables (detergent, blades) don't count as "trying a new brand/category"
      if (!p.consumable && !firstBrand.has(p.brand)) firstBrand.set(p.brand, o.date);
      if (!p.consumable && !firstCat.has(p.category)) firstCat.set(p.category, o.date);
      if (!firstSku.has(it.sku)) firstSku.set(it.sku, o.date);
    }
    if (o.date >= d365) spend12 += tot;
    if (o.date >= d183) { recent6 += tot; trendRecent += Math.min(tot, capAt); } else if (o.date >= prevLo && o.date < prevHi) { prior6 += tot; trendPrior += Math.min(tot, capAt); }
    if (o.date >= d30) last30 += tot; else if (o.date >= d210) usualBase += tot;
    if (o.date >= firstMonth) {
      const d = parseDate(o.date), t = parseDate(today);
      const k = (t.getFullYear() - d.getFullYear()) * 12 + (t.getMonth() - d.getMonth());
      if (k >= 0 && k < MONTHS_BACK) monthly[MONTHS_BACK - 1 - k] += tot;
    }
  }
  const sortV = (map) => [...map.entries()].map(([key, v]) => ({ key, ...v })).sort((x, y) => y.spend - x.spend);
  const daysSince = lastDate ? daysBetween(lastDate, today) : null;
  const change = trendPrior > 0 ? (trendRecent - trendPrior) / trendPrior : null;
  let segment;
  if (!firstDate || daysBetween(firstDate, today) <= 183) segment = 'new';
  else if (daysSince > 183) segment = 'lapsed';
  else if (change == null || change >= 0.35) segment = 'grower';
  else if (change <= -0.35) segment = 'shrinker';
  else segment = 'steady';
  const usual30 = usualBase / 6;
  m = {
    lifetime, spend12, lastDate, firstDate, daysSince, units, recent6, prior6, change, segment, last30, usual30,
    drop: usual30 > 0 ? 1 - last30 / usual30 : null,
    status: statusFor(daysSince),
    orderCount: a.orders.length,
    brands: sortV(brands), categories: sortV(cats), products: sortV(prods),
    firstBrand, firstCat, firstSku, monthly,
    distance: milesFromStore(a.lat, a.lng),
    lastTouch: lastTouch(a.id),
  };
  metricsCache.set(a.id, m);
  return m;
}
function bump(map, key, amt, qty, date) {
  let e = map.get(key);
  if (!e) { e = { spend: 0, qty: 0, last: date, first: date, orders: 0 }; map.set(key, e); }
  e.spend += amt; e.qty += qty; e.orders++;
  if (date > e.last) e.last = date;
  if (date < e.first) e.first = date;
  return e;
}
export const orderTotal = (o) => o.items.reduce((s, it) => s + it.qty * it.price, 0);
export const sortedOrders = (a) => a.orders.slice().sort((x, y) => (x.date < y.date ? 1 : -1));
/** Calendar labels for the monthly series (oldest → newest). */
export function monthLabels(n = MONTHS_BACK) {
  const out = [];
  for (let k = n - 1; k >= 0; k--) out.push(monthStart(k));
  return out;
}

export const INDUSTRIES = ['Electrical Contractor', 'Plumbing & HVAC', 'General Contractor', 'Auto Repair', 'Fleet Maintenance', 'Metal Fabrication', 'Roofing', 'Landscaping', 'Property Management', 'Manufacturing', 'Painting Contractor', 'Concrete & Masonry', 'Remodeling & Carpentry', 'Public Works', 'School Facilities', 'Farm & Agriculture', 'Auto Body & Collision', 'Excavation & Site Work'];
export const STAGES = ['Prospecting', 'Qualification', 'Quote Sent', 'Negotiation', 'Closed Won', 'Closed Lost'];
export const STAGE_PROB = { Prospecting: 10, Qualification: 25, 'Quote Sent': 50, Negotiation: 75, 'Closed Won': 100, 'Closed Lost': 0 };
export const LEAD_STATUSES = ['New', 'Working', 'Qualified', 'Unqualified', 'Converted'];
export const LEAD_SOURCES = ['AI prospecting', 'Website form', 'Walk-in', 'Trade show · Central Ohio Builders Expo', 'Referral'];
export function brandsList() { return [...new Set(db.products.map((p) => p.brand))].sort(); }
export function categoriesList() { return [...new Set(db.products.map((p) => p.category))].sort(); }
export { parseDate };
