// Command palette (Ctrl/⌘+K or "/"): search everything, jump anywhere, or
// type a request in plain English to build a list.
import { h, ic, icon, avatar, moneyK, pushOverlay, removeOverlay, closeDrawer } from './ui.js?v=cc7bb090';
import { db, metrics, fullName, accountOf } from './data.js?v=cc7bb090';
import { interpretSync } from './nlq/index.js?v=cc7bb090';
import { evaluate } from './nlq/segment.js?v=cc7bb090';
import { critChips, buildList } from './views/lists.js?v=cc7bb090';
import { openAccount, openContact, openLead, openOpp } from './views/records.js?v=cc7bb090';
import { openForm } from './views/forms.js?v=cc7bb090';
import { go } from './router.js?v=cc7bb090';
import { micButton } from './voice.js?v=cc7bb090';
import { openLog } from './views/activity.js?v=cc7bb090';

const NAV = [
  ['Today', 'today', 'inbox', 'G T'], ['Weekly briefing', 'briefing', 'news', 'G B'], ['Rep scorecard', 'scorecard', 'gauge', 'G R'], ['Activity log', 'activity', 'activity', 'G Y'], ['Pulse', 'pulse', 'pulse', 'G P'], ['Tags', 'tags', 'tag', 'G G'],
  ['Map', 'map', 'map', 'G M'], ['Accounts', 'accounts', 'building', 'G A'], ['Contacts', 'contacts', 'users', 'G C'],
  ['Leads', 'leads', 'funnel', 'G L'], ['Opportunities', 'opportunities', 'target', 'G O'], ['Lists', 'lists', 'list', 'G S'],
];

