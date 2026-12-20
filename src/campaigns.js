// Campaigns: every tag and every list is an audience, and every audience gets
// a ready-made journey (a "playbook") that fits why those customers are in it.
//
// Launching snapshots who is in the audience, schedules the touches, and drops
// the rep steps (calls, visits) into the CRM as real tasks. Results come from
// purchase history: who in the audience bought what the campaign was about
// inside its window — compared with how often these same customers usually
// buy it in a window that long.
//
// DEMO NOTE: there are no real emails. Opens and clicks are simulated, and so
// are the purchases a campaign causes — they are written into the accounts as
// orders (marked with the campaign) so every screen agrees.
import { db, get, metrics, touch, productBySku, contactsFor, create, newId } from './data.js?v=249a1024';
import { todayISO, addDays, daysBetween, moneyK } from './ui.js?v=249a1024';
import { tagRows } from './tags.js?v=249a1024';
import { evaluate } from './nlq/segment.js?v=249a1024';
import { GOES_WITH } from './insights.js?v=249a1024';
import { STORE } from './config.js?v=249a1024';

// ---------- channels ----------
export const CHANNELS = {
  email: { label: 'Email', icon: 'mail', cost: 0.02, task: null },
  text: { label: 'Text', icon: 'chat', cost: 0.04, task: null },
  mail: { label: 'Postcard', icon: 'postcard', cost: 0.85, task: null },
  event: { label: 'Event invite', icon: 'calendar', cost: 0.02, task: null },
  call: { label: 'Rep call', icon: 'phone', cost: 15, task: 'call' }, // rep time
  visit: { label: 'Rep visit', icon: 'pin', cost: 40, task: 'visit' },
};

// ---------- where a customer is in their life with us ----------
export const STAGES = [
  { id: 'start', label: 'Just started', about: 'First orders, a new brand or a new category. Make the first one go well.' },
  { id: 'grow', label: 'Growing', about: 'Spending more with us. Thank them and keep it going.' },
  { id: 'wallet', label: 'Sell more of what they need', about: 'What they buy, but not from us yet.' },
  { id: 'risk', label: 'At risk', about: 'Spend dropping, or nobody’s talked to them.' },
  { id: 'quiet', label: 'Gone quiet', about: 'Stopped ordering. Win them back.' },
  { id: 'programs', label: 'Programs', about: 'Groups you look after on purpose.' },
];

