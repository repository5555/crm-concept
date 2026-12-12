// Rule-based interpreter: turns a plain-English request into a segment spec.
// Deliberately simple and predictable; an LLM can replace it later (see
// ./index.js and docs/claude-integration.md) without touching the UI.

import { todayISO, addDays, toISO } from '../ui.js';
import { REPS } from '../config.js';

const BRAND_ALIASES = {
  Milwaukee: ['milwaukee', 'milwaukee tool', 'mke'], DeWalt: ['de walt', 'de-walt', 'dewault'], Makita: ['makita'], Bosch: ['bosch'],
  Hilti: ['hilti'], 'Ingersoll Rand': ['ingersoll rand', 'ingersoll-rand', 'ingersoll'], Quincy: ['quincy'],
  'California Air Tools': ['california air tools', 'california air'], 'Campbell Hausfeld': ['campbell hausfeld', 'campbell'], Bostitch: ['bostitch'],
  'Lincoln Electric': ['lincoln electric', 'lincoln'], Miller: ['miller electric', 'miller'], Graco: ['graco'], 'Klein Tools': ['klein tools', 'klein'],
  Stanley: ['stanley', 'fatmax'], Ridgid: ['ridgid', 'rigid'], Generac: ['generac'], Honda: ['honda'], '3M': ['3m', '3 m'],
  'Simpson Strong-Tie': ['simpson strong-tie', 'simpson strong tie', 'strong-tie', 'strong tie', 'simpson'], Diablo: ['diablo'], Norton: ['norton'],
};
const CATEGORY_ALIASES = {
  'Air Compressors': ['air compressor', 'compressor', 'shop air'],
  'Air Tools': ['air tool', 'pneumatic tool', 'pneumatic', 'nailer', 'nail gun', 'air ratchet', 'air hose', 'hose reel'],
  Welding: ['welding equipment', 'welding supplies', 'welding gear', 'welding', 'welder', 'mig', 'tig', 'plasma cutter'],
  'Batteries & Chargers': ['battery', 'batteries', 'charger'],
  'Power Tools': ['power tool', 'cordless tool', 'cordless', 'drill', 'saw', 'grinder', 'impact driver'],
  'Hand Tools': ['hand tool', 'plier', 'wrench', 'screwdriver', 'socket set', 'mechanics tool', 'tool kit', 'tool set'],
  'Safety & PPE': ['safety gear', 'safety equipment', 'safety', 'ppe', 'glasses', 'respirator', 'ear protection', 'earmuff'],
  Fasteners: ['fastener', 'screws', 'anchor', 'nails'],
  Storage: ['tool storage', 'storage', 'tool box', 'toolbox', 'tool boxes', 'toolboxes'],
  'Measuring & Layout': ['measuring', 'layout', 'laser', 'level', 'tape'],
  Lighting: ['lighting', 'light', 'work light'],
  Generators: ['generator', 'backup power', 'portable power'],
  'Paint Sprayers': ['paint sprayer', 'sprayer', 'airless', 'paint equipment', 'paint'],
  'Plumbing Tools': ['plumbing tool', 'plumbing equipment', 'pipe tool'],
  'Concrete & Masonry': ['concrete tool', 'masonry tool', 'concrete', 'rotary hammer', 'sds'],
  'Blades & Abrasives': ['blade', 'saw blade', 'abrasive', 'cut-off wheel', 'cutoff wheel', 'cut off wheel', 'consumable'],
};
// Distinctive product-line words: match on product names, more precise than categories.
const PRODUCT_TERMS = {
  M18: ['m18'], M12: ['m12'], PACKOUT: ['packout', 'pack out'], FLEXVOLT: ['flexvolt', 'flex volt'], SAWZALL: [], 'impact wrench': ['impact wrench', 'impact gun'],
  'hammer drill': ['hammer drill'], 'circular saw': ['circular saw'], 'table saw': ['table saw'], 'rotary screw': ['rotary screw'], 'two-stage': ['two-stage', 'two stage'],
  '60 gallon': ['60 gallon', '60-gallon', '60 gal'], '80 gallon': ['80 gallon', '80-gallon', '80 gal'], 'framing nailer': ['framing nailer'], 'roofing nailer': ['roofing nailer'],
  'tower light': [], 'flood light': [], plasma: ['plasma'], 'MIG wire': ['mig wire', 'welding wire'], helmet: ['welding helmet', 'helmet'], 'hard hat': [], 'pipe wrench': [],
  'press tool': [], 'drain cleaning': ['drain machine', 'drain cleaner', 'drain cleaning'], 'core drill': [], multimeter: [], 'tape measure': [],
};
const INDUSTRY_ALIASES = {
  'Electrical Contractor': ['electrical contractor', 'electricians', 'electrician', 'electrical', 'electric companies'],
  'Plumbing & HVAC': ['plumbing contractor', 'plumbing companies', 'plumbers', 'plumber', 'plumbing', 'hvac', 'mechanical contractor'],
  'General Contractor': ['general contractor', 'gcs', 'gc', 'builders', 'construction companies', 'contractors'],
  'Auto Repair': ['auto repair', 'auto shop', 'repair shop', 'mechanics', 'garages', 'garage', 'car care'],
  'Fleet Maintenance': ['fleet maintenance', 'fleet', 'truck repair', 'diesel shop'],
  'Metal Fabrication': ['metal fabrication', 'metal fabricators', 'fabricators', 'fab shop', 'fabrication', 'welding shop', 'metalworks', 'steel'],
  Roofing: ['roofing contractor', 'roofers', 'roofer', 'roofing'],
  Landscaping: ['landscapers', 'landscaper', 'landscaping', 'lawn care'],
  'Property Management': ['property management', 'property managers', 'property manager', 'apartment', 'landlords'],
  Manufacturing: ['manufacturers', 'manufacturer', 'manufacturing', 'factories', 'factory', 'plants'],
  'Painting Contractor': ['painting contractor', 'painters', 'painter', 'painting companies', 'painting'],
  'Concrete & Masonry': ['concrete contractor', 'concrete companies', 'concrete crews', 'masonry contractor', 'masons', 'masonry', 'flatwork'],
  'Remodeling & Carpentry': ['remodelers', 'remodeler', 'remodeling', 'carpenters', 'carpentry', 'home improvement'],
  'Public Works': ['public works', 'municipal', 'municipalities', 'township', 'government', 'county'],
  'School Facilities': ['school district', 'schools', 'school'],
  'Farm & Agriculture': ['farms', 'farm', 'farmers', 'agriculture', 'agricultural', 'ag customers'],
  'Auto Body & Collision': ['auto body', 'body shop', 'collision'],
  'Excavation & Site Work': ['excavation', 'excavators', 'excavating', 'site work', 'earthworks'],
};

const NUMWORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, eighteen: 18, twenty: 20, thirty: 30, ninety: 90 };
const UNIT_DAYS = { day: 1, week: 7, month: 30.4, year: 365, quarter: 91 };
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const N = '(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|twelve|eighteen|twenty|thirty|ninety)';
const toNum = (x) => (x == null ? 1 : NUMWORDS[x] ?? Number(x));
const toDays = (n, unit) => Math.round(toNum(n) * UNIT_DAYS[unit.replace(/s$/, '')]);

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function plural(p) {
  const e = escapeRe(p);
  if (/y$/.test(p)) return `${e.slice(0, -1)}(?:y|ies)`;
  if (/(s|sh|ch|x)$/.test(p)) return `${e}(?:es)?`;
  return `${e}s?`;
}

// Build one ordered dictionary so longer phrases win ("impact wrench" beats "wrench").
function buildDictionary(vocab) {
  const entries = [];
  const add = (type, value, phrases) => { for (const ph of new Set([value.toLowerCase(), ...phrases])) entries.push({ type, value, ph }); };
  const brands = vocab.brands || Object.keys(BRAND_ALIASES);
  for (const b of brands) add('brand', b, BRAND_ALIASES[b] || []);
  for (const [c, al] of Object.entries(CATEGORY_ALIASES)) add('category', c, al);
  for (const [t, al] of Object.entries(PRODUCT_TERMS)) add('product', t, al);
  for (const [i, al] of Object.entries(INDUSTRY_ALIASES)) add('industry', i, al);
  for (const city of vocab.cities || []) add('city', city, []);
  entries.sort((a, b) => b.ph.length - a.ph.length);
  return entries.map((e) => ({ ...e, re: new RegExp(`(?<![a-z0-9])${plural(e.ph)}(?![a-z0-9])`, 'g') }));
}
let dictCache = null, dictKey = '';

