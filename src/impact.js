// Impact 10: the ten things a rep should do right now, ranked by what's at
// stake, each with a plain-English "why it's on your list" and "the goal".
// Rule-based for the demo — an AI could write these later (see
// docs/claude-integration.md). The view lives in views/impact.js.
import { db, get, metrics, contactsFor, fullName, orderTotal, me } from './data.js?v=fd59c25f';
import { todayISO, addDays, daysBetween, fmtDate, moneyK, parseDate } from './ui.js?v=fd59c25f';
import { bookOf, GOES_WITH } from './insights.js?v=fd59c25f';
import { openAlerts } from './tags.js?v=fd59c25f';
import { shareOf } from './tam.js?v=fd59c25f';

export const ROUND = 10;

// ---------- the plays: a short label and what we're trying to accomplish ----------
export const PLAYS = {
  late:     { label: 'Overdue',          icon: 'clock',   tone: 'bad',  goal: 'Keep your word. A late follow-up costs trust — an on-time one earns the next order.' },
  due:      { label: 'Due today',        icon: 'checksq', tone: 'hot',  goal: 'Do what you said you’d do, today. Reps who follow through get the next call.' },
  ahead:    { label: 'Get ahead',        icon: 'checksq', tone: '',     goal: 'Knock it out early so it can’t slip — and free up the day it was due.' },
  slipping: { label: 'Win it back',      icon: 'down',    tone: 'bad',  goal: 'Find out what changed — a job ended, or someone else is quoting them — and win those orders back before it becomes a habit.' },
  close:    { label: 'Close it',         icon: 'dollar',  tone: 'good', goal: 'Get a yes — or find out exactly what’s in the way, so you can fix it.' },
  winback:  { label: 'Win them back',    icon: 'refresh', tone: 'bad',  goal: 'Bring a lost customer back. One order restarts the habit — and tells us what went wrong.' },
  lead:     { label: 'New lead',         icon: 'user',    tone: 'info', goal: 'Reach them while they’re still shopping. Being first to call back is the easiest edge there is.' },
  firstbuy: { label: 'Build on it',      icon: 'sparkle', tone: 'good', goal: 'Make sure the new gear is working out, and offer what goes with it — so one order becomes a habit.' },
  quiet:    { label: 'Wake it up',       icon: 'bell',    tone: 'warn', goal: 'Catch them before they get used to buying somewhere else.' },
  shrinking:{ label: 'Stop the slide',   icon: 'down',    tone: 'warn', goal: 'Learn what changed this year and win back at least one thing they used to buy from us.' },
  thanks:   { label: 'Say thanks',       icon: 'check',   tone: 'good', goal: 'Thank them and ask what the next job is, so we’re first in line for it.' },
  growing:  { label: 'Ride the growth',  icon: 'up',      tone: 'good', goal: 'Find out what’s driving it and make sure we’re stocked for their next jobs.' },
  close_by: { label: 'Stay close',       icon: 'phone',   tone: '',     goal: 'Stay top of mind with a top account, so they call us first when the next job comes up.' },
  share:    { label: 'Grow share',       icon: 'pie',     tone: 'info', goal: 'Win a bigger slice of what they already spend — start with the thing they buy somewhere else.' },
  flag:     { label: 'Check in',         icon: 'bell',    tone: 'warn', goal: 'Something changed in how they buy. Find out what, while it’s fresh.' },
};

const lc = (s = '') => s.toLowerCase();
// lower-case ordinary words but keep acronyms ("PPE restock" → "PPE restock", "Press tool" → "press tool")
const soft = (s = '') => s.replace(/\b([A-Z])([a-z])/g, (_, a, b) => a.toLowerCase() + b);
const first = (s = '') => s.split(' ')[0];
const day = (iso) => fmtDate(iso, false);
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function dayWord(iso) {
  const d = daysBetween(todayISO(), iso);
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d === -1) return 'yesterday';
  if (d > 1 && d < 7) return DOW[parseDate(iso).getDay()];
  return day(iso);
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// "a $6.1k quote" but "an $11k quote" / "an $8k quote"
const aMoney = (n) => { const s = moneyK(n); return (/^\$(8|1[18](?![\d.]))/.test(s) ? 'an ' : 'a ') + s; };
const SOURCE = { 'AI prospecting': 'our AI prospecting', 'Website form': 'the website form', 'Walk-in': 'a walk-in at the store', Referral: 'a referral' };
const sourceWords = (s = '') => SOURCE[s] || (s.startsWith('Trade show') ? 'the ' + s.split('·').pop().trim() : lc(s));

