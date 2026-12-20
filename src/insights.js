// Shared numbers for the rep scorecard and the weekly briefing, plus the
// rule-based "who to call next" ranking (an AI could replace this later —
// see docs/claude-integration.md).
import { db, metrics, contactsFor, get, fullName, orderTotal, productBySku, me } from './data.js?v=cc7bb090';
import { todayISO, addDays, daysBetween, parseDate, toISO, moneyK, fmtDate } from './ui.js?v=cc7bb090';
import { REPS } from './config.js?v=cc7bb090';

export const inBook = (owner) => (a) => owner === 'all' || a.owner === owner;
export const bookOf = (owner) => db.accounts.filter(inBook(owner));

/** Monday of the week containing `iso`. */
export function weekStart(iso = todayISO()) {
  const d = parseDate(iso);
  const back = (d.getDay() + 6) % 7;
  return addDays(iso, -back);
}

/** Sales of a set of accounts between two dates (inclusive). */
export function salesBetween(accs, from, to) {
  let total = 0, orders = 0;
  for (const a of accs) for (const o of a.orders) if (o.date >= from && o.date <= to) { total += orderTotal(o); orders++; }
  return { total, orders };
}
export const touchesBetween = (owner, from, to) => db.activities.filter((x) => (owner === 'all' || x.owner === owner) && x.at.slice(0, 10) >= from && x.at.slice(0, 10) <= to);
export const doneBetween = (owner, from, to) => db.tasks.filter((t) => t.done && (owner === 'all' || t.owner === owner) && (t.doneAt || '').slice(0, 10) >= from && (t.doneAt || '').slice(0, 10) <= to);

// ---------- quarterly goal ----------
// Demo goal: the same quarter last year + 8%.
export const GOAL_GROWTH = 0.08;
export function quarter(iso = todayISO()) {
  const d = parseDate(iso);
  const q = Math.floor(d.getMonth() / 3);
  const start = toISO(new Date(d.getFullYear(), q * 3, 1));
  const end = toISO(new Date(d.getFullYear(), q * 3 + 3, 0));
  return { q: q + 1, year: d.getFullYear(), start, end, days: daysBetween(start, end) + 1, elapsed: daysBetween(start, iso) + 1 };
}
export function goalFor(owner) {
  const Q = quarter();
  const accs = bookOf(owner);
  const lyStart = toISO(new Date(Q.year - 1, (Q.q - 1) * 3, 1)), lyEnd = toISO(new Date(Q.year - 1, Q.q * 3, 0));
  const goal = salesBetween(accs, lyStart, lyEnd).total * (1 + GOAL_GROWTH);
  const actual = salesBetween(accs, Q.start, todayISO()).total;
  const pace = goal * (Q.elapsed / Q.days);
  return { Q, goal, actual, pace, pct: goal ? actual / goal : 0, vsPace: pace ? actual / pace - 1 : 0 };
}

