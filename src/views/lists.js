// Saved lists (segments) built from plain-English requests.
import { campaignLink } from './marketing.js?v=fd59c25f';
import { h, ic, icon, avatar, moneyK, num, ago, fmtDate, miles, toast, confirmDialog, debounce, brandChip } from '../ui.js?v=fd59c25f';
import { db, create, update, remove, get } from '../data.js?v=fd59c25f';
import { interpret, interpretSync } from '../nlq/index.js?v=fd59c25f';
import { evaluate, describe, autoName, csvFor } from '../nlq/segment.js?v=fd59c25f';
import { EXAMPLES } from '../nlq/rules.js?v=fd59c25f';
import { dataTable } from './table.js?v=fd59c25f';
import { openAccount } from './records.js?v=fd59c25f';
import { go } from '../router.js?v=fd59c25f';
import { micButton } from '../voice.js?v=fd59c25f';

export const critChips = (spec) => describe(spec).map((c) => h('span', { class: 'chip ' + c.k }, c.t));

/** Create a list from text and open it. Shared by the palette and the Lists page. */
export async function buildList(text) {
  const res = await interpret(text);
  if (res.empty) { toast('I couldn’t find any filters in that — try a brand, product or place', 'x'); return null; }
  const l = create('lists', { name: autoName(res.spec), query: text, spec: res.spec, source: res.source });
  toast(`List created · ${evaluate(res.spec).length} accounts`);
  go('lists', null, l.id);
  return l;
}

export function listsIndexView(root) {
  const input = h('input', { placeholder: 'e.g. “customers who bought Milwaukee products”', autocomplete: 'off', 'data-search': '1' });
  const preview = h('div', { class: 'ask-preview' });
  const updatePreview = debounce(() => {
    const t = input.value.trim();
    if (!t) { preview.classList.remove('show'); return; }
    const r = interpretSync(t);
    preview.classList.add('show');
    if (r.empty) { preview.replaceChildren(h('span', { class: 'faint' }, 'Keep typing — mention a brand, product, industry, town or distance.')); return; }
    const rows = evaluate(r.spec);
    preview.replaceChildren(h('div', { class: 'crit-row', style: 'align-items:center' },
      h('b', { style: 'margin-right:6px' }, `${rows.length} accounts`), critChips(r.spec),
      h('span', { class: 'faint', style: 'margin-left:6px;font-size:12px' }, rows.slice(0, 3).map((x) => x.account.name).join(', ') + (rows.length > 3 ? '…' : ''))));
  }, 80);
  input.addEventListener('input', updatePreview);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && input.value.trim()) buildList(input.value.trim()); });
  const hero = h('div', { class: 'ask-hero' },
    h('h2', null, 'Ask for a list'),
    h('p', null, 'Describe the customers you want in plain English. Ironside builds a live list you can map, open and export.'),
    h('div', { class: 'ask-box' }, h('span', { style: 'display:contents', html: icon('magic') }), input, micButton(input, { title: 'Say it', onFinal: () => updatePreview() }), h('button', { class: 'btn primary', onclick: () => input.value.trim() && buildList(input.value.trim()) }, 'Build list', ic('arrow'))),
    preview,
    h('div', { class: 'examples' }, EXAMPLES.map((ex) => h('button', { onclick: () => { input.value = ex; updatePreview(); input.focus(); } }, ex))));

  const cards = h('div', { class: 'list-cards' });
  const renderCards = () => {
    cards.replaceChildren(...db.lists.map((l) => {
      const rows = evaluate(l.spec || {});
      const spend = rows.reduce((s, r) => s + r.spend, 0);
      return h('div', { class: 'list-card', onclick: () => go('lists', null, l.id) },
        h('div', { style: 'font-weight:650;display:flex;gap:8px;align-items:center' }, h('span', { class: 'dot', style: 'background:var(--violet)' }), l.name),
        h('div', { class: 'q' }, `“${l.query}”`),
        h('div', { class: 'meta' }, h('span', { class: 'big' }, rows.length), h('span', { class: 'muted' }, 'accounts'), h('span', { class: 'faint', style: 'margin-left:auto' }, moneyK(spend) + ' matched')),
        h('div', { class: 'crit-row', style: 'margin-top:10px' }, critChips(l.spec || {})));
    }));
    if (!db.lists.length) cards.append(h('div', { class: 'empty' }, h('b', null, 'No lists yet'), 'Ask for one above.'));
  };
  renderCards();
  root.append(h('div', { class: 'page' }, hero, h('div', { class: 'section' }, h('h3', { style: 'font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--text-3)' }, `Saved lists · ${db.lists.length}`), cards)));
  setTimeout(() => input.focus(), 30);
  return { refresh: renderCards };
}

