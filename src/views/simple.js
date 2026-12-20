// Simple mode pages: Home, My customers, and a plain customer card.
// Same data and the same engines as Nerd mode (Impact 10's ranked moves,
// metrics, campaigns): only what a rep needs to act, in plain words.
import { h, ic, icon, moneyK, money2, fmtDate, avatar, todayISO, addDays, daysBetween, openDrawer, closeDrawer, debounce } from '../ui.js?v=fd59c25f';
import { db, get, metrics, contactsFor, fullName, me, setMe, mine, sortedOrders, orderTotal, productBySku, openTasksFor } from '../data.js?v=fd59c25f';
import { REPS } from '../config.js?v=fd59c25f';
import { go } from '../router.js?v=fd59c25f';
import { candidates, impactPeek } from '../impact.js?v=fd59c25f';
import { openAlerts } from '../tags.js?v=fd59c25f';
import { journeysFor, CHANNELS } from '../campaigns.js?v=fd59c25f';
import { completeTask, openLog } from './activity.js?v=fd59c25f';
import { openAccount, setDrawerContext } from './records.js?v=fd59c25f';
import { simpleOpeners } from '../mode.js?v=fd59c25f';

simpleOpeners.account = openSimpleAccount;

const firstName = (n = '') => n.split(' ')[0];
const pct = (x) => Math.round(Math.abs(x) * 100);
const greeting = () => { const hr = new Date().getHours(); return hr < 12 ? 'Morning' : hr < 17 ? 'Afternoon' : 'Evening'; };
function since(iso) {
  const d = daysBetween(iso, todayISO());
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : d < 60 ? `${Math.round(d / 7)} weeks ago` : `${Math.round(d / 30.4)} months ago`;
}
const ST_ICON = { up: 'up', down: 'down', quiet: 'clock', new: 'sparkle', ok: 'check' };

/** How a customer is doing, in one plain line. */
export function plainStatus(a, m = metrics(a)) {
  if (m.daysSince == null) return { k: 'new', t: 'No orders yet' };
  if (m.daysSince > 183) return { k: 'quiet', t: `No order in ${Math.round(m.daysSince / 30.4)} months` };
  if (m.segment === 'new') return { k: 'new', t: `New customer · first order ${since(m.firstDate)}` };
  if (m.daysSince >= 60) return { k: 'quiet', t: `Gone quiet · no order in ${m.daysSince} days` };
  if (m.segment === 'shrinker') return { k: 'down', t: `Buying ${pct(m.change)}% less than last year` };
  if (m.segment === 'grower') return { k: 'up', t: m.change == null ? 'Buying more than last year' : m.change >= 1 ? `Buying ${(1 + m.change).toFixed(1)}× what they did last year` : `Buying ${pct(m.change)}% more than last year` };
  return { k: 'ok', t: 'Steady · buying about the same as last year' };
}
const statusLine = (st) => h('span', { class: 'sp-st k-' + st.k }, h('span', { style: 'display:contents', html: icon(ST_ICON[st.k]) }), st.t);
const chip = (x) => x.label ? h('span', { class: 'sp-chip t-' + (x.tone || 'none') }, x.label) : null;

function repPicker(who) {
  return h('div', { class: 'seg rep-seg sp-reps' }, [...REPS.map((r) => [r, firstName(r)]), ['all', 'Everyone']].map(([v, l]) => h('button', { class: who === v ? 'on' : '', onclick: () => setMe(v) }, l)));
}

