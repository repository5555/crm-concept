// Activities (calls, emails, texts, visits, notes), to-dos, the quick-log
// form, the "Today" queue and the activity log.
import {
  h, ic, icon, openModal, toast, avatar, fmtDate, fmtWhen, fmtTime, dueLabel, todayISO, addDays, daysBetween, parseDate, toISO,
  tagChip, moneyK, money2, debounce, closeDrawer,
} from '../ui.js?v=249a1024';
import {
  db, get, create, update, remove, fullName, accountOf, contactsFor, mine, me, setMe, nowStamp, typeMeta, ACTIVITY_TYPES, TASK_TYPES,
  orderTotal, metrics,
} from '../data.js?v=249a1024';
import { REPS } from '../config.js?v=249a1024';
import { micButton } from '../voice.js?v=249a1024';
import { openAlerts, resolveAlert, reopenAlert } from '../tags.js?v=249a1024';
import { go } from '../router.js?v=249a1024';
import { briefingSeen, markBriefingSeen, priorities, weekStart } from '../insights.js?v=249a1024';
import { impactPeek } from '../impact.js?v=249a1024';

let openers = {};
/** records.js registers its drawer openers here (avoids an import cycle). */
export function registerOpeners(o) { openers = o; }

const typeIcon = (t, cls = '') => h('span', { class: `t-ico t-${t} ${cls}`, html: icon(typeMeta(t).icon) });
const first = (name) => name.split(' ')[0];
const dueWord = (iso) => { const t = dueLabel(iso).t; return /^(Today|Tomorrow)$/.test(t) ? t.toLowerCase() : t; };

// =====================================================================
// Quick log
// =====================================================================
const OUTCOMES = {
  call: ['Left voicemail', 'No answer', 'Quoted', 'Order placed', 'Needs follow-up'],
  email: ['Sent quote', 'Sent promo', 'Sent price list', 'Replied'],
  text: ['Order ready', 'Sent ETA', 'Quick quote', 'Promo reminder'],
  visit: ['Walked the shop', 'Demo', 'Dropped off samples', 'Jobsite visit'],
  note: ['Credit approved', 'New buyer', 'Prefers text'],
};
const NEXT = [['', 'None'], [1, 'Tomorrow'], [3, '3 days'], [7, 'Next week'], [14, '2 weeks'], ['pick', 'Pick…']];

/**
 * Open the quick-log form.
 * opts: { accountId, contactId, type, taskId, note }
 */
