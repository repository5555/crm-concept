// Accounts, Contacts, Leads and Opportunities pages.
import { h, ic, avatar, moneyK, money, fmtDate, ago, miles, brandChip, num, debounce } from '../ui.js';
import { db, metrics, accountOf, fullName, contactsFor, update, STAGES, STAGE_PROB, INDUSTRIES } from '../data.js';
import { dataTable } from './table.js';
import { openAccount, openContact, openLead, openOpp, leadChip, stageColor } from './records.js';
import { openForm } from './forms.js';

function toolbar(placeholder, onSearch, ...right) {
  const input = h('input', { class: 'input', placeholder, type: 'search', 'data-search': '1' });
  input.addEventListener('input', debounce(() => onSearch(input.value.trim().toLowerCase()), 60));
  return h('div', { class: 'toolbar' }, h('div', { class: 'search' }, ic('search'), input), ...right);
}
function seg(options, cur, set) {
  return h('div', { class: 'seg' }, options.map(([v, l]) => h('button', { class: cur() === v ? 'on' : '', onclick: (e) => { set(v); [...e.currentTarget.parentNode.children].forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } }, l)));
}
const statusDot = (s) => h('span', { class: 'dot ' + s, title: s });

// ===================== ACCOUNTS =====================
export function accountsView(root) {
  let q = '', status = 'all', industry = '';
  const t = dataTable([
    { key: 'name', label: 'Account', sort: (a) => a.name, render: (a) => h('div', { class: 'cell-main' }, avatar(a.name), h('div', { style: 'min-width:0' }, h('div', { class: 't' }, a.name), h('div', { class: 's' }, a.industry))) },
    { key: 'city', label: 'City', hideSm: true, sort: (a) => a.city, render: (a) => h('span', { class: 'muted' }, a.city) },
    { key: 'dist', label: 'Distance', right: true, hideSm: true, sort: (a) => metrics(a).distance, render: (a) => miles(metrics(a).distance) },
    { key: 'tier', label: 'Tier', sort: (a) => a.tier, hideSm: true, render: (a) => h('span', { class: 'tier ' + a.tier }, a.tier) },
    { key: 'last', label: 'Last purchase', defaultDir: 'desc', sort: (a) => metrics(a).lastDate, render: (a) => { const m = metrics(a); return h('span', { style: 'display:inline-flex;gap:8px;align-items:center' }, statusDot(m.status), ago(m.lastDate)); } },
    { key: 'spend12', label: '12-mo spend', right: true, defaultDir: 'desc', sort: (a) => metrics(a).spend12, render: (a) => moneyK(metrics(a).spend12) },
    { key: 'life', label: 'Lifetime', right: true, hideSm: true, defaultDir: 'desc', sort: (a) => metrics(a).lifetime, render: (a) => moneyK(metrics(a).lifetime) },
    { key: 'brand', label: 'Top brand', hideSm: true, sort: (a) => (metrics(a).brands[0] || {}).key, render: (a) => { const b = metrics(a).brands[0]; return b ? brandChip(b.key) : '—'; } },
    { key: 'owner', label: 'Owner', hideSm: true, sort: (a) => a.owner, render: (a) => h('span', { class: 'muted' }, a.owner) },
  ], {
    sortKey: 'spend12', sortDir: 'desc',
    rows: () => db.accounts.filter((a) => {
      if (status !== 'all' && metrics(a).status !== status) return false;
      if (industry && a.industry !== industry) return false;
      if (!q) return true;
      return `${a.name} ${a.industry} ${a.city} ${a.owner} ${a.number}`.toLowerCase().includes(q) || contactsFor(a.id).some((c) => fullName(c).toLowerCase().includes(q));
    }),
    onOpen: (a) => openAccount(a.id),
    empty: h('div', null, h('b', null, 'No matching accounts'), 'Try a different search or filter.'),
  });
  const summary = h('div', { class: 'summary' });
  const renderSummary = () => {
    const rows = db.accounts.filter((a) => (status === 'all' || metrics(a).status === status) && (!industry || a.industry === industry));
    const s12 = rows.reduce((s, a) => s + metrics(a).spend12, 0);
    const counts = { active: 0, cooling: 0, lapsed: 0, new: 0 };
    db.accounts.forEach((a) => counts[metrics(a).status]++);
    summary.replaceChildren(
      h('span', null, h('b', null, rows.length), ' accounts'),
      h('span', null, h('b', null, moneyK(s12)), ' last 12 months'),
      h('span', null, statusDot('active'), ' ', h('b', null, counts.active), ' active'),
      h('span', null, statusDot('cooling'), ' ', h('b', null, counts.cooling), ' cooling (60–180d)'),
      h('span', null, statusDot('lapsed'), ' ', h('b', null, counts.lapsed), ' lapsed (180d+)'));
  };
  const indSel = h('select', { class: 'input', style: 'width:auto;height:34px' }, h('option', { value: '' }, 'All industries'), INDUSTRIES.map((i) => h('option', { value: i }, i)));
  indSel.onchange = () => { industry = indSel.value; t.render(); renderSummary(); };
  root.append(h('div', { class: 'page' },
    toolbar('Search accounts, cities, contacts…', (v) => { q = v; t.render(); },
      seg([['all', 'All'], ['active', 'Active'], ['cooling', 'Cooling'], ['lapsed', 'Lapsed']], () => status, (v) => { status = v; t.render(); renderSummary(); }),
      indSel,
      h('div', { class: 'spacer' }),
      h('button', { class: 'btn primary', onclick: () => openForm('accounts', null, {}, (a) => openAccount(a.id)) }, ic('plus'), 'New account')),
    summary, t.el));
  renderSummary();
  return { onKey: t.onKey, refresh: () => { t.render(); renderSummary(); } };
}

