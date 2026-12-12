// App shell: navigation, routing, keyboard shortcuts, theme.
import { h, ic, icon, closeTop, hasOverlay, rerenderDrawer, openModal, confirmDialog } from './ui.js';
import { loadData, db, onChange, resetData, metrics } from './data.js';
import { STORE } from './config.js';
import { parseHash, onRoute, go } from './router.js';
import { interpretSync } from './nlq/index.js';
import { mapView } from './views/map.js';
import { accountsView, contactsView, leadsView, oppsView } from './views/entities.js';
import { listsIndexView, listDetailView } from './views/lists.js';
import { openPalette, paletteOpen } from './palette.js';
import { openForm } from './views/forms.js';
import { openAccount, openContact, openLead, openOpp } from './views/records.js';

const NAV = [
  { id: 'map', label: 'Map', icon: 'map', key: 'm', title: 'Territory map' },
  { id: 'accounts', label: 'Accounts', icon: 'building', key: 'a', count: () => db.accounts.length },
  { id: 'contacts', label: 'Contacts', icon: 'users', key: 'c', count: () => db.contacts.length },
  { id: 'leads', label: 'Leads', icon: 'funnel', key: 'l', count: () => db.leads.filter((l) => !['Converted', 'Unqualified'].includes(l.status)).length },
  { id: 'opportunities', label: 'Opportunities', short: 'Deals', icon: 'target', key: 'o', count: () => db.opportunities.filter((o) => !o.stage.startsWith('Closed')).length },
  { id: 'lists', label: 'Lists', icon: 'list', key: 's', count: () => db.lists.length },
];
const NEW_KIND = { accounts: 'accounts', contacts: 'contacts', leads: 'leads', opportunities: 'opportunities' };
const OPENERS = { accounts: openAccount, contacts: openContact, leads: openLead, opportunities: openOpp };

let current = null; // { route, view }
const $ = (id) => document.getElementById(id);