export function openLog(opts = {}) {
  const task = opts.taskId ? get('tasks', opts.taskId) : null;
  const st = {
    type: opts.type || (task && task.type !== 'todo' ? task.type : 'call'),
    accountId: opts.accountId || (task && task.accountId) || '',
    contactId: opts.contactId || (task && task.contactId) || '',
    note: opts.note || '',
    at: nowStamp(), editTime: false,
    next: '', nextDate: addDays(todayISO(), 2), nextType: null, nextTitle: '', titleTouched: false,
  };
  if (st.contactId && !st.accountId) st.accountId = (get('contacts', st.contactId) || {}).accountId || '';
  const body = h('div', { class: 'log' });
  const noteIn = h('input', { class: 'input log-note', placeholder: 'What happened? One line is plenty', maxlength: 160, value: st.note, autocomplete: 'off' });
  noteIn.addEventListener('input', () => { st.note = noteIn.value; if (!st.titleTouched) syncTitle(); });
  noteIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  const titleIn = h('input', { class: 'input', placeholder: 'Next step', maxlength: 120 });
  titleIn.addEventListener('input', () => { st.nextTitle = titleIn.value; st.titleTouched = true; });
  titleIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });

  function defaultTitle() {
    const nt = st.nextType || st.type;
    const c = st.contactId ? get('contacts', st.contactId) : null;
    const who = c ? first(c.firstName) : '';
    const verb = { call: 'Call', email: 'Email', text: 'Text', visit: 'Visit', todo: 'Follow up with', note: 'Follow up with' }[nt] || 'Follow up with';
    const about = st.note && !/^(left voicemail|no answer)$/i.test(st.note) ? ` — ${st.note}` : st.note ? ' back' : '';
    return `${verb} ${who}${about}`.replace(/\s+/g, ' ').trim();
  }
  function syncTitle() { st.nextTitle = defaultTitle(); titleIn.value = st.nextTitle; }

  function whoBlock() {
    const c = st.contactId ? get('contacts', st.contactId) : null;
    const a = st.accountId ? get('accounts', st.accountId) : null;
    if (a) {
      const cons = contactsFor(a.id);
      const sel = h('select', { class: 'input who-contact' }, h('option', { value: '' }, '— Account only —'), cons.map((x) => h('option', { value: x.id, selected: x.id === st.contactId ? true : null }, `${fullName(x)} · ${x.title || ''}`)));
      sel.onchange = () => { st.contactId = sel.value; if (!st.titleTouched) syncTitle(); };
      return h('div', { class: 'who-picked' }, avatar(a.name), h('div', { class: 'who-a' }, h('b', null, a.name), h('span', { class: 'faint' }, `${a.city} · ${a.owner}`)), sel,
        h('button', { type: 'button', class: 'btn ghost sm icon', title: 'Change', onclick: () => { st.accountId = ''; st.contactId = ''; render(); setTimeout(() => body.querySelector('.who-search input')?.focus(), 10); } }, ic('x')));
    }
    const q = h('input', { class: 'input', placeholder: 'Who? Search a contact or account…', autocomplete: 'off' });
    const list = h('div', { class: 'who-results' });
    const run = () => {
      const t = q.value.trim().toLowerCase();
      list.replaceChildren();
      if (!t) return;
      const words = t.split(/\s+/);
      const hit = (s) => words.every((w) => s.toLowerCase().includes(w));
      const cons = db.contacts.filter((x) => hit(`${fullName(x)} ${(accountOf(x) || {}).name || ''}`)).slice(0, 5);
      const accs = db.accounts.filter((x) => hit(x.name)).slice(0, 4);
      cons.forEach((x) => list.append(h('button', { type: 'button', class: 'who-opt', onclick: () => { st.contactId = x.id; st.accountId = x.accountId; render(); noteIn.focus(); } }, avatar(fullName(x), 'round sm'), h('span', null, h('b', null, fullName(x)), h('span', { class: 'faint' }, ` · ${(accountOf(x) || {}).name || ''}`)))));
      accs.forEach((x) => list.append(h('button', { type: 'button', class: 'who-opt', onclick: () => { st.accountId = x.id; st.contactId = (contactsFor(x.id)[0] || {}).id || ''; render(); noteIn.focus(); } }, avatar(x.name, 'sm'), h('span', null, h('b', null, x.name), h('span', { class: 'faint' }, ` · ${x.city}`)))));
    };
    q.addEventListener('input', run);
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const f = list.querySelector('.who-opt'); f && f.click(); } });
    return h('div', { class: 'who-search' }, q, list);
  }

  function render() {
    const nextOn = st.next !== '';
    body.replaceChildren(...[
      task ? h('div', { class: 'log-task' }, ic('checksq'), 'Completes to-do: ', h('b', null, task.title)) : null,
      h('div', { class: 'log-types', role: 'radiogroup' }, ACTIVITY_TYPES.map((t, i) => h('button', { type: 'button', class: 'log-type' + (st.type === t.id ? ' on' : ''), onclick: () => { st.type = t.id; render(); noteIn.focus(); } },
        h('span', { style: 'display:contents', html: icon(t.icon) }), t.label, h('kbd', null, String(i + 1))))),
      whoBlock(),
      h('div', { class: 'log-row' },
        h('div', { class: 'log-note-wrap' }, noteIn, micButton(noteIn, { title: 'Dictate the note' })),
        st.editTime
          ? (() => { const i = h('input', { class: 'input', type: 'datetime-local', value: st.at, style: 'width:auto' }); i.onchange = () => { st.at = i.value || st.at; }; return i; })()
          : h('button', { type: 'button', class: 'btn when', title: 'Change date/time', onclick: () => { st.editTime = true; render(); } }, ic('clock'), 'Now · ' + fmtTime(st.at))),
      h('div', { class: 'quick-outs' }, (OUTCOMES[st.type] || []).map((o) => h('button', { type: 'button', onclick: () => { noteIn.value = st.note = st.note && !Object.values(OUTCOMES).flat().includes(st.note) ? `${o} — ${st.note}` : o; if (!st.titleTouched) syncTitle(); noteIn.focus(); } }, o))),
      h('div', { class: 'log-next' },
        h('div', { class: 'lbl' }, ic('calendar'), 'Next to-do'),
        h('div', { class: 'next-chips' }, NEXT.map(([v, l]) => h('button', { type: 'button', class: String(st.next) === String(v) ? 'on' : '', onclick: () => { st.next = v; if (v !== '' && !st.titleTouched) st.nextTitle = defaultTitle(); render(); if (v !== '') titleIn.focus(); } }, l))),
        nextOn ? h('div', { class: 'next-detail' },
          st.next === 'pick' ? (() => { const d = h('input', { class: 'input', type: 'date', value: st.nextDate, style: 'width:auto' }); d.onchange = () => { st.nextDate = d.value; }; return d; })() : null,
          h('div', { class: 'seg next-type' }, TASK_TYPES.map((t) => h('button', { type: 'button', title: t.label, class: (st.nextType || (st.type === 'note' ? 'todo' : st.type)) === t.id ? 'on' : '', onclick: () => { st.nextType = t.id; if (!st.titleTouched) syncTitle(); render(); }, html: icon(t.icon) }))),
          (() => { titleIn.value = st.nextTitle; return titleIn; })()) : null),
      h('div', { class: 'form-actions' },
        h('span', { class: 'faint hint-keys' }, h('kbd', null, 'Enter'), ' save · ', h('kbd', null, '1–5'), ' type'),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => m.close() }, 'Cancel'),
        h('button', { type: 'button', class: 'btn primary', onclick: save }, ic('check'), task ? 'Log & complete' : 'Log ' + typeMeta(st.type).label.toLowerCase()))].filter(Boolean));
  }

  function save() {
    if (!st.accountId) { toast('Pick who this was with', 'x'); body.querySelector('.who-search input')?.focus(); return; }
    const a = get('accounts', st.accountId);
    const act = create('activities', { type: st.type, at: st.at.length === 16 ? st.at : nowStamp(), accountId: st.accountId, contactId: st.contactId, owner: a ? a.owner : me(), note: st.note.trim() || typeMeta(st.type).label });
    if (task) update('tasks', task.id, { done: true, doneAt: act.at, activityId: act.id });
    let nextMsg = '';
    if (st.next !== '') {
      const due = st.next === 'pick' ? st.nextDate : addDays(todayISO(), Number(st.next));
      const t = create('tasks', { title: (st.nextTitle || defaultTitle()).trim(), type: st.nextType || (st.type === 'note' ? 'todo' : st.type), due, accountId: st.accountId, contactId: st.contactId, owner: a ? a.owner : me(), done: false });
      nextMsg = ` · next: ${dueWord(t.due)}`;
    }
    m.close();
    toast(`${typeMeta(st.type).label} logged${nextMsg}`, typeMeta(st.type).icon, { label: 'Undo', run: () => { remove('activities', act.id); if (task) update('tasks', task.id, { done: false, doneAt: null, activityId: null }); } });
  }

  render();
  const m = openModal(task ? 'Complete to-do' : 'Log activity', body, { wide: true });
  m.box.classList.add('log-modal');
  m.box.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); save(); }
      return;
    }
    const n = Number(e.key);
    if (n >= 1 && n <= ACTIVITY_TYPES.length) { st.type = ACTIVITY_TYPES[n - 1].id; render(); }
  });
  setTimeout(() => (st.accountId ? noteIn : body.querySelector('.who-search input'))?.focus(), 40);
  return m;
}

