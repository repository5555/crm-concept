// Record drawers for every entity + lead conversion.
import {
  h, ic, openDrawer, closeDrawer, openModal, confirmDialog, toast, avatar, money, money2, moneyK, num, fmtDate, ago, miles,
  brandChip, brandColor, statusChip, todayISO, addDays, tagChip, segChip, icon,
} from '../ui.js?v=fd59c25f';
import {
  db, get, update, remove, create, metrics, contactsFor, oppsFor, accountOf, fullName, sortedOrders, orderTotal, productBySku,
  STAGES, STAGE_PROB, milesFromStore, activitiesFor, openTasksFor, monthLabels, ACTIVITY_TYPES, segmentMeta,
} from '../data.js?v=fd59c25f';
import { openForm } from './forms.js?v=fd59c25f';
import { go } from '../router.js?v=fd59c25f';
import { openLog, taskRow, timeline } from './activity.js?v=fd59c25f';
import { tagsForAccount } from '../tags.js?v=fd59c25f';
import { editAccountTags } from './tags.js?v=fd59c25f';
import { miniBars } from '../charts.js?v=fd59c25f';
import { pct } from '../nlq/segment.js?v=fd59c25f';
import { shareOf, shareBand, pctTxt, WALLET } from '../tam.js?v=fd59c25f';
import { shareBar, shareRow, BAND_VAR } from './market.js?v=fd59c25f';
import { accountJourneys } from './marketing.js?v=fd59c25f';
import { journeysFor } from '../campaigns.js?v=fd59c25f';
import { isSimple, simpleOpeners } from '../mode.js?v=fd59c25f';

/** What the open drawer is about — the "L" shortcut logs against it. */
export let drawerContext = null;
export const setDrawerContext = (x) => { drawerContext = x; };
function quickLog(ctx) {
  return h('div', { class: 'quick-log' }, h('span', { class: 'ql-l' }, 'Log'),
    ACTIVITY_TYPES.map((t) => h('button', { class: 'ql t-' + t.id, title: `Log a ${t.label.toLowerCase()}`, onclick: () => openLog({ ...ctx, type: t.id }) }, h('span', { style: 'display:contents', html: icon(t.icon) }), t.label)));
}
function nextUp(ctx, emptyText) {
  const tasks = openTasksFor(ctx);
  return h('div', { class: 'section' },
    h('h3', null, 'Next up', h('span', { class: 'r' }, h('button', { class: 'btn sm ghost', onclick: () => openLog({ ...ctx, type: 'note' }) }, ic('plus'), 'To-do'))),
    tasks.length ? h('div', { class: 'tasks-mini' }, tasks.slice(0, 4).map((t) => taskRow(t, { showAccount: false }))) : h('div', { class: 'faint' }, emptyText));
}
function performance(a, m) {
  const labels = monthLabels(24);
  const seg = segmentMeta(m.segment);
  return h('div', { class: 'section perf' },
    h('h3', null, 'Performance', h('span', { class: 'r faint' }, '24 months · hover a bar')),
    h('div', { class: 'perf-card' },
      h('div', { class: 'perf-top' },
        segChip(m.segment, m.change),
        h('span', { class: 'faint perf-about' }, seg.about),
        h('div', { class: 'perf-30' }, h('span', { class: 'faint' }, 'Last 30 days '), h('b', { class: 'num' }, moneyK(m.last30)), m.usual30 ? h('span', { class: 'faint' }, ` vs ${moneyK(m.usual30)} usual`) : null,
          m.usual30 && m.drop != null ? h('span', { class: 'delta ' + (m.drop > 0 ? 'down' : 'up') }, pct(-m.drop)) : null)),
      miniBars(m.monthly, labels, { w: 520, h: 54 }),
      h('div', { class: 'perf-axis faint' }, h('span', null, fmtDate(labels[0], true).replace(/ 1,/, '')), h('span', null, 'This month'))));
}