// =====================================================================
// HOME
// =====================================================================
export function simpleHome(root) {
  const page = h('div', { class: 'page sp sp-home' });
  root.append(page);

  function render() {
    const who = me(), today = todayISO();
    const open = db.tasks.filter((t) => !t.done && mine(t.owner));
    const due = open.filter((t) => t.due <= today).sort((x, y) => (x.due < y.due ? -1 : x.due > y.due ? 1 : 0));
    const late = due.filter((t) => t.due < today).length;
    const week = open.filter((t) => t.due > today && t.due <= addDays(today, 6)).length;
    const peek = impactPeek(who);
    const nx = peek.next;
    const people = candidates(who).filter((x) => x.kind === 'account' && (!nx || x.accountId !== nx.accountId)).slice(0, 5);
    const flagged = new Set(openAlerts(who).map((al) => al.row.account.id)).size;
    let sold = 0, usual = 0;
    for (const a of db.accounts) if (mine(a.owner)) { const m = metrics(a); sold += m.last30; usual += m.usual30; }
    const vs = usual ? sold / usual - 1 : null;

    const hero = nx ? h('section', { class: 'sp-next' },
      h('div', { class: 'sp-kick' }, h('span', { class: 'sp-bolt', html: icon('bolt') }), 'Your next move', chip(nx)),
      h('h2', null, nx.title),
      nx.why[0] ? h('p', { class: 'sp-why' }, nx.why[0]) : null,
      nx.ask ? h('p', { class: 'sp-ask' }, h('b', null, 'Try asking'), `“${nx.ask}”`) : null,
      h('div', { class: 'sp-acts' },
        nx.phone ? h('a', { class: 'btn primary lg', href: 'tel:' + nx.phone }, ic('phone'), nx.contactFirst ? `Call ${nx.contactFirst}` : 'Call') : null,
        nx.accountId ? h('button', { class: 'btn lg', onclick: () => openAccount(nx.accountId) }, ic('building'), 'Open customer') : null,
        h('a', { class: 'btn ghost lg', href: '#/impact' }, ic('bolt'), `All ${peek.left || 10} moves`)))
      : h('section', { class: 'sp-next done' }, h('div', { class: 'sp-kick' }, 'Your next move'), h('h2', null, 'You’re all caught up'), h('p', { class: 'sp-why' }, 'Nothing urgent right now. A quick check-in with a good customer is never wasted.'));

    const num = (label, v, sub, k = '') => h('div', { class: 'sp-num ' + k }, h('div', { class: 'l' }, label), h('div', { class: 'v' }, v), h('div', { class: 's' }, sub));

    page.replaceChildren(
      h('div', { class: 'sp-top' },
        h('div', null,
          h('div', { class: 'eyebrow' }, new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })),
          h('h1', { class: 'display' }, who === 'all' ? 'The team today' : `${greeting()}, ${firstName(who)}`)),
        repPicker(who)),
      hero,
      h('div', { class: 'sp-nums' },
        num('To do today', due.length, due.length ? (late ? `${late} running late` : 'all on time') : 'nothing due', late ? 'bad' : ''),
        num('Customers to check on', flagged, flagged ? 'buying less, gone quiet, or new' : 'none flagged'),
        num('Sold · last 30 days', moneyK(sold), vs == null ? 'to your customers' : Math.abs(vs) < 0.1 ? 'about usual' : `${pct(vs)}% ${vs > 0 ? 'more' : 'less'} than usual`, vs != null && vs <= -0.1 ? 'bad' : vs != null && vs >= 0.1 ? 'good' : '')),
      h('div', { class: 'sp-cols' },
        h('section', { class: 'sp-card' },
          h('div', { class: 'sp-h' }, h('h3', null, 'Today’s list'), h('button', { class: 'btn sm', onclick: () => openLog() }, ic('plus'), 'Log a call or visit')),
          due.length ? h('div', { class: 'sp-tasks' }, due.slice(0, 8).map((t) => taskLine(t, today))) : h('div', { class: 'sp-empty' }, h('b', null, 'Nothing due today.'), 'Your next move above is a good place to start.'),
          due.length > 8 ? h('div', { class: 'sp-foot' }, `${due.length - 8} more due — they’re in Impact 10.`) : null,
          week ? h('div', { class: 'sp-foot' }, `${week} more coming up this week.`) : null),
        h('section', { class: 'sp-card' },
          h('div', { class: 'sp-h' }, h('h3', null, 'Customers who need you'), h('a', { class: 'link', href: '#/accounts' }, 'All my customers')),
          people.length ? h('div', { class: 'sp-people' }, people.map((x) => {
            const a = get('accounts', x.accountId);
            return h('button', { class: 'sp-person', onclick: () => openAccount(a.id) }, avatar(a.name, 'sm'),
              h('div', { class: 'spp-m' }, h('b', null, a.name), h('span', null, x.why[0] || '')), chip(x), h('span', { class: 'sp-go', html: icon('chevron') }));
          })) : h('div', { class: 'sp-empty' }, 'Everyone’s in good shape.'))));
  }

  function taskLine(t, today) {
    const a = t.accountId ? get('accounts', t.accountId) : null;
    const isLate = t.due < today;
    return h('div', { class: 'sp-task' + (isLate ? ' late' : '') },
      h('button', { class: 'sp-check', title: 'Mark done', 'aria-label': 'Mark done', onclick: () => completeTask(t), html: icon('check') }),
      h('div', { class: 'sp-tm', onclick: () => a && openAccount(a.id) }, h('b', null, t.title),
        h('span', null, [a ? a.name : null, isLate ? `was due ${fmtDate(t.due, false)}` : null].filter(Boolean).join(' · '))),
      h('button', { class: 'btn sm', onclick: () => openLog({ taskId: t.id }) }, 'Log it'));
  }

  render();
  return { refresh: render };
}

// =====================================================================
// MY CUSTOMERS
// =====================================================================
const FILTERS = [['need', 'Need a call'], ['up', 'Buying more'], ['down', 'Buying less'], ['quiet', 'Gone quiet'], ['all', 'Everyone']];
let custFilter = 'need';