// =====================================================================
// To-dos
// =====================================================================
export function completeTask(t) {
  const a = get('accounts', t.accountId);
  const act = create('activities', { type: t.type === 'todo' ? 'note' : t.type, at: nowStamp(), accountId: t.accountId, contactId: t.contactId, owner: t.owner || (a ? a.owner : me()), note: `Done: ${t.title}` });
  update('tasks', t.id, { done: true, doneAt: act.at, activityId: act.id });
  toast('Done', 'check', { label: 'Undo', run: () => { remove('activities', act.id); update('tasks', t.id, { done: false, doneAt: null, activityId: null }); } });
}
function snooze(t, days) {
  const base = t.due < todayISO() ? todayISO() : t.due;
  update('tasks', t.id, { due: addDays(base, days) });
  toast(`Moved to ${dueWord(addDays(base, days))}`, 'clock');
}

export function taskRow(t, { showAccount = true } = {}) {
  const a = accountOf(t);
  const c = t.contactId ? get('contacts', t.contactId) : null;
  const due = dueLabel(t.due);
  return h('div', { class: 'task d-' + due.k },
    h('button', { class: 'tcheck', title: 'Mark done', onclick: (e) => { e.stopPropagation(); completeTask(t); }, html: icon('square') }),
    typeIcon(t.type),
    h('div', { class: 'tmain', onclick: () => (c ? openers.contact(c.id) : a && openers.account(a.id)) },
      h('div', { class: 'tt' }, t.title),
      showAccount ? h('div', { class: 'ts' }, [c ? fullName(c) : null, a ? a.name : null].filter(Boolean).join(' · ')) : (c ? h('div', { class: 'ts' }, fullName(c)) : null)),
    h('span', { class: 'tdue' }, due.t),
    h('div', { class: 'tacts' },
      h('button', { class: 'btn sm', title: 'Log what happened and complete', onclick: () => openLog({ taskId: t.id }) }, 'Log'),
      h('button', { class: 'btn ghost sm', title: 'Push 1 day', onclick: () => snooze(t, 1) }, '+1d'),
      h('button', { class: 'btn ghost sm', title: 'Push 1 week', onclick: () => snooze(t, 7) }, '+1w')));
}