const field = (l, v, full) => h('div', { class: 'field' + (full ? ' full' : '') }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v ?? '—'));
/** Share of wallet: their estimated yearly market, what we win, and where the gaps are. */
function wallet(a) {
  const s = shareOf(a);
  const cell = (l, v, style) => h('div', null, h('div', { class: 'l' }, l), h('div', { class: 'v', style }, v));
  const g = s.gaps.slice(0, 2);
  const lc = (x) => x.toLowerCase();
  const note = s.pen >= 0.6 ? `We already win most of what they spend. Protect it — and watch for a competitor’s quote.`
    : g.length ? `Biggest gaps: they buy almost no ${g.map((x) => lc(x.cat)).join(' or ')} from us — about ${moneyK(g.reduce((t, x) => t + x.room, 0))} a year they spend somewhere else.`
    : `Their spend with us is spread across what they need; the room is in buying more of each.`;
  const max = s.cats[0] ? s.cats[0].tam : 1;
  return h('div', { class: 'section' }, h('h3', null, 'Share of wallet', h('span', { class: 'r faint' }, 'estimated · per year')),
    h('div', { class: 'wallet' },
      h('div', { class: 'wl-top' }, cell('Market', moneyK(s.tam)), cell('Ours · 12 mo', moneyK(s.ours)), cell('Share', pctTxt(s.pen), `color:${BAND_VAR[shareBand(s.pen)]}`), cell('Room', moneyK(s.room))),
      shareBar(s.tam, s.ours, s.tam, { height: 14 }),
      h('div', { class: 'wl-gap' }, note),
      h('div', { class: 'sh-rows wl-cats' }, s.cats.slice(0, 6).map((c) => shareRow({ label: c.cat, sub: `${moneyK(c.tam)} market · ${moneyK(c.ours)} ours`, tam: c.tam, ours: c.ours, max }))),
      h('div', { class: 'wl-how' }, `How we estimate it: ${a.employees} people × about ${moneyK(WALLET[a.industry] || 1500)} each a year, typical for ${lc(a.industry)}, split by what that kind of shop buys.${s.raised ? ' They already buy more than that from us, so the estimate is raised to match.' : ''}`)));
}

const kpi = (l, v, small) => h('div', { class: 'kpi' }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v, small ? h('small', null, ' ' + small) : null));
const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener', style: 'color:var(--info)' }, text);
const stageColor = (s) => ({ Prospecting: '#8a93a6', Qualification: '#60a5fa', 'Quote Sent': '#a78bfa', Negotiation: '#fbbf24', 'Closed Won': '#34d399', 'Closed Lost': '#f87171' }[s]);

function tabs(list, cur, set) {
  return h('div', { class: 'tabs' }, list.map(([id, label, n]) => h('button', { class: cur === id ? 'on' : '', onclick: () => set(id) }, label, n != null ? h('span', { class: 'n' }, n) : null)));
}

export function openRecord(kind, id) {
  ({ accounts: openAccount, contacts: openContact, leads: openLead, opportunities: openOpp })[kind](id);
}