export function simpleCustomers(root) {
  const page = h('div', { class: 'page sp sp-cust' });
  root.append(page);
  let q = '', limit = 40;
  const search = h('input', { class: 'input sp-search', placeholder: 'Find a customer by name or town', autocomplete: 'off' });
  search.addEventListener('input', debounce(() => { q = search.value.trim().toLowerCase(); limit = 40; draw(); }, 80));
  const list = h('div', { class: 'sp-list' });
  const bar = h('div', { class: 'sp-filters' });
  const top = h('div', { class: 'sp-top' });

  function render() {
    const who = me();
    top.replaceChildren(h('div', null, h('div', { class: 'eyebrow' }, who === 'all' ? 'Everyone’s customers' : `${firstName(who)}’s customers`), h('h1', { class: 'display' }, 'My customers')), repPicker(who));
    draw();
  }
  function draw() {
    const who = me();
    const book = db.accounts.filter((a) => mine(a.owner));
    const moves = new Map();
    // the ten customers most worth a call right now (the same ranking as Impact 10)
    for (const x of candidates(who)) if (x.accountId && !moves.has(x.accountId) && moves.size < 10) moves.set(x.accountId, x);
    const rows = book.map((a) => { const m = metrics(a); return { a, m, st: plainStatus(a, m), mv: moves.get(a.id) }; });
    const counts = { need: rows.filter((r) => r.mv).length, up: rows.filter((r) => r.st.k === 'up').length, down: rows.filter((r) => r.st.k === 'down').length, quiet: rows.filter((r) => r.st.k === 'quiet').length, all: rows.length };
    bar.replaceChildren(...FILTERS.map(([k, l]) => h('button', { class: 'sp-f' + (custFilter === k ? ' on' : ''), onclick: () => { custFilter = k; limit = 40; draw(); } }, l, h('b', null, counts[k]))));
    let shown = rows.filter((r) => custFilter === 'all' || (custFilter === 'need' ? r.mv : r.st.k === custFilter));
    if (q) shown = rows.filter((r) => r.a.name.toLowerCase().includes(q) || r.a.city.toLowerCase().includes(q));
    if (custFilter === 'need' && !q) shown.sort((x, y) => y.mv.score - x.mv.score);
    else shown.sort((x, y) => y.m.spend12 - x.m.spend12);
    list.replaceChildren(...(shown.length ? shown.slice(0, limit).map(({ a, m, st, mv }) => h('button', { class: 'sp-row', onclick: () => openAccount(a.id) },
      avatar(a.name, 'sm'),
      h('div', { class: 'sr-m' }, h('b', null, a.name), h('span', null, `${a.city} · ${a.industry}`)),
      h('div', { class: 'sr-st' }, custFilter === 'need' && mv && !q ? [chip(mv), h('span', { class: 'sr-why' }, mv.why[0] || '')] : statusLine(st)),
      h('div', { class: 'sr-r' }, h('b', null, moneyK(m.spend12)), h('span', null, 'last 12 months')),
      h('span', { class: 'sp-go', html: icon('chevron') })))
      : [h('div', { class: 'sp-empty' }, q ? `No customer matches “${search.value}”.` : 'Nobody here right now.')]),
      shown.length > limit ? h('button', { class: 'btn sp-more', onclick: () => { limit += 40; draw(); } }, `Show ${Math.min(40, shown.length - limit)} more`) : '');
  }
  page.append(top, h('div', { class: 'sp-tools' }, h('div', { class: 'sp-sbox' }, ic('search'), search), bar), list);
  render();
  return { refresh: render };
}

