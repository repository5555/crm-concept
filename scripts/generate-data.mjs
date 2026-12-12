// Generates deterministic, clearly fictional demo data for the CRM.
// Run: node scripts/generate-data.mjs  (writes data/seed.json)
//
// All company and person names are invented. Phone numbers use the
// reserved 555-01xx range. Product brands are real tool brands so the
// demo feels like a real hardware / tool supply store.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STORE, REPS } from '../src/config.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const AS_OF = '2026-12-11';
const TODAY = new Date(AS_OF + 'T12:00:00Z');
const DAY = 86400000;

// ---------- seeded random ----------
let seed = 20261211;
function rand() {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (a, b) => Math.floor(a + rand() * (b - a + 1));
const rf = (a, b) => a + rand() * (b - a);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;
function wpick(weights) { // {key: weight}
  const entries = Object.entries(weights);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [k, w] of entries) { if ((r -= w) <= 0) return k; }
  return entries[entries.length - 1][0];
}
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const daysAgo = (n) => iso(TODAY.getTime() - n * DAY);
const round2 = (n) => Math.round(n * 100) / 100;

// ---------- geography (towns around Columbus, OH) ----------
const TOWNS = [
  ['Columbus', 39.9612, -82.9988, ['43215', '43204', '43228', '43219', '43207', '43229'], 14],
  ['Dublin', 40.0992, -83.1141, ['43017', '43016'], 5],
  ['Westerville', 40.1262, -82.9291, ['43081', '43082'], 5],
  ['Hilliard', 40.0334, -83.1588, ['43026'], 5],
  ['Grove City', 39.8815, -83.0930, ['43123'], 5],
  ['Gahanna', 40.0192, -82.8793, ['43230'], 4],
  ['Reynoldsburg', 39.9548, -82.8121, ['43068'], 4],
  ['Worthington', 40.0931, -83.0180, ['43085'], 3],
  ['Upper Arlington', 40.0270, -83.0624, ['43221'], 2],
  ['Pickerington', 39.8842, -82.7535, ['43147'], 3],
  ['Groveport', 39.8784, -82.8838, ['43125'], 4],
  ['Obetz', 39.8790, -82.9507, ['43207'], 3],
  ['Whitehall', 39.9667, -82.8855, ['43213'], 3],
  ['Canal Winchester', 39.8429, -82.8046, ['43110'], 2],
  ['New Albany', 40.0812, -82.8088, ['43054'], 2],
  ['Powell', 40.1578, -83.0752, ['43065'], 2],
  ['Lewis Center', 40.1984, -83.0102, ['43035'], 2],
  ['Plain City', 40.1073, -83.2674, ['43064'], 2],
  ['West Jefferson', 39.9445, -83.2688, ['43162'], 1],
  ['Delaware', 40.2987, -83.0680, ['43015'], 3],
  ['Sunbury', 40.2425, -82.8591, ['43074'], 1],
  ['Johnstown', 40.1537, -82.6852, ['43031'], 1],
  ['Pataskala', 39.9956, -82.6743, ['43062'], 2],
  ['Ashville', 39.7156, -82.9530, ['43103'], 1],
  ['Marysville', 40.2364, -83.3671, ['43040'], 2],
  ['London', 39.8865, -83.4483, ['43140'], 1],
  ['Circleville', 39.6006, -82.9460, ['43113'], 2],
  ['Lancaster', 39.7137, -82.5993, ['43130'], 3],
  ['Newark', 40.0581, -82.4013, ['43055'], 2],
  ['Heath', 40.0228, -82.4446, ['43056'], 1],
  ['Mount Vernon', 40.3934, -82.4857, ['43050'], 1],
  ['Chillicothe', 39.3331, -82.9824, ['45601'], 1],
  ['Springfield', 39.9242, -83.8088, ['45502'], 1],
];
const STREETS = ['Commerce Dr', 'Industrial Pkwy', 'Trade Center Dr', 'Enterprise Ave', 'Corporate Blvd', 'Depot St', 'Mill St', 'Railroad St', 'Foundry Way', 'Distribution Dr', 'Venture Ct', 'Kiln Rd', 'Granite Way', 'Harmon Ave', 'Beacon Pkwy', 'Quarry Rd', 'Lakeview Dr', 'Main St', 'Market St', 'Outerbelt Dr', 'Gateway Ct', 'Pike Rd', 'Ridge Rd', 'Station Rd', 'Westpoint Dr', 'Eastgate Blvd'];
const AREA = ['614', '380', '740', '937', '220'];
const usedPhones = new Set();
function phone(town) {
  const area = ['Columbus', 'Dublin', 'Westerville', 'Hilliard', 'Grove City', 'Gahanna', 'Reynoldsburg', 'Worthington', 'Upper Arlington', 'Whitehall', 'Obetz', 'Groveport', 'New Albany'].includes(town) ? pick(['614', '614', '380']) : pick(AREA);
  for (let tries = 0; ; tries++) {
    const p = `(${tries > 30 ? pick(AREA) : area}) 555-01${String(ri(0, 99)).padStart(2, '0')}`;
    if (!usedPhones.has(p) && p !== STORE.phone) { usedPhones.add(p); return p; }
  }
}
function milesBetween(a, b) {
  const R = 3958.8, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function placeIn(townName) {
  const t = TOWNS.find((x) => x[0] === townName) || pick(TOWNS);
  const spread = t[0] === 'Columbus' ? 0.07 : 0.03;
  return { city: t[0], zip: pick(t[3]), lat: round6(t[1] + rf(-spread, spread)), lng: round6(t[2] + rf(-spread, spread) * 1.3) };
}
function round6(n) { return Math.round(n * 1e6) / 1e6; }
function townWeights() { return Object.fromEntries(TOWNS.map((t) => [t[0], t[4]])); }

// ---------- product catalog ----------
const C = {
  PT: 'Power Tools', BAT: 'Batteries & Chargers', HT: 'Hand Tools', AC: 'Air Compressors', AT: 'Air Tools',
  WE: 'Welding', PPE: 'Safety & PPE', FA: 'Fasteners', ST: 'Storage', ML: 'Measuring & Layout', LI: 'Lighting',
  GEN: 'Generators', PS: 'Paint Sprayers', PL: 'Plumbing Tools', CM: 'Concrete & Masonry', BL: 'Blades & Abrasives',
};
// [sku, name, brand, category, price, consumable?]
const PRODUCTS = [
  ['MW-2904-20', 'M18 FUEL 1/2" Hammer Drill/Driver', 'Milwaukee', C.PT, 229],
  ['MW-2953-20', 'M18 FUEL 1/4" Hex Impact Driver', 'Milwaukee', C.PT, 179],
  ['MW-2732-20', 'M18 FUEL 7-1/4" Circular Saw', 'Milwaukee', C.PT, 279],
  ['MW-2821-20', 'M18 FUEL SAWZALL Reciprocating Saw', 'Milwaukee', C.PT, 299],
  ['MW-2967-20', 'M18 FUEL 1/2" High Torque Impact Wrench', 'Milwaukee', C.PT, 349],
  ['MW-2880-20', 'M18 FUEL 4-1/2" Braking Grinder', 'Milwaukee', C.PT, 219],
  ['MW-48-11-1812', 'M18 HIGH OUTPUT XC 12.0Ah Battery', 'Milwaukee', C.BAT, 299],
  ['MW-48-59-1802', 'M18 Dual Bay Rapid Charger', 'Milwaukee', C.BAT, 149],
  ['MW-2367-20', 'M12 ROVER Service & Repair Flood Light', 'Milwaukee', C.LI, 99],
  ['MW-2136-20', 'M18 ROCKET Tower Light', 'Milwaukee', C.LI, 399],
  ['MW-48-22-8426', 'PACKOUT Rolling Tool Box', 'Milwaukee', C.ST, 199],
  ['MW-48-22-8425', 'PACKOUT Large Tool Box', 'Milwaukee', C.ST, 129],
  ['MW-2840-20', 'M18 FUEL 2 Gallon Quiet Compressor', 'Milwaukee', C.AC, 449],
  ['MW-48-22-3690', 'TORQUE LOCK Locking Pliers Set (4 pc)', 'Milwaukee', C.HT, 69],
  ['MW-48-00-5026', 'SAWZALL Demolition Blades (25 pk)', 'Milwaukee', C.BL, 64, true],
  ['MW-48-73-1300', 'BOLT Hard Hat, Type 1 Class C', 'Milwaukee', C.PPE, 49, true],
  ['DW-DCD996B', '20V MAX XR Hammer Drill', 'DeWalt', C.PT, 219],
  ['DW-DCF887B', '20V MAX XR Impact Driver', 'DeWalt', C.PT, 169],
  ['DW-DCS578B', 'FLEXVOLT 60V MAX 7-1/4" Circular Saw', 'DeWalt', C.PT, 299],
  ['DW-DWE7491RS', '10" Jobsite Table Saw with Rolling Stand', 'DeWalt', C.PT, 649],
  ['DW-DCB612', 'FLEXVOLT 12.0Ah Battery', 'DeWalt', C.BAT, 279],
  ['DW-DWFP55126', '6 Gallon Pancake Air Compressor', 'DeWalt', C.AC, 199],
  ['DW-DXCMV5048055', '60 Gallon Stationary Air Compressor', 'DeWalt', C.AC, 1599],
  ['DW-DWST08300', 'ToughSystem 2.0 Rolling Tool Box', 'DeWalt', C.ST, 129],
  ['DW-DW089LG', '12V 3x360 Green Line Laser', 'DeWalt', C.ML, 449],
  ['MK-XT288T', '18V LXT Brushless 2-Pc Combo Kit', 'Makita', C.PT, 349],
  ['MK-XRH01Z', '18V LXT Brushless 1" Rotary Hammer', 'Makita', C.CM, 279],
  ['MK-BL1850B', '18V LXT 5.0Ah Battery', 'Makita', C.BAT, 129],
  ['MK-MAC2400', 'Big Bore 4.2 Gallon Air Compressor', 'Makita', C.AC, 329],
  ['BO-GLL3-330CG', 'Green-Beam 360° Three-Plane Laser', 'Bosch', C.ML, 799],
  ['BO-GBH2-28L', 'SDS-plus Bulldog Rotary Hammer', 'Bosch', C.CM, 349],
  ['HI-TE7C', 'TE 7-C SDS Plus Rotary Hammer', 'Hilti', C.CM, 629],
  ['HI-DD150U', 'DD 150-U Diamond Core Drill', 'Hilti', C.CM, 3490],
  ['HI-HY200', 'HIT-HY 200-A Adhesive Anchor (11 oz)', 'Hilti', C.FA, 39, true],
  ['IR-2475N7.5', '2475 60 Gallon Two-Stage Air Compressor', 'Ingersoll Rand', C.AC, 2799],
  ['IR-SS3J30', 'SS3 30 Gallon Single-Stage Air Compressor', 'Ingersoll Rand', C.AC, 1099],
  ['IR-2235TIMAX', '2235TiMAX 1/2" Air Impact Wrench', 'Ingersoll Rand', C.AT, 249],
  ['IR-1207MAX-D3', '1207MAX 3/8" Air Ratchet', 'Ingersoll Rand', C.AT, 139],
  ['QC-QT54', 'QT-54 80 Gallon Two-Stage Air Compressor', 'Quincy', C.AC, 3499],
  ['QC-QGS75', 'QGS 7.5 HP Rotary Screw Air Compressor', 'Quincy', C.AC, 8900],
  ['CAT-8010', '8010 Ultra Quiet 8 Gallon Air Compressor', 'California Air Tools', C.AC, 269],
  ['CH-VT6290', '60 Gallon Two-Stage Air Compressor', 'Campbell Hausfeld', C.AC, 1299],
  ['CH-PM3851', 'Retractable Air Hose Reel, 50 ft', 'Campbell Hausfeld', C.AT, 179],
  ['BT-F21PL', 'Round Head 21° Framing Nailer', 'Bostitch', C.AT, 229],
  ['BT-RN46', '1-3/4" Coil Roofing Nailer', 'Bostitch', C.AT, 279],
  ['LE-K3963-1', 'POWER MIG 210 MP Multi-Process Welder', 'Lincoln Electric', C.WE, 1299],
  ['LE-K3034-4', 'VIKING 3350 Auto-Darkening Welding Helmet', 'Lincoln Electric', C.WE, 349],
  ['LE-ED030587', 'SuperArc L-56 MIG Wire .035 (33 lb)', 'Lincoln Electric', C.WE, 89, true],
  ['MI-951674', 'Multimatic 220 AC/DC Multiprocess Welder', 'Miller', C.WE, 4199],
  ['MI-907614', 'Millermatic 211 MIG Welder', 'Miller', C.WE, 1749],
  ['MI-907579', 'Spectrum 625 X-TREME Plasma Cutter', 'Miller', C.WE, 2099],
  ['GC-17G177', 'Magnum X7 Airless Paint Sprayer', 'Graco', C.PS, 499],
  ['GC-17E569', 'Ultra 395 PC Pro Airless Sprayer', 'Graco', C.PS, 2299],
  ['KL-D213-9NE', 'Lineman\'s Pliers, 9"', 'Klein Tools', C.HT, 49],
  ['KL-80141', 'Electrician\'s Tool Kit (41 pc)', 'Klein Tools', C.HT, 349],
  ['KL-MM700', 'Auto-Ranging TRMS Multimeter', 'Klein Tools', C.ML, 149],
  ['SY-FMHT33865', 'FATMAX 25 ft Tape Measure', 'Stanley', C.ML, 29, true],
  ['SY-STMT74183', 'Mechanics Tool Set (210 pc)', 'Stanley', C.HT, 159],
  ['RG-31025', '18" Heavy-Duty Pipe Wrench', 'Ridgid', C.PL, 69],
  ['RG-RP350', 'RP 350 Press Tool Kit', 'Ridgid', C.PL, 3299],
  ['RG-K400', 'K-400 Drum Drain Cleaning Machine', 'Ridgid', C.PL, 1999],
  ['GN-GP8000E', 'GP8000E Portable Generator', 'Generac', C.GEN, 1099],
  ['HO-EU2200I', 'EU2200i Inverter Generator', 'Honda', C.GEN, 1199],
  ['3M-SF201AF', 'SecureFit Safety Glasses (12 pk)', '3M', C.PPE, 54, true],
  ['3M-6503QL', '6503QL Half Facepiece Respirator', '3M', C.PPE, 39, true],
  ['3M-H10A', 'PELTOR Optime 105 Earmuffs', '3M', C.PPE, 34, true],
  ['SST-SDWS22500', 'Strong-Drive SDWS Timber Screws (50 pk)', 'Simpson Strong-Tie', C.FA, 79, true],
  ['SST-THD50400', 'Titen HD Heavy-Duty Anchors (25 pk)', 'Simpson Strong-Tie', C.FA, 89, true],
  ['DB-D0724X', '7-1/4" Framing Saw Blades (10 pk)', 'Diablo', C.BL, 79, true],
  ['NT-66252', '4-1/2" Cut-Off Wheels (25 pk)', 'Norton', C.BL, 49, true],
].map(([sku, name, brand, category, price, consumable]) => ({ sku, name, brand, category, price, consumable: !!consumable }));

const byCat = {};
for (const p of PRODUCTS) (byCat[p.category] ||= []).push(p);
const POWER_PLATFORM = { Milwaukee: 'MW-', DeWalt: 'DW-', Makita: 'MK-' };

// ---------- industries ----------
const I = (name, w, naics, emp, names, cats, titles, tech, signals) => ({ name, w, naics, emp, names, cats, titles, tech, signals });
const INDUSTRIES = [
  I('Electrical Contractor', 11, '238210', [6, 85], ['{S} Electric', '{P} Electrical Contractors', '{S} & Sons Electric', '{P} Power & Light', '{P} Electric Co.'],
    { [C.PT]: 5, [C.BAT]: 3, [C.HT]: 5, [C.LI]: 3, [C.ML]: 3, [C.PPE]: 2, [C.ST]: 2, [C.BL]: 1, [C.FA]: 1 },
    ['Owner', 'Operations Manager', 'Purchasing Manager', 'Project Manager', 'Field Superintendent'], ['ServiceTitan', 'QuickBooks Online', 'Procore', 'Accubid'],
    ['Hiring {n} journeyman electricians (job boards, last 30 days)', 'Awarded electrical package on a {m} mixed-use project', 'Fleet of {f} branded service vans visible on street imagery', 'Social posts show crews standardizing on one cordless platform']),
  I('Plumbing & HVAC', 9, '238220', [5, 70], ['{S} Plumbing & Heating', '{P} Mechanical', '{P} Comfort Systems', '{S} Plumbing Co.', '{P} Heating & Air'],
    { [C.PL]: 6, [C.PT]: 4, [C.BAT]: 2, [C.HT]: 3, [C.PPE]: 2, [C.ST]: 1, [C.BL]: 2, [C.LI]: 1 },
    ['Owner', 'Service Manager', 'Purchasing Manager', 'Operations Manager', 'Lead Technician'], ['ServiceTitan', 'Housecall Pro', 'QuickBooks Online', 'FieldEdge'],
    ['Hiring {n} service technicians', 'Added 24/7 emergency service line this quarter', 'Running {f} service trucks', 'Expanding into commercial HVAC maintenance contracts']),
  I('General Contractor', 10, '236220', [10, 160], ['{P} Builders', '{S} Construction', '{P} Construction Group', '{S} Building Co.', '{P} Contracting'],
    { [C.PT]: 6, [C.BAT]: 3, [C.CM]: 2, [C.ML]: 3, [C.PPE]: 3, [C.FA]: 4, [C.BL]: 3, [C.GEN]: 1, [C.AC]: 1.5, [C.AT]: 1.5, [C.ST]: 1, [C.LI]: 1 },
    ['President', 'Project Manager', 'Superintendent', 'Purchasing Manager', 'Estimator', 'Safety Director'], ['Procore', 'Buildertrend', 'Sage 100 Contractor', 'Bluebeam'],
    ['Permits filed for {n} new commercial projects this year', 'Won a {m} school renovation bid', 'Hiring a safety director (OSHA program build-out)', 'Opened a second yard to support growth']),
  I('Auto Repair', 8, '811111', [4, 30], ['{P} Auto Care', '{S}\'s Garage', '{P} Automotive', '{S} Auto Service', '{P} Car Care'],
    { [C.AT]: 6, [C.AC]: 3, [C.PT]: 3, [C.HT]: 4, [C.LI]: 2, [C.ST]: 2, [C.PPE]: 1 },
    ['Owner', 'Shop Manager', 'Service Advisor', 'Lead Technician'], ['Tekmetric', 'Shopmonkey', 'Mitchell 1', 'QuickBooks Online'],
    ['{n} service bays, 4.7★ average across review sites', 'Adding EV service certification', 'Shop compressor is ~12 years old (owner post)', 'Hiring {n} ASE-certified techs']),
  I('Fleet Maintenance', 4, '811111', [8, 60], ['{P} Fleet Services', '{P} Truck & Trailer Repair', '{P} Diesel', '{S} Fleet Repair'],
    { [C.AT]: 5, [C.AC]: 3, [C.PT]: 3, [C.HT]: 3, [C.WE]: 1, [C.GEN]: 1, [C.LI]: 2, [C.ST]: 1 },
    ['General Manager', 'Fleet Manager', 'Shop Foreman', 'Parts Manager'], ['Fleetio', 'Fullbay', 'QuickBooks Online'],
    ['Maintains ~{f} trucks for regional carriers', 'Added mobile repair service', 'Hiring diesel technicians', 'New 6-bay facility under construction']),
  I('Metal Fabrication', 6, '332312', [8, 120], ['{P} Metalworks', '{S} Fabrication', '{P} Steel & Fab', '{P} Iron Works', '{S} Welding & Fab'],
    { [C.WE]: 7, [C.BL]: 5, [C.PT]: 3, [C.PPE]: 3, [C.AC]: 2, [C.AT]: 2, [C.ML]: 1 },
    ['Owner', 'Plant Manager', 'Shop Foreman', 'Purchasing Agent', 'Production Manager'], ['JobBOSS', 'E2 Shop System', 'QuickBooks Desktop'],
    ['Hiring {n} certified welders', 'Added a CNC plasma table this year', 'AWS-certified shop; structural steel focus', 'Quoting {m} in structural packages']),
  I('Roofing', 6, '238160', [6, 60], ['{P} Roofing', '{S} Roofing & Exteriors', '{P} Exteriors', '{S} Roofing Co.'],
    { [C.AT]: 5, [C.AC]: 3, [C.FA]: 5, [C.PPE]: 4, [C.PT]: 2, [C.GEN]: 1 },
    ['Owner', 'Production Manager', 'Crew Lead', 'Office Manager'], ['AccuLynx', 'JobNimbus', 'QuickBooks Online'],
    ['Storm-restoration work up after spring hail', '{n} crews running in peak season', 'GAF-certified installer', 'Hiring roofing crew leads']),
  I('Landscaping', 5, '561730', [5, 60], ['{P} Landscape Co.', '{S} Lawn & Landscape', '{P} Outdoor Services', '{P} Grounds Management'],
    { [C.GEN]: 2, [C.PT]: 2, [C.HT]: 3, [C.PPE]: 2, [C.CM]: 1, [C.FA]: 2, [C.ST]: 1, [C.BL]: 1 },
    ['Owner', 'Operations Manager', 'Account Manager', 'Crew Supervisor'], ['Aspire', 'LMN', 'Jobber'],
    ['Added hardscape division', 'Snow removal contracts with {n} commercial sites', 'Running {f} crew trucks', 'Hiring seasonal crew members']),
  I('Property Management', 5, '531311', [6, 90], ['{P} Property Management', '{P} Residential', '{S} Properties', '{P} Realty Group'],
    { [C.PT]: 3, [C.HT]: 3, [C.PS]: 2, [C.PL]: 2, [C.LI]: 1, [C.PPE]: 1, [C.FA]: 2, [C.BAT]: 1 },
    ['Director of Maintenance', 'Facilities Manager', 'Property Manager', 'Maintenance Supervisor'], ['AppFolio', 'Yardi', 'Buildium'],
    ['Manages ~{u} units across the metro', 'Acquired {n} new apartment communities this year', 'Make-ready turnover volume rising', 'Hiring maintenance techs']),
  I('Manufacturing', 5, '332999', [25, 300], ['{P} Manufacturing', '{P} Industries', '{P} Precision Products', '{P} Components'],
    { [C.AC]: 3, [C.AT]: 3, [C.PPE]: 5, [C.WE]: 2, [C.PT]: 2, [C.HT]: 2, [C.ML]: 1, [C.BL]: 2 },
    ['Plant Manager', 'Maintenance Manager', 'Purchasing Manager', 'EHS Coordinator'], ['Epicor', 'SAP Business One', 'Plex'],
    ['Plant expansion permit filed (+{k} sq ft)', 'ISO 9001 certified', 'Hiring maintenance technicians on 2nd shift', 'New automotive supplier contract announced']),
  I('Painting Contractor', 4, '238320', [4, 45], ['{P} Painting', '{S} Painting & Coatings', '{P} Finishes', '{S} Painting Co.'],
    { [C.PS]: 7, [C.PPE]: 4, [C.GEN]: 1, [C.HT]: 1, [C.AC]: 1, [C.LI]: 1 },
    ['Owner', 'Production Manager', 'Estimator', 'Crew Lead'], ['PaintScout', 'Jobber', 'QuickBooks Online'],
    ['Commercial repaint contracts with {n} HOAs', 'Added industrial coatings service', 'Hiring painters for spring', 'Strong reviews for cabinet refinishing']),
  I('Concrete & Masonry', 4, '238110', [6, 70], ['{P} Concrete', '{S} Masonry', '{P} Flatwork', '{S} Concrete & Masonry'],
    { [C.CM]: 7, [C.BL]: 3, [C.PPE]: 3, [C.GEN]: 2, [C.PT]: 2, [C.ML]: 2, [C.FA]: 1 },
    ['Owner', 'Superintendent', 'Estimator', 'Foreman'], ['HCSS HeavyBid', 'Sage 100 Contractor', 'QuickBooks Online'],
    ['Silica-compliance program in place (OSHA Table 1)', 'Running {n} finishing crews', 'Won a {m} warehouse slab project', 'Hiring cement finishers']),
  I('Remodeling & Carpentry', 6, '236118', [3, 40], ['{P} Remodeling', '{S} Carpentry', '{P} Home Improvement', '{P} Woodworks', '{S} Renovations'],
    { [C.PT]: 6, [C.BAT]: 3, [C.BL]: 4, [C.ML]: 3, [C.FA]: 3, [C.AT]: 2, [C.AC]: 2, [C.ST]: 1 },
    ['Owner', 'Project Manager', 'Lead Carpenter', 'Office Manager'], ['Buildertrend', 'CoConstruct', 'QuickBooks Online'],
    ['Featured in a regional home tour', '{n} kitchen/bath projects in pipeline', 'Hiring finish carpenters', 'Showroom opening planned']),
  I('Public Works', 3, '921190', [20, 120], ['{P} Township Service Dept.', '{P} County Engineer\'s Garage', '{P} Village Public Works'],
    { [C.GEN]: 2, [C.PPE]: 4, [C.PT]: 3, [C.LI]: 2, [C.WE]: 1, [C.AC]: 1, [C.CM]: 1, [C.HT]: 2 },
    ['Service Director', 'Fleet Superintendent', 'Purchasing Coordinator', 'Road Superintendent'], ['Tyler Munis', 'Cartegraph'],
    ['FY budget includes equipment replacement line', 'Uses cooperative purchasing contracts', 'Maintains {f} plow trucks', 'Storm-response readiness review this year']),
  I('School Facilities', 2, '611110', [15, 80], ['{P} Local Schools Facilities', '{P} Academy Facilities', '{P} City Schools Maintenance'],
    { [C.PT]: 3, [C.HT]: 2, [C.PPE]: 2, [C.PS]: 1, [C.PL]: 1, [C.LI]: 1, [C.ST]: 1 },
    ['Director of Facilities', 'Maintenance Supervisor', 'Purchasing Coordinator'], ['SchoolDude', 'Tyler Munis'],
    ['Bond issue passed for building upgrades', 'Summer maintenance window planning', 'Maintains {n} buildings', 'Tax-exempt; PO required']),
  I('Farm & Agriculture', 3, '111998', [2, 25], ['{S} Family Farms', '{P} Acres', '{P} Grain & Livestock', '{S} Farms'],
    { [C.WE]: 4, [C.GEN]: 3, [C.AC]: 3, [C.AT]: 2, [C.PT]: 2, [C.HT]: 2 },
    ['Owner', 'Farm Manager', 'Shop Manager'], ['Granular', 'QuickBooks Desktop'],
    ['Operates ~{a} acres', 'Added on-farm grain storage', 'In-house equipment repair shop', 'Family operation, third generation']),
  I('Auto Body & Collision', 3, '811121', [5, 35], ['{P} Collision', '{S} Body Shop', '{P} Auto Body', '{P} Collision Center'],
    { [C.AC]: 4, [C.AT]: 5, [C.PS]: 3, [C.PPE]: 3, [C.BL]: 2, [C.WE]: 1 },
    ['Owner', 'Shop Manager', 'Estimator', 'Paint Manager'], ['CCC ONE', 'Mitchell Cloud Estimating'],
    ['I-CAR Gold Class shop', 'Added aluminum repair bay', '{n} DRP insurance relationships', 'Hiring body techs']),
  I('Excavation & Site Work', 3, '238910', [8, 75], ['{P} Excavating', '{S} Site Development', '{P} Earthworks', '{S} Excavating Co.'],
    { [C.GEN]: 2, [C.WE]: 2, [C.HT]: 2, [C.PPE]: 3, [C.LI]: 3, [C.AT]: 1, [C.AC]: 1 },
    ['Owner', 'Equipment Manager', 'Superintendent', 'Estimator'], ['HCSS HeavyJob', 'B2W', 'QuickBooks Online'],
    ['Site work on {n} new subdivisions', 'Fleet of {f} pieces of heavy equipment', 'Hiring equipment operators', 'Expanding into utility work']),
];

const PLACE = ['Ridgeline', 'Summit Ridge', 'Keystone', 'Ironwood', 'Bluestem', 'Northgate', 'Riverbend', 'Copperline', 'Clearwater', 'Granite Hill', 'Prairie View', 'Timberline', 'Redbrick', 'Fieldstone', 'Highpoint', 'Cardinal', 'Buckhorn', 'Silverline', 'Oakmont', 'Westbrook', 'Eastfield', 'Stonegate', 'Arrowhead', 'Trailhead', 'Harbor Point', 'Foxfire', 'Bridgewater', 'Kettle Creek', 'Walnut Run', 'Cedar Bluff', 'Heartland', 'Crossroads', 'Blackhawk', 'Twin Oaks', 'Larkspur', 'Pinecrest', 'Sycamore', 'Millbrook', 'Hollow Creek', 'Stillwater', 'Brightline', 'Benchmark', 'Truline', 'Allpoint', 'Iron Valley', 'Copper Ridge', 'Red Oak', 'Gray Fox', 'Big Walnut', 'Alum Creek', 'Darby Creek', 'Scioto Bend', 'Olentangy', 'Hocking Hills', 'Black Lick', 'Flint Ridge', 'Maple Hollow', 'Quarry Lane', 'Lakepoint', 'Tri-County', 'Buckeye Ridge', 'Old Mill', 'Ashgrove', 'Wolf Run'];
const SURN = ['Halvorsen', 'Brandt', 'Okafor', 'Delgado', 'Pruitt', 'Kessler', 'Whitfield', 'Marchetti', 'Lindqvist', 'Ostrowski', 'Callahan', 'Haldane', 'Brenner', 'Tolliver', 'Mercer', 'Gallo', 'Novak', 'Finch', 'Draper', 'Kowalczyk', 'Abernathy', 'Rourke', 'Szabo', 'Vickers', 'Langford', 'Esposito', 'Barlow', 'McCreary', 'Thibault', 'Yoder', 'Petrakis', 'Hargrove', 'Dunleavy', 'Ambrose', 'Castellano', 'Fairbanks', 'Grady', 'Holloway', 'Ingram', 'Jansen'];
const FIRST = ['Aaron', 'Alicia', 'Andre', 'Bethany', 'Brian', 'Carla', 'Caleb', 'Daniela', 'Derek', 'Elena', 'Ethan', 'Fatima', 'Grace', 'Hector', 'Imani', 'Jacob', 'Jasmine', 'Kevin', 'Kara', 'Luis', 'Megan', 'Mohammed', 'Nina', 'Owen', 'Paige', 'Rafael', 'Rachel', 'Samuel', 'Sofia', 'Travis', 'Tanya', 'Victor', 'Whitney', 'Wes', 'Yusuf', 'Zoe', 'Colleen', 'Darnell', 'Gina', 'Hank', 'Lena', 'Mateo', 'Nolan', 'Priscilla', 'Reggie', 'Shauna', 'Trent', 'Vivian'];
const LAST = ['Adler', 'Baptiste', 'Carver', 'Dawkins', 'Eckert', 'Ferreira', 'Gentry', 'Huang', 'Iverson', 'Jaramillo', 'Kline', 'Lockhart', 'Mbeki', 'Nguyen', 'Orozco', 'Pham', 'Quintero', 'Rasmussen', 'Sato', 'Tremblay', 'Underwood', 'Vasquez', 'Wexler', 'Xu', 'Yarbrough', 'Zielinski', 'Bianchi', 'Chandler', 'Dobson', 'Ellison', 'Fontaine', 'Greer', 'Hollis', 'Kaplan', 'Marsh', 'Osei', 'Pacheco', 'Riordan', 'Stroud', 'Thorne'];

const usedNames = new Set();
function companyName(ind) {
  for (let i = 0; i < 200; i++) {
    const n = pick(ind.names).replace('{S}', pick(SURN)).replace('{P}', pick(PLACE));
    if (!usedNames.has(n)) { usedNames.add(n); return n; }
  }
  throw new Error('names exhausted');
}
function domainFor(name) {
  return name.toLowerCase().replace(/&/g, 'and').replace(/'s\b/g, 's').replace(/\b(co|inc|llc|dept)\.?$/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 28) + '.com';
}
const usedPeople = new Set();
function person() {
  for (;;) {
    const f = pick(FIRST), l = pick(LAST);
    if (!usedPeople.has(f + l)) { usedPeople.add(f + l); return [f, l]; }
  }
}
function email(f, l, domain) {
  const style = rand();
  const local = style < 0.5 ? `${f}.${l}` : style < 0.8 ? `${f[0]}${l}` : f;
  return `${local.toLowerCase().replace(/[^a-z.]/g, '')}@${domain}`;
}
function fillSignal(s, emp) {
  return s.replace('{n}', ri(2, 6)).replace('{f}', Math.max(3, Math.round(emp / ri(3, 6))))
    .replace('{m}', '$' + rf(0.6, 4.8).toFixed(1) + 'M').replace('{u}', (ri(6, 40) * 100).toLocaleString('en-US'))
    .replace('{k}', ri(20, 90) + ',000').replace('{a}', (ri(8, 45) * 100).toLocaleString('en-US'));
}
function revenueBand(emp) {
  const est = emp * rf(110, 220) * 1000;
  if (est < 1e6) return '$500K–$1M';
  if (est < 5e6) return '$1M–$5M';
  if (est < 10e6) return '$5M–$10M';
  if (est < 25e6) return '$10M–$25M';
  return '$25M–$50M';
}

// ---------- accounts + orders ----------
const accounts = [];
const contacts = [];
const counts = { acc: 0, con: 0, ord: 0 };
const indWeights = Object.fromEntries(INDUSTRIES.map((x) => [x.name, x.w]));
const tw = townWeights();

for (let i = 0; i < 100; i++) {
  const indName = wpick(indWeights); const ind = INDUSTRIES.find((x) => x.name === indName);
  const name = companyName(ind);
  const domain = domainFor(name);
  const loc = placeIn(wpick(tw));
  const emp = ri(ind.emp[0], ind.emp[1]);
  const id = `acc_${String(++counts.acc).padStart(3, '0')}`;
  const distance = milesBetween(STORE, loc);
  // Tier by size and proximity
  const sizeScore = emp / ind.emp[1] + (distance < 10 ? 0.25 : 0) + rand() * 0.4;
  const tier = sizeScore > 1.2 ? 'A' : sizeScore > 0.68 ? 'B' : 'C';
  const platform = wpick({ Milwaukee: 5, DeWalt: 3.5, Makita: 1.5 });
  const createdDaysAgo = ri(200, 1500);
  const health = rand();
  const lastDaysAgo = health < 0.68 ? ri(1, 55) : health < 0.86 ? ri(60, 175) : ri(185, Math.min(560, createdDaysAgo - 20));
  const orderCount = Math.max(2, Math.round((tier === 'A' ? ri(22, 38) : tier === 'B' ? ri(10, 22) : ri(3, 10)) * Math.min(1, createdDaysAgo / 900 + 0.3)));
  const discount = tier === 'A' ? 0.12 : tier === 'B' ? 0.07 : 0.03;
  const firstDaysAgo = Math.min(createdDaysAgo - 5, 1095);
  const dates = [lastDaysAgo];
  for (let k = 1; k < orderCount; k++) dates.push(ri(lastDaysAgo + 1, Math.max(lastDaysAgo + 2, firstDaysAgo)));
  dates.sort((a, b) => b - a); // oldest first (largest days ago)

  // a few "big ticket" moments per account
  const orders = dates.map((d) => {
    const nItems = wpick({ 1: 4, 2: 4, 3: 3, 4: 2, 5: 1 }) | 0;
    const items = [];
    const seen = new Set();
    for (let k = 0; k < nItems; k++) {
      const cat = wpick(ind.cats);
      let pool = byCat[cat];
      if (cat === C.PT || cat === C.BAT || cat === C.ST) {
        const pref = POWER_PLATFORM[platform];
        const own = pool.filter((p) => p.sku.startsWith(pref));
        if (own.length && chance(0.82)) pool = own;
      }
      let p = pick(pool);
      // crews stay loyal to their cordless platform across categories
      if (POWER_PLATFORM[p.brand] && p.brand !== platform && chance(0.85)) {
        const alt = pool.filter((x) => !POWER_PLATFORM[x.brand] || x.brand === platform);
        if (!alt.length) continue;
        p = pick(alt);
      }
      // expensive things are rarer; reroll once
      if (p.price > 1500 && chance(tier === 'A' ? 0.45 : 0.75)) p = pick(pool);
      if (p.price > 3000 && tier === 'C') p = pick(pool);
      if (seen.has(p.sku)) continue;
      seen.add(p.sku);
      let qty;
      if (p.consumable) qty = ri(3, tier === 'A' ? 40 : 16);
      else if (p.price > 1000) qty = 1;
      else if (p.price > 300) qty = ri(1, tier === 'A' ? 3 : 2);
      else qty = ri(1, tier === 'A' ? 8 : tier === 'B' ? 4 : 2);
      items.push({ sku: p.sku, qty, price: round2(p.price * (1 - discount) * rf(0.97, 1.0)) });
    }
    return { id: `ord_${String(++counts.ord).padStart(5, '0')}`, date: daysAgo(d), invoice: `INV-${String(240000 + counts.ord * 7 + ri(0, 6))}`, items };
  });

  const signals = shuffle(ind.signals).slice(0, ri(2, 3)).map((s) => fillSignal(s, emp));
  const tech = shuffle(ind.tech).slice(0, ri(1, 3));
  const fit = ri(52, 97);
  const founded = ri(1962, 2021);
  const acct = {
    id,
    number: `IS-${10000 + counts.acc * 13}`,
    name,
    industry: ind.name,
    naics: ind.naics,
    tier,
    owner: pick(REPS),
    phone: phone(loc.city),
    website: `www.${domain}`,
    street: `${ri(100, 9800)} ${pick(STREETS)}`,
    city: loc.city,
    state: 'OH',
    zip: loc.zip,
    lat: loc.lat,
    lng: loc.lng,
    employees: emp,
    revenueBand: revenueBand(emp),
    founded,
    platform,
    paymentTerms: tier === 'C' ? pick(['Net 15', 'Due on receipt', 'Net 30']) : 'Net 30',
    creditLimit: tier === 'A' ? ri(25, 60) * 1000 : tier === 'B' ? ri(8, 24) * 1000 : ri(2, 7) * 1000,
    createdAt: daysAgo(createdDaysAgo),
    notes: '',
    enrichment: {
      source: 'AI prospecting · enriched',
      updatedAt: daysAgo(ri(3, 40)),
      fitScore: fit,
      linkedin: `linkedin.com/company/${domain.replace('.com', '')}`,
      summary: `${ind.name.replace(/s$/, '')} based in ${loc.city}, OH, founded ${founded}. Roughly ${emp} employees; estimated revenue ${revenueBand(emp)}. ${platform} appears to be the crew's primary cordless platform.`,
      signals,
      techStack: tech,
      intent: shuffle(['Cordless platform standardization', 'Air compressor replacement', 'Welding equipment', 'Jobsite safety compliance', 'Fleet upfitting & storage', 'Generator / backup power', 'Laser layout tools', 'Bulk fastener pricing']).slice(0, ri(1, 2)),
    },
    orders,
  };
  accounts.push(acct);

  // contacts
  const nContacts = tier === 'A' ? ri(2, 4) : tier === 'B' ? ri(1, 3) : ri(1, 2);
  const titles = shuffle(ind.titles);
  for (let k = 0; k < nContacts; k++) {
    const [f, l] = person();
    contacts.push({
      id: `con_${String(++counts.con).padStart(3, '0')}`,
      accountId: id,
      firstName: f,
      lastName: l,
      title: titles[k % titles.length],
      email: email(f, l, domain),
      phone: phone(loc.city),
      primary: k === 0,
      notes: k === 0 ? pick(['Prefers text for order updates.', 'Approves anything over $2,500.', 'Likes Friday morning deliveries.', 'Ask about the trade-in program.', 'Usually orders by phone.', '']) : '',
      createdAt: acct.createdAt,
    });
  }
}

// ---------- opportunities ----------
const STAGES = ['Prospecting', 'Qualification', 'Quote Sent', 'Negotiation', 'Closed Won', 'Closed Lost'];
const PROB = { Prospecting: 10, Qualification: 25, 'Quote Sent': 50, Negotiation: 75, 'Closed Won': 100, 'Closed Lost': 0 };
const OPP_TOPICS = [
  ['Cordless platform standardization', 6000, 28000],
  ['Shop air compressor upgrade', 2500, 12000],
  ['Rotary screw compressor install', 9000, 16000],
  ['PPE restock agreement (annual)', 3000, 15000],
  ['Welding cell expansion', 4000, 18000],
  ['Jobsite generator package', 2200, 7500],
  ['Annual fastener supply agreement', 4000, 20000],
  ['PACKOUT van storage rollout', 2500, 9000],
  ['Laser layout tools', 1500, 6000],
  ['Airless sprayer fleet refresh', 2000, 9000],
  ['Press tool + drain machine bundle', 3500, 11000],
  ['Air tool replacement program', 1800, 7000],
];
const opportunities = [];
const oppAccounts = shuffle(accounts.filter((a) => a.tier !== 'C' || chance(0.3))).slice(0, 46);
oppAccounts.forEach((a, idx) => {
  const topic = pick(OPP_TOPICS);
  const stage = wpick({ Prospecting: 7, Qualification: 8, 'Quote Sent': 9, Negotiation: 6, 'Closed Won': 7, 'Closed Lost': 4 });
  const closed = stage.startsWith('Closed');
  const cs = contacts.filter((c) => c.accountId === a.id);
  opportunities.push({
    id: `opp_${String(idx + 1).padStart(3, '0')}`,
    name: topic[0],
    accountId: a.id,
    contactId: pick(cs).id,
    stage,
    amount: Math.round(rf(topic[1], topic[2]) / 50) * 50,
    probability: PROB[stage],
    closeDate: closed ? daysAgo(ri(3, 120)) : daysAgo(-ri(5, 120)),
    owner: a.owner,
    nextStep: closed ? '' : pick(['Send revised quote', 'Demo at the shop Tuesday', 'Confirm budget with owner', 'Schedule site walk', 'Follow up on PO', 'Trade-in valuation']),
    notes: '',
    createdAt: daysAgo(ri(20, 200)),
  });
});

// ---------- leads (prospects, not yet customers) ----------
const LEAD_SOURCES = { 'AI prospecting': 9, 'Website form': 4, 'Walk-in': 3, 'Trade show': 3, Referral: 2 };
const LEAD_STATUS = { New: 9, Working: 8, Qualified: 5, Unqualified: 3 };
const LEAD_INTEREST = ['Quote for an 80-gal two-stage compressor', 'Wants pricing on M18 combo kits for 6 trucks', 'Asked about welding helmets and wire on contract', 'Needs a jobsite generator before winter', 'Interested in a net-30 account', 'Bulk pricing on PPE for new hires', 'Looking to switch cordless platforms', 'Drain machine rental vs. buy', 'Fleet storage (PACKOUT) for 4 vans', 'Laser level for layout crew'];
const leads = [];
for (let i = 0; i < 32; i++) {
  const indName = wpick(indWeights); const ind = INDUSTRIES.find((x) => x.name === indName);
  const company = companyName(ind);
  const domain = domainFor(company);
  const loc = placeIn(wpick(tw));
  const [f, l] = person();
  const emp = ri(ind.emp[0], ind.emp[1]);
  const status = wpick(LEAD_STATUS);
  const source = wpick(LEAD_SOURCES);
  leads.push({
    id: `lead_${String(i + 1).padStart(3, '0')}`,
    company,
    firstName: f,
    lastName: l,
    title: pick(ind.titles),
    email: email(f, l, domain),
    phone: phone(loc.city),
    website: `www.${domain}`,
    industry: ind.name,
    employees: emp,
    street: `${ri(100, 9800)} ${pick(STREETS)}`,
    city: loc.city,
    state: 'OH',
    zip: loc.zip,
    lat: loc.lat,
    lng: loc.lng,
    source: source === 'Trade show' ? 'Trade show · Central Ohio Builders Expo' : source,
    status,
    score: source === 'AI prospecting' ? ri(55, 96) : ri(35, 90),
    estValue: Math.round(rf(1500, 22000) / 100) * 100,
    interest: pick(LEAD_INTEREST),
    owner: pick(REPS),
    notes: source === 'AI prospecting' ? `Enrichment: ${fillSignal(pick(ind.signals), emp)}.` : '',
    createdAt: daysAgo(ri(1, 75)),
  });
}

// ---------- saved lists (examples; parsed in the app) ----------
const lists = [
  { id: 'list_001', name: 'Milwaukee buyers', query: 'customers who bought Milwaukee products', createdAt: daysAgo(12), pinned: true },
  { id: 'list_002', name: 'Compressor buyers', query: 'all customers who bought air compressors', createdAt: daysAgo(6), pinned: true },
];

const out = {
  meta: { asOf: AS_OF, generator: 'scripts/generate-data.mjs', note: 'All companies and people are fictional.' },
  products: PRODUCTS,
  accounts,
  contacts,
  leads,
  opportunities,
  lists,
};
mkdirSync(join(ROOT, 'data'), { recursive: true });
writeFileSync(join(ROOT, 'data', 'seed.json'), JSON.stringify(out));
const orders = accounts.reduce((s, a) => s + a.orders.length, 0);
const rev = accounts.reduce((s, a) => s + a.orders.reduce((t, o) => t + o.items.reduce((u, it) => u + it.qty * it.price, 0), 0), 0);
console.log(`accounts ${accounts.length}, contacts ${contacts.length}, orders ${orders}, leads ${leads.length}, opps ${opportunities.length}, revenue $${Math.round(rev).toLocaleString()}`);