let open = null;
export function openPalette(initial = '', { listen = false } = {}) {
  if (open) { open.input.focus(); if (listen) open.mic.click(); return; }
  const root = document.getElementById('palette-root');
  const input = h('input', { placeholder: 'Search, jump, or ask: “customers who bought air compressors”', autocomplete: 'off', spellcheck: 'false' });
  const mic = micButton(input, { title: 'Speak (V)' });
  const results = h('div', { class: 'palette-results' });
  const scrim = h('div', { class: 'scrim', style: 'z-index:70', onclick: () => close() });
  const box = h('div', { class: 'palette' },
    h('div', { class: 'palette-input' }, h('span', { style: 'display:contents', html: icon('search') }), input, mic, h('kbd', null, 'Esc')),
    results,
    h('div', { class: 'palette-foot' }, h('span', null, h('kbd', null, '↑'), h('kbd', null, '↓'), ' move'), h('span', null, h('kbd', null, 'Enter'), ' open'), h('span', null, h('kbd', null, 'Ctrl'), h('kbd', null, 'K'), ' anytime'), h('span', { style: 'margin-left:auto' }, 'Tip: ask in plain English to build a list')));
  const wrap = h('div', { class: 'modal-wrap', style: 'z-index:71;padding-top:12vh' }, box);
  root.append(scrim, wrap);
  let items = [], sel = 0;
  const entry = { kind: 'palette', close: () => close(true) };
  pushOverlay(entry);
  open = { input, mic };

  function close(fromStack) {
    if (!fromStack) removeOverlay(entry);
    scrim.remove(); wrap.remove(); open = null;
  }
  function run(it) { close(); it.run(); }

  function render() {
    const q = input.value.trim();
    const ql = q.toLowerCase();
    items = [];
    const groups = [];
    if (q) {
      const r = interpretSync(q);
      if (!r.empty) {
        const rows = evaluate(r.spec);
        items.push({ type: 'build', run: () => buildList(q), rows, spec: r.spec });
      }
      const words = ql.split(/\s+/);
      const hit = (s) => { const t = s.toLowerCase(); return words.every((w) => t.includes(w)); };
      const accs = db.accounts.filter((a) => hit(`${a.name} ${a.city} ${a.industry}`)).slice(0, 6);
      const cons = db.contacts.filter((c) => hit(`${fullName(c)} ${c.title} ${c.email}`)).slice(0, 4);
      const leads = db.leads.filter((l) => hit(`${l.company} ${l.firstName} ${l.lastName}`)).slice(0, 3);
      const opps = db.opportunities.filter((o) => hit(`${o.name} ${(accountOf(o) || {}).name || ''}`)).slice(0, 3);
      if (accs.length) groups.push(['Accounts', accs.map((a) => ({ icon: avatar(a.name), t: a.name, s: `${a.industry} · ${a.city}`, r: moneyK(metrics(a).spend12) + ' / 12 mo', run: () => openAccount(a.id) }))]);
      if (cons.length) groups.push(['Contacts', cons.map((c) => ({ icon: avatar(fullName(c), 'round'), t: fullName(c), s: `${c.title} · ${(accountOf(c) || {}).name || ''}`, run: () => openContact(c.id) }))]);
      if (leads.length) groups.push(['Leads', leads.map((l) => ({ ic: 'funnel', t: l.company, s: `${l.firstName} ${l.lastName} · ${l.status}`, run: () => openLead(l.id) }))]);
      if (opps.length) groups.push(['Opportunities', opps.map((o) => ({ ic: 'target', t: o.name, s: `${(accountOf(o) || {}).name || ''} · ${o.stage}`, r: moneyK(o.amount), run: () => openOpp(o.id) }))]);
    }
    const nav = NAV.filter(([l]) => !ql || l.toLowerCase().includes(ql)).map(([l, v, i, k]) => ({ ic: i, t: `Go to ${l}`, r: k, run: () => { closeDrawer(); go(v); } }));
    const actions = [
      ['New account', 'accounts'], ['New contact', 'contacts'], ['New lead', 'leads'], ['New opportunity', 'opportunities'],
    ].filter(([l]) => !ql || l.toLowerCase().includes(ql)).map(([l, k]) => ({ ic: 'plus', t: l, run: () => openForm(k) }));
    if (nav.length) groups.push(['Navigate', nav]);
    if (actions.length) groups.push(['Create', actions]);
    for (const [, g] of groups) items.push(...g);
    sel = Math.min(sel, Math.max(0, items.length - 1));

    const out = [];
    let idx = 0;
    if (items[0] && items[0].type === 'build') {
      const b = items[0];
      const i = idx++;
      out.push(h('div', { class: 'p-build' + (sel === i ? ' on' : ''), onclick: () => run(b), onmousemove: () => setSel(i) },
        h('div', { class: 'top' }, h('span', { style: 'display:contents;color:var(--accent)', html: icon('magic') }), 'Build a list from this', h('span', { class: 'count' }, b.rows.length), h('span', { class: 'faint', style: 'font-weight:500;font-size:12px' }, 'accounts')),
        h('div', { class: 'crit' }, critChips(b.spec)),
        h('div', { class: 'sample' }, b.rows.slice(0, 4).map((r) => r.account.name).join(' · ') + (b.rows.length > 4 ? ` · +${b.rows.length - 4} more` : ''))));
    }
    for (const [name, g] of groups) {
      out.push(h('div', { class: 'p-group' }, name));
      for (const it of g) {
        const i = idx++;
        out.push(h('div', { class: 'p-item' + (sel === i ? ' on' : ''), onclick: () => run(it), onmousemove: () => setSel(i) },
          it.icon ? it.icon : h('div', { class: 'ic', html: icon(it.ic) }),
          h('div', { style: 'min-width:0' }, h('div', { class: 't' }, it.t), it.s ? h('div', { class: 's' }, it.s) : null),
          it.r ? h('div', { class: 'r' }, it.r) : null));
      }
    }
    if (!out.length) out.push(h('div', { class: 'empty', style: 'padding:30px' }, 'No matches. Try a brand (“Milwaukee”), a product (“compressors”), or a town.'));
    results.replaceChildren(...out);
  }
  function setSel(i) {
    if (sel === i) return;
    sel = i;
    [...results.querySelectorAll('.p-build, .p-item')].forEach((el, j) => el.classList.toggle('on', j === sel));
  }
  input.addEventListener('input', () => { sel = 0; render(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel(Math.min(items.length - 1, sel + 1)); scrollSel(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(Math.max(0, sel - 1)); scrollSel(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (items[sel]) run(items[sel]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  });
  function scrollSel() { const el = results.querySelectorAll('.p-build, .p-item')[sel]; if (el) el.scrollIntoView({ block: 'nearest' }); }
  input.value = initial;
  render();
  setTimeout(() => { input.focus(); if (listen) mic.click(); }, 10);
}
export const paletteOpen = () => !!open;