// =====================================================================
// A CUSTOMER, SIMPLY
// =====================================================================
export function openSimpleAccount(id) {
  openDrawer(() => {
    const a = get('accounts', id);
    if (!a) { setTimeout(closeDrawer); return h('div'); }
    const m = metrics(a);
    const cons = contactsFor(a.id);
    const c0 = cons[0] || null;
    setDrawerContext({ accountId: a.id, contactId: c0 ? c0.id : '' });
    const st = plainStatus(a, m);
    const mv = candidates(a.owner).find((x) => x.accountId === a.id);
    const orders = sortedOrders(a).slice(0, 4);
    const lt = m.lastTouch ? m.lastTouch.slice(0, 10) : null;
    const todo = openTasksFor({ accountId: a.id });
    const js = journeysFor(a.id).slice(0, 3);
    const big = (o) => { const it = o.items.slice().sort((x, y) => y.qty * y.price - x.qty * x.price)[0]; const p = it && productBySku.get(it.sku); return p ? `${p.brand} ${p.name}` : 'Order'; };

    const facts = [
      statusLine(st),
      h('span', { class: 'sp-st k-none' }, ic('dollar'), m.spend12 ? `They’ve spent ${moneyK(m.spend12)} with us in the last 12 months` : 'They haven’t bought from us in the last year'),
      m.lastDate ? h('span', { class: 'sp-st k-none' }, ic('cart'), `Last order ${since(m.lastDate)} — ${big(sortedOrders(a)[0])}`) : null,
      h('span', { class: 'sp-st k-none' }, ic('phone'), lt ? `Last talked to ${since(lt)}` : 'Nobody has talked to them yet'),
      todo.length ? h('span', { class: 'sp-st k-none' }, ic('checksq'), `${todo.length} open to-do${todo.length > 1 ? 's' : ''}: ${todo[0].title}`) : null,
    ].filter(Boolean);

    return h('div', { class: 'sp-drawer' },
      h('div', { class: 'spd-head' },
        avatar(a.name, 'lg'),
        h('div', { style: 'min-width:0' }, h('h2', null, a.name), h('div', { class: 'spd-sub' }, `${a.industry} · ${a.city}`)),
        h('button', { class: 'btn ghost sm icon', onclick: () => closeDrawer(), 'aria-label': 'Close' }, ic('x'))),
      h('div', { class: 'spd-acts' },
        (c0 && c0.phone) || a.phone ? h('a', { class: 'btn primary', href: 'tel:' + ((c0 && c0.phone) || a.phone) }, ic('phone'), c0 ? `Call ${c0.firstName}` : 'Call') : null,
        h('button', { class: 'btn', onclick: () => openLog({ accountId: a.id, contactId: c0 ? c0.id : '' }) }, ic('log'), 'Log what happened'),
        h('button', { class: 'btn', onclick: () => { closeDrawer(); go('map', { focus: a.id }); } }, ic('map'), 'Map')),
      h('div', { class: 'spd-body' },
        h('section', { class: 'spd-sec' }, h('h3', null, 'What’s going on'), h('div', { class: 'spd-facts' }, facts)),
        mv ? h('section', { class: 'spd-sec spd-next' }, h('h3', null, 'What to do next', chip(mv)),
          h('p', { class: 'spd-goal' }, mv.goal),
          mv.why.slice(0, 2).map((w) => h('p', { class: 'spd-w' }, w)),
          mv.ask ? h('p', { class: 'sp-ask' }, h('b', null, 'Try asking'), `“${mv.ask}”`) : null)
          : h('section', { class: 'spd-sec spd-next ok' }, h('h3', null, 'What to do next'), h('p', { class: 'spd-goal' }, 'Nothing urgent. A quick check-in now and then keeps you first in line for their next job.')),
        cons.length ? h('section', { class: 'spd-sec' }, h('h3', null, 'Who to talk to'),
          h('div', { class: 'spd-people' }, cons.slice(0, 3).map((c) => h('div', { class: 'spd-p' }, avatar(fullName(c), 'round'),
            h('div', null, h('b', null, fullName(c)), h('span', null, c.title || '')),
            c.phone ? h('a', { class: 'btn sm', href: 'tel:' + c.phone, title: c.phone }, ic('phone')) : null,
            c.email ? h('a', { class: 'btn sm', href: 'mailto:' + c.email, title: c.email }, ic('mail')) : null)))) : null,
        m.categories.length ? h('section', { class: 'spd-sec' }, h('h3', null, 'What they buy from us'),
          h('div', { class: 'spd-buys' }, m.categories.slice(0, 5).map((x) => h('span', null, x.key, h('b', null, moneyK(x.spend)))))) : null,
        orders.length ? h('section', { class: 'spd-sec' }, h('h3', null, 'Recent orders'),
          h('div', { class: 'spd-orders' }, orders.map((o) => h('div', null, h('span', null, fmtDate(o.date, false)), h('span', { class: 'spo-i' }, big(o)), h('b', null, money2(orderTotal(o))))))) : null,
        js.length ? h('section', { class: 'spd-sec' }, h('h3', null, 'Marketing they got'),
          h('div', { class: 'spd-cmp' }, js.map(({ c, j }) => h('a', { href: `#/marketing/${c.id}`, onclick: () => closeDrawer() }, h('b', null, c.name),
            h('span', { class: j.bought ? 'good' : '' }, j.bought ? `Bought ${moneyK(j.revenue)} — after the ${CHANNELS[j.credit.ch].label.toLowerCase()}` : 'Hasn’t bought from it yet'))))) : null,
        h('button', { class: 'spd-full', onclick: () => openAccount(a.id, 'overview', true) }, 'See everything about them', h('small', null, 'charts, share of wallet, every order — the Nerd mode view'), ic('chevron'))));
  });
}
