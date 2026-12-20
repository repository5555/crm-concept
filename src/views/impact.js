// Impact 10: "what should I be doing right now, and why?"
// Ten ranked moves at a time. Each card says what to do, why it's on the
// list, what we're trying to accomplish, and what to say. Finish the ten and
// the next ten are lined up. Ranking lives in ../impact.js.
import { h, ic, icon, toast, todayISO, addDays, daysBetween, fmtDate, fmtWhen, moneyK } from '../ui.js?v=cc7bb090';
import { db, get, create, update, remove, me, setMe, metrics, nowStamp, sortedOrders } from '../data.js?v=cc7bb090';
import { REPS } from '../config.js?v=cc7bb090';
import { resolveAlert, reopenAlert } from '../tags.js?v=cc7bb090';
import { PLAYS, loadRound as load, saveRound as save, pool, nextRound, syncRound as sync, setLater } from '../impact.js?v=cc7bb090';
import { openLog } from './activity.js?v=cc7bb090';

const first = (s = '') => s.split(' ')[0];
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayName = (iso) => { const d = daysBetween(todayISO(), iso); return d === 1 ? 'tomorrow' : d < 7 ? DOW[new Date(iso + 'T12:00').getDay()] : fmtDate(iso, false); };

export function impactView(root, { onDetailed, themeButton, onRoute }) {
  const page = h('div', { class: 'ip-page' });
  root.append(page);
  const outcome = new Set(); // keys asking "how did it go?"
  const expanded = new Set();
  let flash = null; // key of a card that just finished, to animate

  function render() {
    const who = me();
    let st = load(who);
    if (!st.round) st = nextRound(who, st);
    if (sync(st)) save(who, st);
    const items = st.items;
    const handled = items.filter((i) => st.status[i.key]).length;
    const open = items.filter((i) => !st.status[i.key]);
    const complete = items.length > 0 && !open.length;
    const remaining = complete || !items.length ? pool(who, st).length : null;
    const d = new Date();
    const hr = d.getHours();
    const greet = hr < 12 ? 'Morning' : hr < 17 ? 'Afternoon' : 'Evening';
    const nextKey = open[0] && open[0].key;

    const repSel = h('select', { class: 'ip-rep', 'aria-label': 'Whose list', onchange: (e) => setMe(e.target.value) },
      [...REPS.map((r) => [r, r]), ['all', 'Whole team']].map(([v, l]) => h('option', { value: v, selected: v === who ? true : null }, l)));

    page.replaceChildren(...[
      h('div', { class: 'ip-bar' },
        h('span', { class: 'ip-mark', html: MARK }), h('span', { class: 'ip-brand' }, 'IRONSIDE'),
        h('span', { class: 'ip-spacer' }), repSel, themeButton ? themeButton() : null,
        h('button', { class: 'ip-switch', onclick: onDetailed, title: 'Back to the full CRM' }, ic('table'), h('span', null, 'Full CRM'))),

      h('header', { class: 'ip-hero' },
        h('div', { class: 'ip-eyebrow' }, d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), h('span', null, `Round ${st.round}`)),
        h('h1', { class: 'ip-h1' }, h('span', { class: 'ip-bolt', html: icon('bolt') }), 'Impact ', h('em', null, '10')),
        h('p', { class: 'ip-lede' }, who === 'all' ? 'The team’s ten moves that matter most right now — ranked, with the reasons.' : `${greet}, ${first(who)}. These are the ten moves that matter most right now — ranked, with the reasons. Start at the top.`),
        items.length ? h('div', { class: 'ip-meter', role: 'img', 'aria-label': `${handled} of ${items.length} done` },
          items.map((i) => h('i', { class: st.status[i.key] ? 'on' + (i.key === flash ? ' pop' : '') : i.key === nextKey ? 'next' : '' }))) : null,
        items.length ? h('div', { class: 'ip-mlabel' }, h('b', null, handled), ` of ${items.length} done`, h('span', null, ' · '), h('b', null, st.made), ` move${st.made === 1 ? '' : 's'} made today`) : null,
        onRoute && open.some((i) => i.accountId || i.leadId) ? h('button', { class: 'ip-route', onclick: onRoute, title: 'Put today’s moves in driving order on the map' }, ic('route'), h('span', null, h('b', null, 'Map my stops'), h('small', null, 'Shortest loop out of the store and back'))) : null,
        h('details', { class: 'ip-how' }, h('summary', null, ic('sparkle'), 'How are these picked?'),
          h('p', null, 'We look at every account, lead and to-do in your book and rank them by what’s at stake right now: promises running late, money slipping away, deals close to a yes, new leads, and customers trying something new. Biggest impact goes first. Finish these ten and the next ten are ready.'))),

      complete || !items.length ? roundDone(st, remaining) : null,

      items.length ? h('ol', { class: 'ip-list' }, items.map((it, i) => card(it, i + 1, st, it.key === nextKey))) : null,

      h('div', { class: 'ip-foot' },
        h('button', { class: 'ip-log', onclick: () => openLog() }, ic('plus'), 'Log a call, visit or note'),
        !complete && items.length ? h('button', { class: 'ip-link', onclick: () => { nextRound(who, st); render(); page.scrollIntoView({ block: 'start' }); } }, 'Skip ahead to the next 10') : null,
        h('button', { class: 'ip-link', onclick: onDetailed }, 'Open the full CRM')),
    ].filter(Boolean));
    flash = null;
  }

  function roundDone(st, remaining) {
    const who = me();
    const vals = Object.values(st.status);
    const n = (s) => vals.filter((v) => v.s === s).length;
    const calls = vals.filter((v) => /^Called/.test(v.label)).length;
    const bits = [calls ? `${calls} call${calls === 1 ? '' : 's'}` : null, n('done') - calls ? `${n('done') - calls} other thing${n('done') - calls === 1 ? '' : 's'} done` : null,
      n('later') ? `${n('later')} moved` : null, n('skip') ? `${n('skip')} skipped` : null].filter(Boolean);
    const items = st.items.length;
    if (!remaining) return h('section', { class: 'ip-done all' },
      h('span', { class: 'ip-done-ico', html: icon('check') }),
      h('h2', null, items ? 'That’s everything for today' : 'Nothing needs you right now'),
      h('p', null, items ? `You worked through ${st.made} move${st.made === 1 ? '' : 's'} today. Nothing else is worth your time right now — nice work.` : 'No late to-dos, slipping accounts, open deals or new leads in this book. Check back later.'));
    return h('section', { class: 'ip-done' },
      h('span', { class: 'ip-done-ico', html: icon('bolt') }),
      h('h2', null, `Round ${st.round} done`),
      h('p', null, `${n('done') === items ? `${items} for ${items}` : 'Nice work'}${who !== 'all' ? ', ' + first(who) : ''}.${bits.length ? ' ' + bits.join(' · ') + '.' : ''}`),
      h('button', { class: 'ip-next', onclick: () => { nextRound(who, st); render(); page.scrollIntoView({ block: 'start' }); } }, ic('bolt'), 'Give me 10 more'),
      h('small', null, `${remaining} more move${remaining === 1 ? '' : 's'} ranked and ready.`));
  }

  function card(it, rank, st, isNext) {
    const done = st.status[it.key];
    const play = PLAYS[it.play] || {};
    if (done) {
      return h('li', { class: `ip-card is-done s-${done.s}${it.key === flash ? ' just' : ''}` },
        h('div', { class: 'ip-rank' }, h('span', { html: icon(done.s === 'done' ? 'check' : done.s === 'later' ? 'clock' : 'x') })),
        h('div', { class: 'ip-donerow' }, h('span', { class: 'ip-dtitle' }, it.title), h('span', { class: 'ip-dlabel' }, done.label)));
    }
    const isTask = it.kind === 'task';
    const late = isTask && it.late > 0;
    const head = h('div', { class: 'ip-meta' },
      h('span', { class: `ip-play t-${it.tone || 'none'}` }, h('span', { html: icon(play.icon || 'bolt') }), it.label),
      it.stake ? h('span', { class: 'ip-stake' }, it.stake) : null,
      h('button', { class: 'ip-x', title: 'Not needed — take it off the list', 'aria-label': 'Not needed', onclick: () => skip(it) }, ic('x')));
    const who = it.contactLine ? h('div', { class: 'ip-who' }, it.contactLine) : null;
    const open = expanded.has(it.key);

    let acts;
    if (outcome.has(it.key)) {
      acts = h('div', { class: 'nt-outcome' },
        h('div', { class: 'nt-q' }, 'How did it go?'),
        h('div', { class: 'nt-chips' },
          ['Talked', 'Left voicemail', 'No answer'].map((o) => h('button', { onclick: () => logCall(it, o) }, o)),
          h('button', { class: 'ghost', onclick: () => { outcome.delete(it.key); render(); } }, 'Didn’t call')));
    } else {
      const callFirst = !isTask || it.taskType === 'call';
      const callBtn = it.phone ? h('a', { class: 'nt-btn' + (callFirst ? ' primary' : ''), href: 'tel:' + it.phone, onclick: () => setTimeout(() => { outcome.add(it.key); render(); }, 300) }, ic('phone'), it.contactFirst ? `Call ${it.contactFirst}` : 'Call') : null;
      const doneBtn = isTask ? h('button', { class: 'nt-btn' + (callFirst && callBtn ? '' : ' primary'), onclick: () => finishTask(it) }, ic('check'), 'Done') : null;
      const logBtn = !isTask && it.accountId ? h('button', { class: 'nt-btn', title: 'Emailed, texted or stopped by? Log it and this one’s done', onclick: () => openLog({ accountId: it.accountId, contactId: it.contactId }) }, ic('log'), 'Log it') : null;
      const laterBtn = h('button', { class: 'nt-btn ghost', title: 'Not today — bring it back tomorrow', onclick: () => later(it) }, ic('clock'), 'Tomorrow');
      acts = h('div', { class: 'nt-acts' }, ...(callFirst ? [callBtn, doneBtn] : [doneBtn, callBtn]).filter(Boolean), logBtn, laterBtn);
    }

    const el = h('li', { class: `ip-card${isNext ? ' is-next' : ''}${late ? ' is-late' : ''}`, 'data-key': it.key },
      h('div', { class: 'nt-swipe-l' }, ic('clock'), 'Tomorrow'),
      isTask ? h('div', { class: 'nt-swipe-r' }, ic('check'), 'Done') : null,
      h('div', { class: 'ip-body' },
        h('div', { class: 'ip-rank' }, isNext ? h('small', null, 'Up next') : null, h('span', null, rank)),
        h('div', { class: 'ip-main' },
          head,
          h('h3', { class: 'ip-title' }, h('button', { onclick: () => { open ? expanded.delete(it.key) : expanded.add(it.key); render(); }, 'aria-expanded': open ? 'true' : 'false', title: open ? 'Hide details' : 'Show account details' },
            h('span', null, it.title), ic(open ? 'up' : 'down'))),
          who,
          h('div', { class: 'ip-sec ip-why' }, h('span', { class: 'ip-l' }, 'Why it’s on your list'), h('ul', null, it.why.map((w) => h('li', null, w)))),
          h('div', { class: 'ip-sec ip-goal' }, h('span', { class: 'ip-l' }, ic('target'), 'The goal'), h('p', null, it.goal)),
          it.ask ? h('div', { class: 'ip-sec ip-say' }, h('span', { class: 'ip-l' }, ic('chat'), 'Say this'), h('q', null, it.ask)) : null,
          open ? details(it) : null,
          acts)));
    swipe(el, it);
    return el;
  }

  function details(it) {
    if (it.kind === 'lead') {
      const l = get('leads', it.leadId);
      if (!l) return null;
      const rows = [['Phone', h('a', { href: 'tel:' + l.phone }, l.phone)], ['Email', l.email], ['Where', `${l.city}, ${l.state}`], ['Status', l.status], l.notes ? ['Notes', l.notes] : null].filter(Boolean);
      return h('dl', { class: 'nt-about' }, rows.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
    }
    const a = get('accounts', it.accountId);
    if (!a) return null;
    const c = it.contactId ? get('contacts', it.contactId) : null;
    const m = metrics(a);
    const lastOrder = sortedOrders(a)[0];
    const lt = db.activities.filter((x) => x.accountId === a.id).sort((p, q) => (p.at < q.at ? 1 : -1))[0];
    const rows = [
      it.phone ? ['Phone', h('a', { href: 'tel:' + it.phone }, it.phone)] : null,
      ['Buys', m.categories.slice(0, 3).map((x) => x.key).join(', ') || '—'],
      ['Spend', `${moneyK(m.spend12)} in the last year`],
      lastOrder ? ['Last order', `${fmtDate(lastOrder.date, false)} · ${m.daysSince} day${m.daysSince === 1 ? '' : 's'} ago`] : null,
      lt ? ['Last talk', `${fmtWhen(lt.at)} — ${lt.note}`] : null,
      c && c.notes ? ['Note', c.notes] : null,
    ].filter(Boolean);
    return h('dl', { class: 'nt-about' }, rows.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]),
      h('button', { class: 'nt-link', onclick: () => openLog({ accountId: a.id, contactId: c ? c.id : '' }) }, 'Log something else for this account'));
  }

  // ---------- actions (each one marks the card and offers Undo) ----------
  function setStatus(it, s, label) {
    const who = me(), st = load(who);
    st.status[it.key] = { s, label };
    if (s === 'done') st.made += 1;
    save(who, st);
    flash = it.key;
  }
  function clearStatus(it) {
    const who = me(), st = load(who);
    const was = st.status[it.key];
    if (was && was.s === 'done') st.made = Math.max(0, st.made - 1);
    delete st.status[it.key];
    save(who, st);
  }
  const resolveAll = (it, status = 'handled') => { for (const k of it.alertKeys || []) resolveAlert(k, status); };
  const reopenAll = (it) => (it.alertKeys || []).forEach(reopenAlert);

  function finishTask(it) {
    const t = get('tasks', it.taskId);
    if (!t) return;
    setStatus(it, 'done', 'Done');
    const act = create('activities', { type: t.type === 'todo' ? 'note' : t.type, at: nowStamp(), accountId: t.accountId, contactId: t.contactId, owner: t.owner, note: `Done: ${t.title}` });
    update('tasks', t.id, { done: true, doneAt: act.at, activityId: act.id });
    toast('Done — nice', 'check', { label: 'Undo', run: () => { clearStatus(it); remove('activities', act.id); update('tasks', t.id, { done: false, doneAt: null, activityId: null }); } });
  }

  function logCall(it, result) {
    outcome.delete(it.key);
    const undo = [() => clearStatus(it)];
    const retry = addDays(todayISO(), 2);
    setStatus(it, 'done', `Called · ${result}`);
    if (it.kind === 'lead') {
      const l = get('leads', it.leadId);
      const prev = { status: l.status, notes: l.notes };
      update('leads', l.id, { status: l.status === 'New' ? 'Working' : l.status, notes: `${fmtDate(todayISO(), false)}: called — ${result.toLowerCase()}.${l.notes ? '\n' + l.notes : ''}` });
      undo.push(() => update('leads', l.id, prev));
      if (result !== 'Talked') {
        const t = create('tasks', { title: `Try ${l.firstName} at ${l.company} again`, type: 'call', due: retry, accountId: '', contactId: '', owner: l.owner, done: false });
        undo.push(() => remove('tasks', t.id));
      }
    } else {
      const a = get('accounts', it.accountId);
      const act = create('activities', { type: 'call', at: nowStamp(), accountId: it.accountId, contactId: it.contactId, owner: a ? a.owner : me(), note: result });
      undo.push(() => remove('activities', act.id));
      if (it.kind === 'task') {
        const t = get('tasks', it.taskId);
        if (result === 'Talked') { update('tasks', t.id, { done: true, doneAt: act.at, activityId: act.id }); undo.push(() => update('tasks', t.id, { done: false, doneAt: null, activityId: null })); }
        else { const prev = t.due; update('tasks', t.id, { due: retry }); undo.push(() => update('tasks', t.id, { due: prev })); }
      } else if (result !== 'Talked') {
        const t = create('tasks', { title: `Try ${it.contactFirst || it.accountName} again`, type: 'call', due: retry, accountId: it.accountId, contactId: it.contactId, owner: a ? a.owner : me(), done: false });
        undo.push(() => remove('tasks', t.id));
      }
      resolveAll(it);
      undo.push(() => reopenAll(it));
    }
    toast(result === 'Talked' ? 'Call logged — nice' : `Logged · we’ll remind you ${dayName(retry)}`, 'phone', { label: 'Undo', run: () => { undo.reverse().forEach((f) => f()); render(); } });
    if (it.kind === 'lead') render();
  }

  function later(it) {
    setStatus(it, 'later', 'Moved to tomorrow');
    if (it.kind === 'task') {
      const prev = get('tasks', it.taskId).due;
      update('tasks', it.taskId, { due: addDays(todayISO(), 1) });
      toast('Moved to tomorrow', 'clock', { label: 'Undo', run: () => { clearStatus(it); update('tasks', it.taskId, { due: prev }); } });
    } else {
      setLater(it.accountId || it.leadId, addDays(todayISO(), 1));
      render();
      toast('Back tomorrow', 'clock', { label: 'Undo', run: () => { clearStatus(it); setLater(it.accountId || it.leadId, null); render(); } });
    }
  }
  function skip(it) {
    setStatus(it, 'skip', 'Not needed');
    resolveAll(it, 'dismissed');
    if (it.kind !== 'task') setLater(it.accountId || it.leadId, addDays(todayISO(), 7));
    render();
    toast('Off the list for a week', 'x', { label: 'Undo', run: () => { clearStatus(it); reopenAll(it); if (it.kind !== 'task') setLater(it.accountId || it.leadId, null); render(); } });
  }

  // swipe left = tomorrow, swipe right = done (to-dos only), like phone notifications
  function swipe(el, it) {
    const body = el.querySelector('.ip-body');
    let x0 = null, y0 = 0, dx = 0, locked = null;
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || e.target.closest('button, a, select, summary')) return; x0 = e.clientX; y0 = e.clientY; dx = 0; locked = null; });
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
      else if (locked === 'x' && dx > w && it.kind === 'task') { body.style.transform = 'translateX(110%)'; setTimeout(() => finishTask(it), 160); }
      else { body.style.transform = ''; el.classList.remove('sw-l', 'sw-r'); }
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  render();
  return { refresh: render };
}

const MARK = '<svg width="18" height="18" viewBox="0 0 32 32" aria-hidden="true"><path d="M4 4h24v6H19v12h9v6H4v-6h9V10H4z" fill="currentColor"/></svg>';