// ===================== ACCOUNT =====================
export function openAccount(id, startTab = 'overview', full = false) {
  if (!full && isSimple() && simpleOpeners.account) return simpleOpeners.account(id);
  let tab = startTab;
  let showAll = false;
  openDrawer((rerender) => {
    const a = get('accounts', id);
    if (!a) { setTimeout(closeDrawer); return h('div'); }
    const m = metrics(a);
    const cons = contactsFor(a.id);
    const opps = oppsFor(a.id);
    const setTab = (t) => { tab = t; rerender(); };
    drawerContext = { accountId: a.id, contactId: (cons[0] || {}).id || '' };
    const tags = tagsForAccount(a.id);
    const acts = activitiesFor({ accountId: a.id });
    const head = h('div', { class: 'drawer-head' },
      h('div', { class: 'drawer-title' },
        avatar(a.name, 'lg'),
        h('div', { style: 'min-width:0' },
          h('h2', null, a.name),
          h('div', { class: 'sub' }, a.industry, h('span', { class: 'faint' }, '·'), `${a.city}, ${a.state}`, h('span', { class: 'tier ' + a.tier }, a.tier), segChip(m.segment, m.change))),
        h('div', { class: 'acts' },
          h('button', { class: 'btn sm', title: 'Show on map', onclick: () => { closeDrawer(); go('map', { focus: a.id }); } }, ic('map')),
          h('button', { class: 'btn sm', onclick: () => openForm('accounts', a) }, ic('edit'), 'Edit'),
          h('button', { class: 'btn ghost sm icon', onclick: () => closeDrawer(), 'aria-label': 'Close' }, ic('x')))),
      h('div', { class: 'tag-row' }, tags.map((x) => tagChip(x.tag, { sm: true })), h('button', { class: 'tag add', title: 'Hand-picked tags', onclick: () => editAccountTags(a.id) }, ic('plus'), tags.length ? '' : 'Tag')),
      quickLog(drawerContext),
      tabs([['overview', 'Overview'], ['activity', 'Activity', acts.length], ['purchases', 'Purchases', a.orders.length], ['products', 'Products & brands'], ['contacts', 'Contacts', cons.length], ['deals', 'Deals', opps.length]], tab, setTab));

    const body = h('div', { class: 'drawer-body' });
    body.append(h('div', { class: 'kpis' },
      kpi('Last purchase', m.lastDate ? ago(m.lastDate) : 'Never', m.lastDate ? fmtDate(m.lastDate, false) : ''),
      kpi('Last 12 mo', moneyK(m.spend12)),
      kpi('Last touch', m.lastTouch ? ago(m.lastTouch.slice(0, 10)) : 'Never'),
      kpi('From store', miles(m.distance))));

    if (tab === 'overview') {
      if (tags.length) body.append(h('div', { class: 'section' }, h('h3', null, 'Why it’s tagged'), h('div', { class: 'why-list' }, tags.map((x) => h('div', { class: 'why-row' }, tagChip(x.tag, { sm: true }), h('span', null, (x.why || []).join(' · ')))))));
      body.append(nextUp({ accountId: a.id, contactId: (cons[0] || {}).id || '' }, 'No open to-dos. Log a touch and set a next step.'));
      body.append(performance(a, m));
      body.append(wallet(a));
      const aj = accountJourneys(journeysFor(a.id));
      if (aj) body.append(aj);
      const e = a.enrichment;
      if (e) body.append(h('div', { class: 'section' },
        h('div', { class: 'card ai-card' },
          h('div', { class: 'head' }, ic('magic'), 'AI enrichment', h('span', { class: 'faint', style: 'margin-left:auto;font-weight:500' }, `Fit score `, h('b', { style: 'color:var(--text)' }, e.fitScore), ` · updated ${ago(e.updatedAt)}`)),
          h('div', null, e.summary),
          h('ul', { class: 'signals' }, e.signals.map((s) => h('li', null, s))),
          h('div', { class: 'crit-row', style: 'margin-top:10px' },
            (e.intent || []).map((t) => h('span', { class: 'chip violet' }, 'Intent: ' + t)),
            (e.techStack || []).map((t) => h('span', { class: 'chip' }, t))))));
      body.append(h('div', { class: 'section' }, h('h3', null, 'Top brands', h('span', { class: 'r faint' }, 'lifetime spend')), m.brands.length ? brandBars(m.brands.slice(0, 5), m.lifetime) : h('div', { class: 'faint' }, 'No purchases yet.')));
      body.append(h('div', { class: 'section' }, h('h3', null, 'Details'),
        h('div', { class: 'fields' },
          field('Phone', a.phone ? h('a', { href: 'tel:' + a.phone }, a.phone) : null),
          field('Website', a.website ? link('https://' + a.website.replace(/^https?:\/\//, ''), a.website) : null),
          field('Address', `${a.street}, ${a.city}, ${a.state} ${a.zip}`, true),
          field('Employees', a.employees ? num(a.employees) : null),
          field('Est. revenue', a.revenueBand),
          field('Founded', a.founded),
          field('NAICS', a.naics),
          field('Account #', a.number),
          field('Owner', a.owner),
          field('Customer since', fmtDate(a.createdAt)),
          field('Cordless platform', a.platform ? brandChip(a.platform) : null),
          field('Terms', a.paymentTerms),
          field('Credit limit', a.creditLimit ? money(a.creditLimit) : null),
          a.enrichment ? field('LinkedIn', a.enrichment.linkedin) : null,
          field('Notes', a.notes || h('span', { class: 'faint' }, 'No notes yet'), true))));
      body.append(h('div', { class: 'section' }, h('div', { style: 'display:flex;gap:8px' },
        h('button', { class: 'btn sm danger', onclick: async () => {
          if (await confirmDialog('Delete account?', `${a.name}, its ${cons.length} contacts and ${opps.length} deals will be removed from this demo.`)) { remove('accounts', a.id); closeDrawer(); toast('Account deleted', 'trash'); }
        } }, ic('trash'), 'Delete account'))));
    }

    if (tab === 'activity') {
      body.append(h('div', { class: 'section' }, h('h3', null, 'Open to-dos'), openTasksFor({ accountId: a.id }).length ? h('div', { class: 'tasks-mini' }, openTasksFor({ accountId: a.id }).map((t) => taskRow(t, { showAccount: false }))) : h('div', { class: 'faint' }, 'None.')));
      body.append(h('div', { class: 'section' }, h('h3', null, 'Timeline', h('span', { class: 'r faint' }, 'activity + orders')), timeline(acts, { orders: a.orders.filter((o) => o.date >= addDays(todayISO(), -180)), limit: 60 })));
    }

    if (tab === 'purchases') {
      const orders = sortedOrders(a);
      const shown = showAll ? orders : orders.slice(0, 12);
      body.append(h('div', { class: 'section' },
        h('h3', null, 'Order history', h('span', { class: 'r faint' }, `${orders.length} orders · ${num(m.units)} units`)),
        h('div', { class: 'orders' }, shown.map((o) => h('div', { class: 'order' },
          h('div', { class: 'order-head' }, ic('cart'), h('span', { class: 'date' }, fmtDate(o.date)), h('span', { class: 'faint' }, ago(o.date)), h('span', { class: 'inv' }, o.invoice), h('span', { class: 'tot' }, money2(orderTotal(o)))),
          h('div', { class: 'order-items' }, o.items.map((it) => {
            const p = productBySku.get(it.sku) || { name: it.sku, brand: '', category: '' };
            return h('div', { class: 'order-item' },
              h('div', { class: 'p' }, h('div', { class: 'n' }, h('span', { class: 'dot', style: `background:${brandColor(p.brand)};margin-right:7px;width:7px;height:7px` }), `${p.brand} ${p.name}`), h('div', { class: 'm' }, `${p.category} · ${it.sku}`)),
              h('div', { class: 'q' }, `${it.qty} × ${money2(it.price)}`),
              h('div', { class: 'a' }, money2(it.qty * it.price)));
          }))))),
        orders.length > shown.length ? h('button', { class: 'btn sm', style: 'margin-top:10px', onclick: () => { showAll = true; rerender(); } }, `Show all ${orders.length} orders`) : null));
    }

    if (tab === 'products') {
      body.append(h('div', { class: 'section' }, h('h3', null, 'Brands'), brandBars(m.brands, m.lifetime)));
      body.append(h('div', { class: 'section' }, h('h3', null, 'Categories'), bars(m.categories, m.lifetime, () => 'var(--info)')));
      body.append(h('div', { class: 'section' }, h('h3', null, 'Products bought', h('span', { class: 'r faint' }, `${m.products.length} products`)),
        h('div', { class: 'table-wrap' }, h('table', { class: 'grid' },
          h('thead', null, h('tr', null, h('th', null, 'Product'), h('th', { class: 'r' }, 'Units'), h('th', { class: 'r' }, 'Spend'), h('th', { class: 'r hide-sm' }, 'Last bought'))),
          h('tbody', null, m.products.map((p) => h('tr', { style: 'cursor:default' },
            h('td', { style: 'white-space:normal' }, h('div', { class: 'cell-main' }, h('span', { class: 'dot', style: `background:${brandColor(p.product.brand)}` }), h('div', null, h('div', { class: 't', style: 'font-weight:550' }, p.product.name), h('div', { class: 's' }, `${p.product.brand} · ${p.product.category}`)))),
            h('td', { class: 'r num' }, num(p.qty)),
            h('td', { class: 'r num' }, moneyK(p.spend)),
            h('td', { class: 'r hide-sm faint' }, fmtDate(p.last, true)))))))));
    }

    if (tab === 'contacts') {
      body.append(h('div', { class: 'section' },
        h('h3', null, 'Contacts', h('span', { class: 'r' }, h('button', { class: 'btn sm', onclick: () => openForm('contacts', null, { accountId: a.id, primary: cons.length === 0 }) }, ic('plus'), 'Add contact'))),
        cons.length ? h('div', { class: 'mini-list' }, cons.map((c) => h('div', { class: 'mini', onclick: () => openContact(c.id) },
          avatar(fullName(c), 'round'),
          h('div', null, h('div', { class: 't' }, fullName(c), c.primary ? h('span', { class: 'chip accent', style: 'margin-left:8px;height:18px' }, 'Primary') : null), h('div', { class: 's' }, c.title)),
          h('div', { class: 'r' }, h('div', null, c.email), h('div', { class: 'faint' }, c.phone))))) : h('div', { class: 'empty' }, 'No contacts yet.')));
    }

    if (tab === 'deals') {
      body.append(h('div', { class: 'section' },
        h('h3', null, 'Opportunities', h('span', { class: 'r' }, h('button', { class: 'btn sm', onclick: () => openForm('opportunities', null, { accountId: a.id, owner: a.owner, closeDate: addDays(todayISO(), 30) }) }, ic('plus'), 'New deal'))),
        opps.length ? h('div', { class: 'mini-list' }, opps.map((o) => oppMini(o))) : h('div', { class: 'empty' }, 'No deals yet.')));
    }
    return h('div', { style: 'display:contents' }, head, body);
  });
}

function oppMini(o) {
  return h('div', { class: 'mini', onclick: () => openOpp(o.id) },
    h('span', { class: 'dot', style: `background:${stageColor(o.stage)}` }),
    h('div', null, h('div', { class: 't' }, o.name), h('div', { class: 's' }, `${o.stage} · close ${fmtDate(o.closeDate)}`)),
    h('div', { class: 'r' }, h('b', { class: 'num' }, money(o.amount)), h('div', { class: 'faint' }, `${o.probability}%`)));
}
function bars(rows, total, color, label = (r) => r.key) {
  const max = Math.max(1, ...rows.map((r) => r.spend));
  return h('div', { class: 'bars' }, rows.map((r) => h('div', { class: 'bar-row' },
    h('div', { class: 'name' }, label(r)),
    h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: `width:${(r.spend / max) * 100}%;background:${color(r)}` })),
    h('div', { class: 'val' }, moneyK(r.spend), h('span', { class: 'faint' }, ` · ${Math.round((r.spend / (total || 1)) * 100)}%`)))));
}
function brandBars(rows, total) {
  return bars(rows, total, (r) => brandColor(r.key), (r) => h('span', { style: 'display:contents' }, h('span', { class: 'dot', style: `background:${brandColor(r.key)}` }), r.key));
}