// ---------- scorecard ----------
export function repStats(owner, days) {
  const today = todayISO();
  const from = addDays(today, -(days - 1)), pFrom = addDays(from, -days), pTo = addDays(from, -1);
  const accs = bookOf(owner);
  const ms = accs.map((a) => metrics(a));
  const t = touchesBetween(owner, from, today), tp = touchesBetween(owner, pFrom, pTo);
  const byType = (list) => Object.fromEntries(['call', 'email', 'text', 'visit', 'note'].map((k) => [k, list.filter((x) => x.type === k).length]));
  const ab = accs.filter((a) => a.tier !== 'C');
  const d30 = addDays(today, -30);
  const covered = ab.filter((a) => { const lt = metrics(a).lastTouch; return lt && lt.slice(0, 10) >= d30; });
  const sales = salesBetween(accs, from, today), salesPrev = salesBetween(accs, pFrom, pTo);
  const openTasks = db.tasks.filter((x) => !x.done && (owner === 'all' || x.owner === owner));
  const alertsHandled = Object.entries(db.alertState).filter(([k, v]) => v.at >= from && accs.some((a) => k.endsWith('|' + a.id))).length;
  // weekly touches, last 12 weeks (oldest → newest)
  const ws = weekStart(today);
  const weeks = [...Array(12)].map((_, i) => addDays(ws, -7 * (11 - i)));
  const weekly = weeks.map((w) => touchesBetween(owner, w, addDays(w, 6)).length);
  return {
    owner, days, from, accs, ms,
    touches: t.length, touchesPrev: tp.length, byType: byType(t), visits: t.filter((x) => x.type === 'visit').length,
    done: doneBetween(owner, from, today).length,
    overdue: openTasks.filter((x) => x.due < today).length, open: openTasks.length,
    coverage: ab.length ? covered.length / ab.length : 0, abCount: ab.length, coveredCount: covered.length,
    sales: sales.total, salesPrev: salesPrev.total, orders: sales.orders,
    growers: ms.filter((m) => m.segment === 'grower').length, shrinkers: ms.filter((m) => m.segment === 'shrinker').length,
    steady: ms.filter((m) => m.segment === 'steady').length,
    alertsHandled, goal: goalFor(owner), weeks, weekly,
    goingCold: ab.filter((a) => !covered.includes(a)).sort((x, y) => metrics(y).spend12 - metrics(x).spend12),
  };
}
export const teamStats = (days) => REPS.map((r) => repStats(r, days));

// ---------- who to call next ----------
export const GOES_WITH = {
  'Power Tools': 'extra batteries, blades or bits', 'Air Compressors': 'hoses, fittings or a dryer', 'Air Tools': 'hoses, couplers or a bigger compressor',
  Generators: 'cords, a transfer switch or a cover', 'Pressure Washers': 'detergent, a surface cleaner or a longer hose', Welding: 'wire, tips or PPE',
  'Material Handling': 'a second cart or straps', Lighting: 'spare batteries or stands', 'Blades & Abrasives': 'a bulk pack at a better price',
  'Paint Sprayers': 'tips, filters or a hose kit', 'Plumbing Tools': 'replacement cutters or a press-tool jaw set', 'Hand Tools': 'a storage system to go with them',
};
const lc = (x) => x.toLowerCase();
/**
 * Ranks a rep's accounts by how much a call is worth right now, with the
 * reasons and a suggested question for each. Rule-based for the demo.
 */
