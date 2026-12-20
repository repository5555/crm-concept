// App shell: navigation, routing, keyboard shortcuts, theme.
import { h, ic, icon, closeTop, hasOverlay, rerenderDrawer, openModal, confirmDialog, todayISO } from './ui.js?v=cc7bb090';
import { loadData, db, onChange, resetData, metrics, me, mine } from './data.js?v=cc7bb090';
import { STORE } from './config.js?v=cc7bb090';
import { parseHash, onRoute, go } from './router.js?v=cc7bb090';
import { interpretSync } from './nlq/index.js?v=cc7bb090';
import { mapView } from './views/map.js?v=cc7bb090';
import { accountsView, contactsView, leadsView, oppsView } from './views/entities.js?v=cc7bb090';
import { listsIndexView, listDetailView } from './views/lists.js?v=cc7bb090';
import { openPalette, paletteOpen } from './palette.js?v=cc7bb090';
import { openForm } from './views/forms.js?v=cc7bb090';
import { openAccount, openContact, openLead, openOpp, drawerContext } from './views/records.js?v=cc7bb090';
import { todayView, activityView, openLog, registerOpeners } from './views/activity.js?v=cc7bb090';
import { tagsView, registerTagOpeners } from './views/tags.js?v=cc7bb090';
import { pulseView, registerPulseOpeners } from './views/pulse.js?v=cc7bb090';
import { scorecardView, registerScorecardOpeners } from './views/scorecard.js?v=cc7bb090';
import { briefingView, registerBriefingOpeners } from './views/briefing.js?v=cc7bb090';
import { marketView, registerMarketOpeners } from './views/market.js?v=cc7bb090';
import { impactView } from './views/impact.js?v=cc7bb090';
import { marketingView, registerMarketingOpeners } from './views/marketing.js?v=cc7bb090';
import { resumeTour } from './views/tour.js?v=cc7bb090';
import { ensureCampaigns, campaigns, statusOf } from './campaigns.js?v=cc7bb090';
import { impactPeek } from './impact.js?v=cc7bb090';
import { openAlerts } from './tags.js?v=cc7bb090';
import { closeDrawer } from './ui.js?v=cc7bb090';

registerOpeners({ account: openAccount, contact: openContact });
registerTagOpeners(openAccount);
registerPulseOpeners(openAccount);
registerScorecardOpeners(openAccount);
registerBriefingOpeners(openAccount);
registerMarketOpeners(openAccount);
registerMarketingOpeners(openAccount);

const NAV = [
  { id: 'today', label: 'Today', icon: 'inbox', key: 't', title: 'My queue', count: () => db.tasks.filter((t) => !t.done && mine(t.owner) && t.due <= todayISO()).length + openAlerts(me()).length, hot: true },
  { id: 'briefing', label: 'Briefing', icon: 'news', key: 'b', title: 'Weekly briefing' },
  { id: 'activity', label: 'Activity', icon: 'activity', key: 'y', title: 'Activity log' },
  { id: 'marketing', label: 'Marketing', icon: 'megaphone', key: 'e', title: 'Marketing · campaigns', hot: true, count: () => campaigns().filter((c) => statusOf(c) === 'running').length },
  { id: 'map', label: 'Map', icon: 'map', key: 'm', title: 'Territory map', group: 'Territory' },
  { id: 'pulse', label: 'Pulse', icon: 'pulse', key: 'p', title: 'Pulse' },
  { id: 'market', label: 'Market', icon: 'pie', key: 'k', title: 'Market & share' },
  { id: 'scorecard', label: 'Scorecard', icon: 'gauge', key: 'r', title: 'Rep scorecard' },
  { id: 'accounts', label: 'Accounts', icon: 'building', key: 'a', count: () => db.accounts.length, group: 'Records' },
  { id: 'contacts', label: 'Contacts', icon: 'users', key: 'c', count: () => db.contacts.length },
  { id: 'leads', label: 'Leads', icon: 'funnel', key: 'l', count: () => db.leads.filter((l) => !['Converted', 'Unqualified'].includes(l.status)).length },
  { id: 'opportunities', label: 'Opportunities', short: 'Deals', icon: 'target', key: 'o', count: () => db.opportunities.filter((o) => !o.stage.startsWith('Closed')).length },
  { id: 'tags', label: 'Tags', icon: 'tag', key: 'g', count: () => db.tags.length, group: 'Segments' },
  { id: 'lists', label: 'Lists', icon: 'list', key: 's', count: () => db.lists.length },
];
const TABS = ['today', 'map', 'accounts', 'pulse'];
let moreOpen = false;
const NEW_KIND = { accounts: 'accounts', contacts: 'contacts', leads: 'leads', opportunities: 'opportunities' };
const OPENERS = { accounts: openAccount, contacts: openContact, leads: openLead, opportunities: openOpp };