// ===================== CONTACT =====================
export function openContact(id) {
  openDrawer(() => {
    const c = get('contacts', id);
    if (!c) { setTimeout(closeDrawer); return h('div'); }
    const a = accountOf(c);
    const deals = db.opportunities.filter((o) => o.contactId === c.id);
    drawerContext = { accountId: c.accountId, contactId: c.id };
    const acts = activitiesFor({ contactId: c.id });
    return h('div', { style: 'display:contents' },
      h('div', { class: 'drawer-head', style: 'padding-bottom:16px' },
        h('div', { class: 'drawer-title' }, avatar(fullName(c), 'lg round'),
          h('div', null, h('h2', null, fullName(c)), h('div', { class: 'sub' }, c.title || 'Contact', a ? h('span', { class: 'faint' }, '·') : null, a ? a.name : null, c.primary ? h('span', { class: 'chip accent' }, 'Primary') : null)),
          h('div', { class: 'acts' },
            h('button', { class: 'btn sm', onclick: () => openForm('contacts', c) }, ic('edit'), 'Edit'),
            h('button', { class: 'btn ghost sm icon', onclick: () => closeDrawer() }, ic('x')))),
        h('div', { class: 'reach' },
          c.phone ? h('a', { class: 'btn sm', href: 'tel:' + c.phone, onclick: () => setTimeout(() => openLog({ ...drawerContext, type: 'call' }), 400) }, ic('phone'), c.phone) : null,
          c.phone ? h('a', { class: 'btn sm', href: 'sms:' + c.phone.replace(/[^\d+]/g, ''), onclick: () => setTimeout(() => openLog({ ...drawerContext, type: 'text' }), 400) }, ic('chat'), 'Text') : null,
          c.email ? h('a', { class: 'btn sm', href: 'mailto:' + c.email, onclick: () => setTimeout(() => openLog({ ...drawerContext, type: 'email' }), 400) }, ic('mail'), 'Email') : null),
        quickLog(drawerContext)),
      h('div', { class: 'drawer-body' },
        nextUp({ accountId: c.accountId, contactId: c.id }, 'Nothing scheduled with ' + c.firstName + '.'),
        h('div', { class: 'section' }, h('h3', null, 'Activity', h('span', { class: 'r faint' }, acts.length ? `${acts.length} logged · last ${ago(acts[0].at.slice(0, 10))}` : '')), timeline(acts, { limit: 25 })),
        h('div', { class: 'section' }, h('h3', null, 'Details'), h('div', { class: 'fields' },
          field('Email', c.email), field('Phone', c.phone), field('Title', c.title), field('Added', fmtDate(c.createdAt)), field('Notes', c.notes || h('span', { class: 'faint' }, 'No notes yet'), true))),
        a ? h('div', { class: 'section' }, h('h3', null, 'Account'), accountMini(a)) : null,
        h('div', { class: 'section' }, h('h3', null, 'Deals'), deals.length ? h('div', { class: 'mini-list' }, deals.map(oppMini)) : h('div', { class: 'faint' }, 'Not on any deals.')),
        h('button', { class: 'btn sm danger', onclick: async () => { if (await confirmDialog('Delete contact?', `${fullName(c)} will be removed.`)) { remove('contacts', c.id); closeDrawer(); toast('Contact deleted', 'trash'); } } }, ic('trash'), 'Delete contact')));
  });
}
export function accountMini(a) {
  const m = metrics(a);
  return h('div', { class: 'mini', onclick: () => openAccount(a.id) }, avatar(a.name),
    h('div', null, h('div', { class: 't' }, a.name), h('div', { class: 's' }, `${a.industry} · ${a.city}`)),
    h('div', { class: 'r' }, h('b', { class: 'num' }, moneyK(m.spend12)), h('div', { class: 'faint' }, 'last 12 mo')));
}