// ---------- playbooks ----------
// Copy uses {first} {company} {rep} {repFirst} {goal} {goesWith} {store} {offer}.
export const PLAYBOOKS = {
  welcome: {
    name: 'Welcome & build on it', stage: 'start', window: 45, base: 0.3, offer: '10% off the add-ons that go with it', offerCost: 18,
    why: 'They just tried something new with us. Make the first one go well, and the second order easy.',
    steps: [
      { day: 0, ch: 'email', title: 'Thanks — and how to get the most out of it', subject: '{first}, thanks for trying something new with us', body: 'Thanks for the order, {first}. A few tips from our counter guys on getting the most out of it are below — and if anything’s not right, reply here or call {repFirst} directly.' },
      { day: 3, ch: 'text', title: '“How’s it working?” text', body: 'Hi {first}, it’s {repFirst} at {store}. How’s the new gear working out? Reply with any questions.' },
      { day: 10, ch: 'call', title: 'Check-in call: how’s it working?', body: 'Ask how it’s going on the job. Listen for what else the crew needs — {goesWith}.' },
      { day: 21, ch: 'email', title: 'The add-ons pros pair with it', subject: 'What pros add next — {offer}', body: 'Most crews who buy what you did come back for {goesWith}. This month: {offer}.' },
    ],
  },
  vip: {
    name: 'VIP thank-you & Pro Day', stage: 'grow', window: 30, base: 0.25, offer: 'a VIP invite to Pro Demo Day', offerCost: 12,
    why: 'They’re spending more with us. Say thanks, get them in the store, and lock in the growth.',
    steps: [
      { day: 0, ch: 'email', title: 'Thank-you from the store manager', subject: '{first}, thank you — from all of us at {store}', body: 'You’ve trusted us with more of your work this year, and we noticed. Thank you. {repFirst} will be in touch about pricing that grows with you.' },
      { day: 5, ch: 'event', title: 'VIP invite: Pro Demo Day', subject: 'You’re on the VIP list: Pro Demo Day', body: 'Hands-on with the newest tools, reps from the brands, lunch on us. VIPs get first pick of the show deals.' },
      { day: 12, ch: 'call', title: 'Volume pricing review', body: 'They’re growing — offer a pricing review on what they buy most, and ask what jobs are coming up.' },
    ],
  },
  launch: {
    name: 'New from {goal}', stage: 'wallet', window: 30, base: 0.2, offer: 'a free battery with any {goal} kit', offerCost: 99,
    why: 'They already run {goal}. Show them what’s new before someone else does.',
    steps: [
      { day: 0, ch: 'email', title: 'What’s new from {goal}', subject: 'New {goal} tools are in — plus {offer}', body: 'The new {goal} line is on our shelves. Since your crew already runs {goal}, here’s what’s worth a look — and through the end of the month, {offer}.' },
      { day: 4, ch: 'text', title: 'Quick text: the offer', body: '{store}: {offer} this month. Want {repFirst} to set one aside? Reply YES.' },
      { day: 9, ch: 'event', title: 'In-store demo day invite', subject: 'Try the new {goal} tools Saturday', body: 'Come put them in your hands. Coffee’s on, and show-only pricing all day.' },
    ],
  },
  conquest: {
    name: 'Switch & save to {goal}', stage: 'wallet', window: 30, base: 0.3, offer: 'trade-in credit on any old cordless tool', offerCost: 60,
    why: 'They run a different platform. A trade-in and a hands-on demo is how switches happen.',
    steps: [
      { day: 0, ch: 'email', title: 'Trade-in offer', subject: '{first}, trade in your old cordless — get credit toward {goal}', body: 'Bring in any cordless tool, any brand, any shape: {offer} toward {goal}. Your batteries are the hard part to switch, so we’ll help with that too.' },
      { day: 4, ch: 'text', title: 'Reminder text', body: '{store}: trade-in credit toward {goal} ends soon. Want {repFirst} to bring a demo kit by?' },
      { day: 8, ch: 'visit', title: 'Bring a {goal} demo kit to the shop', body: 'Leave a kit with the crew lead for a week. Let the tools sell themselves.' },
    ],
  },
  crosssell: {
    name: 'Try it: {goal}', stage: 'wallet', window: 30, base: 0.2, offer: 'an intro price on their first {goal}', offerCost: 45,
    why: 'Crews like theirs use {goal}, but they’ve never bought it from us. Give them a reason to try.',
    steps: [
      { day: 0, ch: 'email', title: 'Why crews like yours use {goal}', subject: '{first}, the {goal} crews like yours rely on', body: 'Most {industry} crews around Columbus keep {goal} on the truck. We stock the ones pros trust — and your first one comes with {offer}.' },
      { day: 4, ch: 'text', title: 'Text: demo at your shop?', body: '{store}: want us to bring {goal} by for a demo at your shop? Reply with a day.' },
      { day: 9, ch: 'visit', title: 'Demo {goal} at their shop', body: 'Bring one out, run it with the crew, and leave a quote.' },
      { day: 16, ch: 'email', title: 'Last call on the intro price', subject: 'Your intro price on {goal} ends Friday', body: 'Still thinking about it? {offer} is good through Friday.' },
    ],
  },
  service: {
    name: 'Season check-up: {goal}', stage: 'wallet', window: 30, base: 0.2, offer: 'a free check-up with any parts order', offerCost: 25,
    why: 'They own {goal} from us. Keep it running — and sell the parts and add-ons it needs.',
    steps: [
      { day: 0, ch: 'email', title: 'Season check-up checklist', subject: 'Is your {goal} ready for the season?', body: 'A 10-minute checklist for your {goal}, plus the parts that wear out first. Bring it in for {offer}.' },
      { day: 5, ch: 'text', title: 'Text: book a check-up', body: '{store}: book a free {goal} check-up this month. Reply with a day that works.' },
      { day: 12, ch: 'call', title: 'Call: parts and add-ons', body: 'Ask how their {goal} is running. Offer {goesWith}.' },
    ],
  },
  save: {
    name: 'Save the account', stage: 'risk', window: 30, base: 0.32, offer: 'free delivery for 60 days', offerCost: 40,
    why: 'Their spend is falling. Talk to a person first, find out why, and give them a reason to stay.',
    steps: [
      { day: 0, ch: 'call', title: 'Rep call: “what changed?”', body: 'Don’t sell. Ask what changed — a job ended, a new buyer, or someone else quoting them?' },
      { day: 2, ch: 'email', title: 'What’s new + a price lock', subject: '{first}, a price lock on what you buy most', body: 'We’ll hold today’s prices on your usual items for 90 days. Here’s what’s new since you were last in.' },
      { day: 7, ch: 'visit', title: 'Visit the shop', body: 'Walk the shop with the crew lead. Bring a jobsite consumables kit.' },
      { day: 14, ch: 'email', title: 'Offer: free delivery for 60 days', subject: 'Free delivery to your jobsites for 60 days', body: 'On us, through the end of next month: {offer}.' },
    ],
  },
  touch: {
    name: 'Back in touch', stage: 'risk', window: 30, base: 0.3, offer: 'a free jobsite consumables kit', offerCost: 30,
    why: 'Good customers nobody has talked to lately. Get a rep in front of them.',
    steps: [
      { day: 0, ch: 'call', title: 'Rep call: catch up', body: 'Catch up. What jobs are coming? Anything we can quote?' },
      { day: 5, ch: 'visit', title: 'Drop off a consumables kit', body: 'Bring {offer} and meet whoever does the buying now.' },
      { day: 10, ch: 'email', title: 'Recap from your rep', subject: 'Good to catch up, {first}', body: 'Thanks for the time this week. Here’s what we talked about, and my direct line — {repFirst}.' },
    ],
  },
  nudge: {
    name: 'Time to restock?', stage: 'quiet', window: 30, base: 0.28, offer: 'one-tap reorder of their usual items', offerCost: 0,
    why: 'They usually order by now. A friendly nudge with their usual items one tap away.',
    steps: [
      { day: 0, ch: 'email', title: 'Your usual items, one tap away', subject: '{first}, running low? Your usual order is one click away', body: 'It’s been a few weeks. Here are the things you usually buy — tap to reorder, and we’ll have it ready or on the truck.' },
      { day: 3, ch: 'text', title: 'Text: reorder?', body: '{store}: want us to pull your usual order? Reply YES and {repFirst} will confirm.' },
      { day: 10, ch: 'call', title: 'Rep call: anything you need?', body: 'Quick call — any jobs coming up? Need anything restocked?' },
    ],
  },
  winback: {
    name: 'Win them back', stage: 'quiet', window: 30, base: 0.28, offer: '$50 off a $500 order', offerCost: 50,
    why: 'They’ve stopped ordering. Show them what they’re missing, make it worth coming back, and follow up in person.',
    steps: [
      { day: 0, ch: 'email', title: '“We miss you” + $50 off', subject: 'It’s been a while, {first} — here’s $50 to come back', body: 'We haven’t seen {company} in a while. Here’s {offer}, good for 30 days. A lot’s new on the shelves.' },
      { day: 4, ch: 'text', title: 'Text: the offer', body: '{store}: your $50 off $500 is waiting. Good through the end of the month.' },
      { day: 8, ch: 'mail', title: 'Postcard to the shop', body: 'A postcard with the offer, sent to the shop — it sits on the counter.' },
      { day: 14, ch: 'call', title: 'Rep call: what would bring you back?', body: 'Ask, don’t pitch: what would it take to earn the next order?' },
    ],
  },
  tradein: {
    name: 'Trade-in season', stage: 'programs', window: 30, base: 0.24, offer: 'double trade-in credit this month', offerCost: 80,
    why: 'They’re in the trade-in program. Remind them when the credit is best.',
    steps: [
      { day: 0, ch: 'email', title: 'Double trade-in credit', subject: 'This month only: double trade-in credit', body: 'Bring in any cordless tool this month for {offer} toward a new one.' },
      { day: 5, ch: 'text', title: 'Text reminder', body: '{store}: double trade-in credit ends soon. Bring in your old tools.' },
      { day: 20, ch: 'email', title: 'Last chance', subject: 'Last week for double trade-in credit', body: 'Last week for {offer}.' },
    ],
  },
  value: {
    name: 'Pro pricing on bulk', stage: 'programs', window: 30, base: 0.22, offer: 'pro pricing on bulk consumables', offerCost: 35,
    why: 'They shop on price. Lead with bulk value and a price-match promise — not discounts on everything.',
    steps: [
      { day: 0, ch: 'email', title: 'Bulk pricing + price-match promise', subject: 'Our best price on the stuff you go through fastest', body: 'Blades, fasteners, PPE: {offer}, and if you find it cheaper we’ll match it.' },
      { day: 7, ch: 'call', title: 'Rep call: quote their consumables', body: 'Offer to quote their usual consumables for the quarter.' },
    ],
  },
  news: {
    name: 'Stay in touch', stage: 'programs', window: 30, base: 0.18, offer: 'this month’s pro picks', offerCost: 0,
    why: 'A light, useful touch that keeps {store} top of mind.',
    steps: [
      { day: 0, ch: 'email', title: 'This month’s pro picks', subject: 'Pro picks for December from {store}', body: 'What’s new, what’s on sale, and what crews are buying this month.' },
      { day: 14, ch: 'email', title: 'Mid-month deals', subject: 'Mid-month deals for pros', body: 'Three deals worth a look before the month’s out.' },
    ],
  },
};