let current = null; // { route, view }
// Impact 10: ten ranked moves with the why; Detailed: the full CRM.
// (#/impact opens it; older saves said 'simple'.)
const MODE_KEY = 'ironside-mode';
const isImpact = () => ['impact', 'simple'].includes(localStorage.getItem(MODE_KEY));
function setMode(m) {
  localStorage.setItem(MODE_KEY, m);
  moreOpen = false;
  renderMore(current ? current.route : parseHash());
  if (m === 'impact') go('impact');
  else if (current && current.route.view === 'impact') go('today');
  else mount(current ? current.route : parseHash());
}
const $ = (id) => document.getElementById(id);

function renderSidebar(route) {
  const side = $('sidebar');
  side.replaceChildren(
    h('div', { class: 'brand' },
      h('div', { class: 'brand-mark', html: MARK }),
      h('div', { class: 'brand-text' }, h('div', { class: 'brand-name' }, 'IRONSIDE'), h('div', { class: 'brand-sub' }, 'Tool & Supply · Columbus'))),
    h('button', { class: 'btn primary log-btn', onclick: () => openLog(drawerOpen() ? drawerContext : {}) }, ic('log'), 'Log activity', h('kbd', null, 'L')),
    ...NAV.flatMap((n) => [n.group ? h('div', { class: 'nav-label' }, n.group) : null, h('a', { class: 'nav-item' + (route.view === n.id ? ' active' : ''), href: '#/' + n.id, title: n.label },
      h('span', { class: 'ico', style: 'display:contents', html: icon(n.icon) }), h('span', null, n.label),
      h('kbd', { class: 'hint' }, 'G ' + n.key.toUpperCase()), n.count ? (() => { const c = n.count(); return c || !n.hot ? h('span', { class: 'count' + (n.hot && c ? ' hot' : '') }, c) : null; })() : null)]).filter(Boolean),
    db.lists.length ? h('div', { class: 'nav-label' }, 'Saved lists') : null,
    ...db.lists.slice(0, 6).map((l) => h('a', { class: 'nav-item nav-list-item' + (route.view === 'lists' && route.param === l.id ? ' active' : ''), href: `#/lists/${l.id}` }, h('span', { class: 'dot' }), h('span', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, l.name))),
    h('div', { class: 'side-foot' },
      h('div', { class: 'store-card' }, h('b', null, STORE.name), `${STORE.street}`, h('br'), `${STORE.city}, ${STORE.state} ${STORE.zip}`),
      h('div', { class: 'side-actions' },
        h('button', { class: 'btn ghost sm icon', title: 'Toggle light/dark (T)', onclick: toggleTheme }, ic(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')),
        h('button', { class: 'btn ghost sm icon', title: 'Keyboard shortcuts (?)', onclick: showShortcuts }, ic('keyboard')),
        h('button', { class: 'btn ghost sm icon', title: 'Reset demo data', onclick: async () => { if (await confirmDialog('Reset demo data?', 'All edits, new records and lists you made will be discarded and the original demo data restored.', 'Reset')) resetData(); } }, ic('refresh')))));
  const tabNav = TABS.map((id) => NAV.find((n) => n.id === id));
  const inMore = !TABS.includes(route.view);
  $('tabbar').replaceChildren(
    ...tabNav.slice(0, 2).map((n) => tabLink(n, route)),
    h('button', { class: 'tab-log', 'aria-label': 'Log activity', onclick: () => openLog(drawerOpen() ? drawerContext : {}) }, ic('plus')),
    ...tabNav.slice(2).map((n) => tabLink(n, route)),
    h('button', { class: inMore ? 'active' : '', onclick: () => { moreOpen = !moreOpen; renderMore(route); } }, ic('more'), 'More'));
  renderMore(route);
}
function tabLink(n, route) {
  const c = n.id === 'today' ? n.count() : 0;
  return h('a', { class: route.view === n.id ? 'active' : '', href: '#/' + n.id }, h('span', { class: 'tab-ico', html: icon(n.icon) }, c ? h('i', { class: 'badge' }, c) : null), n.short || n.label);
}
function renderMore(route) {
  let sheet = document.getElementById('more-sheet');
  if (!moreOpen) { sheet && sheet.remove(); return; }
  if (!sheet) { sheet = h('div', { id: 'more-sheet', class: 'more-sheet' }); document.body.append(sheet); }
  sheet.replaceChildren(h('div', { class: 'ms-scrim', onclick: () => { moreOpen = false; renderMore(route); } }),
    h('div', { class: 'ms-panel' },
      h('div', { class: 'ms-grid' }, NAV.filter((n) => !TABS.includes(n.id)).map((n) => h('a', { class: route.view === n.id ? 'active' : '', href: '#/' + n.id, onclick: () => { moreOpen = false; renderMore(route); } }, h('span', { style: 'display:contents', html: icon(n.icon) }), n.label))),
      h('button', { class: 'impact-cta ms-impact', onclick: () => setMode('impact') }, ic('bolt'), h('span', null, 'Impact 10', h('small', null, 'What to do right now, and why'))),
      h('div', { class: 'ms-foot' },
        h('button', { class: 'btn', onclick: () => { moreOpen = false; renderMore(route); toggleTheme(); } }, ic(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'), document.documentElement.dataset.theme === 'dark' ? 'Day shift' : 'Night shift'),
        h('button', { class: 'btn ghost', onclick: async () => { moreOpen = false; renderMore(route); if (await confirmDialog('Reset demo data?', 'All edits, new records and lists you made will be discarded and the original demo data restored.', 'Reset')) resetData(); } }, ic('refresh'), 'Reset demo'))));
}

function renderTopbar(route) {
  const nav = NAV.find((n) => n.id === route.view) || NAV[0];
  const list = route.view === 'lists' && route.param ? db.lists.find((l) => l.id === route.param) : null;
  $('topbar').replaceChildren(
    h('h1', null, list ? h('span', null, h('span', { class: 'crumb' }, 'Lists / '), list.name.length > 34 ? list.name.slice(0, 32) + '…' : list.name) : nav.title || nav.label),
    h('div', { class: 'ask-trigger', role: 'button', tabindex: '0', onclick: () => openPalette(), onkeydown: (e) => { if (e.key === 'Enter') openPalette(); } },
      h('span', { style: 'display:contents', html: icon('magic') }), h('span', { class: 'at-text' }, 'Search or ask — “growing accounts within 10 miles”'), h('kbd', null, 'Ctrl K')),
    h('button', { class: 'mic top-mic', title: 'Ask by voice (V)', 'aria-label': 'Ask by voice', onclick: () => openPalette('', { listen: true }) }, ic('mic')),
    themeButton('theme-btn'),
    impactButton(),
  );
}

// light / dark switch: the sun shows in the dark theme (go light), the moon in the light one
const isDark = () => document.documentElement.dataset.theme !== 'light';
function themeButton(cls) {
  const label = isDark() ? 'Switch to light mode (D)' : 'Switch to dark mode (D)';
  return h('button', { class: cls, title: label, 'aria-label': label, onclick: toggleTheme }, ic(isDark() ? 'sun' : 'moon'));
}

function impactButton() {
  const p = impactPeek(me());
  return h('button', { class: 'impact-btn', title: 'Impact 10 — your next ten moves, ranked, with the why (I)', onclick: () => setMode('impact') },
    ic('bolt'), h('span', { class: 'ib-l' }, 'Impact 10'), p.left ? h('b', { class: 'ib-n', 'aria-label': `${p.left} to do` }, p.left) : null);
}

function mount(route) {
  if (current && current.view && current.view.destroy) current.view.destroy();
  const root = $('view');
  root.replaceChildren();
  root.scrollTop = 0;
  let view;
  if (route.view === 'impact') localStorage.setItem(MODE_KEY, 'impact');
  document.body.classList.toggle('impact', isImpact());
  if (isImpact()) {
    view = impactView(root, { onDetailed: () => setMode('detailed'), themeButton: () => themeButton('ip-theme'), onRoute: () => { localStorage.setItem(MODE_KEY, 'detailed'); go('map', { route: 'impact' }); } });
    current = { route, view };
    document.title = `Impact 10 · ${STORE.short} CRM`;
    renderSidebar(route);
    return;
  }
  switch (route.view) {
    case 'accounts': view = accountsView(root, route); break;
    case 'contacts': view = contactsView(root); break;
    case 'leads': view = leadsView(root); break;
    case 'opportunities': view = oppsView(root); break;
    case 'lists': view = route.param ? listDetailView(root, route.param) : listsIndexView(root); break;
    case 'map': view = mapView(root, route); break;
    case 'pulse': view = pulseView(root, route); break;
    case 'market': view = marketView(root); break;
    case 'marketing': view = marketingView(root, route.param); break;
    case 'tags': view = tagsView(root, route.param); break;
    case 'activity': view = activityView(root); break;
    case 'scorecard': view = scorecardView(root); break;
    case 'briefing': view = briefingView(root); break;
    default: route.view = 'today'; view = todayView(root);
  }
  current = { route, view };
  renderSidebar(route);
  renderTopbar(route);
  resumeTour();
  document.title = `${(NAV.find((n) => n.id === route.view) || {}).label || 'CRM'} · ${STORE.short} CRM`;
}

const drawerOpen = () => !!document.querySelector('#drawer-root .drawer') && !document.querySelector('#modal-root .modal');
const MARK = '<svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><path d="M4 4h24v6H19v12h9v6H4v-6h9V10H4z" fill="currentColor"/></svg>';

function toggleTheme() {
  const r = document.documentElement;
  r.dataset.theme = isDark() ? 'light' : 'dark';
  localStorage.setItem('ironside-theme', r.dataset.theme);
  document.querySelector('meta[name=theme-color]').content = r.dataset.theme === 'dark' ? '#151412' : '#ECE8DF';
  window.dispatchEvent(new Event('themechange'));
  renderSidebar(current.route);
  if (isImpact()) { if (current.view && current.view.refresh) current.view.refresh(); }
  else renderTopbar(current.route);
}

function showShortcuts() {
  const row = (k, d) => h('div', { style: 'display:flex;justify-content:space-between;gap:20px;padding:7px 0;border-bottom:1px solid var(--line)' }, h('span', { class: 'muted' }, d), h('span', null, k.split(' ').map((x) => h('kbd', { style: 'margin-left:4px' }, x))));
  openModal('Keyboard shortcuts', h('div', null,
    row('I', 'Impact 10 — what to do right now, and why'), row('L', 'Log an activity (for the open account/contact)'), row('V', 'Ask by voice'),
    row('Ctrl K', 'Search, jump, or ask for a list'), row('/', 'Search / ask'), row('G T', 'Go to Today'), row('G B', 'Go to weekly briefing'), row('G Y', 'Go to activity log'), row('G R', 'Go to rep scorecard'), row('G P', 'Go to Pulse'), row('G K', 'Go to Market (TAM & share)'), row('G E', 'Go to Marketing campaigns'), row('G G', 'Go to tags'), row('G M', 'Go to map'), row('G A', 'Go to accounts'), row('G C', 'Go to contacts'),
    row('G L', 'Go to leads'), row('G O', 'Go to opportunities'), row('G S', 'Go to lists'), row('N', 'New record (on list pages)'),
    row('↑ ↓ / J K', 'Move through a table'), row('Enter', 'Open selected row'), row('+ − 0', 'Zoom map / back to store'), row('D', 'Day / night shift (light / dark)'), row('Esc', 'Close panel')));
}

// ---------- keyboard ----------
let gPending = 0;
function onKey(e) {
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if (e.key === 'Escape') { if (paletteOpen()) return; if (closeTop()) { e.preventDefault(); return; } if (typing) e.target.blur(); return; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'l' && (!hasOverlay() || drawerOpen())) { e.preventDefault(); openLog(drawerOpen() ? drawerContext : {}); return; }
  if (hasOverlay()) return;
  if (e.key === 'v') { e.preventDefault(); openPalette('', { listen: true }); return; }
  if (e.key === '/') { e.preventDefault(); openPalette(); return; }
  if (e.key === '?') { showShortcuts(); return; }
  if (e.key === 'g') { gPending = Date.now(); return; }
  if (gPending && Date.now() - gPending < 1200) {
    gPending = 0;
    const n = NAV.find((x) => x.key === e.key.toLowerCase());
    if (n) { go(n.id); return; }
  }
  if (e.key === 'd') { toggleTheme(); return; }
  if (e.key === 'i' && !isImpact()) { setMode('impact'); return; }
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
  ensureCampaigns();
  for (const a of db.accounts) metrics(a);
  onRoute((r) => mount(r));
  onChange(() => {
    if (current.view && current.view.refresh) current.view.refresh();
    rerenderDrawer();
    renderSidebar(current.route);
    if (!isImpact()) renderTopbar(current.route);
  });
  document.addEventListener('keydown', onKey);
  mount(parseHash());
}
boot();