export function listDetailView(root, id) {
  const l = get('lists', id);
  if (!l) { root.append(h('div', { class: 'page' }, h('div', { class: 'empty' }, h('b', null, 'List not found'), h('a', { href: '#/lists', style: 'color:var(--accent)' }, 'Back to lists')))); return {}; }
  const hasProducts = !!(l.spec && (l.spec.brands || l.spec.categories || l.spec.productTerms));
  const t = dataTable([
    { key: 'name', label: 'Account', sort: (r) => r.account.name, render: (r) => h('div', { class: 'cell-main' }, avatar(r.account.name), h('div', { style: 'min-width:0' }, h('div', { class: 't' }, r.account.name), h('div', { class: 's' }, `${r.account.industry} · ${r.account.city}`))) },
    { key: 'spend', label: hasProducts ? 'Matched spend' : 'Spend', right: true, defaultDir: 'desc', sort: (r) => r.spend, render: (r) => moneyK(r.spend) },
    { key: 'qty', label: 'Units', right: true, hideSm: true, defaultDir: 'desc', sort: (r) => r.qty, render: (r) => num(r.qty) },
    { key: 'last', label: hasProducts ? 'Last bought' : 'Last purchase', defaultDir: 'desc', sort: (r) => r.last, render: (r) => h('span', null, fmtDate(r.last), h('span', { class: 'faint' }, ' · ' + ago(r.last))) },
    { key: 'prod', label: hasProducts ? 'What they bought' : 'Top products', hideSm: true, render: (r) => h('span', { class: 'muted', style: 'display:inline-block;max-width:340px;overflow:hidden;text-overflow:ellipsis;vertical-align:middle' }, (r.products.length ? r.products : []).slice(0, 2).map((p) => `${p.product.brand} ${p.product.name}`).join(', ') || '—') },
    { key: 'dist', label: 'Distance', right: true, hideSm: true, sort: (r) => r.m.distance, render: (r) => miles(r.m.distance) },
  ], { rows: () => evaluate(l.spec || {}), onOpen: (r) => openAccount(r.account.id), empty: h('div', null, h('b', null, 'No accounts match'), 'Try a broader request.') });
  const rows = evaluate(l.spec || {});
  const total = rows.reduce((s, r) => s + r.spend, 0);
  const brandCounts = new Map();
  rows.forEach((r) => r.products.forEach((p) => brandCounts.set(p.product.brand, (brandCounts.get(p.product.brand) || 0) + p.spend)));
  const topBrands = [...brandCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);

  const nameEl = h('h2', { style: 'margin:0;font-size:20px;letter-spacing:-.02em;outline:none', contenteditable: 'true', spellcheck: 'false', title: 'Click to rename' }, l.name);
  nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nameEl.blur(); } });
  nameEl.addEventListener('blur', () => { const v = nameEl.textContent.trim(); if (v && v !== l.name) { update('lists', l.id, { name: v }); toast('Renamed'); } });
  root.append(h('div', { class: 'page' },
    h('div', { style: 'margin-bottom:6px' }, h('a', { href: '#/lists', class: 'faint', style: 'font-size:12.5px' }, '← All lists')),
    h('div', { class: 'toolbar', style: 'align-items:flex-start' },
      h('div', { style: 'min-width:0' }, nameEl, h('div', { class: 'faint', style: 'margin-top:2px' }, `“${l.query}” · created ${ago(l.createdAt)}${l.source === 'ai' ? ' · interpreted by AI' : ''}`)),
      h('div', { class: 'spacer' }),
      campaignLink('list', l.id),
      h('button', { class: 'btn', onclick: () => go('map', { list: l.id }) }, ic('map'), 'Show on map'),
      h('button', { class: 'btn', onclick: () => download(l, rows) }, ic('download'), 'Export CSV'),
      h('button', { class: 'btn ghost icon', title: 'Delete list', onclick: async () => { if (await confirmDialog('Delete list?', `“${l.name}” will be removed. Accounts are not affected.`)) { remove('lists', l.id); go('lists'); toast('List deleted', 'trash'); } } }, ic('trash'))),
    h('div', { class: 'crit-row', style: 'margin:6px 0 14px' }, critChips(l.spec || {})),
    h('div', { class: 'summary' },
      h('span', null, h('b', null, rows.length), ' accounts'),
      h('span', null, h('b', null, moneyK(total)), hasProducts ? ' matched spend' : ' spend'),
      topBrands.length ? h('span', { style: 'display:inline-flex;gap:6px;flex-wrap:wrap' }, topBrands.map(([b, s]) => brandChip(b, moneyK(s)))) : null),
    t.el));
  return { onKey: t.onKey, refresh: t.render };
}

function download(l, rows) {
  const blob = new Blob([csvFor(rows)], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = l.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('CSV exported', 'download');
}