// ===================== LEAD =====================
const LEAD_KIND = { New: 'info', Working: 'warn', Qualified: 'good', Unqualified: '', Converted: 'violet' };
export const leadChip = (s) => h('span', { class: 'chip ' + (LEAD_KIND[s] || '') }, s);
export function openLead(id) {
  openDrawer(() => {
    const l = get('leads', id);
    if (!l) { setTimeout(closeDrawer); return h('div'); }
    const converted = l.status === 'Converted';
    const acc = l.convertedAccountId ? get('accounts', l.convertedAccountId) : null;
    return h('div', { style: 'display:contents' },
      h('div', { class: 'drawer-head', style: 'padding-bottom:16px' },
        h('div', { class: 'drawer-title' }, avatar(l.company, 'lg'),
          h('div', null, h('h2', null, l.company), h('div', { class: 'sub' }, `${l.firstName} ${l.lastName}`, h('span', { class: 'faint' }, '·'), l.title, leadChip(l.status))),
          h('div', { class: 'acts' },
            !converted ? h('button', { class: 'btn sm primary', onclick: () => convertLead(l) }, ic('convert'), 'Convert') : null,
            h('button', { class: 'btn sm', onclick: () => openForm('leads', l) }, ic('edit'), 'Edit'),
            h('button', { class: 'btn ghost sm icon', onclick: () => closeDrawer() }, ic('x')))),
        !converted ? h('div', { class: 'seg', style: 'align-self:flex-start' }, ['New', 'Working', 'Qualified', 'Unqualified'].map((s) => h('button', { class: l.status === s ? 'on' : '', onclick: () => update('leads', l.id, { status: s }) }, s))) : null),
      h('div', { class: 'drawer-body' },
        h('div', { class: 'kpis' }, kpi('Score', l.score ?? '—'), kpi('Est. value', moneyK(l.estValue)), kpi('From store', l.lat ? miles(milesFromStore(l.lat, l.lng)) : '—'), kpi('Created', ago(l.createdAt))),
        converted && acc ? h('div', { class: 'section' }, h('h3', null, 'Converted to'), accountMini(acc)) : null,
        l.interest ? h('div', { class: 'section' }, h('div', { class: 'card ai-card' }, h('div', { class: 'head' }, ic('target'), 'Interested in'), l.interest, l.notes ? h('div', { class: 'muted', style: 'margin-top:6px' }, l.notes) : null)) : null,
        h('div', { class: 'section' }, h('h3', null, 'Details'), h('div', { class: 'fields' },
          field('Email', l.email), field('Phone', l.phone), field('Website', l.website), field('Industry', l.industry), field('Employees', l.employees),
          field('Source', l.source), field('Owner', l.owner), field('Address', [l.street, l.city, l.state].filter(Boolean).join(', '), true))),
        h('button', { class: 'btn sm danger', onclick: async () => { if (await confirmDialog('Delete lead?', `${l.company} will be removed.`)) { remove('leads', l.id); closeDrawer(); toast('Lead deleted', 'trash'); } } }, ic('trash'), 'Delete lead')));
  });
}