const TAG_PLAY = { tag_001: 'welcome', tag_002: 'welcome', tag_003: 'welcome', tag_004: 'save', tag_005: 'nudge', tag_006: 'winback', tag_007: 'vip', tag_008: 'save', tag_009: 'vip', tag_010: 'touch', tag_011: 'tradein', tag_012: 'value' };

/** Pick the playbook for a set of rules (a tag rule or a list spec). */
function playFor(spec, manual) {
  const s = spec || {};
  if (s.firstTime) return 'welcome';
  if (s.inactiveDays) return s.inactiveDays >= 90 ? 'winback' : 'nudge';
  if (s.dropPct || (s.segments || []).includes('shrinker')) return 'save';
  if (s.noTouchDays) return 'touch';
  if ((s.segments || []).includes('grower') || s.bigOrder || s.upPct) return 'vip';
  if (s.brands && s.excludeBrands) return 'conquest';
  if (s.excludeBrands || s.excludeCategories || s.excludeProductTerms) return 'crosssell';
  if (s.brands) return 'launch';
  if (s.categories || s.productTerms) return 'service';
  return manual ? 'news' : 'news';
}
/** What counts as "bought" for this audience. */
function goalFor(play, spec) {
  const s = spec || {};
  if (play === 'conquest') return { brands: s.excludeBrands, label: s.excludeBrands[0] };
  if (play === 'crosssell') {
    if (s.excludeCategories) return { categories: s.excludeCategories, label: s.excludeCategories[0].toLowerCase() };
    if (s.excludeBrands) return { brands: s.excludeBrands, label: s.excludeBrands[0] };
    const cats = catsForTerms(s.excludeProductTerms || []);
    return cats.length ? { categories: cats, label: cats[0].toLowerCase() } : { any: true, label: 'a first order' };
  }
  if (play === 'launch') return { brands: s.brands, label: s.brands[0] };
  if (play === 'service') {
    const cats = s.categories || catsForTerms(s.productTerms || []);
    return cats.length ? { categories: cats, label: cats[0].toLowerCase() } : { any: true, label: 'an order' };
  }
  if (play === 'tradein') return { categories: ['Power Tools', 'Batteries & Chargers'], label: 'cordless tools' };
  if (play === 'value') return { categories: ['Blades & Abrasives', 'Fasteners', 'Safety & PPE'], label: 'bulk consumables' };
  if (play === 'welcome') return { any: true, label: 'a second order' };
  return { any: true, label: 'an order' };
}
function catsForTerms(terms) {
  const out = new Set();
  for (const t of terms) for (const p of db.products) if (p.name.toLowerCase().includes(String(t).toLowerCase())) out.add(p.category);
  return [...out];
}