function bestContact(a, preferId) {
  const cons = contactsFor(a.id);
  return (preferId && cons.find((c) => c.id === preferId)) || cons.find((c) => /owner|purchas|buyer|manager/i.test(c.title || '')) || cons[0] || null;
}
function lastTalk(accountId) {
  let best = null;
  for (const x of db.activities) if (x.accountId === accountId && (!best || x.at > best.at)) best = x;
  return best;
}
/** Typical days between orders over the last year (null if too few orders). */
function usualGap(a) {
  const since = addDays(todayISO(), -365);
  const ds = [...new Set(a.orders.filter((o) => o.date >= since).map((o) => o.date))].sort();
  if (ds.length < 4) return null;
  return Math.round(daysBetween(ds[0], ds[ds.length - 1]) / (ds.length - 1));
}
const spend24 = (m) => m.monthly.reduce((s, x) => s + x, 0);

/**
 * Everything worth doing about one account right now, strongest first.
 * Each signal: { pts, play, why, ask, value, impact }.
 */
function accountSignals(a, m, alerts) {
  const today = todayISO();
  const sig = [];
  const add = (pts, play, why, ask = null, impact = null) => sig.push({ pts, play, why, ask, impact });
  const top = m.categories[0] ? lc(m.categories[0].key) : null;

  // open deal
  const deal = db.opportunities.filter((o) => o.accountId === a.id && !o.stage.startsWith('Closed')).sort((x, y) => y.amount - x.amount)[0];
  if (deal) {
    const near = deal.closeDate && daysBetween(today, deal.closeDate) <= 30;
    const pts = { Negotiation: 7, 'Quote Sent': 5.5, Qualification: 2, Prospecting: 1 }[deal.stage] || 1;
    const why = deal.stage === 'Negotiation' ? `They’re close on the ${soft(deal.name)} (${moneyK(deal.amount)}) — it’s down to final terms.`
      : deal.stage === 'Quote Sent' ? `There’s ${aMoney(deal.amount)} quote out for the ${soft(deal.name)}, and no answer yet.`
      : `There’s ${aMoney(deal.amount)} deal in the works: the ${soft(deal.name)}.`;
    add(pts, 'close', why + (deal.nextStep ? ` Next step: ${soft(deal.nextStep)}${/[.!?]$/.test(deal.nextStep) ? '' : '.'}` : '') + (near ? ` They planned to decide by ${day(deal.closeDate)}.` : ''),
      `Where does the ${soft(deal.name)} stand — is there anything holding up the decision?`, `${moneyK(deal.amount)} deal`);
  }
  // spend dropped hard this month
  if (m.drop != null && m.drop >= 0.6 && m.usual30 >= 400 && m.orderCount >= 4)
    add(6, 'slipping', `They usually spend about ${moneyK(m.usual30)} a month with us. The last 30 days: ${moneyK(m.last30)}.`,
      top ? `Your ${top.replace(/s$/, '')} orders have dropped off this month — did a job wrap up, or is someone else quoting you?` : 'Did a big job wrap up, or is someone else quoting you?',
      `${moneyK(m.usual30 - m.last30)}/mo slipping`);
  // tried something new
  const recentFirst = (map) => [...map].filter(([, d]) => d >= addDays(today, -21) && m.firstDate <= addDays(today, -90)).sort((x, y) => (x[1] < y[1] ? 1 : -1))[0];
  const fb = recentFirst(m.firstBrand), fc = recentFirst(m.firstCat);
  if (fb) add(4, 'firstbuy', `They just bought ${fb[0]} from us for the first time (${day(fb[1])}).`, `How’s the new ${fb[0]} gear working out? Anything you’d want to add to it?`);
  else if (fc) add(4, 'firstbuy', `They just bought ${lc(fc[0])} from us for the first time (${day(fc[1])}).`, `How’s the new ${lc(fc[0])} working out? Do you need ${GOES_WITH[fc[0]] || 'anything to go with it'}?`);
  // gone quiet / lapsed
  const gap = usualGap(a);
  if (m.daysSince != null && m.daysSince >= 90 && m.daysSince < 400) {
    const was = spend24(m);
    add(4.5, 'winback', `No order in ${m.daysSince} days.${was >= 1000 ? ` They’ve bought ${moneyK(was)} from us over the last two years.` : ''}`,
      `We haven’t seen you since ${day(m.lastDate)} — is there anything we let you down on?`, was >= 1000 ? `${moneyK(was / 2)}/yr to win back` : null);
  } else if (m.daysSince != null && m.daysSince >= 30 && (!gap || m.daysSince >= gap * 1.6)) {
    add(3, 'quiet', `No order in ${m.daysSince} days${gap && gap < m.daysSince / 1.6 ? ` — they usually order about every ${plural(gap, 'day')}` : ''}.`,
      `What jobs do you have coming up in the next few weeks?${m.brands[0] ? ` (Mention the ${m.brands[0].key} promo.)` : ''}`);
  }
  // year-over-year trend
  if (m.segment === 'shrinker' && m.change != null)
    add(3, 'shrinking', `They’ve bought ${Math.round(-m.change * 100)}% less from us than this time last year.`,
      m.categories[1] ? `You used to buy more ${top} and ${lc(m.categories[1].key)} from us — what’s changed: crew size, the kind of jobs, or another supplier?` : 'What’s changed this year — crew size, the kind of jobs, or another supplier?');
  if (m.segment === 'grower' && m.change != null)
    add(1.5, 'growing', m.change >= 1 ? `They’re buying ${Math.round((1 + m.change) * 10) / 10}× what they bought from us a year ago.` : `They’re buying ${Math.round(m.change * 100)}% more from us than a year ago.`, 'What’s driving the growth — new crews or bigger jobs? Anything we should stock for you?');
  // most of their spend goes somewhere else
  const sh = shareOf(a);
  if (m.spend12 > 0 && sh.pen < 0.3 && sh.room >= 15000) {
    const g = sh.gaps[0];
    add(1.5 + Math.min(2, sh.room / 40000), 'share', `They spend about ${moneyK(sh.tam)} a year on tools and supplies — we get ${moneyK(sh.ours)} of it (${Math.round(sh.pen * 100)}%).${g ? ` We get almost none of their ${soft(g.cat)} business.` : ''}`,
      g ? `What are you using for ${soft(g.cat)} these days — and who are you buying it from?` : 'What are you buying somewhere else that we could quote?', `${moneyK(sh.room)}/yr room`);
  }
  // big recent order
  const big = a.orders.filter((o) => o.date >= addDays(today, -14)).map((o) => ({ o, t: orderTotal(o) })).filter((x) => x.t >= 2500).sort((x, y) => y.t - x.t)[0];
  if (big) {
    const totals = a.orders.map(orderTotal).sort((x, y) => y - x);
    const topTen = totals.indexOf(big.t) < Math.max(1, Math.ceil(totals.length / 10));
    add(2, 'thanks', `They placed ${aMoney(big.t)} order on ${day(big.o.date)}${topTen ? ' — one of their biggest ever' : ''}.`, 'Thanks for the order — what’s the next job it’s going on?');
  }
  // nobody's called a top account
  const lt = m.lastTouch ? m.lastTouch.slice(0, 10) : null;
  const noTouch = lt ? daysBetween(lt, today) : null;
  if (a.tier !== 'C' && (noTouch == null || noTouch >= 30))
    add(a.tier === 'A' ? 2.5 : 1.5, 'close_by', noTouch == null ? `Nobody’s talked to them yet — and they’re a ${a.tier}-list account.` : `Nobody’s talked to them in ${noTouch} days — and they’re one of your ${a.tier === 'A' ? 'top' : 'better'} accounts.`,
      'Just checking in — what are you working on, and is there anything you’re short on?');
  // tag alerts nobody has handled: they add weight; the reason is only shown
  // when nothing above already says it in plainer words
  const plain = sig.length;
  for (const al of alerts) {
    const r = (al.row.why || [])[0];
    add(1.5, plain ? null : 'flag', plain ? null : `It was flagged “${al.tag.name}”${r ? ' — ' + r : ''}${r && /[.!?]$/.test(r) ? '' : '.'}`);
  }
  sig.sort((x, y) => y.pts - x.pts);
  return sig;
}

