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
  PW: 'Pressure Washers', MH: 'Material Handling',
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
  // ---- more power tools (the core of the business) ----
  ['MW-2997-22', 'M18 FUEL 2-Tool Combo Kit (Hammer Drill + Impact)', 'Milwaukee', C.PT, 399],
  ['MW-2554-20', 'M12 FUEL Stubby 3/8" Impact Wrench', 'Milwaukee', C.PT, 199],
  ['MW-2809-22', 'M18 FUEL Super Hawg Right Angle Drill Kit', 'Milwaukee', C.PT, 649],
  ['MW-2829-20', 'M18 FUEL Deep Cut Band Saw', 'Milwaukee', C.PT, 379],
  ['MW-2912-20', 'M18 FUEL 1-1/8" SDS Plus Rotary Hammer', 'Milwaukee', C.CM, 399],
  ['MW-48-11-1862', 'M18 HIGH OUTPUT XC6.0 Battery 2-Pack', 'Milwaukee', C.BAT, 299],
  ['MW-MXF314-2XC', 'MX FUEL 14" Cut-Off Saw Kit', 'Milwaukee', C.CM, 1749],
  ['MW-MXF002-2XC', 'MX FUEL CARRY-ON 3600W Power Supply', 'Milwaukee', C.GEN, 1999],
  ['DW-DCK299P2', '20V MAX XR Hammer Drill & Impact Combo Kit', 'DeWalt', C.PT, 399],
  ['DW-DCF961B', '20V MAX XR 1/2" High Torque Impact Wrench', 'DeWalt', C.PT, 329],
  ['DW-DCS781B', '60V MAX 12" Double Bevel Miter Saw', 'DeWalt', C.PT, 699],
  ['DW-DCH481B', '60V MAX 1-9/16" SDS MAX Combination Hammer', 'DeWalt', C.CM, 649],
  ['DW-DCC2560T1', 'FLEXVOLT 2.5 Gallon Cordless Air Compressor Kit', 'DeWalt', C.AC, 549],
  ['DW-DXGNR7000', '7,000W Portable Generator', 'DeWalt', C.GEN, 1099],
  ['DW-DXPW4240', '4,200 PSI Gas Pressure Washer', 'DeWalt', C.PW, 899],
  // ---- air ----
  ['MK-MAC5200', 'Big Bore 5.2 Gallon Air Compressor', 'Makita', C.AC, 399],
  ['IR-SS5L5', 'SS5 60 Gallon Single-Stage Air Compressor', 'Ingersoll Rand', C.AC, 1699],
  ['IR-D25IN', 'Refrigerated Compressed Air Dryer, 25 CFM', 'Ingersoll Rand', C.AC, 1199],
  ['CH-DC080500', '8 Gallon Quiet Portable Air Compressor', 'Campbell Hausfeld', C.AC, 349],
  ['CH-PA1167', '3/8" x 50 ft Hybrid Air Hose', 'Campbell Hausfeld', C.AT, 49, true],
  // ---- generators ----
  ['GN-GP3600', 'GP3600 Portable Generator', 'Generac', C.GEN, 699],
  ['GN-XT8500EFI', 'XT8500EFI Dual Fuel Generator', 'Generac', C.GEN, 1699],
  ['HO-EU7000IS', 'EU7000iS Inverter Generator', 'Honda', C.GEN, 4999],
  ['HO-EB5000', 'EB5000 Industrial Generator', 'Honda', C.GEN, 2499],
  ['CP-201059', '4,500W Dual Fuel Inverter Generator', 'Champion', C.GEN, 899],
  // ---- pressure washers ----
  ['SP-MSH3125', 'MegaShot 3,200 PSI Gas Pressure Washer', 'Simpson Cleaning', C.PW, 449],
  ['SP-PS61002', 'PowerShot 4,400 PSI Gas Pressure Washer', 'Simpson Cleaning', C.PW, 999],
  ['SP-80165', '20" Pressure Washer Surface Cleaner', 'Simpson Cleaning', C.PW, 129],
  ['GN-8874', '3,100 PSI Gas Pressure Washer', 'Generac', C.PW, 499],
  ['KA-HD3530', 'HD 3.5/30 Belt-Drive Pressure Washer', 'Kärcher', C.PW, 2199],
  ['KA-DET-1G', 'Degreaser Detergent (1 gal)', 'Kärcher', C.PW, 29, true],
  // ---- material handling ----
  ['VS-PM4-2748', 'Low-Profile Pallet Jack, 5,500 lb', 'Vestil', C.MH, 549],
  ['VS-CART-1000', 'Hydraulic Lift Table Cart, 1,000 lb', 'Vestil', C.MH, 899],
  ['VS-SC-2T', '2-Ton Folding Shop Crane', 'Vestil', C.MH, 699],
  ['MG-HMK15AUA4', 'Convertible Aluminum Hand Truck', 'Magliner', C.MH, 469],
  ['HT-PGB', 'Steel Hand Truck, 800 lb', 'Harper Trucks', C.MH, 129],
  ['LG-T-3060', 'Platform Truck 30" x 60", 3,600 lb', 'Little Giant', C.MH, 599],
  ['WS-210265', 'Drum Hand Truck', 'Wesco', C.MH, 349],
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
// Newer lines of business (generators, pressure washers, material handling)
// and a lighter touch on fasteners, which the store doesn't push.
const EXTRA_CATS = {
  'Electrical Contractor': { MH: 0.6, GEN: 0.8 }, 'Plumbing & HVAC': { MH: 0.6, PW: 0.6 }, 'General Contractor': { GEN: 2.5, PW: 1.2, MH: 1.2 },
  'Auto Repair': { PW: 1.2, MH: 1.8 }, 'Fleet Maintenance': { PW: 2.5, MH: 2.2, GEN: 1 }, 'Metal Fabrication': { MH: 2.8 }, Roofing: { GEN: 1.5, MH: 0.6 },
  Landscaping: { PW: 3.5, GEN: 3, MH: 1 }, 'Property Management': { PW: 3, MH: 1.2, GEN: 1.2 }, Manufacturing: { MH: 4.5 }, 'Painting Contractor': { PW: 4 },
  'Concrete & Masonry': { PW: 2, GEN: 2 }, 'Remodeling & Carpentry': { MH: 0.5 }, 'Public Works': { GEN: 3, PW: 2.5, MH: 1.2 }, 'School Facilities': { PW: 1.8, MH: 1.8 },
  'Farm & Agriculture': { PW: 2.2, MH: 1.2, GEN: 3 }, 'Auto Body & Collision': { PW: 1.2, MH: 1 }, 'Excavation & Site Work': { GEN: 3, PW: 2.2 },
};
for (const ind of INDUSTRIES) {
  for (const [k, w] of Object.entries(EXTRA_CATS[ind.name] || {})) ind.cats[C[k]] = (ind.cats[C[k]] || 0) + w;
  if (ind.cats[C.FA]) ind.cats[C.FA] *= 0.35;
}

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