// ---------- audiences ----------
export const audKey = (kind, id) => `${kind}:${id}`;
/** Every tag and list as an audience, with its playbook and goal. */
export function audiences() {
  const out = [];
  for (const t of db.tags) {
    const play = TAG_PLAY[t.id] || playFor(t.rule, t.manual);
    out.push(audienceOf('tag', t, play, goalFor(play, t.rule)));
  }
  for (const l of db.lists) {
    const play = playFor(l.spec);
    out.push(audienceOf('list', l, play, goalFor(play, l.spec)));
  }
  return out;
}
function audienceOf(kind, rec, play, goal) {
  return {
    key: audKey(kind, rec.id), kind, id: rec.id, name: rec.name, rec, play, goal,
    stage: PLAYBOOKS[play].stage,
    about: kind === 'tag' ? rec.about : rec.query,
    members: () => (kind === 'tag' ? tagRows(rec) : evaluate(rec.spec || {})).map((r) => r.account),
  };
}
export const audience = (key) => audiences().find((a) => a.key === key) || null;

// ---------- copy ----------
const firstOf = (owner) => (owner || '').split(' ')[0];
export function fill(text, ctx = {}) {
  return String(text || '').replace(/\{(\w+)\}/g, (m, k) => (ctx[k] != null ? ctx[k] : m));
}
/** Merge fields for one customer (or a generic stand-in). */
export function ctxFor(c, a) {
  const pb = PLAYBOOKS[c.play];
  const goal = c.goal.label;
  const contact = a ? contactsFor(a.id)[0] : null;
  const cat = (c.goal.categories || [])[0] || (a ? (metrics(a).products[0] || {}).product?.category : null);
  const ctx = {
    first: contact ? contact.firstName : 'there', company: a ? a.name : 'your shop', rep: a ? a.owner : 'your rep', repFirst: a ? firstOf(a.owner) : 'your rep',
    goal, store: STORE.short, industry: a ? a.industry.toLowerCase() : 'trade',
    goesWith: (cat && GOES_WITH[cat]) || 'the add-ons that go with it',
  };
  ctx.offer = fill(c.offer || pb.offer, ctx);
  return ctx;
}
export const titleOf = (c) => fill(PLAYBOOKS[c.play].name, { goal: c.goal.label });

