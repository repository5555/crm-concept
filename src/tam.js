// Market size (TAM) and share of wallet.
// TAM here = what a business is likely to spend in a year on the tools,
// equipment and supplies we sell: crew size × a typical yearly spend per
// person for its industry, split across our categories by what that kind of
// shop buys. Share (penetration) = our last-12-month sales ÷ that estimate.
// Demo benchmarks — swap in real ones (or an AI estimate) later.
import { db, metrics, productBySku, dataVersion } from './data.js?v=249a1024';
import { todayISO, addDays } from './ui.js?v=249a1024';

/** Typical yearly spend per person on what we sell, by industry ($). */
export const WALLET = {
  'Farm & Agriculture': 3200, 'Remodeling & Carpentry': 2600, 'Auto Repair': 2400, 'Auto Body & Collision': 2400,
  'Metal Fabrication': 2200, Landscaping: 2200, 'Fleet Maintenance': 2000, 'Painting Contractor': 1900,
  'Plumbing & HVAC': 1900, 'Public Works': 1800, 'Excavation & Site Work': 1800, 'Electrical Contractor': 1700,
  'Concrete & Masonry': 1700, Roofing: 1600, 'General Contractor': 1400, 'Property Management': 1200,
  'School Facilities': 1100, Manufacturing: 700,
};
const WALLET_DEFAULT = 1500;

// How a typical shop splits that spend across our categories (weights), plus
// what each industry leans on harder.
const BASE = {
  'Power Tools': 18, 'Batteries & Chargers': 7, 'Hand Tools': 8, 'Blades & Abrasives': 8, 'Safety & PPE': 9, Fasteners: 6,
  Storage: 4, Lighting: 3, 'Measuring & Layout': 3, 'Air Compressors': 3, 'Air Tools': 3, Generators: 3, 'Material Handling': 3,
  Welding: 2, 'Paint Sprayers': 1, 'Plumbing Tools': 1, 'Pressure Washers': 2, 'Concrete & Masonry': 1,
};
const LEAN = {
  'Plumbing & HVAC': { 'Plumbing Tools': 12, 'Power Tools': 3 },
  'Electrical Contractor': { 'Power Tools': 6, 'Measuring & Layout': 4, Lighting: 3, 'Hand Tools': 3 },
  'Auto Repair': { 'Air Tools': 12, 'Air Compressors': 6, 'Hand Tools': 6, Storage: 4 },
  'Auto Body & Collision': { 'Air Tools': 10, 'Paint Sprayers': 10, 'Air Compressors': 5, 'Safety & PPE': 3 },
  'Fleet Maintenance': { 'Air Tools': 8, 'Hand Tools': 6, 'Material Handling': 4, 'Pressure Washers': 3 },
  'Metal Fabrication': { Welding: 16, 'Blades & Abrasives': 8, 'Material Handling': 4, 'Safety & PPE': 3 },
  Manufacturing: { 'Material Handling': 10, 'Safety & PPE': 8, Welding: 4, Storage: 4 },
  Roofing: { 'Air Compressors': 6, 'Air Tools': 6, 'Safety & PPE': 6, Fasteners: 4 },
  'Painting Contractor': { 'Paint Sprayers': 16, 'Pressure Washers': 6, 'Safety & PPE': 2 },
  Landscaping: { 'Pressure Washers': 6, Generators: 4, 'Power Tools': 4, 'Material Handling': 2 },
  'Concrete & Masonry': { 'Concrete & Masonry': 16, Generators: 4, 'Blades & Abrasives': 4 },
  'Excavation & Site Work': { Generators: 6, 'Concrete & Masonry': 4, 'Safety & PPE': 4, Lighting: 4 },
  'General Contractor': { 'Power Tools': 6, Generators: 4, 'Safety & PPE': 4, Lighting: 3, 'Measuring & Layout': 3 },
  'Remodeling & Carpentry': { 'Power Tools': 8, 'Blades & Abrasives': 4, 'Measuring & Layout': 3, Fasteners: 2 },
  'Property Management': { 'Hand Tools': 4, 'Pressure Washers': 6, 'Paint Sprayers': 3, 'Plumbing Tools': 3 },
  'Public Works': { Generators: 6, 'Safety & PPE': 6, Lighting: 4, 'Pressure Washers': 4 },
  'School Facilities': { 'Hand Tools': 4, 'Pressure Washers': 4, 'Material Handling': 4, 'Safety & PPE': 2 },
  'Farm & Agriculture': { Welding: 8, Generators: 6, 'Pressure Washers': 6, 'Air Compressors': 4 },
};
export const CATEGORIES = Object.keys(BASE);