// ===================== CONTACTS =====================
export function contactsView(root) {
  let q = '';
  const t = dataTable([
    { key: 'name', label: 'Name', sort: (c) => c.lastName + c.firstName, render: (c) => h('div', { class: 'cell-main' }, avatar(fullName(c), 'round'), h('div', null, h('div', { class: 't' }, fullName(c), c.primary ? h('span', { class: 'chip accent', style: 'margin-left:8px;height:18px' }, 'Primary') : null), h('div', { class: 's' }, c.title))) },
    { key: 'account', label: 'Account', sort: (c) => (accountOf(c) || {}).name || '', render: (c) => { const a = accountOf(c); return a ? h('span', null, a.name) : h('span', { class: 'faint' }, '—'); } },
    { key: 'email', label: 'Email', hideSm: true, sort: (c) => c.email, render: (c) => h('span', { class: 'muted' }, c.email) },
    { key: 'phone', label: 'Phone', hideSm: true, sort: (c) => c.phone, render: (c) => h('span', { class: 'muted num' }, c.phone) },
    { key: 'city', label: 'City', hideSm: true, sort: (c) => (accountOf(c) || {}).city || '', render: (c) => h('span', { class: 'muted' }, (accountOf(c) || {}).city || '—') },
  ], {
    sortKey: 'name',
    rows: () => db.contacts.filter((c) => !q || `${fullName(c)} ${c.title} ${c.email} ${(accountOf(c) || {}).name || ''}`.toLowerCase().includes(q)),
    onOpen: (c) => openContact(c.id),
    empty: h('div', null, h('b', null, 'No matching contacts')),
  });
  root.append(h('div', { class: 'page' },
    toolbar('Search people, titles, companies…', (v) => { q = v; t.render(); }, h('div', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: () => openForm('contacts', null, {}, (c) => openContact(c.id)) }, ic('plus'), 'New contact')),
    h('div', { class: 'summary' }, h('span', null, h('b', null, db.contacts.length), ' contacts across ', h('b', null, new Set(db.contacts.map((c) => c.accountId)).size), ' accounts')),
    t.el));
  return { onKey: t.onKey, refresh: t.render };
}