// ---------- campaigns ----------
export const campaigns = () => (db.campaigns || []).slice().sort((a, b) => (a.launchedAt < b.launchedAt ? 1 : -1));
export const campaign = (id) => (db.campaigns || []).find((c) => c.id === id) || null;
export const windowOf = (c) => PLAYBOOKS[c.play].window;
export const stepsOf = (c) => PLAYBOOKS[c.play].steps.map((s, i) => ({ ...s, i, on: !(c.off || []).includes(i) }));
export function statusOf(c) {
  if (!c.launchedAt) return 'draft';
  return daysBetween(c.launchedAt, todayISO()) >= windowOf(c) ? 'done' : 'running';
}
export const dayOf = (c) => (c.launchedAt ? Math.min(windowOf(c), daysBetween(c.launchedAt, todayISO())) : 0);

/** A fresh, unsaved campaign for an audience. */
export function draftFor(aud) {
  return { id: '', audience: { kind: aud.kind, id: aud.id }, name: '', play: aud.play, goal: aud.goal, off: [], offer: '', launchedAt: '', members: [] };
}

// ---------- deterministic "random" ----------
function rnd(...parts) {
  let x = 2166136261;
  for (const ch of parts.join('|')) { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619); }
  x ^= x >>> 15; x = Math.imul(x, 2246822507); x ^= x >>> 13;
  return ((x >>> 0) % 100000) / 100000;
}

// ---------- matching what they bought ----------
function itemMatches(goal, it) {
  if (goal.any) return true;
  const p = productBySku.get(it.sku);
  if (!p) return false;
  if (goal.brands && goal.brands.includes(p.brand)) return true;
  if (goal.categories && goal.categories.includes(p.category)) return true;
  return false;
}
/** Goal purchases on one account between two dates (from exclusive, to inclusive). */
function goalOrders(a, goal, from, to) {
  const out = [];
  for (const o of a.orders) {
    if (o.date <= from || o.date > to) continue;
    const items = o.items.filter((it) => itemMatches(goal, it));
    if (items.length) out.push({ order: o, amount: items.reduce((t, it) => t + it.qty * it.price, 0) });
  }
  return out.sort((x, y) => (x.order.date < y.order.date ? -1 : 1));
}

// ---------- what happened to each customer ----------
const OUTCOME = {
  email: [['clicked', 0.14], ['opened', 0.47]],
  text: [['clicked', 0.2], ['delivered', 1]],
  mail: [['delivered', 1]],
  event: [['rsvp', 0.18], ['opened', 0.44]],
  call: [['talked', 0.6], ['voicemail', 1]],
  visit: [['visited', 0.78], ['missed', 1]],
};
export const OUTCOME_LABEL = { sent: 'Sent', opened: 'Opened', clicked: 'Clicked', delivered: 'Delivered', rsvp: 'RSVP’d', talked: 'Talked', voicemail: 'Voicemail', visited: 'Visited', missed: 'Not in', scheduled: 'Scheduled', skipped: 'Skipped — already bought' };
const ENGAGED = new Set(['opened', 'clicked', 'rsvp', 'talked', 'visited']);

