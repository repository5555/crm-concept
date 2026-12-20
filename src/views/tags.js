// Tags page: behaviour tags (live rules), hand-picked tags, and the tag builder.
import { campaignLink } from './marketing.js?v=fd59c25f';
import { h, ic, icon, openModal, toast, confirmDialog, avatar, moneyK, debounce, tagChip, segChip, TAG_COLORS, ago } from '../ui.js?v=fd59c25f';
import { db, get, create, update, remove, metrics, SEGMENTS, brandsList, categoriesList, touch } from '../data.js?v=fd59c25f';
import { REPS } from '../config.js?v=fd59c25f';
import { tagRows, toggleMember } from '../tags.js?v=fd59c25f';
import { normalizeSpec, describe, isEmptySpec, evaluate } from '../nlq/segment.js?v=fd59c25f';
import { interpretSync } from '../nlq/index.js?v=fd59c25f';
import { micButton } from '../voice.js?v=fd59c25f';
import { dataTable } from './table.js?v=fd59c25f';
import { go } from '../router.js?v=fd59c25f';

let openAccountFn = () => {};
export function registerTagOpeners(fn) { openAccountFn = fn; }
const chips = (spec) => describe(spec).map((c) => h('span', { class: 'chip ' + c.k }, c.t));

export function tagsView(root, param) {
  const page = h('div', { class: 'page tags-page' });
  root.append(page);
  let t = null;
  function render() {
    const sel = (param && get('tags', param)) || db.tags[0];
    const groups = [
      ['Alerts · sent to reps', db.tags.filter((x) => x.alert)],
      ['Behaviour', db.tags.filter((x) => !x.alert && !x.manual)],
      ['Hand-picked', db.tags.filter((x) => x.manual)],
    ];
    const list = h('div', { class: 'tag-list' }, groups.map(([label, tags]) => tags.length ? h('div', { class: 'tl-group' },
      h('div', { class: 'tl-label' }, label),
      tags.map((x) => h('a', { class: 'tag-item' + (sel && sel.id === x.id ? ' on' : ''), href: `#/tags/${x.id}` },
        tagChip(x), h('span', { class: 'ti-about' }, x.about || ''), x.alert ? h('span', { class: 'ti-bell', title: 'Creates alerts', html: icon('bell') }) : null, h('b', { class: 'ti-n' }, tagRows(x).length)))) : null));

    let detail = h('div', { class: 'empty' }, 'No tags yet.');
    if (sel) {
      const rows = tagRows(sel);
      t = dataTable([
        { key: 'name', label: 'Account', sort: (r) => r.account.name, render: (r) => h('div', { class: 'cell-main' }, avatar(r.account.name), h('div', { style: 'min-width:0' }, h('div', { class: 't' }, r.account.name), h('div', { class: 's' }, `${r.account.industry} · ${r.account.city}`))) },
        { key: 'why', label: 'Why it’s tagged', render: (r) => h('span', { class: 'why' }, (r.why || []).join(' · ') || '—') },
        { key: 'trend', label: 'Trend', hideSm: true, sort: (r) => r.m.change ?? -9, render: (r) => segChip(r.m.segment, r.m.change) },
        { key: 'spend', label: '12-mo', right: true, defaultDir: 'desc', sort: (r) => r.m.spend12, render: (r) => moneyK(r.m.spend12) },
        { key: 'owner', label: 'Owner', hideSm: true, sort: (r) => r.account.owner, render: (r) => h('span', { class: 'muted' }, r.account.owner) },
        sel.manual ? { key: 'rm', label: '', render: (r) => h('button', { class: 'btn ghost sm icon', title: 'Remove from tag', onclick: (e) => { e.stopPropagation(); toggleMember(sel, r.account.id); } }, ic('x')) } : null,
      ].filter(Boolean), { rows: () => tagRows(sel), onOpen: (r) => openAccountFn(r.account.id), empty: h('div', null, h('b', null, 'No accounts right now'), sel.manual ? 'Add accounts from an account’s profile (Tags → add).' : 'Nobody matches this rule today — it updates live.') });
      const owners = REPS.map((r) => [r, rows.filter((x) => x.account.owner === r).length]);
      detail = h('div', { class: 'tag-detail' },
        h('div', { class: 'td-head' },
          h('div', { style: 'min-width:0' },
            h('div', { class: 'td-title' }, tagChip(sel), h('span', { class: 'td-count' }, rows.length, h('small', null, ' accounts'))),
            h('div', { class: 'muted', style: 'margin-top:6px' }, sel.about || '')),
          h('div', { class: 'spacer' }),
          campaignLink('tag', sel.id),
          !sel.manual ? h('button', { class: 'btn', onclick: () => go('map', { tag: sel.id }) }, ic('map'), 'Map') : null,
          h('button', { class: 'btn', onclick: () => openTagEditor(sel) }, ic('edit'), 'Edit'),
          h('button', { class: 'btn ghost icon', title: 'Delete tag', onclick: async () => { if (await confirmDialog('Delete tag?', `“${sel.name}” will be removed. Accounts aren’t affected.`)) { remove('tags', sel.id); go('tags'); toast('Tag deleted', 'trash'); } } }, ic('trash'))),
        h('div', { class: 'td-rule' },
          sel.manual ? h('span', { class: 'chip' }, ic('user'), 'Hand-picked accounts') : chips(sel.rule || {}),
          h('label', { class: 'switch', title: 'Alert reps: each tagged account shows up in its owner’s Today queue' },
            (() => { const c = h('input', { type: 'checkbox', checked: !!sel.alert }); c.onchange = () => { update('tags', sel.id, { alert: c.checked }); toast(c.checked ? 'Reps will get alerts for this tag' : 'Alerts off for this tag', 'bell'); }; return c; })(),
            h('span', { class: 'sw-track' }), 'Alert reps')),
        h('div', { class: 'td-owners' }, owners.map(([r, n]) => h('span', null, r.split(' ')[0], h('b', null, n)))),
        t.el);
    }
    page.replaceChildren(
      h('div', { class: 'toolbar' },
        h('div', { class: 'muted', style: 'max-width:640px' }, 'Rules that watch buying behaviour and label accounts automatically. Alert tags land in each rep’s Today queue.'),
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn primary', onclick: () => openTagEditor(null) }, ic('plus'), 'New tag')),
      h('div', { class: 'tags-grid' }, list, detail));
  }
  render();
  return { refresh: render, onKey: (e) => (t ? t.onKey(e) : false) };
}

// ---------------------------------------------------------------------
// Tag builder
// ---------------------------------------------------------------------
const KINDS = [
  ['', 'Any account (filters only)'],
  ['first', 'Bought something for the first time'],
  ['drop', 'Spend dropped'],
  ['up', 'Spend jumped'],
  ['quiet', 'Hasn’t ordered in a while'],
  ['trend', 'Performance trend'],
  ['touch', 'Rep hasn’t been in touch'],
  ['big', 'Placed a big order'],
];
function builderFromRule(rule = {}) {
  const r = { ...rule };
  const b = { kind: '', firstTime: 'brand', firstWithinDays: 14, dropPct: 50, dropWindow: 30, upPct: 50, inactiveDays: 30, maxInactiveDays: '', segments: ['grower'], noTouchDays: 45, bigOrder: 2500, withinDays: 14 };
  const take = (...ks) => { for (const k of ks) { if (r[k] != null) b[k] = r[k]; delete r[k]; } };
  if (r.firstTime) { b.kind = 'first'; take('firstTime', 'firstWithinDays'); }
  else if (r.dropPct) { b.kind = 'drop'; take('dropPct', 'dropWindow', 'minUsual'); }
  else if (r.upPct) { b.kind = 'up'; take('upPct', 'dropWindow', 'minUsual'); }
  else if (r.inactiveDays) { b.kind = 'quiet'; take('inactiveDays', 'maxInactiveDays'); }
  else if (r.segments) { b.kind = 'trend'; take('segments'); }
  else if (r.noTouchDays) { b.kind = 'touch'; take('noTouchDays'); }
  else if (r.bigOrder) { b.kind = 'big'; take('bigOrder', 'withinDays'); }
  return { b, extra: r };
}
function builderSpec(b) {
  switch (b.kind) {
    case 'first': return { firstTime: b.firstTime, firstWithinDays: +b.firstWithinDays };
    case 'drop': return { dropPct: +b.dropPct, dropWindow: +b.dropWindow, minUsual: 400 };
    case 'up': return { upPct: +b.upPct, dropWindow: +b.dropWindow, minUsual: 400 };
    case 'quiet': return { inactiveDays: +b.inactiveDays, maxInactiveDays: b.maxInactiveDays ? +b.maxInactiveDays : undefined };
    case 'trend': return { segments: b.segments };
    case 'touch': return { noTouchDays: +b.noTouchDays };
    case 'big': return { bigOrder: +b.bigOrder, withinDays: +b.withinDays };
    default: return {};
  }
}

export function openTagEditor(tag) {
  const isNew = !tag;
  const init = tag ? builderFromRule(tag.rule || {}) : { b: builderFromRule({}).b, extra: {} };
  const st = {
    name: tag ? tag.name : '', color: tag ? tag.color : TAG_COLORS[db.tags.length % TAG_COLORS.length], alert: tag ? !!tag.alert : true,
    manual: tag ? !!tag.manual : false, about: tag ? tag.about || '' : '', b: init.b, extra: init.extra, nl: '', nameTouched: !!tag,
  };
  if (isNew) st.b.kind = 'first';
  const body = h('div', { class: 'tag-editor' });
  const nameIn = h('input', { class: 'input', placeholder: 'Tag name, e.g. “New to generators”', value: st.name, maxlength: 40 });
  nameIn.oninput = () => { st.name = nameIn.value; st.nameTouched = true; refreshPreview(); };
  const nlIn = h('input', { class: 'input', placeholder: 'Describe who gets it — “growing landscapers within 25 miles”', autocomplete: 'off' });
  nlIn.oninput = debounce(() => { st.nl = nlIn.value; const r = interpretSync(st.nl); if (!r.empty) { const { b, extra } = builderFromRule(r.spec); if (b.kind) st.b = { ...st.b, ...b }; st.extra = extra; } else if (!st.nl.trim()) st.extra = {}; renderBuilder(); refreshPreview(); }, 120);
  const builder = h('div', { class: 'builder' });
  const preview = h('div', { class: 'tag-preview' });

  const spec = () => normalizeSpec({ ...st.extra, ...builderSpec(st.b) });
  function num(key, w = 70, step = 1) { const i = h('input', { class: 'input', type: 'number', min: 0, step, value: st.b[key] ?? '', style: `width:${w}px` }); i.oninput = () => { st.b[key] = i.value; refreshPreview(); }; return i; }
  function pickSel(key, opts) { const s = h('select', { class: 'input', style: 'width:auto' }, opts.map(([v, l]) => h('option', { value: v, selected: String(st.b[key]) === String(v) ? true : null }, l))); s.onchange = () => { st.b[key] = s.value; refreshPreview(); }; return s; }

  function renderBuilder() {
    const kindSel = h('select', { class: 'input', style: 'width:auto' }, KINDS.map(([v, l]) => h('option', { value: v, selected: st.b.kind === v ? true : null }, l)));
    kindSel.onchange = () => { st.b.kind = kindSel.value; renderBuilder(); refreshPreview(); };
    const days = [[7, '7 days'], [14, '14 days'], [30, '30 days'], [60, '60 days'], [90, '90 days']];
    let params = null;
    switch (st.b.kind) {
      case 'first': params = [h('span', null, 'a new'), pickSel('firstTime', [['brand', 'brand'], ['category', 'product category'], ['product', 'SKU']]), h('span', null, 'in the last'), pickSel('firstWithinDays', days)]; break;
      case 'drop': params = [h('span', null, 'by at least'), num('dropPct'), h('span', null, '% over the last'), pickSel('dropWindow', [[30, '30 days'], [60, '60 days'], [90, '90 days']]), h('span', { class: 'faint' }, 'vs. their usual')]; break;
      case 'up': params = [h('span', null, 'by at least'), num('upPct'), h('span', null, '% over the last'), pickSel('dropWindow', [[30, '30 days'], [60, '60 days'], [90, '90 days']])]; break;
      case 'quiet': params = [h('span', null, 'no order for'), num('inactiveDays'), h('span', null, 'days, but ordered within'), num('maxInactiveDays'), h('span', { class: 'faint' }, 'days (optional)')]; break;
      case 'trend': params = SEGMENTS.map((s) => h('label', { class: 'check-pill' + (st.b.segments.includes(s.id) ? ' on' : ''), title: s.about }, (() => { const c = h('input', { type: 'checkbox', checked: st.b.segments.includes(s.id) }); c.onchange = () => { st.b.segments = c.checked ? [...st.b.segments, s.id] : st.b.segments.filter((x) => x !== s.id); renderBuilder(); refreshPreview(); }; return c; })(), s.label)); break;
      case 'touch': params = [h('span', null, 'no call, email, text or visit for'), num('noTouchDays'), h('span', null, 'days')]; break;
      case 'big': params = [h('span', null, 'order of $'), num('bigOrder', 90, 100), h('span', null, 'or more in the last'), pickSel('withinDays', days)]; break;
    }
    const extraChips = chips(st.extra);
    builder.replaceChildren(...[
      h('div', { class: 'b-row' }, h('span', { class: 'b-when' }, 'When'), kindSel, ...(params || [])),
      extraChips.length ? h('div', { class: 'b-row' }, h('span', { class: 'b-when' }, 'And'), ...extraChips, h('button', { class: 'btn ghost sm', onclick: () => { st.extra = {}; nlIn.value = ''; renderBuilder(); refreshPreview(); } }, 'Clear')) : null].filter(Boolean));
  }
  function refreshPreview() {
    if (st.manual) { preview.replaceChildren(h('span', { class: 'faint' }, 'Hand-picked tags start empty — add accounts from their profile.')); return; }
    const s = spec();
    if (!st.nameTouched) { nameIn.value = st.name = suggestName(s); }
    const rows = isEmptySpec(s) ? [] : evaluate(s);
    preview.replaceChildren(
      h('div', { class: 'tp-count' }, h('b', null, rows.length), ' accounts today'),
      h('div', { class: 'crit-row' }, chips(s)),
      h('div', { class: 'tp-sample' }, rows.slice(0, 5).map((r) => h('div', null, h('b', null, r.account.name), h('span', { class: 'faint' }, ' · ' + ((r.why || []).join(' · ') || r.account.city))))));
  }
  function render() {
    body.replaceChildren(
      h('div', { class: 'form' },
        h('label', null, 'Name', nameIn),
        h('label', null, 'Colour', h('div', { class: 'swatches' }, TAG_COLORS.map((c) => h('button', { type: 'button', class: 'swatch' + (st.color === c ? ' on' : ''), style: `--tg:var(--c-${c})`, title: c, onclick: () => { st.color = c; render(); } })))),
        h('label', { class: 'full' }, 'Kind', h('div', { class: 'seg' },
          h('button', { type: 'button', class: !st.manual ? 'on' : '', onclick: () => { st.manual = false; render(); } }, ic('bolt'), 'Automatic rule'),
          h('button', { type: 'button', class: st.manual ? 'on' : '', onclick: () => { st.manual = true; render(); } }, ic('user'), 'Hand-picked'))),
        !st.manual ? h('label', { class: 'full' }, 'Describe it (optional)', h('div', { class: 'ask-box sm' }, h('span', { style: 'display:contents', html: icon('magic') }), nlIn, micButton(nlIn))) : null,
        !st.manual ? h('div', { class: 'full' }, h('div', { class: 'f-lbl' }, 'Rule'), builder) : null,
        h('label', { class: 'full' }, 'Short description', (() => { const i = h('input', { class: 'input', value: st.about, placeholder: 'Shown on hover and in the queue' }); i.oninput = () => { st.about = i.value; }; return i; })()),
        h('label', { class: 'check full switch' }, (() => { const c = h('input', { type: 'checkbox', checked: st.alert }); c.onchange = () => { st.alert = c.checked; }; return c; })(), h('span', { class: 'sw-track' }), 'Alert reps — tagged accounts appear in the owner’s Today queue')),
      h('div', { class: 'full' }, preview),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'),
        h('button', { class: 'btn primary', onclick: save }, ic('check'), isNew ? 'Create tag' : 'Save tag')));
    renderBuilder();
    refreshPreview();
  }
  function save() {
    const name = (st.name || '').trim();
    if (!name) { toast('Give the tag a name', 'x'); nameIn.focus(); return; }
    const s = spec();
    if (!st.manual && isEmptySpec(s)) { toast('Pick a rule or describe who gets the tag', 'x'); return; }
    const rec = { name, color: st.color, alert: st.alert, manual: st.manual, about: st.about || autoAbout(s, st.manual), rule: st.manual ? null : s, members: st.manual ? (tag && tag.members) || [] : undefined };
    let saved;
    if (isNew) saved = create('tags', rec); else saved = update('tags', tag.id, rec);
    m.close();
    toast(isNew ? `Tag “${name}” created · ${st.manual ? 0 : evaluate(s).length} accounts` : 'Tag saved', 'tag');
    go('tags', null, saved.id);
  }
  render();
  const m = openModal(isNew ? 'New tag' : `Edit tag · ${tag.name}`, body, { wide: true });
}
function suggestName(s) {
  if (s.firstTime) return `New ${s.firstTime === 'product' ? 'SKU' : s.firstTime}${s.categories ? ': ' + s.categories[0] : s.brands ? ': ' + s.brands[0] : ''}`;
  if (s.dropPct) return `Down ${s.dropPct}% · ${s.dropWindow || 30}d`;
  if (s.upPct) return `Up ${s.upPct}% · ${s.dropWindow || 30}d`;
  if (s.inactiveDays) return `Quiet ${s.inactiveDays}d`;
  if (s.segments) return s.segments.map((x) => SEGMENTS.find((y) => y.id === x).label).join(' / ');
  if (s.noTouchDays) return `No touch ${s.noTouchDays}d`;
  if (s.bigOrder) return `Order ${moneyK(s.bigOrder)}+`;
  return '';
}
function autoAbout(s, manual) { return manual ? 'Hand-picked accounts.' : describe(s).map((c) => c.t).join(' · '); }

/** Small popover-ish modal used from an account to add/remove hand-picked tags. */
export function editAccountTags(accountId) {
  const body = h('div');
  const render = () => {
    const manual = db.tags.filter((t) => t.manual);
    body.replaceChildren(
      h('p', { class: 'muted', style: 'margin:0 0 12px' }, 'Hand-picked tags. Behaviour tags are added automatically by their rules.'),
      h('div', { class: 'crit-row' }, manual.map((t) => tagChip(t, { onclick: () => { toggleMember(t, accountId); render(); }, on: (t.members || []).includes(accountId) }))),
      h('div', { class: 'form-actions' }, h('button', { class: 'btn', onclick: () => { m.close(); openTagEditor(null); } }, ic('plus'), 'New tag'), h('button', { class: 'btn primary', onclick: () => m.close() }, 'Done')));
  };
  render();
  const m = openModal('Tags', body);
}