// ---------- order helpers ----------
function poisson(l) { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= rand(); } while (p > L); return k - 1; }
// Jan..Dec: trades slow down in winter
const SEASON = [0.72, 0.78, 0.98, 1.12, 1.22, 1.2, 1.15, 1.12, 1.06, 1.0, 0.88, 0.8];
function qtyFor(p, tier, boost = 1) {
  if (p.consumable) return Math.round(ri(3, tier === 'A' ? 40 : 16) * boost);
  if (p.price > 1000) return 1;
  if (p.price > 300) return ri(1, tier === 'A' ? 3 : 2);
  return Math.max(1, Math.round(ri(1, tier === 'A' ? 8 : tier === 'B' ? 4 : 2) * boost));
}
function makeItems(ind, platform, tier, discount, boost = 1) {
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
    items.push({ sku: p.sku, qty: qtyFor(p, tier, boost), price: round2(p.price * (1 - discount) * rf(0.97, 1.0)) });
  }
  if (!items.length) { const p = pick(byCat[C.PPE]); items.push({ sku: p.sku, qty: qtyFor(p, tier), price: round2(p.price * (1 - discount)) }); }
  return items;
}
function makeOrder(d, items) {
  return { id: `ord_${String(++counts.ord).padStart(5, '0')}`, date: daysAgo(d), invoice: `INV-${String(240000 + counts.ord * 7 + ri(0, 6))}`, items };
}
const GEN_META = new Map(); // account id -> { traj, dip, platform, ind } (generator only)

// ---------- accounts + orders ----------
const accounts = [];
const contacts = [];
const counts = { acc: 0, con: 0, ord: 0 };
const indWeights = Object.fromEntries(INDUSTRIES.map((x) => [x.name, x.w]));
const tw = townWeights();