/** One customer's journey through a campaign: each step's outcome, and what they bought. */
export function journey(c, a) {
  const steps = stepsOf(c).filter((s) => s.on);
  const day = dayOf(c);
  // a purchase another campaign drove belongs to that campaign, not this one
  const buys = c.launchedAt ? goalOrders(a, c.goal, addDays(c.launchedAt, -1), addDays(c.launchedAt, Math.min(day, windowOf(c)))).filter((b) => !b.order.campaignId || b.order.campaignId === c.id) : [];
  const first = buys[0];
  const buyDay = first ? daysBetween(c.launchedAt, first.order.date) : null;
  const credit = first ? [...steps].reverse().find((s) => s.day <= buyDay) || steps[0] : null;
  const out = steps.map((s) => {
    let st;
    if (!c.launchedAt || s.day > day) st = 'scheduled';
    else if (buyDay != null && s.day > buyDay) st = 'skipped';
    else {
      const r = rnd(c.id, a.id, s.i);
      st = (OUTCOME[s.ch].find(([, p]) => r < p) || ['sent'])[0];
      if (credit && s.i === credit.i && !ENGAGED.has(st)) st = s.ch === 'email' ? 'clicked' : s.ch === 'text' ? 'clicked' : s.ch === 'call' ? 'talked' : s.ch === 'visit' ? 'visited' : st;
    }
    return { ...s, st, credited: credit && s.i === credit.i };
  });
  return { steps: out, buys, bought: !!first, buyDay, credit, revenue: buys.reduce((t, b) => t + b.amount, 0) };
}

/** Results for a campaign, straight from purchase history. */
export function results(c) {
  const accs = c.members.map((id) => get('accounts', id)).filter(Boolean);
  const W = windowOf(c), day = dayOf(c);
  const js = accs.map((a) => ({ a, j: journey(c, a) }));
  const buyers = js.filter((x) => x.j.bought).sort((x, y) => (x.j.buys[0].order.date < y.j.buys[0].order.date ? 1 : -1));
  const revenue = buyers.reduce((t, x) => t + x.j.revenue, 0);
  // touches by step
  const byStep = stepsOf(c).filter((s) => s.on).map((s) => {
    const sts = js.map((x) => x.j.steps.find((y) => y.i === s.i).st);
    const done = sts.filter((x) => x !== 'scheduled' && x !== 'skipped');
    return { ...s, sent: done.length, engaged: done.filter((x) => ENGAGED.has(x)).length, clicked: done.filter((x) => x === 'clicked' || x === 'rsvp').length, buyers: buyers.filter((x) => x.j.credit && x.j.credit.i === s.i).length };
  });
  const reached = js.filter((x) => x.j.steps.some((s) => !['scheduled', 'skipped'].includes(s.st))).length;
  const engaged = js.filter((x) => x.j.steps.some((s) => ENGAGED.has(s.st))).length;
  // what these same customers did in the same number of days before launch
  // what they'd have bought anyway: the same customers over the same days, leaving
  // out the purchases the campaign drove. (Demo: we know which those are. Live,
  // a hold-out group that never gets the campaign answers this.)
  const anyway = buyers.filter((x) => x.j.buys.some((b) => b.order.campaignId !== c.id)).length;
  const usual = anyway / Math.max(1, accs.length);
  const rate = buyers.length / Math.max(1, accs.length);
  const lift = Math.max(0, rate - usual);
  const extra = Math.round(js.reduce((t, x) => t + x.j.buys.filter((b) => b.order.campaignId === c.id).reduce((u, b) => u + b.amount, 0), 0));
  const cost = byStep.reduce((t, s) => t + s.sent * CHANNELS[s.ch].cost, 0) + buyers.length * (PLAYBOOKS[c.play].offerCost || 0);
  // purchases per day
  const daily = Array.from({ length: W + 1 }, () => 0);
  for (const x of buyers) if (x.j.buyDay != null && x.j.buyDay <= W) daily[x.j.buyDay] += 1;
  return { accs, js, buyers, revenue, byStep, reached, engaged, rate, usual, lift, extra, cost, roi: cost ? revenue / cost : null, daily, day, W, nonBuyers: js.filter((x) => !x.j.bought).map((x) => x.a) };
}