function mixFor(industry) {
  const w = { ...BASE };
  for (const [c, v] of Object.entries(LEAN[industry] || {})) w[c] = (w[c] || 0) + v;
  const total = Object.values(w).reduce((s, v) => s + v, 0);
  return Object.fromEntries(Object.entries(w).map(([c, v]) => [c, v / total]));
}

/** Estimated yearly market for any business with an industry and a crew size. */
export function marketFor({ industry, employees }) {
  const total = Math.max(1, employees || 1) * (WALLET[industry] || WALLET_DEFAULT);
  const mix = mixFor(industry);
  return { total, mix };
}

let cache = { v: -1, map: new Map() };

/**
 * Share of wallet for one account:
 * { tam, ours, pen, room, cats: [{ cat, tam, ours, pen }], gaps: [...] }
 * Everything is yearly. If they already buy more than the estimate, we
 * assume we have most of it (the estimate is a floor, not a ceiling).
 */
export function shareOf(a) {
  if (cache.v !== dataVersion()) cache = { v: dataVersion(), map: new Map() };
  let s = cache.map.get(a.id);
  if (s) return s;
  const m = metrics(a);
  const est = marketFor(a);
  const ours = m.spend12;
  const tam = Math.max(est.total, ours / 0.9);
  const since = addDays(todayISO(), -365);
  const bought = {};
  for (const o of a.orders) {
    if (o.date < since) continue;
    for (const it of o.items) { const p = productBySku.get(it.sku); const c = p ? p.category : 'Other'; bought[c] = (bought[c] || 0) + it.qty * it.price; }
  }
  const cats = CATEGORIES.map((cat) => {
    const t = tam * (est.mix[cat] || 0);
    const o = bought[cat] || 0;
    return { cat, tam: t, ours: o, pen: t ? Math.min(1, o / t) : 0, room: Math.max(0, t - o) };
  }).sort((x, y) => y.tam - x.tam);
  const gaps = cats.filter((c) => c.pen < 0.15 && c.room >= 1500).sort((x, y) => y.room - x.room);
  s = { tam, ours, pen: tam ? ours / tam : 0, room: Math.max(0, tam - ours), cats, gaps, estimated: est.total, raised: tam > est.total };
  cache.map.set(a.id, s);
  return s;
}

/** Totals for a set of accounts. */
export function rollup(accs) {
  let tam = 0, ours = 0;
  for (const a of accs) { const s = shareOf(a); tam += s.tam; ours += s.ours; }
  return { tam, ours, pen: tam ? ours / tam : 0, room: Math.max(0, tam - ours), n: accs.length };
}

/** Prospects: open leads' estimated market (none of it ours yet). */
export function leadMarket(leads = db.leads) {
  const open = leads.filter((l) => !['Converted', 'Unqualified'].includes(l.status));
  return { tam: open.reduce((s, l) => s + marketFor(l).total, 0), n: open.length };
}

/** Share bands used for colour: low / some / good / strong. */
export const SHARE_BANDS = [
  { id: 'low', label: 'Under 15%', max: 0.15 },
  { id: 'some', label: '15–35%', max: 0.35 },
  { id: 'good', label: '35–60%', max: 0.6 },
  { id: 'strong', label: '60%+', max: Infinity },
];
export const shareBand = (pen) => SHARE_BANDS.find((b) => pen < b.max).id;
export const pctTxt = (x) => `${Math.round(x * 100)}%`;