for (let i = 0; i < 100; i++) {
  const indName = wpick(indWeights); const baseInd = INDUSTRIES.find((x) => x.name === indName);
  // Each shop only buys some of what its trade could use; leaves room to cross-sell.
  const ranked = Object.entries(baseInd.cats).sort((x, y) => y[1] - x[1]);
  const kept = ranked.filter(([, w], i) => i < 3 || chance(Math.min(0.85, 0.35 + w / 8)));
  const ind = { ...baseInd, cats: Object.fromEntries(kept) };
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
  // Buying trajectory drives how order frequency changes over time.
  const traj = wpick({ steady: 40, grow: 20, shrink: 18, lapsed: 13, new: 9 });
  const createdDaysAgo = traj === 'new' ? ri(25, 150) : ri(420, 1500);
  const discount = tier === 'A' ? 0.12 : tier === 'B' ? 0.07 : 0.03;
  const horizon = Math.min(createdDaysAgo - 3, 1095);
  const rate = (tier === 'A' ? 1.7 : tier === 'B' ? 0.8 : 0.34) * rf(0.75, 1.3); // orders per 30 days
  const lapseDays = traj === 'lapsed' ? ri(190, 520) : 0;
  // "down big": a normally busy account that suddenly goes quiet for a month+
  const dip = (traj === 'steady' || traj === 'grow') && tier !== 'C' && chance(0.24) ? ri(31, 46) : 0;
  // Orders arrive on a rough cadence (like real repeat buyers), faster in
  // busy months and as the trajectory dictates.
  const multAt = (d) => {
    const mAgo = d / 30;
    if (traj === 'grow') return mAgo < 6 ? 1.75 : mAgo < 12 ? 1.0 : 0.6;
    if (traj === 'shrink') return mAgo < 6 ? 0.35 : mAgo < 12 ? 0.85 : 1.3;
    if (traj === 'new') return 1.4;
    return 1;
  };
  const dates = [];
  for (let d = horizon - ri(0, 20); d >= 0;) {
    if (!(lapseDays && d < lapseDays) && !(dip && d < dip)) dates.push(d);
    const season = SEASON[new Date(TODAY.getTime() - d * DAY).getUTCMonth()];
    d -= Math.max(2, Math.round((30 / (rate * multAt(d) * season)) * rf(0.55, 1.45)));
  }
  while (dates.length < 2) dates.push(ri(Math.max(lapseDays, dip, 3), Math.max(Math.max(lapseDays, dip, 3) + 1, horizon)));
  dates.sort((a, b) => b - a); // oldest first (largest days ago)

  const orders = dates.map((d) => makeOrder(d, makeItems(ind, platform, tier, discount, traj === 'grow' && d < 183 ? 1.3 : 1)));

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
      intent: shuffle(['Cordless platform standardization', 'Air compressor replacement', 'Welding equipment', 'Jobsite safety compliance', 'Fleet upfitting & storage', 'Generator / backup power', 'Laser layout tools', 'Pressure washer upgrade', 'Material handling (pallet jacks, lift tables)']).slice(0, ri(1, 2)),
    },
    orders,
  };
  accounts.push(acct);
  GEN_META.set(id, { traj, dip, platform, ind, tier, discount, lapseDays });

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

