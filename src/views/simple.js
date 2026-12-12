// Simple mode: one focused feed, like the notification screen on a phone.
// It merges a rep's due to-dos, tag alerts and "worth a call" accounts into
// cards that each say what to do, why, and what to ask — with one-tap actions.
import { h, ic, icon, toast, todayISO, addDays, daysBetween, dueLabel, fmtDate, fmtWhen, moneyK } from '../ui.js';
import { db, get, create, update, remove, me, setMe, mine, fullName, accountOf, contactsFor, metrics, nowStamp, sortedOrders } from '../data.js';
import { REPS } from '../config.js';
import { openAlerts, resolveAlert, reopenAlert } from '../tags.js';
import { priorities } from '../insights.js';
import { openLog, completeTask } from './activity.js';

const LATER_KEY = 'ironside-later';
const first = (s = '') => s.split(' ')[0];
const talkDay = (at) => { const d = daysBetween(at.slice(0, 10), todayISO()); return d === 0 ? 'today' : d === 1 ? 'yesterday' : fmtDate(at.slice(0, 10), false); };
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayName = (iso) => { const d = daysBetween(todayISO(), iso); return d === 1 ? 'tomorrow' : d < 7 ? DOW[new Date(iso + 'T12:00').getDay()] : fmtDate(iso, false); };

// accounts the rep pushed to later (until a date)
function laterMap() { try { return JSON.parse(localStorage.getItem(LATER_KEY)) || {}; } catch { return {}; } }
function setLater(accountId, until) { const m = laterMap(); if (until) m[accountId] = until; else delete m[accountId]; localStorage.setItem(LATER_KEY, JSON.stringify(m)); }
const isLater = (accountId) => { const u = laterMap()[accountId]; return u && u > todayISO(); };

// keep one line per fact: the same % or the same "first X" said twice is dropped
function dedupe(lines) {
  const seen = new Set();
  return lines.filter((l) => {
    const keys = [...(l.match(/\d+%/g) || []), ...[...l.matchAll(/First ([A-Z][\w&]*)/g)].map((m) => 'first:' + m[1].toLowerCase())];
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });
}
function bestContact(a, preferId) {
  const cons = contactsFor(a.id);
  return (preferId && cons.find((c) => c.id === preferId)) || cons.find((c) => /owner|purchas|buyer|manager/i.test(c.title || '')) || cons[0] || null;
}
function lastTalk(accountId) {
  return db.activities.filter((x) => x.accountId === accountId).sort((p, q) => (p.at < q.at ? 1 : -1))[0] || null;
}