// =====================================================================
// Timeline (activities, optionally with orders)
// =====================================================================
export function timeline(acts, { orders = [], showAccount = false, limit = 40 } = {}) {
  const items = [
    ...acts.map((x) => ({ kind: 'act', at: x.at, x })),
    ...orders.map((o) => ({ kind: 'order', at: o.date + 'T12:00', o })),
  ].sort((p, q) => (p.at < q.at ? 1 : -1)).slice(0, limit);
  if (!items.length) return h('div', { class: 'faint', style: 'padding:6px 0' }, 'Nothing logged yet.');
  return h('div', { class: 'timeline' }, items.map((it) => {
    if (it.kind === 'order') {
      const n = it.o.items.reduce((s, x) => s + x.qty, 0);
      return h('div', { class: 'tl tl-order' }, h('span', { class: 't-ico t-order', html: icon('cart') }),
        h('div', { class: 'tl-body' }, h('div', { class: 'tl-head' }, h('b', null, `Order ${it.o.invoice}`), h('span', { class: 'faint' }, fmtDate(it.o.date, false))),
          h('div', { class: 'tl-note' }, `${money2(orderTotal(it.o))} · ${n} unit${n > 1 ? 's' : ''}`)));
    }
    const x = it.x;
    const c = x.contactId ? get('contacts', x.contactId) : null;
    const a = showAccount ? accountOf(x) : null;
    return h('div', { class: 'tl' }, typeIcon(x.type),
      h('div', { class: 'tl-body' },
        h('div', { class: 'tl-head' }, h('b', null, typeMeta(x.type).label), c ? h('span', null, ' · ' + fullName(c)) : null, a ? h('span', { class: 'muted' }, ' · ' + a.name) : null, h('span', { class: 'faint tl-when' }, fmtWhen(x.at)), h('span', { class: 'rep', title: x.owner }, initialsOf(x.owner))),
        x.note ? h('div', { class: 'tl-note' }, x.note) : null));
  }));
}
const initialsOf = (n = '') => n.split(' ').map((w) => w[0]).join('').slice(0, 2);