// ---------- recent "firsts": a brand or a whole category bought for the first time ----------
const productsBySku = new Map(PRODUCTS.map((p) => [p.sku, p]));
const firstCandidates = shuffle(accounts.filter((a) => { const g = GEN_META.get(a.id); return g.traj !== 'lapsed' && !g.dip && a.orders.length >= 3; })).slice(0, 14);
firstCandidates.forEach((a, i) => {
  const g = GEN_META.get(a.id);
  const brands = new Set(), cats = new Set();
  for (const o of a.orders) for (const it of o.items) { const p = productsBySku.get(it.sku); brands.add(p.brand); cats.add(p.category); }
  let pool;
  if (i % 2 === 0) {
    const newCats = [C.PW, C.MH, C.GEN, C.AC, C.WE, C.LI].filter((c) => !cats.has(c));
    pool = newCats.length ? byCat[pick(newCats)] : null;
  } else {
    pool = PRODUCTS.filter((p) => !brands.has(p.brand) && !p.consumable && p.price < 2500 && (!POWER_PLATFORM[p.brand] || chance(0.25)));
  }
  if (!pool || !pool.length) return;
  const p = pick(pool.filter((x) => x.price < 3000) .length ? pool.filter((x) => x.price < 3000) : pool);
  const items = [{ sku: p.sku, qty: qtyFor(p, g.tier), price: round2(p.price * (1 - g.discount)) }];
  if (chance(0.5)) { const extra = makeItems(g.ind, g.platform, g.tier, g.discount)[0]; if (extra && extra.sku !== p.sku) items.push(extra); }
  a.orders.push(makeOrder(ri(1, 10), items));
  a.orders.sort((x, y) => (x.date < y.date ? -1 : 1));
});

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
  ['Pressure washer fleet refresh', 2500, 12000],
  ['Material handling package (pallet jacks + lift tables)', 2000, 9000],
  ['Standby generator package', 3000, 14000],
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
const LEAD_INTEREST = ['Quote for an 80-gal two-stage compressor', 'Wants pricing on M18 combo kits for 6 trucks', 'Asked about welding helmets and wire on contract', 'Needs a jobsite generator before winter', 'Interested in a net-30 account', 'Bulk pricing on PPE for new hires', 'Looking to switch cordless platforms', 'Drain machine rental vs. buy', 'Fleet storage (PACKOUT) for 4 vans', 'Laser level for layout crew', 'Pricing on two hot-water pressure washers', 'Needs a pallet jack and lift table for the new warehouse'];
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
const LISTS = [
  ['Milwaukee buyers', 'customers who bought Milwaukee products'],
  ['Compressor buyers', 'all customers who bought air compressors'],
  ['Generator buyers', 'customers who bought generators'],
  ['Pressure washer prospects', 'contractors within 25 miles who never bought a pressure washer'],
  ['Material handling · 25 mi', 'material handling buyers within 25 miles'],
  ['DeWalt shops, no Milwaukee', 'DeWalt customers who never bought Milwaukee'],
  ['Shrinking A accounts', 'shrinking tier A accounts'],
  ['First-time brand buyers · 30d', 'bought a new brand for the first time in the last 30 days'],
];
const lists = LISTS.map(([name, query], i) => ({ id: `list_${String(i + 1).padStart(3, '0')}`, name, query, createdAt: daysAgo(ri(2, 40)) }));