/** Build the feed: due to-dos first, then accounts worth a call, then what's coming up. */
export function buildFeed(who = me()) {
  const today = todayISO();
  const open = db.tasks.filter((t) => !t.done && mine(t.owner)).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
  const pri = new Map(priorities(who, 60).map((p) => [p.account.id, p]));
  const alertsBy = new Map();
  for (const al of openAlerts(who)) { const l = alertsBy.get(al.row.account.id) || []; l.push(al); alertsBy.set(al.row.account.id, l); }

  const now = open.filter((t) => t.due <= today).map((t) => {
    const a = accountOf(t);
    const p = a && pri.get(a.id);
    const alerts = (a && alertsBy.get(a.id)) || [];
    const why = [];
    for (const al of alerts) why.push(`${al.tag.name}: ${(al.row.why || [])[0] || al.tag.about || ''}`.replace(/: $/, ''));
    if (p) why.push(...p.reasons.filter((r) => !r.startsWith('Overdue to-do')));
    const lt = a && lastTalk(a.id);
    if (lt) why.push(`Last time (${talkDay(lt.at)}): “${lt.note}”`);
    if (!why.length && t.createdAt) why.push(`You set this up on ${fmtDate(t.createdAt, false)}`);
    return { kind: 'task', key: 't:' + t.id, t, a, c: t.contactId ? get('contacts', t.contactId) : a && bestContact(a), why: dedupe(why).slice(0, 3), ask: p ? p.asks[0] : null, alerts };
  });
  const covered = new Set(now.map((x) => x.a && x.a.id));
  const soonTask = new Set(open.filter((t) => t.due > today && t.due <= addDays(today, 2)).map((t) => t.accountId));

  const ids = new Set([...pri.keys(), ...alertsBy.keys()]);
  const calls = [];
  for (const id of ids) {
    if (covered.has(id) || soonTask.has(id) || isLater(id)) continue;
    const a = get('accounts', id);
    if (!a) continue;
    const p = pri.get(id);
    const alerts = alertsBy.get(id) || [];
    const why = [...(p ? p.reasons : []), ...alerts.map((al) => `${al.tag.name}: ${(al.row.why || [])[0] || al.tag.about || ''}`.replace(/: $/, ''))];
    const score = (p ? p.score : 0) + alerts.length * 3 + ({ A: 3, B: 1.5, C: 0 }[a.tier] || 0);
    const kindLabel = alerts.length ? alerts[0].tag.name : 'Worth a call';
    calls.push({ kind: 'call', key: 'a:' + id, a, c: bestContact(a, p && p.contact && p.contact.id), why: dedupe([...new Set(why)]).slice(0, 3), ask: p ? p.asks[0] : null, alerts, score, kindLabel });
  }
  calls.sort((x, y) => y.score - x.score);

  const soon = open.filter((t) => t.due > today && t.due <= addDays(today, 6));
  const doneToday = db.tasks.filter((t) => t.done && mine(t.owner) && (t.doneAt || '').slice(0, 10) === today).length
    + db.activities.filter((x) => mine(x.owner) && x.at.slice(0, 10) === today && !db.tasks.some((t) => t.activityId === x.id)).length;
  return { now, calls, soon, doneToday };
}