// ===================== LEADS =====================
export function leadsView(root) {
  let q = '', status = 'open';
  const t = dataTable([
    { key: 'company', label: 'Lead', sort: (l) => l.company, render: (l) => h('div', { class: 'cell-main' }, avatar(l.company), h('div', null, h('div', { class: 't' }, l.company), h('div', { class: 's' }, `${l.firstName} ${l.lastName} · ${l.title}`))) },
    { key: 'status', label: 'Status', sort: (l) => l.status, render: (l) => leadChip(l.status) },
    { key: 'score', label: 'Score', right: true, defaultDir: 'desc', sort: (l) => l.score, render: (l) => scoreBar(l.score) },
    { key: 'value', label: 'Est. value', right: true, hideSm: true, defaultDir: 'desc', sort: (l) => l.estValue, render: (l) => moneyK(l.estValue) },
    { key: 'source', label: 'Source', hideSm: true, sort: (l) => l.source, render: (l) => h('span', { class: l.source === 'AI prospecting' ? 'chip violet' : 'chip' }, l.source === 'AI prospecting' ? ic('magic') : null, l.source.split(' · ')[0]) },
    { key: 'industry', label: 'Industry', hideSm: true, sort: (l) => l.industry, render: (l) => h('span', { class: 'muted' }, l.industry) },
    { key: 'city', label: 'City', hideSm: true, sort: (l) => l.city, render: (l) => h('span', { class: 'muted' }, l.city) },
    { key: 'created', label: 'Created', hideSm: true, defaultDir: 'desc', sort: (l) => l.createdAt, render: (l) => h('span', { class: 'faint' }, ago(l.createdAt)) },
  ], {
    sortKey: 'score', sortDir: 'desc',
    rows: () => db.leads.filter((l) => {
      if (status === 'open' && ['Converted', 'Unqualified'].includes(l.status)) return false;
      if (status !== 'open' && status !== 'all' && l.status !== status) return false;
      return !q || `${l.company} ${l.firstName} ${l.lastName} ${l.industry} ${l.city} ${l.source}`.toLowerCase().includes(q);
    }),
    onOpen: (l) => openLead(l.id),
    empty: h('div', null, h('b', null, 'No leads here')),
  });
  const open = db.leads.filter((l) => !['Converted', 'Unqualified'].includes(l.status));
  root.append(h('div', { class: 'page' },
    toolbar('Search leads…', (v) => { q = v; t.render(); },
      seg([['open', 'Open'], ['New', 'New'], ['Working', 'Working'], ['Qualified', 'Qualified'], ['Converted', 'Converted'], ['all', 'All']], () => status, (v) => { status = v; t.render(); }),
      h('div', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: () => openForm('leads', null, {}, (l) => openLead(l.id)) }, ic('plus'), 'New lead')),
    h('div', { class: 'summary' }, h('span', null, h('b', null, open.length), ' open leads'), h('span', null, h('b', null, moneyK(open.reduce((s, l) => s + (l.estValue || 0), 0))), ' estimated value'), h('span', null, h('b', null, db.leads.filter((l) => l.source === 'AI prospecting').length), ' from AI prospecting')),
    t.el));
  return { onKey: t.onKey, refresh: t.render };
}
function scoreBar(s) {
  const c = s >= 80 ? 'var(--good)' : s >= 60 ? 'var(--warn)' : 'var(--text-3)';
  return h('span', { style: 'display:inline-flex;align-items:center;gap:8px;justify-content:flex-end' }, h('span', { style: 'width:46px;height:5px;border-radius:5px;background:var(--panel-3);overflow:hidden' }, h('span', { style: `display:block;height:100%;width:${s}%;background:${c}` })), h('b', { class: 'num', style: 'min-width:20px' }, s));
}