/** Campaigns a customer has been part of, newest first, with their journey. */
export function journeysFor(accountId) {
  const a = get('accounts', accountId);
  if (!a) return [];
  return campaigns().filter((c) => c.members.includes(accountId)).map((c) => ({ c, j: journey(c, a) }));
}

// ---------- launching ----------
function nextCampaignId() {
  const nums = (db.campaigns || []).map((c) => Number(c.id.split('_').pop()) || 0);
  return `cmp_${String(Math.max(0, ...nums) + 1).padStart(3, '0')}`;
}
/** Launch a campaign today: snapshot the audience and put the rep steps on their task lists. */
export function launch(draft, { at = todayISO(), tasks = true } = {}) {
  const aud = audience(audKey(draft.audience.kind, draft.audience.id));
  const c = { ...draft, id: nextCampaignId(), name: draft.name || titleOf(draft), launchedAt: at, members: aud.members().map((a) => a.id), createdAt: todayISO() };
  db.campaigns = [...(db.campaigns || []), c];
  if (tasks) makeTasks(c);
  touch('campaigns');
  return c;
}
function makeTasks(c) {
  for (const s of stepsOf(c).filter((x) => x.on && CHANNELS[x.ch].task)) {
    for (const id of c.members) {
      const a = get('accounts', id);
      if (!a) continue;
      const ct = contactsFor(id)[0];
      db.tasks.unshift({
        id: newId('tasks'), title: `${fill(s.title, ctxFor(c, a))} · ${c.name}`, type: CHANNELS[s.ch].task, due: addDays(c.launchedAt, s.day),
        accountId: id, contactId: ct ? ct.id : '', owner: a.owner, done: false, createdAt: todayISO(), campaignId: c.id, step: s.i,
        note: fill(s.body, ctxFor(c, a)),
      });
    }
  }
}

/** DEMO: let the campaign run its course — as if it launched a full window ago. */
export function fastForward(c) {
  const W = windowOf(c);
  const shift = W - dayOf(c);
  if (shift <= 0) return c;
  c.launchedAt = addDays(c.launchedAt, -shift);
  simulate(c);
  // the rep steps get done (and logged), on the days they were due
  for (const t of db.tasks.filter((x) => x.campaignId === c.id)) {
    t.due = addDays(c.launchedAt, stepsOf(c)[t.step].day);
    if (!t.done && t.due <= todayISO()) {
      const a = get('accounts', t.accountId);
      const st = a ? journey(c, a).steps.find((s) => s.i === t.step) : null;
      if (st && st.st === 'skipped') { t.done = true; t.doneAt = t.due; t.outcome = 'Skipped — already bought'; continue; }
      t.done = true; t.doneAt = t.due;
      db.activities.unshift({ id: newId('activities'), type: t.type, at: `${t.due}T${t.type === 'visit' ? '10:30' : '09:15'}`, accountId: t.accountId, contactId: t.contactId, owner: t.owner,
        note: `${c.name}: ${st ? OUTCOME_LABEL[st.st].toLowerCase() : 'done'}.`, campaignId: c.id });
    }
  }
  touch('campaigns');
  return c;
}