export function simpleView(root, { onDetailed }) {
  const page = h('div', { class: 'simple-page' });
  root.append(page);
  let showAllCalls = false;
  let soonOpen = false;
  const outcome = new Map(); // card key -> 'ask' while asking "how did it go?"
  const expanded = new Set();

  function render() {
    const who = me();
    const f = buildFeed(who);
    const calls = showAllCalls ? f.calls : f.calls.slice(0, 5);
    const left = f.now.length + calls.length;
    const pct = f.doneToday + left ? Math.round((f.doneToday / (f.doneToday + left)) * 100) : 100;
    const d = new Date();
    const hr = d.getHours();
    const greet = hr < 12 ? 'Morning' : hr < 17 ? 'Afternoon' : 'Evening';

    const repSel = h('select', { class: 'sp-rep', 'aria-label': 'Whose list', onchange: (e) => setMe(e.target.value) },
      [...REPS.map((r) => [r, r]), ['all', 'Whole team']].map(([v, l]) => h('option', { value: v, selected: v === who ? true : null }, l)));

    page.replaceChildren(...[
      h('header', { class: 'sp-head' },
        h('div', { class: 'sp-bar' },
          h('span', { class: 'sp-mark', html: MARK }), h('span', { class: 'sp-brand' }, 'IRONSIDE'),
          h('span', { class: 'sp-spacer' }), repSel,
          h('button', { class: 'sp-switch', onclick: onDetailed, title: 'Switch to the full CRM' }, ic('table'), 'Detailed')),
        h('div', { class: 'sp-date' }, d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })),
        h('h1', null, who === 'all' ? 'Team list' : `${greet}, ${first(who)}`),
        h('p', { class: 'sp-sum' }, left ? `${left} thing${left > 1 ? 's' : ''} to knock out. Start at the top.` : 'You’re all caught up.'),
        h('div', { class: 'sp-progress', role: 'img', 'aria-label': `${f.doneToday} done today, ${left} to go` },
          h('div', { class: 'sp-track' }, h('i', { style: `width:${pct}%` })),
          h('div', { class: 'sp-plabel' }, h('b', null, f.doneToday), ' done today', h('span', null, ' · '), h('b', null, left), ' to go'))),

      f.now.length ? section('Do now', f.now.length, 'Due today or overdue', f.now.map(card)) : null,
      calls.length ? section('Worth a call', f.calls.length, 'Picked for you — here’s why', [
        ...calls.map(card),
        f.calls.length > calls.length ? h('button', { class: 'sp-more', onclick: () => { showAllCalls = true; render(); } }, `Show ${f.calls.length - calls.length} more`) : null]) : null,
      !left ? h('div', { class: 'sp-clear' }, h('span', { class: 'sp-clear-ico', html: icon('check') }), h('b', null, 'All caught up'), h('span', null, 'Nothing needs you right now. Nice work.')) : null,

      f.soon.length ? h('section', { class: 'sp-sec sp-soon' },
        h('button', { class: 'sp-soon-head', onclick: () => { soonOpen = !soonOpen; render(); }, 'aria-expanded': soonOpen ? 'true' : 'false' },
          h('span', null, 'Coming up this week'), h('span', { class: 'sp-n' }, f.soon.length), ic(soonOpen ? 'up' : 'down')),
        soonOpen ? h('div', { class: 'sp-soon-list' }, f.soon.map(soonRow)) : null) : null,

      h('div', { class: 'sp-foot' },
        h('button', { class: 'sp-log', onclick: () => openLog() }, ic('plus'), 'Log a call, visit or note'),
        h('button', { class: 'sp-link', onclick: onDetailed }, 'Open the detailed CRM')),
    ].filter(Boolean));
  }

  const section = (title, n, sub, kids) => h('section', { class: 'sp-sec' },
    h('div', { class: 'sp-sec-head' }, h('h2', null, title), h('span', { class: 'sp-n' }, n), h('span', { class: 'sp-sub' }, sub)),
    h('div', { class: 'sp-cards' }, kids.filter(Boolean)));

  function card(it) {
    const { a, c } = it;
    const isTask = it.kind === 'task';
    const due = isTask ? dueLabel(it.t.due) : null;
    const phone = (c && c.phone) || (a && a.phone);
    const skipX = !isTask ? h('button', { class: 'nt-x', title: 'Not needed — remove for a week', 'aria-label': 'Not needed', onclick: () => skip(it) }, ic('x')) : null;
    const head = h('div', { class: 'nt-head' },
      h('span', { class: 'nt-app' }, h('span', { class: 'nt-ico', html: icon(isTask ? (it.t.type === 'todo' ? 'checksq' : { call: 'phone', email: 'mail', text: 'chat', visit: 'truck' }[it.t.type] || 'checksq') : it.alerts.length ? 'bell' : 'phone') }),
        isTask ? 'To-do' : it.kindLabel),
      h('span', { class: 'nt-when' + (due && due.k === 'over' ? ' over' : '') }, isTask ? (due.k === 'over' ? due.t.replace('d overdue', ' days late').replace(/^1 days/, '1 day') : 'Today') : a.tier === 'A' ? 'Top account' : ''), skipX);
    const title = isTask ? it.t.title : `Call ${c ? first(c.firstName) : ''} at ${a.name}`.replace('Call  at', 'Call');
    const whoLine = [c ? `${fullName(c)}${c.title ? ', ' + c.title : ''}` : null, isTask && a ? a.name : null].filter(Boolean).join(' · ');

    let acts;
    if (outcome.get(it.key)) {
      acts = h('div', { class: 'nt-outcome' },
        h('div', { class: 'nt-q' }, 'How did it go?'),
        h('div', { class: 'nt-chips' },
          ['Talked', 'Left voicemail', 'No answer'].map((o) => h('button', { onclick: () => logCall(it, o) }, o)),
          h('button', { class: 'ghost', onclick: () => { outcome.delete(it.key); render(); } }, 'Didn’t call')));
    } else {
      const callBtn = phone ? h('a', { class: 'nt-btn' + (isTask && it.t.type !== 'call' ? '' : ' primary'), href: 'tel:' + phone, onclick: () => setTimeout(() => { outcome.set(it.key, 1); render(); }, 300) }, ic('phone'), c ? `Call ${first(c.firstName)}` : 'Call') : null;
      const doneBtn = isTask ? h('button', { class: 'nt-btn' + (callBtn && it.t.type === 'call' ? '' : ' primary'), onclick: () => { completeTask(it.t); resolveAll(it); } }, ic('check'), 'Done') : null;
      const laterBtn = h('button', { class: 'nt-btn ghost', title: 'Move to tomorrow', onclick: () => later(it) }, ic('clock'), 'Tomorrow');
      acts = h('div', { class: 'nt-acts' }, ...(isTask && it.t.type !== 'call' ? [doneBtn, callBtn] : [callBtn, doneBtn]).filter(Boolean), laterBtn);
    }

    const open = expanded.has(it.key);
    const el = h('article', { class: `nt k-${it.kind}${due && due.k === 'over' ? ' late' : ''}`, 'data-key': it.key },
      h('div', { class: 'nt-swipe-l' }, ic('clock'), 'Tomorrow'),
      isTask ? h('div', { class: 'nt-swipe-r' }, ic('check'), 'Done') : null,
      h('div', { class: 'nt-body' },
        head,
        h('button', { class: 'nt-title', onclick: () => { open ? expanded.delete(it.key) : expanded.add(it.key); render(); }, 'aria-expanded': open ? 'true' : 'false' },
          h('span', null, title), ic(open ? 'up' : 'down')),
        whoLine ? h('div', { class: 'nt-who' }, whoLine) : null,
        it.why.length ? h('div', { class: 'nt-why' }, h('span', { class: 'nt-l' }, 'Why'), h('ul', null, it.why.map((w) => h('li', null, w)))) : null,
        it.ask ? h('div', { class: 'nt-ask' }, h('span', { class: 'nt-l' }, 'Ask'), h('q', null, it.ask)) : null,
        open && a ? about(a, c) : null,
        acts));
    swipe(el, it);
    return el;
  }

  function about(a, c) {
    const m = metrics(a);
    const lastOrder = sortedOrders(a)[0];
    const lt = lastTalk(a.id);
    const rows = [
      c && c.phone ? ['Phone', h('a', { href: 'tel:' + c.phone }, c.phone)] : null,
      ['Buys', m.categories.slice(0, 3).map((x) => x.key).join(', ') || '—'],
      ['Spend', `${moneyK(m.spend12)} in the last year`],
      lastOrder ? ['Last order', `${fmtDate(lastOrder.date, false)} · ${m.daysSince} day${m.daysSince === 1 ? '' : 's'} ago`] : null,
      lt ? ['Last talk', `${fmtWhen(lt.at)} — ${lt.note}`] : null,
      c && c.notes ? ['Note', c.notes] : null,
    ].filter(Boolean);
    return h('dl', { class: 'nt-about' }, rows.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]),
      h('button', { class: 'nt-link', onclick: () => openLog({ accountId: a.id, contactId: c ? c.id : '' }) }, 'Log something else for this account'));
  }

  function soonRow(t) {
    const a = accountOf(t);
    return h('div', { class: 'sp-srow' },
      h('button', { class: 'sp-check', title: 'Done', 'aria-label': 'Mark done', onclick: () => completeTask(t), html: icon('square') }),
      h('div', { class: 'sp-smain' }, h('b', null, t.title), a ? h('span', null, a.name) : null),
      h('span', { class: 'sp-sday' }, dueLabel(t.due).t));
  }

  // ---------- actions ----------
  function resolveAll(it, status = 'handled') { for (const al of it.alerts || []) resolveAlert(al.key, status); }
  function logCall(it, result) {
    const { a, c } = it;
    outcome.delete(it.key);
    const act = create('activities', { type: 'call', at: nowStamp(), accountId: a.id, contactId: c ? c.id : '', owner: a.owner, note: result });
    const undo = [() => remove('activities', act.id)];
    if (it.kind === 'task') {
      if (result === 'Talked') { update('tasks', it.t.id, { done: true, doneAt: act.at, activityId: act.id }); undo.push(() => update('tasks', it.t.id, { done: false, doneAt: null, activityId: null })); }
      else { const prev = it.t.due; update('tasks', it.t.id, { due: addDays(todayISO(), 2) }); undo.push(() => update('tasks', it.t.id, { due: prev })); }
    } else if (result !== 'Talked') {
      const t = create('tasks', { title: `Try ${c ? first(c.firstName) : a.name} again`, type: 'call', due: addDays(todayISO(), 2), accountId: a.id, contactId: c ? c.id : '', owner: a.owner, done: false });
      undo.push(() => remove('tasks', t.id));
    }
    const keys = (it.alerts || []).map((al) => al.key);
    resolveAll(it);
    undo.push(() => keys.forEach(reopenAlert));
    toast(result === 'Talked' ? 'Call logged' : `Logged · we’ll remind you ${dayName(addDays(todayISO(), 2))}`, 'phone', { label: 'Undo', run: () => undo.reverse().forEach((f) => f()) });
  }
  function later(it) {
    if (it.kind === 'task') {
      const prev = it.t.due;
      update('tasks', it.t.id, { due: addDays(todayISO(), 1) });
      toast('Moved to tomorrow', 'clock', { label: 'Undo', run: () => update('tasks', it.t.id, { due: prev }) });
    } else {
      setLater(it.a.id, addDays(todayISO(), 1));
      render();
      toast('Back tomorrow', 'clock', { label: 'Undo', run: () => { setLater(it.a.id, null); render(); } });
    }
  }
  function skip(it) {
    const keys = (it.alerts || []).map((al) => al.key);
    resolveAll(it, 'dismissed');
    setLater(it.a.id, addDays(todayISO(), 7));
    render();
    toast('Removed for a week', 'x', { label: 'Undo', run: () => { keys.forEach(reopenAlert); setLater(it.a.id, null); render(); } });
  }

  // swipe left = tomorrow, swipe right = done (to-dos only), like phone notifications
  function swipe(el, it) {
    const body = el.querySelector('.nt-body');
    let x0 = null, y0 = 0, dx = 0, locked = null;
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || e.target.closest('button, a, select')) return; x0 = e.clientX; y0 = e.clientY; dx = 0; locked = null; });
    el.addEventListener('pointermove', (e) => {
      if (x0 == null) return;
      const mx = e.clientX - x0, my = e.clientY - y0;
      if (locked == null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) locked = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
      if (locked !== 'x') return;
      dx = it.kind === 'task' ? mx : Math.min(0, mx);
      body.style.transition = 'none';
      body.style.transform = `translateX(${dx}px)`;
      el.classList.toggle('sw-l', dx < -20); el.classList.toggle('sw-r', dx > 20);
    });
    const end = () => {
      if (x0 == null) return;
      x0 = null;
      body.style.transition = '';
      const w = el.offsetWidth * 0.35;
      if (locked === 'x' && dx < -w) { body.style.transform = 'translateX(-110%)'; setTimeout(() => later(it), 160); }
      else if (locked === 'x' && dx > w && it.kind === 'task') { body.style.transform = 'translateX(110%)'; setTimeout(() => { completeTask(it.t); resolveAll(it); }, 160); }
      else { body.style.transform = ''; el.classList.remove('sw-l', 'sw-r'); }
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  render();
  return { refresh: render };
}

const MARK = '<svg width="18" height="18" viewBox="0 0 32 32" aria-hidden="true"><path d="M4 4h24v6H19v12h9v6H4v-6h9V10H4z" fill="currentColor"/></svg>';
