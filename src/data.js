// In-browser data store. Loads the generated seed once, keeps edits in
// localStorage, and computes per-account purchase metrics.

import { STORE } from './config.js';
import { todayISO, daysBetween, addDays, parseDate } from './ui.js';

const KEY = 'ironside-crm-v1';
const listeners = new Set();
export const db = { products: [], accounts: [], contacts: [], leads: [], opportunities: [], lists: [], asOf: null };
export const productBySku = new Map();
let metricsCache = new Map();

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(kind) { metricsCache = new Map(); for (const fn of listeners) fn(kind); }

export async function loadData() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { saved = null; }
  if (saved && saved.version === 1) {
    Object.assign(db, saved.data);
  } else {
    const res = await fetch('/data/seed.json');
    const seed = await res.json();
    Object.assign(db, { products: seed.products, accounts: seed.accounts, contacts: seed.contacts, leads: seed.leads, opportunities: seed.opportunities, lists: seed.lists, asOf: seed.meta.asOf });
  }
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
  const sh = (s) => (s ? addDays(s, delta) : s);
  for (const a of db.accounts) {
    a.createdAt = sh(a.createdAt);
    if (a.enrichment) a.enrichment.updatedAt = sh(a.enrichment.updatedAt);
    for (const o of a.orders) o.date = sh(o.date);
  }
  for (const c of db.contacts) c.createdAt = sh(c.createdAt);
  for (const l of db.leads) l.createdAt = sh(l.createdAt);
  for (const o of db.opportunities) { o.closeDate = sh(o.closeDate); o.createdAt = sh(o.createdAt); }
  for (const l of db.lists) l.createdAt = sh(l.createdAt);
  db.asOf = today;
}

let saveTimer;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ version: 1, data: db })); } catch (e) { console.warn('Could not save', e); }
  }, 150);
}
export function resetData() { localStorage.removeItem(KEY); location.hash = '#/map'; location.reload(); }

// ---------- CRUD ----------
const PREFIX = { accounts: 'acc', contacts: 'con', leads: 'lead', opportunities: 'opp', lists: 'list' };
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
  }
  persist(); emit(kind);
}

// ---------- relations ----------
export const accountOf = (rec) => (rec && rec.accountId ? get('accounts', rec.accountId) : null);
export const contactsFor = (accountId) => db.contacts.filter((c) => c.accountId === accountId).sort((a, b) => (b.primary ? 1 : 0) - (a.primary ? 1 : 0));
export const oppsFor = (accountId) => db.opportunities.filter((o) => o.accountId === accountId);
export const fullName = (p) => `${p.firstName} ${p.lastName}`.trim();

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
export function metrics(a) {
  let m = metricsCache.get(a.id);
  if (m) return m;
  const today = todayISO();
  const yearAgo = addDays(today, -365);
  let lifetime = 0, spend12 = 0, lastDate = null, units = 0;
  const brands = new Map(), cats = new Map(), prods = new Map();
  for (const o of a.orders) {
    if (!lastDate || o.date > lastDate) lastDate = o.date;
    for (const it of o.items) {
      const p = productBySku.get(it.sku) || { name: it.sku, brand: 'Other', category: 'Other' };
      const amt = it.qty * it.price;
      lifetime += amt; units += it.qty;
      if (o.date >= yearAgo) spend12 += amt;
      bump(brands, p.brand, amt, it.qty, o.date);
      bump(cats, p.category, amt, it.qty, o.date);
      const e = bump(prods, it.sku, amt, it.qty, o.date); e.product = p;
    }
  }
  const sortV = (map) => [...map.entries()].map(([key, v]) => ({ key, ...v })).sort((x, y) => y.spend - x.spend);
  const daysSince = lastDate ? daysBetween(lastDate, today) : null;
  m = {
    lifetime, spend12, lastDate, daysSince, units,
    status: statusFor(daysSince),
    orderCount: a.orders.length,
    brands: sortV(brands), categories: sortV(cats), products: sortV(prods),
    distance: milesFromStore(a.lat, a.lng),
  };
  metricsCache.set(a.id, m);
  return m;
}
function bump(map, key, amt, qty, date) {
  let e = map.get(key);
  if (!e) { e = { spend: 0, qty: 0, last: date, orders: 0 }; map.set(key, e); }
  e.spend += amt; e.qty += qty; e.orders++;
  if (date > e.last) e.last = date;
  return e;
}
export const orderTotal = (o) => o.items.reduce((s, it) => s + it.qty * it.price, 0);
export const sortedOrders = (a) => a.orders.slice().sort((x, y) => (x.date < y.date ? 1 : -1));

export const INDUSTRIES = ['Electrical Contractor', 'Plumbing & HVAC', 'General Contractor', 'Auto Repair', 'Fleet Maintenance', 'Metal Fabrication', 'Roofing', 'Landscaping', 'Property Management', 'Manufacturing', 'Painting Contractor', 'Concrete & Masonry', 'Remodeling & Carpentry', 'Public Works', 'School Facilities', 'Farm & Agriculture', 'Auto Body & Collision', 'Excavation & Site Work'];
export const STAGES = ['Prospecting', 'Qualification', 'Quote Sent', 'Negotiation', 'Closed Won', 'Closed Lost'];
export const STAGE_PROB = { Prospecting: 10, Qualification: 25, 'Quote Sent': 50, Negotiation: 75, 'Closed Won': 100, 'Closed Lost': 0 };
export const LEAD_STATUSES = ['New', 'Working', 'Qualified', 'Unqualified', 'Converted'];
export const LEAD_SOURCES = ['AI prospecting', 'Website form', 'Walk-in', 'Trade show · Central Ohio Builders Expo', 'Referral'];
export function brandsList() { return [...new Set(db.products.map((p) => p.brand))].sort(); }
export function categoriesList() { return [...new Set(db.products.map((p) => p.category))].sort(); }
export { parseDate };