// =====================================================================
// Quick add: "Call Kara at Ridgeline Friday about the compressor quote"
// =====================================================================
const GENERIC = new Set(['electric', 'electrical', 'contractors', 'construction', 'plumbing', 'heating', 'services', 'service', 'group', 'company', 'builders', 'roofing', 'landscape', 'lawn', 'mechanical', 'auto', 'care', 'repair', 'fabrication', 'metalworks', 'steel', 'industries', 'manufacturing', 'painting', 'concrete', 'masonry', 'remodeling', 'carpentry', 'properties', 'property', 'management', 'farms', 'family', 'collision', 'body', 'shop', 'excavating', 'fleet', 'diesel', 'truck', 'trailer', 'power', 'light', 'sons', 'the', 'and', 'co.', 'garage', 'exteriors', 'comfort', 'systems', 'home', 'improvement', 'renovations', 'woodworks', 'finishes', 'coatings', 'site', 'development', 'earthworks', 'outdoor', 'grounds', 'residential', 'realty', 'precision', 'products', 'components', 'acres', 'grain', 'livestock', 'township', 'county', 'village', 'public', 'works', 'schools', 'facilities', 'academy', 'city', 'local', 'maintenance', 'engineer\'s', 'dept.', 'center', 'automotive', 'flatwork', 'iron', 'welding']);
const DOWS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
export function parseQuickAdd(text) {
  const raw = text.trim();
  let t = ' ' + raw.toLowerCase() + ' ';
  const today = todayISO();
  let due = null;
  const cut = (re, fn) => { const m = t.match(re); if (m) { due = fn(m); t = t.replace(m[0], ' '); } };
  cut(/\b(today|tonight|eod)\b/, () => today);
  if (!due) cut(/\b(tomorrow|tmrw|tmr)\b/, () => addDays(today, 1));
  if (!due) cut(/\bnext week\b/, () => addDays(today, 7));
  if (!due) cut(/\bin (\d+|a|one|two|three) (day|week)s?\b/, (m) => addDays(today, ({ a: 1, one: 1, two: 2, three: 3 }[m[1]] || Number(m[1])) * (m[2] === 'week' ? 7 : 1)));
  if (!due) cut(/\b(?:on |this |next )?(sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat)(?:day)?\b/, (m) => {
    const idx = DOWS.findIndex((d) => d.startsWith(m[1].slice(0, 3)));
    const cur = parseDate(today).getDay();
    return addDays(today, ((idx - cur + 7) % 7) || 7);
  });
  if (!due) cut(/\b(\d{1,2})\/(\d{1,2})\b/, (m) => { const y = Number(today.slice(0, 4)); let d = toISO(new Date(y, Number(m[1]) - 1, Number(m[2]))); if (d < today) d = toISO(new Date(y + 1, Number(m[1]) - 1, Number(m[2]))); return d; });
  const type = /^\s*(call|phone|ring)\b/.test(t) ? 'call' : /^\s*(email|e-mail|send)\b/.test(t) ? 'email' : /^\s*(text|txt|sms)\b/.test(t) ? 'text' : /^\s*(visit|stop by|drop (?:off|by)|demo|swing by)\b/.test(t) ? 'visit' : 'todo';
  // who: an account whose distinctive word appears, then a contact first name
  let account = null, contact = null, best = 0;
  for (const a of db.accounts) {
    const words = a.name.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !GENERIC.has(w));
    const score = words.filter((w) => t.includes(' ' + w.replace(/'s$/, ''))).length;
    if (score > best) { best = score; account = a; }
  }
  const pool = account ? contactsFor(account.id) : db.contacts.filter((c) => mine((accountOf(c) || {}).owner));
  const byFirst = pool.filter((c) => new RegExp(`\\b${c.firstName.toLowerCase()}\\b`).test(t));
  if (byFirst.length === 1 || (account && byFirst.length)) contact = byFirst[0];
  if (contact && !account) account = accountOf(contact);
  const title = raw.replace(/\s+/g, ' ');
  return { title: title.charAt(0).toUpperCase() + title.slice(1), type, due: due || addDays(today, 1), dueSet: !!due, account, contact };
}

// =====================================================================
// Today: my to-dos + my alerts
// =====================================================================
export function todayView(root) {
  const page = h('div', { class: 'page today' });
  root.append(page);
  let showAllAlerts = {};
  let doneOpen = false;

  function render() {
    const who = me();
    const today = todayISO();
    const tasks = db.tasks.filter((t) => !t.done && mine(t.owner)).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
    const groups = [
      ['Overdue', tasks.filter((t) => t.due < today), 'over'],
      ['Today', tasks.filter((t) => t.due === today), 'today'],
      ['Tomorrow', tasks.filter((t) => t.due === addDays(today, 1)), 'soon'],
      ['This week', tasks.filter((t) => t.due > addDays(today, 1) && t.due <= addDays(today, 6)), 'week'],
      ['Later', tasks.filter((t) => t.due > addDays(today, 6)), 'later'],
    ];
    const alerts = openAlerts(who);
    const byTag = new Map();
    for (const al of alerts) { const l = byTag.get(al.tag.id) || []; l.push(al); byTag.set(al.tag.id, l); }
    const weekAgo = addDays(today, -6);
    const myActs = db.activities.filter((x) => mine(x.owner));
    const week = myActs.filter((x) => x.at.slice(0, 10) >= weekAgo);
    const todays = myActs.filter((x) => x.at.slice(0, 10) === today);
    const doneToday = db.tasks.filter((t) => t.done && mine(t.owner) && (t.doneAt || '').slice(0, 10) === today);
    const days = [...Array(7)].map((_, i) => addDays(today, i - 6));
    const perDay = days.map((d) => week.filter((x) => x.at.slice(0, 10) === d).length);
    const maxDay = Math.max(1, ...perDay);

    // quick add
    const qa = h('input', { class: 'input', placeholder: 'Add a to-do — “Call Kara at Ridgeline Friday about the quote”', autocomplete: 'off' });
    const qaPrev = h('div', { class: 'qa-prev' });
    const preview = () => {
      const v = qa.value.trim();
      if (!v) { qaPrev.replaceChildren(); return; }
      const p = parseQuickAdd(v);
      qaPrev.replaceChildren(...[typeIcon(p.type), h('span', { class: 'chip' }, ic('calendar'), dueLabel(p.due).t, p.dueSet ? null : h('span', { class: 'faint' }, ' (default)')),
        p.account ? h('span', { class: 'chip' }, ic('building'), p.account.name) : h('span', { class: 'chip warn' }, 'No account matched'),
        p.contact ? h('span', { class: 'chip' }, ic('user'), fullName(p.contact)) : null, h('span', { class: 'faint' }, 'Enter to add')].filter(Boolean));
    };
    qa.addEventListener('input', debounce(preview, 60));
    qa.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !qa.value.trim()) return;
      const p = parseQuickAdd(qa.value);
      create('tasks', { title: p.title, type: p.type, due: p.due, accountId: p.account ? p.account.id : '', contactId: p.contact ? p.contact.id : '', owner: p.account ? p.account.owner : (who === 'all' ? REPS[0] : who), done: false });
      toast(`To-do added · ${dueWord(p.due)}`, 'checksq');
      setTimeout(() => page.querySelector('.qa input')?.focus(), 20);
    });

    const repSeg = h('div', { class: 'seg rep-seg' }, [...REPS.map((r) => [r, first(r)]), ['all', 'Everyone']].map(([v, l]) => h('button', { class: who === v ? 'on' : '', onclick: () => setMe(v) }, l)));
    const d = new Date();
    const showBrief = !briefingSeen();
    const brief = showBrief ? h('div', { class: 'brief-banner' },
      h('span', { class: 'bb-ico', html: icon('news') }),
      h('div', { class: 'bb-txt' }, h('b', null, `Your weekly briefing for the week of ${fmtDate(weekStart(), false)} is ready`),
        h('span', null, `Last week's numbers, what changed in your book, and ${priorities(who, 5).length} accounts worth a call — with what to ask.`)),
      h('a', { class: 'btn primary sm', href: '#/briefing' }, 'Read it'),
      h('button', { class: 'btn ghost sm icon', title: 'Hide until next week', onclick: () => { markBriefingSeen(); render(); } }, ic('x'))) : null;
    const ip = impactPeek(who);
    const impact = h('a', { class: 'impact-banner', href: '#/impact' },
      h('span', { class: 'ib-bolt', html: icon('bolt') }),
      h('span', { class: 'ib-txt' },
        h('span', { class: 'ib-kicker' }, 'Impact 10', h('i', null, ip.left ? (ip.round ? `${ip.left} left in round ${ip.round}` : `${ip.left} moves ready`) : 'Round done')),
        ip.next ? h('b', null, ip.next.title) : h('b', null, 'Get your next ten moves'),
        h('span', null, ip.next ? ip.next.why[0] : 'Ranked by what’s at stake, with the reason for each one.')),
      h('span', { class: 'ib-go' }, ip.round ? 'Keep going' : 'Start', ic('arrow')));
    page.replaceChildren(...[impact, brief,
      h('div', { class: 'today-head' },
        h('div', null,
          h('div', { class: 'eyebrow' }, d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })),
          h('h2', { class: 'display' }, who === 'all' ? 'Team queue' : `${greeting()}, ${first(who)}`)),
        h('div', { class: 'spacer' }),
        repSeg,
        h('button', { class: 'btn primary', onclick: () => openLog() }, ic('log'), 'Log activity', h('kbd', null, 'L'))),
      h('div', { class: 'stat-strip' },
        stat('Overdue', groups[0][1].length, 'over'),
        stat('Due today', groups[1][1].length, 'today'),
        stat('Alerts', alerts.length, 'alert'),
        h('div', { class: 'stat wide' }, h('div', { class: 'l' }, 'Touches · last 7 days'),
          h('div', { class: 'v' }, week.length, h('small', null, ` · ${todays.length} today`)),
          h('div', { class: 'week-bars' }, perDay.map((n, i) => h('i', { title: `${fmtDate(days[i], false)}: ${n}`, style: `height:${Math.max(8, (n / maxDay) * 100)}%`, class: i === 6 ? 'now' : '' }))))),
      h('div', { class: 'today-grid' },
        h('section', { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h3', null, ic('checksq'), 'To-do'), h('span', { class: 'faint' }, `${tasks.length} open`)),
          h('div', { class: 'qa' }, ic('plus'), qa, micButton(qa, { title: 'Say the to-do' })), qaPrev,
          tasks.length ? groups.filter((g) => g[1].length).map(([label, list, k]) => h('div', { class: 'tgroup g-' + k },
            h('div', { class: 'tg-head' }, label, h('span', null, list.length)),
            list.map((t) => taskRow(t)))) : h('div', { class: 'empty' }, h('b', null, 'All clear'), 'Nothing on your list. Add one above or log an activity with a next step.'),
          doneToday.length ? h('div', { class: 'tgroup g-done' },
            h('button', { class: 'tg-head as-btn', onclick: () => { doneOpen = !doneOpen; render(); } }, `Done today`, h('span', null, doneToday.length), ic(doneOpen ? 'down' : 'chevron')),
            doneOpen ? doneToday.map((t) => h('div', { class: 'task done' }, h('span', { class: 'tcheck on', html: icon('checksq') }), typeIcon(t.type), h('div', { class: 'tmain' }, h('div', { class: 'tt' }, t.title), h('div', { class: 'ts' }, (accountOf(t) || {}).name || '')), h('span', { class: 'tdue' }, fmtTime(t.doneAt || '')))) : null) : null),
        h('section', { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h3', null, ic('bell'), 'Alerts'), h('span', { class: 'faint' }, 'from tag rules'), h('a', { class: 'link', href: '#/tags' }, 'Manage tags')),
          alerts.length ? [...byTag.entries()].map(([tagId, list]) => {
            const tag = list[0].tag;
            const shown = showAllAlerts[tagId] ? list : list.slice(0, 4);
            return h('div', { class: 'agroup' },
              h('div', { class: 'ag-head' }, tagChip(tag), h('span', { class: 'faint' }, tag.about || ''), h('span', { class: 'n' }, list.length)),
              shown.map((al) => alertRow(al)),
              list.length > shown.length ? h('button', { class: 'more-btn', onclick: () => { showAllAlerts[tagId] = true; render(); } }, `Show ${list.length - shown.length} more`) : null);
          }) : h('div', { class: 'empty' }, h('b', null, 'No alerts'), 'Nothing new from your tag rules.'))),
      h('section', { class: 'panel', style: 'margin-top:16px' },
        h('div', { class: 'panel-head' }, h('h3', null, ic('activity'), 'Logged recently'), h('a', { class: 'link', href: '#/activity' }, 'Open activity log')),
        timeline(myActs.slice(0, 200).filter((x) => x.at.slice(0, 10) >= addDays(today, -2)), { showAccount: true, limit: 12 }))].filter(Boolean));
  }

  function alertRow(al) {
    const a = al.row.account;
    const m = metrics(a);
    return h('div', { class: 'alert-row' },
      avatar(a.name, 'sm'),
      h('div', { class: 'ar-main', onclick: () => openers.account(a.id) },
        h('div', { class: 'ar-t' }, a.name, h('span', { class: 'faint' }, ` · ${a.city}`)),
        h('div', { class: 'ar-why' }, (al.row.why || []).join(' · ') || al.tag.name)),
      h('span', { class: 'ar-spend', title: 'Last 12 months' }, moneyK(m.spend12)),
      h('div', { class: 'ar-acts' },
        h('button', { class: 'btn sm', title: 'Log a call/email about this', onclick: () => { resolveAlert(al.key, 'handled'); openLog({ accountId: a.id, contactId: (contactsFor(a.id)[0] || {}).id }); } }, 'Log'),
        h('button', { class: 'btn ghost sm', title: 'Make it a to-do for tomorrow', onclick: () => {
          const c = contactsFor(a.id)[0];
          create('tasks', { title: `${al.tag.name}: ${(al.row.why || [])[0] || 'check in'}`, type: 'call', due: addDays(todayISO(), 1), accountId: a.id, contactId: c ? c.id : '', owner: a.owner, done: false });
          resolveAlert(al.key, 'tasked'); toast('Added to tomorrow', 'checksq');
        } }, '+ To-do'),
        h('button', { class: 'btn ghost sm icon', title: 'Dismiss', onclick: () => { resolveAlert(al.key); toast('Alert dismissed', 'x', { label: 'Undo', run: () => reopenAlert(al.key) }); } }, ic('x'))));
  }
  const stat = (l, v, k) => h('div', { class: 'stat s-' + k }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v));
  render();
  return { refresh: render };
}
function greeting() { const hr = new Date().getHours(); return hr < 12 ? 'Morning' : hr < 17 ? 'Afternoon' : 'Evening'; }