export function convertLead(l) {
  const match = db.accounts.find((a) => a.name.toLowerCase() === l.company.toLowerCase());
  const st = { mode: match ? 'existing' : 'new', accountId: match ? match.id : '', makeContact: true, makeOpp: true, oppName: l.interest ? l.interest.replace(/^./, (c) => c.toUpperCase()) : `${l.company} – first order`, amount: l.estValue || 0 };
  const body = h('div');
  const render = () => {
    body.replaceChildren(
      h('p', { class: 'muted', style: 'margin:0 0 14px' }, 'Turn this lead into a customer account, a contact, and (optionally) a deal.'),
      h('div', { class: 'form' },
        h('label', { class: 'full' }, 'Account',
          h('div', { class: 'seg' }, h('button', { type: 'button', class: st.mode === 'new' ? 'on' : '', onclick: () => { st.mode = 'new'; render(); } }, `Create “${l.company}”`), h('button', { type: 'button', class: st.mode === 'existing' ? 'on' : '', onclick: () => { st.mode = 'existing'; render(); } }, 'Link to existing'))),
        st.mode === 'existing' ? h('label', { class: 'full' }, 'Existing account', (() => {
          const sel = h('select', { class: 'input' }, h('option', { value: '' }, '— Choose —'), db.accounts.slice().sort((a, b) => a.name.localeCompare(b.name)).map((a) => h('option', { value: a.id, selected: a.id === st.accountId ? true : null }, a.name)));
          sel.onchange = () => { st.accountId = sel.value; };
          return sel;
        })()) : null,
        h('label', { class: 'check full' }, (() => { const c = h('input', { type: 'checkbox', checked: st.makeContact }); c.onchange = () => { st.makeContact = c.checked; }; return c; })(), `Create contact: ${l.firstName} ${l.lastName}${l.title ? ', ' + l.title : ''}`),
        h('label', { class: 'check full' }, (() => { const c = h('input', { type: 'checkbox', checked: st.makeOpp }); c.onchange = () => { st.makeOpp = c.checked; render(); }; return c; })(), 'Create an opportunity'),
        st.makeOpp ? h('label', null, 'Deal name', (() => { const i = h('input', { class: 'input', value: st.oppName }); i.oninput = () => { st.oppName = i.value; }; return i; })()) : null,
        st.makeOpp ? h('label', null, 'Amount ($)', (() => { const i = h('input', { class: 'input', type: 'number', value: st.amount }); i.oninput = () => { st.amount = Number(i.value) || 0; }; return i; })()) : null),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'),
        h('button', { class: 'btn primary', onclick: doConvert }, ic('convert'), 'Convert lead')));
  };
  render();
  const m = openModal(`Convert ${l.company}`, body, { wide: true });

  function doConvert() {
    let acc;
    if (st.mode === 'existing') {
      acc = get('accounts', st.accountId);
      if (!acc) { toast('Pick an account first', 'x'); return; }
    } else {
      acc = create('accounts', {
        name: l.company, industry: l.industry, tier: 'C', owner: l.owner, phone: l.phone, website: l.website, street: l.street, city: l.city, state: l.state || 'OH', zip: l.zip || '',
        lat: l.lat, lng: l.lng, employees: l.employees, paymentTerms: 'Net 30', creditLimit: 5000, notes: l.notes || '', orders: [],
        number: `IS-${10000 + db.accounts.length * 13 + 7}`,
        enrichment: l.notes ? { source: 'Converted lead', updatedAt: todayISO(), fitScore: l.score, summary: `Converted from ${l.source} lead. ${l.interest || ''}`, signals: [l.notes.replace(/^Enrichment:\s*/, '')], techStack: [], intent: l.interest ? [l.interest] : [] } : null,
      });
    }
    let con = null;
    if (st.makeContact) con = create('contacts', { accountId: acc.id, firstName: l.firstName, lastName: l.lastName, title: l.title, email: l.email, phone: l.phone, primary: contactsFor(acc.id).length === 0, notes: '' });
    if (st.makeOpp) create('opportunities', { name: st.oppName, accountId: acc.id, contactId: con ? con.id : '', stage: 'Qualification', probability: STAGE_PROB.Qualification, amount: st.amount, closeDate: addDays(todayISO(), 30), owner: l.owner, nextStep: 'Send first quote', notes: '' });
    update('leads', l.id, { status: 'Converted', convertedAccountId: acc.id });
    m.close();
    toast(`${l.company} converted`);
    openAccount(acc.id);
  }
}