// ===================== OPPORTUNITIES =====================
let oppMode = 'board';
export function oppsView(root) {
  let q = '';
  const host = h('div');
  const rows = () => db.opportunities.filter((o) => !q || `${o.name} ${(accountOf(o) || {}).name || ''} ${o.owner}`.toLowerCase().includes(q));
  let t = null;
  function render() {
    t = null;
    if (oppMode === 'table') {
      t = dataTable([
        { key: 'name', label: 'Opportunity', sort: (o) => o.name, render: (o) => h('div', null, h('div', { class: 't', style: 'font-weight:600' }, o.name), h('div', { class: 's faint', style: 'font-size:12px' }, (accountOf(o) || {}).name || '—')) },
        { key: 'stage', label: 'Stage', sort: (o) => STAGES.indexOf(o.stage), render: (o) => h('span', { class: 'chip' }, h('span', { class: 'sw', style: `background:${stageColor(o.stage)}` }), o.stage) },
        { key: 'amount', label: 'Amount', right: true, defaultDir: 'desc', sort: (o) => o.amount, render: (o) => money(o.amount) },
        { key: 'prob', label: 'Prob.', right: true, hideSm: true, sort: (o) => o.probability, render: (o) => o.probability + '%' },
        { key: 'close', label: 'Close date', sort: (o) => o.closeDate, render: (o) => h('span', { class: 'muted' }, fmtDate(o.closeDate)) },
        { key: 'owner', label: 'Owner', hideSm: true, sort: (o) => o.owner, render: (o) => h('span', { class: 'muted' }, o.owner) },
      ], { sortKey: 'close', rows, onOpen: (o) => openOpp(o.id) });
      host.replaceChildren(t.el);
    } else {
      host.replaceChildren(board(rows()));
    }
  }
  const summary = h('div', { class: 'summary' });
  function renderSummary() {
    const open = db.opportunities.filter((o) => !o.stage.startsWith('Closed'));
    const pipe = open.reduce((s, o) => s + o.amount, 0);
    const weighted = open.reduce((s, o) => s + (o.amount * o.probability) / 100, 0);
    const won = db.opportunities.filter((o) => o.stage === 'Closed Won').reduce((s, o) => s + o.amount, 0);
    summary.replaceChildren(h('span', null, h('b', null, moneyK(pipe)), ` open pipeline (${open.length} deals)`), h('span', null, h('b', null, moneyK(weighted)), ' weighted'), h('span', null, h('b', null, moneyK(won)), ' closed won'));
  }
  root.append(h('div', { class: 'page', style: 'max-width:none' },
    toolbar('Search deals…', (v) => { q = v; render(); },
      seg([['board', 'Board'], ['table', 'Table']], () => oppMode, (v) => { oppMode = v; render(); }),
      h('div', { class: 'spacer' }), h('button', { class: 'btn primary', onclick: () => openForm('opportunities', null, {}, (o) => openOpp(o.id)) }, ic('plus'), 'New deal')),
    summary, host));
  render(); renderSummary();
  return { onKey: (e) => (t ? t.onKey(e) : false), refresh: () => { render(); renderSummary(); } };
}

function board(list) {
  let dragId = null;
  return h('div', { class: 'board' }, STAGES.map((stage) => {
    const items = list.filter((o) => o.stage === stage).sort((a, b) => b.amount - a.amount);
    const sum = items.reduce((s, o) => s + o.amount, 0);
    const col = h('div', { class: 'col' },
      h('div', { class: 'col-head' }, stage, h('span', { class: 'n' }, items.length), h('span', { class: 'sum' }, moneyK(sum))),
      h('div', { class: 'col-bar', style: `background:${stageColor(stage)}` }),
      h('div', { class: 'col-body' }, items.map((o) => {
        const a = accountOf(o);
        const card = h('div', { class: 'opp-card', draggable: 'true', onclick: () => openOpp(o.id) },
          h('div', { class: 't' }, o.name),
          h('div', { class: 'a' }, a ? a.name : '—'),
          h('div', { class: 'b' }, h('span', { class: 'amt' }, money(o.amount)), h('span', null, o.owner.split(' ')[0]), h('span', { class: 'd' }, ic('calendar'), ' ', fmtDate(o.closeDate, false))));
        card.addEventListener('dragstart', (e) => { dragId = o.id; card.classList.add('dragging'); e.dataTransfer.setData('text/plain', o.id); });
        card.addEventListener('dragend', () => card.classList.remove('dragging'));
        return card;
      })));
    col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drop'); });
    col.addEventListener('dragleave', () => col.classList.remove('drop'));
    col.addEventListener('drop', (e) => { e.preventDefault(); col.classList.remove('drop'); const id = e.dataTransfer.getData('text/plain') || dragId; if (id) update('opportunities', id, { stage, probability: STAGE_PROB[stage] }); });
    return col;
  }));
}