/** DEMO: write the purchases this campaign caused into the accounts, inside its window. */
function simulate(c) {
  const pb = PLAYBOOKS[c.play], W = pb.window, day = dayOf(c);
  const steps = stepsOf(c).filter((s) => s.on && s.day <= day);
  if (!steps.length) return;
  let pool = c.goal.any ? db.products : db.products.filter((p) => itemMatches(c.goal, { sku: p.sku }));
  // switching brand or trying a new category usually means a tool or a kit, not a box of bits
  if (['conquest', 'crosssell', 'launch'].includes(c.play)) { const big = pool.filter((p) => !p.consumable && p.price >= 120); if (big.length) pool = big; }
  // how likely each customer is to respond; then the expected number of them do,
  // the likelier ones more often (weighted sampling — steady results for a demo)
  const odds = [];
  for (const id of c.members) {
    const a = get('accounts', id);
    if (!a || a.orders.some((o) => o.campaignId === c.id)) continue;
    const m = metrics(a);
    const before = c.goal.any ? m.orderCount > 0 : m.products.some((p) => itemMatches(c.goal, { sku: p.product.sku }));
    const p = Math.min(0.9, pb.base * (c.goal.any ? 1 : before ? 1.3 : 0.9) * (a.tier === 'A' ? 1.2 : a.tier === 'C' ? 0.85 : 1));
    odds.push({ id, a, m, p, key: rnd(c.id, id, 'buy') ** (1 / p) });
  }
  const expected = odds.reduce((t, x) => t + x.p, 0);
  const k = expected >= 0.5 ? Math.max(1, Math.round(expected)) : 0;
  let n = 0;
  for (const { id, a, m } of odds.sort((x, y) => y.key - x.key).slice(0, k)) {
    const s = steps[Math.floor(rnd(c.id, id, 'step') ** 1.6 * steps.length)];
    const d = Math.min(day, W - 1, s.day + Math.floor(rnd(c.id, id, 'lag') * 4));
    const date = addDays(c.launchedAt, d);
    if (date > todayISO()) continue;
    // what they bought: things that fit the goal, leaning on what they already buy
    const mine = c.goal.any ? m.products.map((x) => x.product).filter(Boolean) : [];
    const src = mine.length ? mine : pool;
    if (!src.length) continue;
    const k = 1 + Math.floor(rnd(c.id, id, 'k') * 2);
    const items = [];
    for (let i = 0; i < k; i++) {
      const prod = src[Math.floor(rnd(c.id, id, 'p' + i) * src.length)];
      if (!prod || items.some((x) => x.sku === prod.sku)) continue;
      const qty = prod.price > 400 ? 1 : 1 + Math.floor(rnd(c.id, id, 'q' + i) * (prod.price < 60 ? 6 : 3));
      items.push({ sku: prod.sku, qty, price: prod.price });
    }
    if (!items.length) continue;
    n += 1;
    a.orders.push({ id: `ord_${c.id}_${String(n).padStart(3, '0')}`, date, invoice: `INV-${c.id.slice(4)}${String(n).padStart(3, '0')}`, items, campaignId: c.id });
  }
}

// ---------- after the campaign ----------
/** Turn everyone who hasn't bought into a hand-picked tag — the next audience. */
export function tagNonBuyers(c) {
  const r = results(c);
  return create('tags', { name: `${c.name} · didn’t buy`, color: 'gray', alert: false, manual: true, members: r.nonBuyers.map((a) => a.id), about: `In “${c.name}” (launched ${c.launchedAt}) and didn’t buy within ${windowOf(c)} days.` });
}

// ---------- demo data ----------
/** Three campaigns already in flight or finished, so there are results to show. */
export function ensureCampaigns() {
  if (db.campaigns) return;
  db.campaigns = [];
  const today = todayISO();
  const seed = [
    { key: 'tag:tag_006', ago: 38 },
    { key: 'list:list_001', ago: 34 },
    { key: 'tag:tag_008', ago: 33 },
    { key: 'list:list_003', ago: 9 },
  ];
  for (const s of seed) {
    const aud = audience(s.key);
    if (!aud) continue;
    const c = launch(draftFor(aud), { at: addDays(today, -s.ago), tasks: false });
    c.seeded = true;
    simulate(c);
  }
  touch('campaigns');
}

/** DEMO: put marketing back the way it started. */
export function resetMarketing() {
  for (const a of db.accounts) a.orders = a.orders.filter((o) => !o.campaignId);
  db.tasks = db.tasks.filter((t) => !t.campaignId);
  db.activities = db.activities.filter((x) => !x.campaignId);
  const made = new Set((db.tags || []).filter((t) => /· didn’t buy$/.test(t.name)).map((t) => t.id));
  db.tags = db.tags.filter((t) => !made.has(t.id));
  db.campaigns = null;
  touch('campaigns'); // fresh tag membership before the starting campaigns snapshot it
  ensureCampaigns();
}

export const money0 = (v) => moneyK(Math.round(v));
/** "placed an order" / "bought Milwaukee" — and the do-it form for headings. */
export const goalPast = (g) => (g.any ? 'placed ' : 'bought ') + g.label;
export const goalDo = (g) => (g.any ? 'Place ' : 'Buy ') + g.label;