// ===================== OPPORTUNITY =====================
export function openOpp(id) {
  openDrawer(() => {
    const o = get('opportunities', id);
    if (!o) { setTimeout(closeDrawer); return h('div'); }
    const a = accountOf(o);
    const c = o.contactId ? get('contacts', o.contactId) : null;
    return h('div', { style: 'display:contents' },
      h('div', { class: 'drawer-head', style: 'padding-bottom:16px' },
        h('div', { class: 'drawer-title' },
          h('div', { class: 'avatar lg', style: `background:${stageColor(o.stage)}22;color:${stageColor(o.stage)}` }, ic('target')),
          h('div', null, h('h2', null, o.name), h('div', { class: 'sub' }, a ? a.name : 'No account', h('span', { class: 'faint' }, '·'), h('b', { class: 'num', style: 'color:var(--text)' }, money(o.amount)))),
          h('div', { class: 'acts' },
            h('button', { class: 'btn sm', onclick: () => openForm('opportunities', o) }, ic('edit'), 'Edit'),
            h('button', { class: 'btn ghost sm icon', onclick: () => closeDrawer() }, ic('x')))),
        h('div', { class: 'seg', style: 'align-self:flex-start;max-width:100%;overflow-x:auto' }, STAGES.map((s) => h('button', { class: o.stage === s ? 'on' : '', onclick: () => update('opportunities', o.id, { stage: s, probability: STAGE_PROB[s] }) }, s)))),
      h('div', { class: 'drawer-body' },
        h('div', { class: 'kpis' }, kpi('Amount', moneyK(o.amount)), kpi('Probability', `${o.probability}%`), kpi('Weighted', moneyK((o.amount * o.probability) / 100)), kpi('Close', ago(o.closeDate), fmtDate(o.closeDate, false))),
        h('div', { class: 'section' }, h('h3', null, 'Details'), h('div', { class: 'fields' },
          field('Stage', o.stage), field('Owner', o.owner), field('Close date', fmtDate(o.closeDate)), field('Created', fmtDate(o.createdAt)),
          field('Next step', o.nextStep || '—', true), field('Notes', o.notes || h('span', { class: 'faint' }, 'No notes yet'), true))),
        a ? h('div', { class: 'section' }, h('h3', null, 'Account'), accountMini(a)) : null,
        c ? h('div', { class: 'section' }, h('h3', null, 'Contact'), h('div', { class: 'mini', onclick: () => openContact(c.id) }, avatar(fullName(c), 'round'), h('div', null, h('div', { class: 't' }, fullName(c)), h('div', { class: 's' }, c.title)), h('div', { class: 'r faint' }, c.phone))) : null,
        h('button', { class: 'btn sm danger', onclick: async () => { if (await confirmDialog('Delete deal?', `${o.name} will be removed.`)) { remove('opportunities', o.id); closeDrawer(); toast('Deal deleted', 'trash'); } } }, ic('trash'), 'Delete deal')));
  });
}
export { stageColor };