export function priorities(owner, n = 5) {
  const today = todayISO();
  const out = [];
  for (const a of bookOf(owner)) {
    const m = metrics(a);
    if (m.daysSince != null && m.daysSince > 400) continue;
    const lt = m.lastTouch ? m.lastTouch.slice(0, 10) : null;
    if (lt && daysBetween(lt, today) <= 1) continue; // already talked today/yesterday
    const sig = [];
    const add = (pts, why, ask) => sig.push({ pts, why, ask });
    if (m.drop != null && m.drop >= 0.6 && m.usual30 >= 400 && m.orderCount >= 4)
      add(5, `Spend down ${Math.round(m.drop * 100)}% this month (${moneyK(m.last30)} vs ${moneyK(m.usual30)} usual)`,
        m.categories[0] ? `Your ${lc(m.categories[0].key)} orders have dropped off this month — did a job wrap up, or is someone else quoting you?` : 'Did a big job wrap up, or is someone else quoting you?');
    const firstB = [...m.firstBrand].filter(([, d]) => d >= addDays(today, -14) && m.firstDate <= addDays(today, -90));
    const firstC = [...m.firstCat].filter(([, d]) => d >= addDays(today, -14) && m.firstDate <= addDays(today, -90));
    if (firstB.length) add(3, `First ${firstB[0][0]} order ${fmtDate(firstB[0][1], false)}`, `How’s the new ${firstB[0][0]} gear working out? Anything you’d want to add to it?`);
    else if (firstC.length) add(3, `First ${lc(firstC[0][0])} order ${fmtDate(firstC[0][1], false)}`, `How’s the new ${lc(firstC[0][0])} working out? Do you need ${GOES_WITH[firstC[0][0]] || 'anything to go with it'}?`);
    if (m.segment === 'shrinker' && m.change != null) add(3, `Trend down ${Math.round(-m.change * 100)}% vs a year ago`, m.categories[1] ? `You used to buy more ${lc(m.categories[0].key)} and ${lc(m.categories[1].key)} from us — what’s changed: crew size, the kind of jobs, or another supplier?` : 'What has changed this year — crew size, the kind of jobs, or another supplier?');
    if (m.daysSince != null && m.daysSince >= 30 && m.daysSince < 90) add(2, `No order in ${m.daysSince} days`, `What jobs are coming up in the next few weeks? (Mention the ${m.brands[0] ? m.brands[0].key + ' ' : ''}promo.)`);
    else if (m.daysSince != null && m.daysSince >= 90) add(3, `No order in ${m.daysSince} days`, `We haven’t seen you since ${fmtDate(m.lastDate, false)} — is there anything we let you down on?`);
    const noTouch = lt ? daysBetween(lt, today) : 999;
    if (a.tier !== 'C' && noTouch >= 30) add(2, lt ? `No contact in ${noTouch} days` : 'Never contacted', null);
    const deal = db.opportunities.find((o) => o.accountId === a.id && !o.stage.startsWith('Closed'));
    if (deal) add(deal.stage === 'Negotiation' || deal.stage === 'Quote Sent' ? 3 : 1, `Open deal: ${deal.name} · ${moneyK(deal.amount)} (${deal.stage})`, `Where does the ${deal.name.toLowerCase()} stand — anything holding up the decision?`);
    const overdue = db.tasks.find((t) => !t.done && t.accountId === a.id && t.due < today);
    if (overdue) add(2, `Overdue to-do: ${overdue.title}`, null);
    const big = a.orders.find((o) => o.date >= addDays(today, -14) && orderTotal(o) >= 2500);
    if (big) add(1, `Big order ${moneyK(orderTotal(big))} on ${fmtDate(big.date, false)}`, 'Thanks for the order — what’s the next job it’s going on?');
    if (m.segment === 'grower' && m.change != null) add(1, `Growing ${Math.round(m.change * 100)}% vs a year ago`, 'What’s driving the growth — new crews or bigger jobs? Anything we should stock for you?');
    if (!sig.length) continue;
    const tierW = { A: 1.6, B: 1.25, C: 1 }[a.tier] || 1;
    const score = sig.reduce((s, x) => s + x.pts, 0) * tierW + Math.min(3, m.spend12 / 25000);
    const cons = contactsFor(a.id);
    const contact = cons.find((c) => /owner|purchas|buyer|manager/i.test(c.title || '')) || cons[0] || null;
    sig.sort((x, y) => y.pts - x.pts);
    out.push({ account: a, m, contact, score, reasons: sig.map((x) => x.why), asks: sig.map((x) => x.ask).filter(Boolean).slice(0, 2) });
  }
  return out.sort((x, y) => y.score - x.score).slice(0, n);
}

