// Segments ("lists" and rule-based tags) are described by a plain JSON spec.
// Any interpreter — the built-in rule parser or an LLM — only has to turn a
// sentence into this spec; evaluation and display are shared.
//
// Spec shape (every field optional):
// {
//   brands: string[],            // bought any of these brands ...
//   categories: string[],        // ... in any of these categories ...
//   productTerms: string[],      // ... or products whose name contains a term
//   matchAll: boolean,           // require every listed brand/category, not any
//   minQty: number,              // at least N units of the matching products
//   since: 'YYYY-MM-DD', until: 'YYYY-MM-DD',   // fixed window for matching purchases
//   withinDays: number,          // rolling window: purchases in the last N days
//   excludeBrands: [], excludeCategories: [], excludeProductTerms: [],
//   excludeSince: 'YYYY-MM-DD',  // "hasn't bought X (since date)"
//   industries: [], cities: [], tiers: ['A'|'B'|'C'], owners: [],
//   statuses: ['active'|'cooling'|'lapsed'],
//   segments: ['grower'|'steady'|'shrinker'|'new'|'lapsed'],   // performance
//   maxMiles: number, minMiles: number,
//   minSpend: number, maxSpend: number,   // on matching purchases
//   inactiveDays: number, maxInactiveDays: number, // last order N..M days ago
//   firstTime: 'brand'|'category'|'product', firstWithinDays: number,
//                                // bought a brand/category/product for the first time recently
//   dropPct, upPct: number, dropWindow: number, minUsual: number,
//                                // last N days vs their usual N days (from the 6 months before)
//   noTouchDays: number,         // no call/email/text/visit logged in N days
//   bigOrder: number,            // an order of at least $X (in the window)
//   sortBy: 'spend'|'distance'|'recent'|'name', limit: number
// }

import { db, productBySku, metrics, segmentMeta } from '../data.js?v=cc7bb090';
import { fmtDate, money, moneyK, todayISO, addDays, daysBetween, ago } from '../ui.js?v=cc7bb090';

const ARR = ['brands', 'categories', 'productTerms', 'excludeBrands', 'excludeCategories', 'excludeProductTerms', 'industries', 'cities', 'tiers', 'owners', 'statuses', 'segments'];
const NUMS = ['minQty', 'maxMiles', 'minMiles', 'minSpend', 'maxSpend', 'inactiveDays', 'maxInactiveDays', 'limit', 'withinDays', 'firstWithinDays', 'dropPct', 'upPct', 'dropWindow', 'minUsual', 'noTouchDays', 'bigOrder'];
const SEG_IDS = ['grower', 'steady', 'shrinker', 'new', 'lapsed'];

/** Clean up a spec from any source (rules or AI) so evaluation is safe. */
export function normalizeSpec(raw) {
  const s = {};
  if (!raw || typeof raw !== 'object') return s;
  for (const k of ARR) if (Array.isArray(raw[k]) && raw[k].length) s[k] = [...new Set(raw[k].map(String))];
  for (const k of NUMS) if (raw[k] != null && raw[k] !== '' && isFinite(raw[k]) && Number(raw[k]) > 0) s[k] = Number(raw[k]);
  for (const k of ['since', 'until', 'excludeSince']) if (typeof raw[k] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw[k])) s[k] = raw[k];
  if (raw.matchAll) s.matchAll = true;
  if (['brand', 'category', 'product'].includes(raw.firstTime)) s.firstTime = raw.firstTime;
  if (['spend', 'distance', 'recent', 'name'].includes(raw.sortBy)) s.sortBy = raw.sortBy;
  if (s.tiers) s.tiers = s.tiers.map((t) => t.toUpperCase()).filter((t) => 'ABC'.includes(t) && t.length === 1);
  if (s.statuses) s.statuses = s.statuses.map((t) => t.toLowerCase()).filter((t) => ['active', 'cooling', 'lapsed'].includes(t));
  if (s.segments) s.segments = s.segments.map((t) => t.toLowerCase()).filter((t) => SEG_IDS.includes(t));
  for (const k of ['tiers', 'statuses', 'segments']) if (s[k] && !s[k].length) delete s[k];
  return s;
}

export function isEmptySpec(s) { return !s || Object.keys(s).filter((k) => k !== 'sortBy').length === 0; }
const hasProductFilter = (s) => !!(s.brands || s.categories || s.productTerms);

