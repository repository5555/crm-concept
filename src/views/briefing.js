// Monday briefing: last week in one screen, what changed in the book, the
// five accounts most worth a call (with what to ask), and this week's to-dos.
import { h, ic, icon, avatar, moneyK, fmtDate, toast, addDays, todayISO } from '../ui.js?v=cc7bb090';
import { db, me, setMe, fullName, create, contactsFor } from '../data.js?v=cc7bb090';
import { REPS } from '../config.js?v=cc7bb090';
import { briefing, briefingText, markBriefingSeen } from '../insights.js?v=cc7bb090';
import { openLog, taskRow } from './activity.js?v=cc7bb090';

let openAccountFn = () => {};
export function registerBriefingOpeners(fn) { openAccountFn = fn; }


const pctTxt = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))}%`;

export function briefingView(root) {
  const page = h('div', { class: 'page briefing' });
  root.append(page);
  markBriefingSeen();
  function render() {
    const who = me();
    const name = who === 'all' ? 'Whole team' : who;
    const b = briefing(who);
    const vsUsual = b.usual ? b.last.total / b.usual - 1 : null;
    const card = (title, iconName, items, empty) => h('div', { class: 'chg' },
      h('div', { class: 'chg-h' }, h('span', { class: 'chg-ico', html: icon(iconName) }), title, h('b', null, items.length)),
      items.length ? h('div', { class: 'chg-list' }, items) : h('div', { class: 'faint chg-empty' }, empty));
    const row = (a, main, sub) => h('div', { class: 'chg-row', onclick: () => openAccountFn(a.id) }, avatar(a.name, 'sm'), h('div', { class: 'chg-main' }, h('b', null, a.name), h('span', null, main)), sub ? h('span', { class: 'chg-sub num' }, sub) : null);

    page.replaceChildren(
      h('div', { class: 'brief-head' },
        h('div', null,
          h('div', { class: 'eyebrow' }, `Weekly briefing · ${name}`),
          h('h2', { class: 'display' }, `Week of ${fmtDate(b.ws, false)}`),
          h('div', { class: 'muted' }, `Looking back at ${fmtDate(b.lastFrom, false)} – ${fmtDate(b.lastTo, false)}, and ahead to this week.`)),
        h('div', { class: 'spacer' }),
        h('div', { class: 'seg rep-seg' }, [...REPS.map((r) => [r, r.split(' ')[0]]), ['all', 'Team']].map(([v, l]) => h('button', { class: who === v ? 'on' : '', onclick: () => { setMe(v); markBriefingSeen(); } }, l))),
        h('button', { class: 'btn', title: 'Copy as plain text for an email or text message', onclick: async () => {
          try { await navigator.clipboard.writeText(briefingText(b, name)); toast('Briefing copied — paste it into an email', 'check'); }
          catch { toast('Couldn’t copy — your browser blocked the clipboard', 'x'); }
        } }, ic('note'), 'Copy text'),
        h('button', { class: 'btn', onclick: () => window.print() }, ic('download'), 'Print')),

      h('div', { class: 'stat-strip brief-strip' },
        h('div', { class: 'stat' }, h('div', { class: 'l' }, 'Sales last week'), h('div', { class: 'v' }, moneyK(b.last.total)),
          h('div', { class: 'st-sub' }, vsUsual == null ? '' : h('span', { class: 'delta ' + (vsUsual >= 0 ? 'up' : 'down') }, ic(vsUsual >= 0 ? 'up' : 'down'), pctTxt(vsUsual)), ` vs a usual week · ${b.last.orders} orders`)),
        h('div', { class: 'stat' }, h('div', { class: 'l' }, 'Touches last week'), h('div', { class: 'v' }, b.touches.length), h('div', { class: 'st-sub' }, `${b.done.length} to-dos done`)),
        h('div', { class: 'stat' }, h('div', { class: 'l' }, `Q${b.goal.Q.q} goal`), h('div', { class: 'v' }, Math.round(b.goal.pct * 100) + '%'),
          h('div', { class: 'st-sub' }, h('span', { class: 'delta ' + (b.goal.vsPace >= 0 ? 'up' : 'down') }, ic(b.goal.vsPace >= 0 ? 'up' : 'down'), pctTxt(b.goal.vsPace)), ' vs pace · ', h('a', { class: 'link', href: '#/scorecard' }, 'Scorecard'))),
        h('div', { class: 'stat' }, h('div', { class: 'l' }, 'This week'), h('div', { class: 'v' }, b.thisWeek.length, h('small', null, ' due')),
          h('div', { class: 'st-sub' }, b.overdue.length ? h('span', { class: 'neg' }, `${b.overdue.length} overdue`) : 'nothing overdue'))),

      h('div', { class: 'brief-grid' },
        h('section', { class: 'panel top5' },
          h('div', { class: 'panel-head' }, h('h3', null, ic('phone'), 'Top 5 to call'), h('span', { class: 'faint' }, 'ranked by what’s changed, tier and how long since you talked')),
          b.top.length ? b.top.map((p, i) => {
            const a = p.account, c = p.contact;
            return h('div', { class: 'call' },
              h('div', { class: 'call-n' }, i + 1),
              h('div', { class: 'call-body' },
                h('div', { class: 'call-top' },
                  h('div', { class: 'call-who', onclick: () => openAccountFn(a.id) }, h('b', null, a.name), h('span', { class: 'faint' }, c ? ` · ${fullName(c)}${c.title ? ', ' + c.title : ''}` : '')),
                  h('span', { class: 'tier ' + a.tier }, a.tier)),
                h('ul', { class: 'call-why' }, p.reasons.slice(0, 3).map((r) => h('li', null, r))),
                p.asks.length ? h('div', { class: 'call-ask' }, h('span', { class: 'ask-l' }, 'Ask'), h('q', null, p.asks[0])) : null,
                h('div', { class: 'call-acts' },
                  c && c.phone ? h('a', { class: 'btn sm primary', href: 'tel:' + c.phone, onclick: () => setTimeout(() => openLog({ accountId: a.id, contactId: c.id, type: 'call' }), 400) }, ic('phone'), c.phone) : null,
                  h('button', { class: 'btn sm', onclick: () => openLog({ accountId: a.id, contactId: c ? c.id : '', type: 'call', note: '' }) }, ic('log'), 'Log call'),
                  h('button', { class: 'btn sm ghost', onclick: () => {
                    create('tasks', { title: `Call ${c ? c.firstName : a.name} — ${p.reasons[0]}`, type: 'call', due: todayISO(), accountId: a.id, contactId: c ? c.id : '', owner: a.owner, done: false });
                    toast('Added to today’s to-dos', 'checksq');
                  } }, ic('plus'), 'To-do today'))));
          }) : h('div', { class: 'empty' }, h('b', null, 'Nothing urgent'), 'No accounts stand out this week.'),
          h('div', { class: 'ai-note' }, ic('sparkle'), h('span', null, 'Picked by simple rules for now. With AI connected, you’ll be able to just ask “who should I call right now, and what should I say?”'))),

        h('div', { class: 'brief-side' },
          h('section', { class: 'panel' },
            h('div', { class: 'panel-head' }, h('h3', null, ic('pulse'), 'What changed last week')),
            card('First-time buys', 'sparkle', b.firsts.map((f) => row(f.a, `First ${f.kind === 'brand' ? f.what : f.what.toLowerCase()} · ${fmtDate(f.d, false)}`)), 'No first-time brands or categories.'),
            card('Big orders', 'cart', b.bigOrders.slice(0, 5).map((x) => row(x.a, b.productOf(x.o), moneyK(x.total))), 'No orders over $2.5k.'),
            card('Spending down sharply', 'down', b.downBig.slice(0, 5).map((x) => row(x.a, `${moneyK(x.m.last30)} this month vs ${moneyK(x.m.usual30)} usual`)), 'No sharp drops.'),
            card('Went quiet', 'clock', b.wentQuiet.map((x) => row(x.a, `Hit ${x.days} days without an order`)), 'Nobody crossed 30 or 90 days.')),
          h('section', { class: 'panel' },
            h('div', { class: 'panel-head' }, h('h3', null, ic('checksq'), 'This week’s to-dos'), h('a', { class: 'link', href: '#/today' }, 'Open Today')),
            [...b.overdue, ...b.thisWeek].length ? h('div', { class: 'tasks-mini' }, [...b.overdue, ...b.thisWeek].slice(0, 10).map((t) => taskRow(t))) : h('div', { class: 'faint' }, 'Nothing scheduled.')))));
  }
  render();
  return { refresh: render };
}