// ---------- weekly briefing ----------
const SEEN_KEY = 'ironside-brief-seen';
export const briefingKey = () => `${weekStart()}|${me()}`;
export const briefingSeen = () => localStorage.getItem(SEEN_KEY) === briefingKey();
export const markBriefingSeen = () => localStorage.setItem(SEEN_KEY, briefingKey());
export function briefing(owner) {
  const today = todayISO();
  const ws = weekStart(today);
  const lastFrom = addDays(ws, -7), lastTo = addDays(ws, -1);
  const accs = bookOf(owner);
  const last = salesBetween(accs, lastFrom, lastTo);
  // a "usual week": average of the 8 weeks before last week
  const usual = salesBetween(accs, addDays(lastFrom, -56), addDays(lastFrom, -1)).total / 8;
  const touches = touchesBetween(owner, lastFrom, lastTo);
  const done = doneBetween(owner, lastFrom, lastTo);
  const inLast = (d) => d >= lastFrom && d <= lastTo;
  const firsts = [], bigOrders = [], wentQuiet = [], downBig = [];
  for (const a of accs) {
    const m = metrics(a);
    const oldCustomer = m.firstDate && m.firstDate <= addDays(lastFrom, -90);
    if (oldCustomer) {
      for (const [b, d] of m.firstBrand) if (inLast(d)) firsts.push({ a, what: b, kind: 'brand', d });
      for (const [c, d] of m.firstCat) if (inLast(d) && !firsts.some((f) => f.a === a)) firsts.push({ a, what: c, kind: 'category', d });
    }
    for (const o of a.orders) if (inLast(o.date) && orderTotal(o) >= 2500) bigOrders.push({ a, o, total: orderTotal(o) });
    // crossed 30 or 90 days without an order during last week
    if (m.lastDate) for (const k of [30, 90]) { const crossed = addDays(m.lastDate, k); if (inLast(crossed)) wentQuiet.push({ a, days: k, m }); }
    if (m.drop != null && m.drop >= 0.6 && m.usual30 >= 400 && m.orderCount >= 4) downBig.push({ a, m });
  }
  downBig.sort((x, y) => y.m.usual30 - x.m.usual30);
  bigOrders.sort((x, y) => y.total - x.total);
  const openTasks = db.tasks.filter((t) => !t.done && (owner === 'all' || t.owner === owner));
  const weekEnd = addDays(ws, 6);
  const productOf = (o) => { const top = o.items.slice().sort((x, y) => y.qty * y.price - x.qty * x.price)[0]; const p = top && productBySku.get(top.sku); return p ? `${p.brand} ${p.name}` : ''; };
  return {
    owner, ws, lastFrom, lastTo, last, usual, touches, done, firsts, bigOrders, wentQuiet, downBig, productOf,
    overdue: openTasks.filter((t) => t.due < today), thisWeek: openTasks.filter((t) => t.due >= today && t.due <= weekEnd),
    top: priorities(owner, 5), goal: goalFor(owner),
    segs: { grower: accs.filter((a) => metrics(a).segment === 'grower').length, shrinker: accs.filter((a) => metrics(a).segment === 'shrinker').length },
  };
}

/** Plain-text version for pasting into an email or text. */
export function briefingText(b, repName) {
  const L = [];
  const pct = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))}%`;
  L.push(`Weekly briefing — ${repName} — week of ${fmtDate(b.ws, false)}`);
  L.push('');
  L.push(`Last week (${fmtDate(b.lastFrom, false)}–${fmtDate(b.lastTo, false)}): ${moneyK(b.last.total)} in ${b.last.orders} orders (${b.usual ? pct(b.last.total / b.usual - 1) : '—'} vs a usual week), ${b.touches.length} touches, ${b.done.length} to-dos done.`);
  L.push(`Quarter: ${moneyK(b.goal.actual)} of ${moneyK(b.goal.goal)} goal (${Math.round(b.goal.pct * 100)}%), ${pct(b.goal.vsPace)} vs pace.`);
  if (b.firsts.length) { L.push(''); L.push('First-time buys:'); b.firsts.forEach((f) => L.push(`  • ${f.a.name} — first ${f.what}`)); }
  if (b.bigOrders.length) { L.push(''); L.push('Big orders:'); b.bigOrders.slice(0, 5).forEach((x) => L.push(`  • ${x.a.name} — ${moneyK(x.total)}`)); }
  if (b.downBig.length) { L.push(''); L.push('Spending down sharply:'); b.downBig.slice(0, 5).forEach((x) => L.push(`  • ${x.a.name} — ${moneyK(x.m.last30)} vs ${moneyK(x.m.usual30)} usual`)); }
  if (b.wentQuiet.length) { L.push(''); L.push('Went quiet:'); b.wentQuiet.forEach((x) => L.push(`  • ${x.a.name} — ${x.days} days with no order`)); }
  L.push(''); L.push('Top 5 to call:');
  b.top.forEach((p, i) => { L.push(`  ${i + 1}. ${p.account.name}${p.contact ? ' — ' + fullName(p.contact) : ''}: ${p.reasons[0]}`); if (p.asks[0]) L.push(`     Ask: “${p.asks[0]}”`); });
  L.push(''); L.push(`To-dos: ${b.overdue.length} overdue, ${b.thisWeek.length} due this week.`);
  return L.join('\n');
}