// =====================================================================
// Activity log
// =====================================================================
export function activityView(root) {
  let type = 'all', range = 30, rep = me(), q = '';
  const host = h('div');
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Search notes, people, accounts…' });
  search.addEventListener('input', debounce(() => { q = search.value.trim().toLowerCase(); render(); }, 80));
  const page = h('div', { class: 'page' },
    h('div', { class: 'toolbar' },
      h('div', { class: 'search' }, ic('search'), search),
      seg([['all', 'All'], ...ACTIVITY_TYPES.map((t) => [t.id, t.label])], () => type, (v) => { type = v; render(); }),
      seg([[7, '7d'], [30, '30d'], [90, '90d'], [0, 'All']], () => range, (v) => { range = v; render(); }),
      (() => { const s = h('select', { class: 'input', style: 'width:auto;height:34px' }, h('option', { value: 'all' }, 'All reps'), REPS.map((r) => h('option', { value: r, selected: r === rep ? true : null }, r))); s.onchange = () => { rep = s.value; render(); }; return s; })(),
      h('div', { class: 'spacer' }),
      h('button', { class: 'btn primary', onclick: () => openLog() }, ic('log'), 'Log activity')),
    host);
  root.append(page);
  function render() {
    const today = todayISO();
    const from = range ? addDays(today, -(range - 1)) : '0000';
    const inRange = db.activities.filter((x) => x.at.slice(0, 10) >= from && (rep === 'all' || x.owner === rep));
    const list = inRange.filter((x) => (type === 'all' || x.type === type) && (!q || `${x.note} ${(get('contacts', x.contactId) && fullName(get('contacts', x.contactId))) || ''} ${(accountOf(x) || {}).name || ''}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.at < b.at ? 1 : -1));
    // touches by rep (for the range) — one bar per rep, split by type
    const reps = REPS.map((r) => ({ r, by: ACTIVITY_TYPES.map((t) => db.activities.filter((x) => x.owner === r && x.type === t.id && x.at.slice(0, 10) >= from).length) }));
    const maxRep = Math.max(1, ...reps.map((x) => x.by.reduce((s, n) => s + n, 0)));
    const byDay = new Map();
    for (const x of list.slice(0, 300)) { const d = x.at.slice(0, 10); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(x); }
    host.replaceChildren(
      h('div', { class: 'act-summary' },
        h('div', { class: 'type-counts' }, ACTIVITY_TYPES.map((t) => h('div', { class: 'tc' }, typeIcon(t.id), h('b', null, inRange.filter((x) => x.type === t.id).length), h('span', null, t.label + 's')))),
        h('div', { class: 'rep-bars' }, h('div', { class: 'lbl' }, `Touches by rep · ${range ? 'last ' + range + ' days' : 'all time'}`),
          reps.map(({ r, by }) => h('div', { class: 'rb-row' + (rep === r ? ' on' : ''), onclick: () => { rep = rep === r ? 'all' : r; render(); } },
            h('span', { class: 'rb-n' }, r),
            h('div', { class: 'rb-track' }, by.map((n, i) => n ? h('i', { class: 't-' + ACTIVITY_TYPES[i].id, style: `width:${(n / maxRep) * 100}%`, title: `${ACTIVITY_TYPES[i].label}s: ${n}` }) : null)),
            h('b', null, by.reduce((s, n) => s + n, 0)))),
          h('div', { class: 'rb-legend' }, ACTIVITY_TYPES.map((t) => h('span', null, h('i', { class: 't-' + t.id }), t.label))))),
      list.length ? h('div', { class: 'daylog' }, [...byDay.entries()].map(([d, xs]) => h('div', { class: 'day' },
        h('div', { class: 'day-h' }, d === today ? 'Today' : d === addDays(today, -1) ? 'Yesterday' : parseDate(d).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }), h('span', null, xs.length)),
        xs.map((x) => {
          const c = x.contactId ? get('contacts', x.contactId) : null;
          const a = accountOf(x);
          return h('div', { class: 'log-line', onclick: () => (c ? openers.contact(c.id) : a && openers.account(a.id)) },
            h('span', { class: 'll-time' }, fmtTime(x.at)), typeIcon(x.type),
            h('div', { class: 'll-who' }, h('b', null, c ? fullName(c) : a ? a.name : '—'), a && c ? h('span', { class: 'faint' }, a.name) : null),
            h('div', { class: 'll-note' }, x.note),
            h('span', { class: 'rep', title: x.owner }, initialsOf(x.owner)));
        }))), list.length > 300 ? h('div', { class: 'faint', style: 'padding:10px' }, `Showing the latest 300 of ${list.length}.`) : null)
        : h('div', { class: 'empty' }, h('b', null, 'Nothing logged'), 'Try a wider date range or another rep.'));
  }
  render();
  return { refresh: render };
}
function seg(options, cur, set) {
  return h('div', { class: 'seg' }, options.map(([v, l]) => h('button', { class: cur() === v ? 'on' : '', onclick: (e) => { set(v); [...e.currentTarget.parentNode.children].forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } }, l)));
}
export { typeIcon };