/** Turn a dollar figure into a short "what's at stake" label. */
function stakeFor(a, m, sigs) {
  const s = sigs.find((x) => x.impact);
  if (s) return s.impact;
  if (m.spend12 >= 500) return `${moneyK(m.spend12)}/yr customer`;
  return a.tier === 'A' ? 'Top account' : null;
}

const accountValue = (m) => Math.min(4, m.spend12 / 10000);
const TIER_W = { A: 1.5, B: 1.2, C: 1 };

/** Every possible move for a rep, ranked. */
export function candidates(who = me(), { skip = () => false } = {}) {
  const today = todayISO();
  const own = (owner) => who === 'all' || owner === who;
  const out = [];
  const alertsBy = new Map();
  for (const al of openAlerts(who)) { const l = alertsBy.get(al.row.account.id) || []; l.push(al); alertsBy.set(al.row.account.id, l); }
  const sigCache = new Map();
  const sigsOf = (a) => { if (!sigCache.has(a.id)) sigCache.set(a.id, accountSignals(a, metrics(a), alertsBy.get(a.id) || [])); return sigCache.get(a.id); };

  // 1. to-dos: overdue, due today, and (lower down) due in the next 3 days
  const covered = new Set();
  const tasks = db.tasks.filter((t) => !t.done && own(t.owner) && t.due <= addDays(today, 3));
  for (const t of tasks) {
    const a = t.accountId ? get('accounts', t.accountId) : null;
    const m = a && metrics(a);
    const sigs = a ? sigsOf(a) : [];
    const late = daysBetween(t.due, today);
    const play = late > 0 ? 'late' : late === 0 ? 'due' : 'ahead';
    const c = t.contactId ? get('contacts', t.contactId) : a && bestContact(a);
    const why = [];
    if (late > 0) why.push(`You planned to do this by ${dayWord(t.due)} — it’s ${plural(late, 'day')} late.`);
    else if (late === 0) why.push(`You set this for today${t.createdAt ? ` back on ${day(t.createdAt)}` : ''}.`);
    else why.push(`It’s due ${dayWord(t.due)}. Doing it now means it can’t slip.`);
    why.push(...sigs.filter((s) => s.why && s.play !== 'close_by').slice(0, 2).map((s) => s.why));
    const lt = a && lastTalk(a.id);
    if (lt && lt.note && !/^Done: /.test(lt.note)) why.push(`Last time you talked (${dayWord(lt.at.slice(0, 10))}): “${lt.note}”`);
    const main = sigs.find((s) => s.play && s.play !== 'close_by');
    const goal = late <= 0 && main ? PLAYS[main.play].goal : PLAYS[play].goal;
    const score = (late > 0 ? 11 + Math.min(late, 10) * 0.4 : late === 0 ? 9 : 2.5 - (-late) * 0.3)
      + (a ? accountValue(m) + (sigs[0] ? sigs[0].pts * 0.4 : 0) : 0);
    if (a && late >= 0) covered.add(a.id);
    out.push(move({
      key: 't:' + t.id, kind: 'task', play, title: t.title, taskId: t.id, taskType: t.type, due: t.due, late,
      a, c, why: why.slice(0, 4), goal, ask: (main && main.ask) || (sigs[0] && sigs[0].ask) || null,
      stake: a ? stakeFor(a, m, sigs) : null, score,
    }));
  }

  // 2. accounts worth a call
  for (const a of bookOf(who)) {
    if (covered.has(a.id)) continue;
    const m = metrics(a);
    if (m.daysSince != null && m.daysSince > 400) continue;
    const lt = m.lastTouch ? m.lastTouch.slice(0, 10) : null;
    if (lt && daysBetween(lt, today) <= 1) continue; // already talked today/yesterday
    if (db.tasks.some((t) => !t.done && t.accountId === a.id && t.due > today && t.due <= addDays(today, 3))) continue; // a to-do already has it
    const sigs = sigsOf(a);
    const lead = sigs.find((s) => s.play);
    if (!lead) continue;
    const score = sigs.reduce((s, x) => s + x.pts, 0) * (TIER_W[a.tier] || 1) + accountValue(m);
    const c = bestContact(a, db.opportunities.find((o) => o.accountId === a.id && !o.stage.startsWith('Closed'))?.contactId);
    const last = lastTalk(a.id);
    const why = sigs.filter((s) => s.why).slice(0, 3).map((s) => s.why);
    if (last && last.note && why.length < 4 && !/^Done: /.test(last.note)) why.push(`Last time you talked (${dayWord(last.at.slice(0, 10))}): “${last.note}”`);
    out.push(move({
      key: 'a:' + a.id, kind: 'account', play: lead.play, title: c ? `Call ${first(c.firstName)} at ${a.name}` : `Call ${a.name}`,
      a, c, why, goal: PLAYS[lead.play].goal, ask: lead.ask || (sigs.find((s) => s.ask) || {}).ask || null,
      stake: stakeFor(a, m, sigs), score, alertKeys: (alertsBy.get(a.id) || []).map((al) => al.key),
    }));
  }

  // 3. open leads
  for (const l of db.leads) {
    if (!own(l.owner) || !['New', 'Working', 'Qualified'].includes(l.status)) continue;
    const age = l.createdAt ? daysBetween(l.createdAt, today) : null;
    const why = [`${l.firstName} ${l.lastName}${l.title ? ` (${l.title.toLowerCase()})` : ''} came to us through ${sourceWords(l.source)}${age != null ? (age <= 1 ? ' — just now' : ` ${plural(age, 'day')} ago`) : ''}.`];
    if (l.interest) why.push(`What they told us: “${l.interest}${/[.!?]$/.test(l.interest) ? '' : '.'}”`);
    if (l.status === 'Qualified') why.push('You’ve already qualified them — they’re a real fit.');
    else if (l.status === 'Working') why.push('You’ve started on this one — keep it moving before it goes cold.');
    if (l.employees) why.push(`${l.industry ? l.industry + ', ' : ''}${l.employees === 1 ? 'one person' : l.employees + ' people'} on the crew.`);
    const score = { New: 6.5, Qualified: 6, Working: 4.5 }[l.status] + Math.min(3, (l.estValue || 0) / 5000) + (l.score || 0) / 40 - Math.min(3, (age || 0) / 15);
    out.push(move({
      key: 'l:' + l.id, kind: 'lead', play: 'lead', title: `Call ${l.firstName} at ${l.company}`, leadId: l.id,
      label: l.status === 'Qualified' ? 'Hot lead' : l.status === 'Working' ? 'Open lead' : 'New lead',
      contactLine: [`${l.firstName} ${l.lastName}`, l.title, l.city].filter(Boolean).join(' · '), phone: l.phone,
      why: why.slice(0, 4),
      goal: l.status === 'Qualified' ? 'They’re a fit. Book a visit or send a quote, and turn them into a first order.' : PLAYS.lead.goal,
      ask: l.interest ? `Thanks for reaching out about ${soft(l.interest).replace(/^looking to switch/, 'switching').replace(/^(quote for|interested in|wants|needs|asked about) /, '').replace(/\.$/, '')}. What’s the job, and when do you need it?` : 'What are you working on, and what would make us worth trying?',
      stake: l.estValue ? `${moneyK(l.estValue)} potential` : null, score,
    }));
  }

  return out.filter((x) => !skip(x)).sort((x, y) => y.score - x.score);
}