// ---------- activities (calls, emails, texts, visits) ----------
const timeOn = (d) => {
  let dt = new Date(TODAY.getTime() - d * DAY);
  const wd = dt.getUTCDay();
  if (wd === 0) dt = new Date(dt.getTime() - 2 * DAY); else if (wd === 6) dt = new Date(dt.getTime() - DAY);
  const mins = ri(7 * 60, 17 * 60 + 30);
  return `${iso(dt)}T${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
};
const NOTES = {
  call: ['Left voicemail', 'No answer — try again', 'Quoted {prod}', 'Took phone order', 'Needs {cat} next month', 'Checked in — {prod} running fine', 'Asked about trade-in on old {cat}', 'Price check on {brand} batteries', 'Confirmed delivery window', 'Wants a demo before buying', 'Talked spring hiring — more crews coming', 'Waiting on PO from owner'],
  email: ['Sent quote: {prod}', 'Sent {brand} promo flyer', 'Emailed updated price list', 'Sent invoice copy', 'Followed up on open quote', 'Sent spec sheet: {prod}', 'Sent credit app'],
  text: ['Texted pics of new {brand} stock', 'Order ready for pickup', 'Texted delivery ETA', 'Quick quote by text', '{brand} rebate ends Friday', 'Confirmed pickup time'],
  visit: ['Shop visit — walked the floor', 'Dropped off {brand} demo unit', 'Jobsite visit with samples', 'Lunch & learn: {cat}', 'Picked up warranty return', 'Counted their {brand} batteries'],
  note: ['Credit app approved', 'Deliveries before 9am only', 'New purchasing manager starts next month', 'PO number required on every order'],
};
function historyOf(a) {
  const prods = new Map(), brands = new Map(), cats = new Map();
  for (const o of a.orders) for (const it of o.items) {
    const p = productsBySku.get(it.sku); const amt = it.qty * it.price;
    prods.set(p.name, (prods.get(p.name) || 0) + amt); brands.set(p.brand, (brands.get(p.brand) || 0) + amt); cats.set(p.category, (cats.get(p.category) || 0) + amt);
  }
  const top = (m) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4).map((e) => e[0]);
  return { prods: top(prods), brands: top(brands), cats: top(cats) };
}
const fillNote = (tpl, hist) => tpl.replace('{prod}', () => (pick(hist.prods) || 'M18 kit').replace(/ \(.*\)$/, '')).replace('{brand}', () => pick(hist.brands) || 'Milwaukee').replace('{cat}', () => (pick(hist.cats) || 'Power Tools').toLowerCase());
const activities = [];
const NO_TOUCH = new Set();
for (const a of accounts) {
  const g = GEN_META.get(a.id);
  const cs = contacts.filter((c) => c.accountId === a.id);
  if (!cs.length) continue;
  const hist = historyOf(a);
  let n = a.tier === 'A' ? ri(9, 16) : a.tier === 'B' ? ri(4, 9) : ri(0, 4);
  if (g.traj === 'lapsed') n = ri(0, 3);
  if (g.traj === 'grow') n += 2;
  const quiet = a.tier !== 'C' && chance(0.13) ? ri(46, 75) : 0; // reps sometimes lose touch
  if (quiet) NO_TOUCH.add(a.id);
  const who = () => (chance(0.6) ? cs[0] : pick(cs));
  for (let k = 0; k < n; k++) {
    const type = wpick({ call: 45, email: 28, text: 15, visit: 9, note: 3 });
    const d = ri(quiet, 160);
    activities.push({ type, at: timeOn(d), accountId: a.id, contactId: who().id, owner: a.owner, note: fillNote(pick(NOTES[type]), hist) });
  }
  // phone/text orders right before recent invoices
  for (const o of a.orders) {
    const d = Math.round((TODAY - new Date(o.date + 'T12:00:00Z')) / DAY);
    if (d > 120 || d < quiet || !chance(0.35)) continue;
    const units = o.items.reduce((s, it) => s + it.qty, 0);
    activities.push({ type: chance(0.7) ? 'call' : 'text', at: timeOn(d), accountId: a.id, contactId: who().id, owner: a.owner, note: `Order placed: ${units} unit${units > 1 ? 's' : ''} · ${o.invoice}` });
  }
}
activities.sort((x, y) => (x.at < y.at ? 1 : -1));
activities.forEach((x, i) => { x.id = `act_${String(activities.length - i).padStart(4, '0')}`; });

// ---------- to-dos (things reps told themselves they'd do) ----------
const TASKS = [
  ['call', 'Call back about {prod} quote'], ['email', 'Send {brand} combo kit pricing'], ['call', 'Follow up on open quote'],
  ['call', 'Check in after the {cat} order'], ['visit', 'Demo {cat} at their shop'], ['email', 'Confirm PO for {prod}'],
  ['call', 'Ask about crew / fleet growth'], ['visit', 'Drop off {brand} catalog'], ['todo', 'Review credit limit'],
  ['text', 'Text {brand} rebate reminder'], ['email', 'Send spring jobsite expo invite'], ['call', 'Battery count check — {brand} platform'],
];
const tasks = [];
for (const a of accounts) {
  const g = GEN_META.get(a.id);
  const cs = contacts.filter((c) => c.accountId === a.id);
  if (g.traj === 'lapsed' && !chance(0.3)) continue;
  const p = a.tier === 'A' ? 0.95 : a.tier === 'B' ? 0.62 : 0.28;
  const nOpen = chance(p) ? (a.tier === 'A' && chance(0.4) ? 2 : 1) : 0;
  const hist = historyOf(a);
  for (let k = 0; k < nOpen; k++) {
    const [type, tpl] = pick(TASKS);
    const slot = wpick({ over: 18, today: 14, tomorrow: 12, week: 26, later: 30 });
    const due = { over: -ri(1, 8), today: 0, tomorrow: 1, week: ri(2, 6), later: ri(7, 24) }[slot];
    tasks.push({ title: fillNote(tpl, hist), type, due: daysAgo(-due), accountId: a.id, contactId: cs.length ? cs[0].id : '', owner: a.owner, done: false, createdAt: daysAgo(ri(1, 21)) });
  }
}
// completed to-dos, each closed by a logged activity
for (const act of activities.slice(0, 260)) {
  if (!chance(0.3)) continue;
  const a = accounts.find((x) => x.id === act.accountId);
  const [, tpl] = pick(TASKS.filter((t) => t[0] === act.type || act.type === 'note'));
  const day = act.at.slice(0, 10);
  tasks.push({ title: fillNote(tpl || 'Follow up', historyOf(a)), type: act.type === 'note' ? 'todo' : act.type, due: day, accountId: act.accountId, contactId: act.contactId, owner: act.owner, done: true, doneAt: act.at, activityId: act.id, createdAt: day });
}
tasks.forEach((t, i) => { t.id = `task_${String(i + 1).padStart(3, '0')}`; });

// ---------- tags: behaviour rules (live) + a couple of hand-picked ones ----------
const tags = [
  { id: 'tag_001', name: 'New brand', color: 'violet', alert: true, rule: { firstTime: 'brand', firstWithinDays: 14 }, about: 'Bought a brand from us for the first time in the last 2 weeks.' },
  { id: 'tag_002', name: 'New category', color: 'blue', alert: true, rule: { firstTime: 'category', firstWithinDays: 14 }, about: 'Bought from a whole new product category in the last 2 weeks.' },
  { id: 'tag_003', name: 'New SKU', color: 'aqua', alert: false, rule: { firstTime: 'product', firstWithinDays: 7 }, about: 'First time buying a specific product (non-consumable) in the last 7 days.' },
  { id: 'tag_004', name: 'Down big · 30d', color: 'red', alert: true, rule: { dropPct: 60, dropWindow: 30, minUsual: 400 }, about: 'Last 30 days of spend is 60%+ below their usual month.' },
  { id: 'tag_005', name: 'Quiet 30d', color: 'yellow', alert: false, rule: { inactiveDays: 30, maxInactiveDays: 89 }, about: 'Last order was 30–89 days ago.' },
  { id: 'tag_006', name: 'Quiet 90d', color: 'orange', alert: false, rule: { inactiveDays: 90 }, about: 'No order in 90+ days.' },
  { id: 'tag_007', name: 'Growing', color: 'green', alert: false, rule: { segments: ['grower'] }, about: 'Last 6 months up 35%+ on the same months a year ago.' },
  { id: 'tag_008', name: 'Shrinking A/B', color: 'magenta', alert: true, rule: { segments: ['shrinker'], tiers: ['A', 'B'] }, about: 'Tier A or B, and the last 6 months are down 35%+ on a year ago.' },
  { id: 'tag_009', name: 'Big order', color: 'yellow', alert: false, rule: { bigOrder: 2500, withinDays: 14 }, about: 'Placed a $2,500+ order in the last 2 weeks.' },
  { id: 'tag_010', name: 'No touch 45d', color: 'gray', alert: true, rule: { noTouchDays: 45, tiers: ['A', 'B'] }, about: 'Tier A/B account with no call, email, text or visit logged in 45 days.' },
  { id: 'tag_011', name: 'Trade-in program', color: 'aqua', alert: false, manual: true, members: shuffle(accounts).slice(0, 6).map((a) => a.id), about: 'Enrolled in the cordless trade-in program.' },
  { id: 'tag_012', name: 'Price shopper', color: 'orange', alert: false, manual: true, members: shuffle(accounts).slice(0, 5).map((a) => a.id), about: 'Always asks for a price match.' },
];

const out = {
  meta: { asOf: AS_OF, generator: 'scripts/generate-data.mjs', note: 'All companies and people are fictional.' },
  products: PRODUCTS,
  accounts,
  contacts,
  leads,
  opportunities,
  lists,
  activities,
  tasks,
  tags,
};
mkdirSync(join(ROOT, 'data'), { recursive: true });
writeFileSync(join(ROOT, 'data', 'seed.json'), JSON.stringify(out));
const orders = accounts.reduce((s, a) => s + a.orders.length, 0);
const rev = accounts.reduce((s, a) => s + a.orders.reduce((t, o) => t + o.items.reduce((u, it) => u + it.qty * it.price, 0), 0), 0);
console.log(`accounts ${accounts.length}, contacts ${contacts.length}, orders ${orders}, leads ${leads.length}, opps ${opportunities.length}, revenue $${Math.round(rev).toLocaleString()}`);
const trajCount = {}; for (const g of GEN_META.values()) trajCount[g.traj] = (trajCount[g.traj] || 0) + 1;
console.log(`activities ${activities.length}, open to-dos ${tasks.filter((t) => !t.done).length}, done ${tasks.filter((t) => t.done).length}, tags ${tags.length}, lists ${lists.length}, trajectories ${JSON.stringify(trajCount)}, dips ${[...GEN_META.values()].filter((g) => g.dip).length}, quiet reps ${NO_TOUCH.size}`);