function renderSidebar(route) {
  const side = $('sidebar');
  side.replaceChildren(
    h('div', { class: 'brand' },
      h('div', { class: 'brand-mark', html: '<svg width="16" height="16" viewBox="0 0 32 32"><path d="M8 25V7h5v18zM15 25l5-18h5l-5 18z" fill="#0a0c10"/></svg>' }),
      h('div', { class: 'brand-text' }, h('div', { class: 'brand-name' }, STORE.short, h('span', { style: 'color:var(--accent)' }, ' CRM')), h('div', { class: 'brand-sub' }, 'Tool & Supply'))),
    ...NAV.map((n) => h('a', { class: 'nav-item' + (route.view === n.id ? ' active' : ''), href: '#/' + n.id, title: n.label },
      h('span', { class: 'ico', style: 'display:contents', html: icon(n.icon) }), h('span', null, n.label),
      h('kbd', { class: 'hint' }, 'G ' + n.key.toUpperCase()), n.count ? h('span', { class: 'count' }, n.count()) : null)),
    db.lists.length ? h('div', { class: 'nav-label' }, 'Saved lists') : null,
    ...db.lists.slice(0, 6).map((l) => h('a', { class: 'nav-item nav-list-item' + (route.view === 'lists' && route.param === l.id ? ' active' : ''), href: `#/lists/${l.id}` }, h('span', { class: 'dot' }), h('span', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, l.name))),
    h('div', { class: 'side-foot' },
      h('div', { class: 'store-card' }, h('b', null, STORE.name), `${STORE.street}`, h('br'), `${STORE.city}, ${STORE.state} ${STORE.zip}`),
      h('div', { class: 'side-actions' },
        h('button', { class: 'btn ghost sm icon', title: 'Toggle light/dark (T)', onclick: toggleTheme }, ic(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')),
        h('button', { class: 'btn ghost sm icon', title: 'Keyboard shortcuts (?)', onclick: showShortcuts }, ic('keyboard')),
        h('button', { class: 'btn ghost sm icon', title: 'Reset demo data', onclick: async () => { if (await confirmDialog('Reset demo data?', 'All edits, new records and lists you made will be discarded and the original demo data restored.', 'Reset')) resetData(); } }, ic('refresh')))));
  $('tabbar').replaceChildren(...NAV.map((n) => h('a', { class: route.view === n.id ? 'active' : '', href: '#/' + n.id }, h('span', { style: 'display:contents', html: icon(n.icon) }), n.short || n.label)));
}

function renderTopbar(route) {
  const nav = NAV.find((n) => n.id === route.view) || NAV[0];
  const list = route.view === 'lists' && route.param ? db.lists.find((l) => l.id === route.param) : null;
  $('topbar').replaceChildren(
    h('h1', null, list ? h('span', null, h('span', { class: 'crumb' }, 'Lists / '), list.name.length > 34 ? list.name.slice(0, 32) + '…' : list.name) : nav.title || nav.label),
    h('div', { class: 'ask-trigger', role: 'button', tabindex: '0', onclick: () => openPalette(), onkeydown: (e) => { if (e.key === 'Enter') openPalette(); } },
      h('span', { style: 'display:contents', html: icon('magic') }), h('span', null, 'Search or ask — “customers who bought Milwaukee”'), h('kbd', null, 'Ctrl K')),
  );
}

function mount(route) {
  if (current && current.view && current.view.destroy) current.view.destroy();
  const root = $('view');
  root.replaceChildren();
  root.scrollTop = 0;
  let view;
  switch (route.view) {
    case 'accounts': view = accountsView(root); break;
    case 'contacts': view = contactsView(root); break;
    case 'leads': view = leadsView(root); break;
    case 'opportunities': view = oppsView(root); break;
    case 'lists': view = route.param ? listDetailView(root, route.param) : listsIndexView(root); break;
    default: route.view = 'map'; view = mapView(root, route);
  }
  current = { route, view };
  renderSidebar(route);
  renderTopbar(route);
  document.title = `${(NAV.find((n) => n.id === route.view) || {}).label || 'CRM'} · ${STORE.short} CRM`;
}

function toggleTheme() {
  const r = document.documentElement;
  r.dataset.theme = r.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('ironside-theme', r.dataset.theme);
  document.querySelector('meta[name=theme-color]').content = r.dataset.theme === 'dark' ? '#0a0c10' : '#f4f5f8';
  window.dispatchEvent(new Event('themechange'));
  renderSidebar(current.route);
}

function showShortcuts() {
  const row = (k, d) => h('div', { style: 'display:flex;justify-content:space-between;gap:20px;padding:7px 0;border-bottom:1px solid var(--line)' }, h('span', { class: 'muted' }, d), h('span', null, k.split(' ').map((x) => h('kbd', { style: 'margin-left:4px' }, x))));
  openModal('Keyboard shortcuts', h('div', null,
    row('Ctrl K', 'Search, jump, or ask for a list'), row('/', 'Search / ask'), row('G M', 'Go to map'), row('G A', 'Go to accounts'), row('G C', 'Go to contacts'),
    row('G L', 'Go to leads'), row('G O', 'Go to opportunities'), row('G S', 'Go to lists'), row('N', 'New record (on list pages)'),
    row('↑ ↓ / J K', 'Move through a table'), row('Enter', 'Open selected row'), row('+ − 0', 'Zoom map / back to store'), row('T', 'Toggle light / dark'), row('Esc', 'Close panel')));
}

// ---------- keyboard ----------
let gPending = 0;
function onKey(e) {
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if (e.key === 'Escape') { if (paletteOpen()) return; if (closeTop()) { e.preventDefault(); return; } if (typing) e.target.blur(); return; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (hasOverlay()) return;
  if (e.key === '/') { e.preventDefault(); openPalette(); return; }
  if (e.key === '?') { showShortcuts(); return; }
  if (e.key === 'g') { gPending = Date.now(); return; }
  if (gPending && Date.now() - gPending < 1200) {
    gPending = 0;
    const n = NAV.find((x) => x.key === e.key.toLowerCase());
    if (n) { go(n.id); return; }
  }
  if (e.key === 't') { toggleTheme(); return; }
  if (e.key === 'n' && NEW_KIND[current.route.view]) { const k = NEW_KIND[current.route.view]; openForm(k, null, {}, (r) => OPENERS[k](r.id)); return; }
  if (current.view && current.view.onKey && current.view.onKey(e)) e.preventDefault();
}

// ---------- boot ----------
async function boot() {
  const theme = localStorage.getItem('ironside-theme');
  if (theme) document.documentElement.dataset.theme = theme;
  $('view').append(h('div', { class: 'empty' }, 'Loading…'));
  await loadData();
  // lists saved with only a query get interpreted once
  for (const l of db.lists) if (!l.spec) l.spec = interpretSync(l.query).spec;
  for (const a of db.accounts) metrics(a);
  onRoute((r) => mount(r));
  onChange(() => {
    if (current.view && current.view.refresh) current.view.refresh();
    rerenderDrawer();
    renderSidebar(current.route);
  });
  document.addEventListener('keydown', onKey);
  mount(parseHash());
}
boot();