/** A plain, storable snapshot of one move (ids only — no live objects). */
function move(x) {
  const { a, c } = x;
  const p = PLAYS[x.play] || {};
  return {
    key: x.key, kind: x.kind, play: x.play, label: x.label || p.label, tone: p.tone || '',
    title: x.title, accountId: a ? a.id : '', accountName: a ? a.name : '', contactId: c ? c.id : '',
    contactFirst: c ? first(c.firstName) : x.leadId ? x.title.replace(/^Call (\S+).*/, '$1') : '',
    contactLine: x.contactLine || [c ? fullName(c) : null, c && c.title, x.kind === 'task' && a ? a.name : null].filter(Boolean).join(' · '),
    phone: x.phone || (c && c.phone) || (a && a.phone) || '',
    taskId: x.taskId || '', taskType: x.taskType || '', due: x.due || '', late: x.late || 0, leadId: x.leadId || '',
    tier: a ? a.tier : '', why: x.why, goal: x.goal, ask: x.ask, stake: x.stake, score: Math.round(x.score * 10) / 10,
    alertKeys: x.alertKeys || [],
  };
}

// ---------- the day's rounds, per rep (kept in the browser) ----------
const KEY = 'ironside-impact';
const LATER_KEY = 'ironside-later';
const DOW_SHORT = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const nextDay = (iso) => { const d = daysBetween(todayISO(), iso); return d === 1 ? 'tomorrow' : d < 7 ? DOW_SHORT[parseDate(iso).getDay()] : day(iso); };