function itemMatcher(brands, categories, terms) {
  const tl = terms ? terms.map((t) => t.toLowerCase()) : null;
  const termHit = (p) => tl.some((t) => p.name.toLowerCase().includes(t) || p.sku.toLowerCase().includes(t));
  // "M18 batteries": a product term plus a category narrows (AND) when the
  // catalog has products that are both; otherwise either one counts (OR).
  const narrow = !!(categories && tl) && db.products.some((p) => categories.includes(p.category) && termHit(p));
  if (narrow) return (p) => (!brands || brands.includes(p.brand)) && categories.includes(p.category) && termHit(p);
  return (p) => {
    if (brands && !brands.includes(p.brand)) return false;
    if (!categories && !tl) return true;
    if (categories && categories.includes(p.category)) return true;
    if (tl && termHit(p)) return true;
    return false;
  };
}
const pct = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(Math.round(x * 100))}%`;
export { pct };

/** Run a spec against the accounts. Returns rows sorted per the spec, each with a `why`. */
export function evaluate(spec) {
  const s = normalizeSpec(spec);
  const today = todayISO();
  const match = itemMatcher(s.brands, s.categories, s.productTerms);
  const hasExcl = !!(s.excludeBrands || s.excludeCategories || s.excludeProductTerms);
  const excl = hasExcl ? itemMatcher(s.excludeBrands, s.excludeCategories, s.excludeProductTerms) : null;
  let since = s.since || null;
  if (s.withinDays) { const w = addDays(today, -s.withinDays); if (!since || w > since) since = w; }
  const needsPurchase = hasProductFilter(s) || since || s.until || s.minQty;
  const lc = (arr) => arr && arr.map((x) => x.toLowerCase());
  const cities = lc(s.cities), owners = lc(s.owners), inds = lc(s.industries);
  const firstCut = s.firstTime ? addDays(today, -(s.firstWithinDays || 14)) : null;
  const rows = [];

  for (const a of db.accounts) {
    const m = metrics(a);
    if (inds && !inds.includes(a.industry.toLowerCase())) continue;
    if (cities && !cities.includes(String(a.city).toLowerCase())) continue;
    if (s.tiers && !s.tiers.includes(a.tier)) continue;
    if (owners && !owners.some((o) => a.owner.toLowerCase().includes(o))) continue;
    if (s.statuses && !s.statuses.includes(m.status)) continue;
    if (s.segments && !s.segments.includes(m.segment)) continue;
    if (s.maxMiles && m.distance > s.maxMiles) continue;
    if (s.minMiles && m.distance < s.minMiles) continue;
    if (s.inactiveDays && (m.daysSince != null && m.daysSince < s.inactiveDays)) continue;
    if (s.maxInactiveDays && (m.daysSince == null || m.daysSince > s.maxInactiveDays)) continue;
    const why = [];
    if (s.noTouchDays) {
      const lt = m.lastTouch;
      if (lt && daysBetween(lt.slice(0, 10), today) < s.noTouchDays) continue;
      why.push(lt ? `Last touch ${ago(lt.slice(0, 10))}` : 'No touches logged');
    }
    if (s.inactiveDays || s.maxInactiveDays) why.push(m.lastDate ? `Last order ${m.daysSince}d ago` : 'No orders yet');
    if (s.segments) why.push(segmentMeta(m.segment).label + (m.change != null && ['grower', 'shrinker', 'steady'].includes(m.segment) ? ` ${pct(m.change)} (6 mo)` : ''));

    if (s.dropPct || s.upPct) {
      const w = s.dropWindow || 30;
      const cut = addDays(today, -w), base = addDays(today, -(w + 180));
      let lastN = 0, prior = 0, priorOrders = 0;
      for (const o of a.orders) { const t = o.items.reduce((x, it) => x + it.qty * it.price, 0); if (o.date >= cut) lastN += t; else if (o.date >= base) { prior += t; priorOrders++; } }
      const usual = (prior / 180) * w;
      if (usual < (s.minUsual || 300)) continue;
      if (priorOrders * (w / 180) < 0.9) continue; // only regular buyers have a "usual"
      const chg = lastN / usual - 1;
      if (s.dropPct && chg > -s.dropPct / 100) continue;
      if (s.upPct && chg < s.upPct / 100) continue;
      why.push(`${pct(chg)} vs usual · ${moneyK(lastN)} vs ${moneyK(usual)} per ${w}d`);
    }

    let firstKeys = null;
    if (s.firstTime) {
      if (!m.firstDate || daysBetween(m.firstDate, firstCut) < 90) continue; // existing customers only
      firstKeys = new Map();
      if (s.firstTime === 'brand') { for (const [k, d] of m.firstBrand) if (d >= firstCut && (!s.brands || s.brands.includes(k))) firstKeys.set(k, d); }
      else if (s.firstTime === 'category') { for (const [k, d] of m.firstCat) if (d >= firstCut && (!s.categories || s.categories.includes(k))) firstKeys.set(k, d); }
      else {
        for (const [k, d] of m.firstSku) {
          const p = productBySku.get(k);
          if (d >= firstCut && p && !p.consumable && (!hasProductFilter(s) || match(p))) firstKeys.set(k, d);
        }
      }
      if (!firstKeys.size) continue;
      const label = (k) => (s.firstTime === 'product' ? (productBySku.get(k) || {}).name || k : k);
      [...firstKeys.entries()].sort((x, y) => (x[1] < y[1] ? 1 : -1)).slice(0, 2).forEach(([k, d]) => why.push(`First ${label(k)} · ${fmtDate(d, false)}`));
    }

    if (s.bigOrder) {
      const big = a.orders.filter((o) => (!since || o.date >= since) && o.items.reduce((x, it) => x + it.qty * it.price, 0) >= s.bigOrder).sort((x, y) => (x.date < y.date ? 1 : -1));
      if (!big.length) continue;
      why.push(`${money(big[0].items.reduce((x, it) => x + it.qty * it.price, 0))} order · ${fmtDate(big[0].date, false)}`);
    }

    let spend = 0, qty = 0, last = null, excluded = false;
    const prods = new Map();
    const seenBrands = new Set(), seenCats = new Set();
    for (const o of a.orders) {
      const inWin = (!since || o.date >= since) && (!s.until || o.date <= s.until);
      for (const it of o.items) {
        const p = productBySku.get(it.sku);
        if (!p) continue;
        if (excl && excl(p) && (!s.excludeSince || o.date >= s.excludeSince)) excluded = true;
        if (firstKeys) {
          const key = s.firstTime === 'brand' ? p.brand : s.firstTime === 'category' ? p.category : p.sku;
          if (!firstKeys.has(key) || o.date < firstCut) continue;
        } else if (!inWin || !match(p)) continue;
        spend += it.qty * it.price; qty += it.qty;
        if (!last || o.date > last) last = o.date;
        seenBrands.add(p.brand); seenCats.add(p.category);
        const e = prods.get(p.sku) || { product: p, qty: 0, spend: 0 };
        e.qty += it.qty; e.spend += it.qty * it.price; prods.set(p.sku, e);
      }
    }
    if (excluded) continue;
    if (!firstKeys && needsPurchase && qty === 0) continue;
    if (s.matchAll) {
      if (s.brands && !s.brands.every((b) => seenBrands.has(b))) continue;
      if (s.categories && !s.categories.every((c) => seenCats.has(c))) continue;
    }
    if (s.minQty && qty < s.minQty) continue;
    if (s.minSpend && spend < s.minSpend) continue;
    if (s.maxSpend && spend > s.maxSpend) continue;
    const behavioural = !!(s.firstTime || s.dropPct || s.upPct || s.segments || s.noTouchDays || s.inactiveDays);
    if (!needsPurchase && !firstKeys) spend = m.spend12;
    rows.push({ account: a, m, spend, qty, last: last || m.lastDate, products: [...prods.values()].sort((x, y) => y.spend - x.spend), why, behavioural });
  }

  const by = s.sortBy || (s.firstTime ? 'recent' : s.maxMiles && !needsPurchase ? 'distance' : 'spend');
  const cmp = {
    spend: (x, y) => y.spend - x.spend,
    distance: (x, y) => x.m.distance - y.m.distance,
    recent: (x, y) => ((x.last || '') < (y.last || '') ? 1 : -1),
    name: (x, y) => x.account.name.localeCompare(y.account.name),
  }[by];
  rows.sort(cmp);
  return s.limit ? rows.slice(0, s.limit) : rows;
}

/** Human-readable criteria chips. */
export function describe(spec) {
  const s = normalizeSpec(spec);
  const out = [];
  const join = (a) => a.join(' or ');
  if (s.firstTime) out.push({ k: 'accent', t: `First-time ${s.firstTime === 'product' ? 'SKU' : s.firstTime}${s.brands ? ' (' + join(s.brands) + ')' : ''}${s.categories && s.firstTime !== 'product' ? ' (' + join(s.categories) + ')' : ''} · last ${s.firstWithinDays || 14}d` });
  else {
    if (s.brands) out.push({ k: 'accent', t: `Bought ${s.matchAll ? s.brands.join(' + ') : join(s.brands)}` });
    if (s.categories) out.push({ k: 'accent', t: `${s.brands ? 'In' : 'Bought'} ${s.matchAll ? s.categories.join(' + ') : join(s.categories)}` });
  }
  if (s.productTerms) out.push({ k: 'accent', t: `Product: ${s.productTerms.map((t) => `“${t}”`).join(' or ')}` });
  if (s.minQty) out.push({ k: 'accent', t: `${s.minQty}+ units` });
  if (s.withinDays && !s.since) out.push({ k: 'info', t: `Last ${s.withinDays} days` });
  if (s.since && s.until) out.push({ k: 'info', t: `${fmtDate(s.since)} – ${fmtDate(s.until)}` });
  else if (s.since) out.push({ k: 'info', t: `Since ${fmtDate(s.since)}` });
  else if (s.until) out.push({ k: 'info', t: `Before ${fmtDate(s.until)}` });
  const ex = [...(s.excludeBrands || []), ...(s.excludeCategories || []), ...(s.excludeProductTerms || []).map((t) => `“${t}”`)];
  if (ex.length) out.push({ k: 'bad', t: `Never bought ${join(ex)}${s.excludeSince ? ` since ${fmtDate(s.excludeSince)}` : ''}` });
  if (s.dropPct) out.push({ k: 'bad', t: `Spend down ${s.dropPct}%+ · last ${s.dropWindow || 30}d vs usual` });
  if (s.upPct) out.push({ k: 'good', t: `Spend up ${s.upPct}%+ · last ${s.dropWindow || 30}d vs usual` });
  if (s.segments) out.push({ k: 'violet', t: `Trend: ${s.segments.map((x) => segmentMeta(x).label).join(' or ')}` });
  if (s.inactiveDays && s.maxInactiveDays) out.push({ k: 'warn', t: `Last order ${s.inactiveDays}–${s.maxInactiveDays} days ago` });
  else if (s.inactiveDays) out.push({ k: 'warn', t: `No purchase in ${s.inactiveDays}+ days` });
  else if (s.maxInactiveDays) out.push({ k: 'good', t: `Bought in the last ${s.maxInactiveDays} days` });
  if (s.noTouchDays) out.push({ k: 'warn', t: `No touch in ${s.noTouchDays}+ days` });
  if (s.bigOrder) out.push({ k: 'good', t: `Order ≥ ${money(s.bigOrder)}` });
  if (s.statuses) out.push({ k: 'warn', t: `Status: ${s.statuses.join(', ')}` });
  if (s.industries) out.push({ k: '', t: join(s.industries) });
  if (s.cities) out.push({ k: '', t: `In ${join(s.cities)}` });
  if (s.maxMiles && s.minMiles) out.push({ k: '', t: `${s.minMiles}–${s.maxMiles} mi from store` });
  else if (s.maxMiles) out.push({ k: '', t: `Within ${s.maxMiles} mi` });
  else if (s.minMiles) out.push({ k: '', t: `${s.minMiles}+ mi away` });
  if (s.tiers) out.push({ k: '', t: `Tier ${s.tiers.join('/')}` });
  if (s.owners) out.push({ k: '', t: `Owner: ${s.owners.join(', ')}` });
  if (s.minSpend) out.push({ k: 'good', t: `Spent ≥ ${money(s.minSpend)}` });
  if (s.maxSpend) out.push({ k: 'good', t: `Spent ≤ ${money(s.maxSpend)}` });
  if (s.limit) out.push({ k: 'violet', t: `Top ${s.limit}${s.sortBy === 'distance' ? ' nearest' : ' by spend'}` });
  return out;
}

const SINGULAR = {
  'Power Tools': 'power tool', 'Batteries & Chargers': 'battery & charger', 'Hand Tools': 'hand tool', 'Air Compressors': 'air compressor',
  'Air Tools': 'air tool', Welding: 'welding', 'Safety & PPE': 'safety & PPE', Fasteners: 'fastener', Storage: 'storage', 'Measuring & Layout': 'measuring & layout',
  Lighting: 'lighting', Generators: 'generator', 'Paint Sprayers': 'paint sprayer', 'Plumbing Tools': 'plumbing tool', 'Concrete & Masonry': 'concrete & masonry', 'Blades & Abrasives': 'blade & abrasive',
  'Pressure Washers': 'pressure washer', 'Material Handling': 'material handling',
};
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);

/** A short, readable list name from a spec. */
export function autoName(spec) {
  const s = normalizeSpec(spec);
  const parts = [];
  const what = [];
  if (s.brands) what.push(s.brands.join(s.matchAll ? ' + ' : '/'));
  if (s.productTerms) what.push(s.productTerms.join('/'));
  if (s.categories) what.push(s.categories.map((c) => SINGULAR[c] || c.toLowerCase()).join('/'));
  if (s.firstTime) parts.push(`First-time ${what.length ? what.join(' ') : s.firstTime === 'product' ? 'SKU' : s.firstTime} buyers`);
  else if (what.length) parts.push(cap(what.join(' ')) + ' buyers');
  if (s.segments) parts.unshift(s.segments.map((x) => segmentMeta(x).label).join('/'));
  if (s.industries) parts.unshift(s.industries.join('/'));
  if (s.dropPct) parts.push(`down ${s.dropPct}%+`);
  if (s.upPct) parts.push(`up ${s.upPct}%+`);
  if (s.noTouchDays) parts.push(`no touch ${s.noTouchDays}d`);
  if (s.bigOrder) parts.push(`orders ≥ ${moneyK(s.bigOrder)}`);
  if (!parts.length && s.inactiveDays) parts.push(`Quiet ${s.inactiveDays}+ days`);
  else if (s.inactiveDays) parts.push(`quiet ${s.inactiveDays}+ days`);
  if (!parts.length && s.statuses) parts.push(s.statuses.map(cap).join('/') + ' accounts');
  if (s.owners) parts.push(s.owners.join('/'));
  if (s.tiers) parts.length ? parts.push(`Tier ${s.tiers.join('/')}`) : parts.push(`Tier ${s.tiers.join('/')} accounts`);
  if (!parts.length && s.cities) parts.push(`${s.cities.join('/')} accounts`);
  else if (s.cities) parts.push(`in ${s.cities.join('/')}`);
  if (!parts.length && (s.maxMiles || s.minMiles)) parts.push(s.maxMiles ? `Accounts within ${s.maxMiles} mi` : `Accounts ${s.minMiles}+ mi out`);
  else if (s.maxMiles) parts.push(`≤ ${s.maxMiles} mi`);
  const ex = [...(s.excludeBrands || []), ...(s.excludeCategories || []).map((c) => SINGULAR[c] || c), ...(s.excludeProductTerms || [])];
  if (ex.length) parts.push(`no ${ex.join('/')}`);
  if (!parts.length && (s.minSpend || s.limit)) parts.push(s.limit ? `Top ${s.limit} customers` : `Spent ${money(s.minSpend)}+`);
  if (!parts.length) parts.push('Custom list');
  let name = parts.join(' · ');
  if (s.withinDays && !s.firstTime && !s.since) name += ` · ${s.withinDays}d`;
  if (s.since && !s.until) name += ' · since ' + fmtDate(s.since, false);
  return name.length > 70 ? name.slice(0, 68) + '…' : name;
}

export function csvFor(rows) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Account', 'Industry', 'City', 'Distance (mi)', 'Tier', 'Owner', 'Trend', 'Why', 'Matched spend', 'Matched units', 'Last purchase', 'Top products', 'Phone', 'Website'];
  const lines = rows.map((r) => [r.account.name, r.account.industry, r.account.city, r.m.distance.toFixed(1), r.account.tier, r.account.owner, segmentMeta(r.m.segment).label, (r.why || []).join('; '), r.spend.toFixed(2), r.qty, r.last, r.products.slice(0, 3).map((p) => p.product.brand + ' ' + p.product.name).join('; '), r.account.phone, r.account.website].map(q).join(','));
  return [head.map(q).join(','), ...lines].join('\n');
}