/**
 * Parse text into a spec. `vocab` supplies live values ({brands, cities}).
 * Returns { spec, understood: string[] } where `understood` lists matched phrases.
 */
export function parseRules(input, vocab = {}) {
  const key = JSON.stringify([vocab.brands, vocab.cities]);
  if (!dictCache || key !== dictKey) { dictCache = buildDictionary(vocab); dictKey = key; }
  const today = vocab.today || todayISO();
  const spec = {};
  const hits = [];
  let t = ' ' + String(input).toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9$.,'&%\- ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  const take = (re, fn) => { t = t.replace(re, (...m) => { const r = fn(...m); if (r !== false) { hits.push(m[0].trim()); return ' '; } return m[0]; }); };

  // 1. "hasn't bought anything in 90 days" / "inactive for 6 months" → lapsed filter
  take(new RegExp(`\\b(?:haven't|have not|hasn't|has not|not|no|didn't|did not|without)\\s+(?:any\\s+)?(?:bought|purchased|ordered|buy|purchase|order|purchases|orders|activity)(?:\\s+anything)?\\s+(?:in|for|within)\\s+(?:the\\s+)?(?:last\\s+|past\\s+|over\\s+)?${N}?\\s*(day|week|month|year|quarter)s?\\b`, 'g'),
    (_, n, u) => { spec.inactiveDays = toDays(n, u); });
  take(new RegExp(`\\b(?:inactive|lapsed|dormant|quiet|gone quiet)\\s+(?:for\\s+)?(?:over\\s+|more than\\s+|at least\\s+)?${N}\\+?\\s*(day|week|month|year)s?\\b`, 'g'), (_, n, u) => { spec.inactiveDays = toDays(n, u); });
  take(/\b(?:haven't|have not|hasn't|has not|not)\s+(?:bought|purchased|ordered)(?:\s+anything)?\s+(?:recently|lately)\b/g, () => { spec.inactiveDays = 90; });
  take(/\b(lapsed|dormant|inactive|churned|lost)\b/g, () => { (spec.statuses ||= []).push('lapsed'); });
  take(/\b(at[- ]risk|cooling(?: off)?|slipping)\b/g, () => { (spec.statuses ||= []).push('cooling'); });
  take(/\b(active)\s+(?=customers|accounts|buyers)/g, () => { (spec.statuses ||= []).push('active'); });

  // 2. distance
  take(/\b(?:within|inside|under|less than|closer than|in)\s+(?:a\s+)?(\d+(?:\.\d+)?)\s*(?:-|\s)?(?:mi|mile|miles)\b(?:\s+(?:radius|of (?:the )?store|from (?:the )?store|of us|away))?/g, (_, n) => { spec.maxMiles = Number(n); });
  take(/\b(?:beyond|over|more than|further than|farther than|outside(?: of)?|past)\s+(\d+(?:\.\d+)?)\s*(?:mi|mile|miles)\b(?:\s+(?:away|out|from (?:the )?store))?/g, (_, n) => { spec.minMiles = Number(n); });
  take(/\b(\d+(?:\.\d+)?)\s*(?:mi|mile|miles)\s+(?:radius|of (?:the )?store|from (?:the )?store|of us|away|ring)\b/g, (_, n) => { spec.maxMiles = Number(n); });
  take(/\b(?:near(?:by)?|close to)\s+(?:the\s+)?(?:store|us|shop)\b|\bnearby\b|\bclosest\b|\bnearest\b/g, (m) => { if (/clos|near/.test(m) && /closest|nearest/.test(m)) spec.sortBy = 'distance'; else spec.maxMiles = spec.maxMiles || 10; });

  // 3. money
  const money = '\\$\\s?(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k|m|thousand|million)?|(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k|m|thousand|million|dollars|bucks)\\b';
  const amount = (a, ak, b, bk) => { const n = Number(String(a ?? b).replace(/,/g, '')); const k = (ak || bk || '').toLowerCase(); return n * (k === 'k' || k === 'thousand' ? 1e3 : k === 'm' || k === 'million' ? 1e6 : 1); };
  take(new RegExp(`\\b(?:spent|spend|spending|worth|revenue|sales|bought|purchased|with)?\\s*(?:over|more than|above|at least|greater than|north of|>=?|\\+)\\s*(?:${money})`, 'g'), (_, a, ak, b, bk) => { spec.minSpend = amount(a, ak, b, bk); });
  take(new RegExp(`\\b(?:spent|spend|spending)?\\s*(?:under|less than|below|at most|<=?)\\s*(?:${money})`, 'g'), (_, a, ak, b, bk) => { spec.maxSpend = amount(a, ak, b, bk); });
  take(new RegExp(`\\b(?:spent|spend|spending)\\s+(?:${money})(?:\\s*(?:\\+|or more|plus))?`, 'g'), (_, a, ak, b, bk) => { spec.minSpend = amount(a, ak, b, bk); });
  take(/\btop\s+(\d+)\b/g, (_, n) => { spec.limit = Number(n); spec.sortBy ||= 'spend'; });
  take(/\b(?:biggest|best|largest|top) (?:customers|accounts|buyers|spenders)\b|\bbig spenders\b|\bwhales\b/g, () => { spec.sortBy = 'spend'; if (!spec.limit) spec.limit = 20; });

  // 4. tiers and owners
  take(/\btier\s*([abc])\b|\b([abc])[- ]tier\b|\b([abc])[- ]accounts\b/g, (_, a, b, c) => { (spec.tiers ||= []).push((a || b || c).toUpperCase()); });
  take(/\b(?:key|strategic|top[- ]tier) accounts\b/g, () => { (spec.tiers ||= []).push('A'); });
  for (const rep of REPS) {
    const [first, last] = rep.toLowerCase().split(' ');
    take(new RegExp(`\\b(?:owned by|managed by|for|rep(?:resentative)?|assigned to)?\\s*${first}(?:\\s+${last})?(?:'s|s')?\\b(?:\\s+(?:accounts|customers|book|territory))?`, 'g'), () => { (spec.owners ||= []).push(rep); });
  }

  // 5. split include / exclude
  const exRe = /\b(?:but (?:have |has )?(?:not|never)|but (?:haven't|hasn't|didn't|don't|doesn't)|(?:who|that|and) (?:have |has )?never|(?:who|that|and) (?:haven't|hasn't|have not|has not|didn't|did not|don't|do not|doesn't)|haven't (?:ever )?(?:bought|purchased)|never (?:bought|purchased|ordered)|without|excluding|except|minus|not including|no longer buy(?:ing)?)\b/;
  let inc = t, exc = '';
  const ex = t.match(exRe);
  if (ex) { inc = t.slice(0, ex.index); exc = t.slice(ex.index + ex[0].length); hits.push(ex[0]); }

  // 6. time windows (per part)
  const windowOf = (part, onSince, onUntil) => {
    let p = part;
    const tk = (re, fn) => { p = p.replace(re, (...m) => { fn(...m); hits.push(m[0].trim()); return ' '; }); };
    tk(new RegExp(`\\b(?:in|within|during|over|for)?\\s*(?:the\\s+)?(?:last|past|previous)\\s+${N}?\\s*(day|week|month|year|quarter)s?\\b`, 'g'), (_, n, u) => onSince(addDays(today, -toDays(n, u))));
    tk(/\b(?:this|the current) year\b|\bytd\b|\byear to date\b/g, () => onSince(today.slice(0, 4) + '-01-01'));
    tk(/\blast year\b/g, () => { const y = Number(today.slice(0, 4)) - 1; onSince(`${y}-01-01`); onUntil(`${y}-12-31`); });
    tk(/\bthis month\b/g, () => onSince(today.slice(0, 8) + '01'));
    tk(/\b(?:this|the last) quarter\b/g, () => onSince(addDays(today, -91)));
    tk(/\b(?:in|during)\s+(20\d\d)\b/g, (_, y) => { onSince(`${y}-01-01`); onUntil(`${y}-12-31`); });
    tk(/\bsince\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+(20\d\d))?/g, (_, mo, y) => {
      const mi = MONTHS.indexOf(mo); let yr = y ? Number(y) : Number(today.slice(0, 4));
      if (!y && toISO(new Date(yr, mi, 1)) > today) yr--;
      onSince(toISO(new Date(yr, mi, 1)));
    });
    tk(/\bsince\s+(20\d\d)\b/g, (_, y) => onSince(`${y}-01-01`));
    tk(/\brecent(?:ly)?\b/g, () => onSince(addDays(today, -90)));
    return p;
  };
  inc = windowOf(inc, (d) => { spec.since = d; }, (d) => { spec.until = d; });
  exc = windowOf(exc, (d) => { spec.excludeSince = d; }, () => {});

  // 7. quantity ("more than 5 compressors", "3 or more")
  inc = inc.replace(/\b(?:more than|over|at least|>=?)\s+(\d+)\b(?!\s*(?:%|percent))|\b(\d+)\s*(?:\+|or more)/g, (m, a, b) => {
    const n = Number(a ?? b); spec.minQty = /more than|over|>(?!=)/.test(m) ? n + 1 : n; hits.push(m.trim()); return ' ';
  });
  if (/\bboth\b/.test(inc)) spec.matchAll = true;

  // 8. dictionary terms
  const scan = (part, mode) => {
    let p = part;
    for (const e of dictCache) {
      e.re.lastIndex = 0;
      if (!e.re.test(p)) continue;
      e.re.lastIndex = 0;
      p = p.replace(e.re, (m) => { hits.push(m); return ' '.repeat(m.length); });
      const key = { brand: 'brands', category: 'categories', product: 'productTerms', industry: 'industries', city: 'cities' }[e.type];
      const k = mode === 'exclude' && ['brands', 'categories', 'productTerms'].includes(key) ? 'exclude' + key[0].toUpperCase() + key.slice(1) : key;
      (spec[k] ||= []);
      if (!spec[k].includes(e.value)) spec[k].push(e.value);
    }
    return p;
  };
  scan(inc, 'include');
  scan(exc, 'exclude');

  // A product term that already implies a category makes the broad category redundant.
  for (const k of Object.keys(spec)) if (Array.isArray(spec[k])) spec[k] = [...new Set(spec[k])];
  return { spec, understood: hits.filter(Boolean) };
}

export const EXAMPLES = [
  'Customers who bought Milwaukee products',
  'All customers who bought air compressors',
  'Milwaukee buyers who never bought a compressor',
  'Electricians within 10 miles',
  'Welding customers in the last 6 months',
  "Haven't purchased anything in 90 days",
  'Top 10 DeWalt customers',
  'Tier A accounts that spent over $25k this year',
];