// accounts or leads pushed to later (until a date)
function laterMap() { try { return JSON.parse(localStorage.getItem(LATER_KEY)) || {}; } catch { return {}; } }
export function setLater(id, until) { const m = laterMap(); if (until) m[id] = until; else delete m[id]; localStorage.setItem(LATER_KEY, JSON.stringify(m)); }
const isLater = (id) => { const u = id && laterMap()[id]; return !!u && u > todayISO(); };

function loadAll() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
export function loadRound(who) {
  const st = loadAll()[who];
  return st && st.day === todayISO() ? st : { day: todayISO(), round: 0, at: '', items: [], status: {}, seen: [], made: 0 };
}
export function saveRound(who, st) { const all = loadAll(); all[who] = st; localStorage.setItem(KEY, JSON.stringify(all)); }
/** Moves not yet shown today, best first. */
export const pool = (who, st) => candidates(who, { skip: (x) => st.seen.includes(x.key) || st.items.some((i) => i.key === x.key) || (x.kind !== 'task' && isLater(x.accountId || x.leadId)) });
export function nextRound(who, st) {
  st.seen = [...new Set([...st.seen, ...st.items.map((i) => i.key)])];
  st.items = [];
  st.items = pool(who, st).slice(0, ROUND);
  st.status = {};
  st.round += 1;
  st.at = `${todayISO()}T${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
  saveRound(who, st);
  return st;
}

/** Keep cards honest when work happens elsewhere (a to-do finished in the full CRM, a call logged…). */
export function syncRound(st) {
  const today = todayISO();
  let changed = false;
  const mark = (key, s, label) => { st.status[key] = { s, label }; if (s === 'done') st.made += 1; changed = true; };
  for (const it of st.items) {
    if (st.status[it.key]) continue;
    if (it.kind === 'task') {
      const t = get('tasks', it.taskId);
      if (!t || t.done) mark(it.key, 'done', 'Done');
      else if (t.due > today && t.due > it.due) mark(it.key, 'later', `Moved to ${nextDay(t.due)}`);
    } else if (it.kind === 'account') {
      const act = db.activities.find((x) => x.accountId === it.accountId && x.at >= st.at);
      if (act) mark(it.key, 'done', `Logged ${act.type}`);
    } else if (it.kind === 'lead') {
      const l = get('leads', it.leadId);
      if (!l || ['Unqualified', 'Converted'].includes(l.status)) mark(it.key, 'done', l ? l.status : 'Closed');
    }
  }
  return changed;
}

/** For the entry points: how many are left in this round, and what's on top. */
export function impactPeek(who = me()) {
  const st = loadRound(who);
  if (!st.round) { const c = candidates(who); return { left: Math.min(ROUND, c.length), next: c[0] || null, round: 0 }; }
  syncRound(st);
  const open = st.items.filter((i) => !st.status[i.key]);
  return { left: open.length, next: open[0] || null, round: open.length === st.items.length ? 0 : st.round };
}
