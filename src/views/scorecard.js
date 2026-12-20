// Rep scorecard: activity, follow-through, coverage, book health and the
// quarterly goal — one row per rep, plus a detail panel for the chosen rep.
import { h, ic, icon, avatar, moneyK, fmtDate, ago, addDays, todayISO, parseDate } from '../ui.js?v=cc7bb090';
import { db, me, setMe, metrics, contactsFor, SEGMENTS, ACTIVITY_TYPES } from '../data.js?v=cc7bb090';
import { REPS } from '../config.js?v=cc7bb090';
import { teamStats, repStats, GOAL_GROWTH } from '../insights.js?v=cc7bb090';
import { barChart, stackBar } from '../charts.js?v=cc7bb090';
import { openLog, typeIcon } from './activity.js?v=cc7bb090';

let openAccountFn = () => {};
export function registerScorecardOpeners(fn) { openAccountFn = fn; }
let days = 30;

const pctTxt = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))}%`;
function delta(now, prev) {
  if (!prev) return h('span', { class: 'faint sc-d' }, '—');
  const x = now / prev - 1;
  return h('span', { class: 'delta sc-d ' + (x >= 0 ? 'up' : 'down') }, ic(x >= 0 ? 'up' : 'down'), pctTxt(x));
}
function goalBar(g, { big = false } = {}) {
  const w = Math.min(100, g.pct * 100), pace = Math.min(100, (g.pace / (g.goal || 1)) * 100);
  const ahead = g.vsPace >= 0;
  return h('div', { class: 'goal' + (big ? ' big' : '') },
    h('div', { class: 'goal-track', title: `${moneyK(g.actual)} of ${moneyK(g.goal)} · pace today ${moneyK(g.pace)}` },
      h('i', { class: 'goal-fill', style: `width:${w}%` }),
      h('b', { class: 'goal-pace', style: `left:${pace}%` })),
    h('div', { class: 'goal-txt' }, h('span', { class: 'num' }, Math.round(g.pct * 100) + '%'),
      h('span', { class: 'goal-st ' + (ahead ? 'ok' : 'behind') }, ic(ahead ? 'up' : 'down'), ahead ? `${pctTxt(g.vsPace)} ahead of pace` : `${pctTxt(g.vsPace)} behind pace`)));
}
const weekLabel = (iso, long) => { const d = parseDate(iso); return long ? `Week of ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : `${d.getMonth() + 1}/${d.getDate()}`; };

export function scorecardView(root) {
  const page = h('div', { class: 'page scorecard' });
  root.append(page);
  function render() {
    const sel = me() === 'all' ? REPS[0] : me();
    const team = teamStats(days);
    const maxT = Math.max(1, ...team.map((s) => s.touches));
    const S = team.find((s) => s.owner === sel) || repStats(sel, days);
    const Q = S.goal.Q;
    const daysLeft = Q.days - Q.elapsed;
    const segParts = SEGMENTS.map((x) => ({ key: x.id, label: x.label, value: S.ms.filter((m) => m.segment === x.id).length, cls: 's-' + x.id }));
    const head = ['Rep', 'Touches', 'Mix', 'To-dos done', 'Overdue', 'A/B coverage', 'Book sales', `Q${Q.q} goal`, 'Trend'];

    page.replaceChildren(
      h('div', { class: 'toolbar' },
        h('div', { class: 'muted', style: 'max-width:620px' }, 'How each rep is doing on activity, follow-through and their book. Tap a rep for detail. ', h('span', { class: 'faint' }, `Goal = same quarter last year +${Math.round(GOAL_GROWTH * 100)}%.`)),
        h('div', { class: 'spacer' }),
        h('div', { class: 'seg' }, [[7, 'Last 7 days'], [30, '30 days'], [90, '90 days']].map(([v, l]) => h('button', { class: days === v ? 'on' : '', onclick: () => { days = v; render(); } }, l)))),
      h('div', { class: 'table-wrap sc-table' }, h('table', { class: 'grid' },
        h('thead', null, h('tr', null, head.map((t, i) => h('th', { class: [1, 3, 4, 6].includes(i) ? 'r' : '' }, t)))),
        h('tbody', null, team.map((s) => h('tr', { class: s.owner === sel ? 'sel' : '', onclick: () => setMe(s.owner) },
          h('td', null, h('div', { class: 'cell-main' }, avatar(s.owner), h('div', null, h('div', { class: 't' }, s.owner), h('div', { class: 's' }, `${s.accs.length} accounts`)))),
          h('td', { class: 'r' }, h('b', { class: 'big-n' }, s.touches), delta(s.touches, s.touchesPrev)),
          h('td', null, h('div', { class: 'mix', title: ACTIVITY_TYPES.map((t) => `${t.label}s: ${s.byType[t.id]}`).join(' · ') },
            ACTIVITY_TYPES.map((t) => s.byType[t.id] ? h('i', { class: 't-' + t.id, style: `width:${(s.byType[t.id] / maxT) * 100}%` }) : null))),
          h('td', { class: 'r' }, h('b', { class: 'big-n' }, s.done)),
          h('td', { class: 'r' }, h('b', { class: 'big-n' + (s.overdue ? ' neg' : '') }, s.overdue)),
          h('td', null, h('div', { class: 'cov' }, h('div', { class: 'cov-track' }, h('i', { style: `width:${s.coverage * 100}%` })), h('span', { class: 'num' }, Math.round(s.coverage * 100) + '%'))),
          h('td', { class: 'r' }, h('b', { class: 'num' }, moneyK(s.sales)), delta(s.sales, s.salesPrev)),
          h('td', { class: 'goal-cell' }, goalBar(s.goal)),
          h('td', null, h('span', { class: 'gs' }, h('span', { class: 'pos' }, ic('up'), s.growers), h('span', { class: 'neg' }, ic('down'), s.shrinkers)))))))),
      h('div', { class: 'legend sc-legend' }, ACTIVITY_TYPES.map((t) => h('span', null, h('i', { class: 'lg-sw t-' + t.id }), t.label)),
        h('span', { class: 'faint' }, 'Coverage = share of A & B accounts contacted in the last 30 days. Changes compare with the previous period of the same length.')),

      h('div', { class: 'sc-detail' },
        h('div', { class: 'sc-who' }, avatar(sel, 'lg'), h('div', null, h('div', { class: 'eyebrow' }, 'Rep detail'), h('h2', { class: 'display' }, sel)),
          h('div', { class: 'spacer' }), h('div', { class: 'seg' }, REPS.map((r) => h('button', { class: r === sel ? 'on' : '', onclick: () => setMe(r) }, r.split(' ')[0])))),
        h('div', { class: 'sc-grid' },
          h('section', { class: 'panel' },
            h('div', { class: 'panel-head' }, h('h3', null, ic('target'), `Q${Q.q} goal`), h('span', { class: 'faint' }, `${daysLeft} days left`)),
            h('div', { class: 'goal-big' }, h('div', { class: 'gb-n' }, moneyK(S.goal.actual)), h('div', { class: 'faint' }, `of ${moneyK(S.goal.goal)} goal`)),
            goalBar(S.goal, { big: true }),
            h('div', { class: 'gb-foot faint' }, `The marker shows where you'd be on an even pace (${moneyK(S.goal.pace)} by today). `,
              S.goal.goal > S.goal.actual ? `Needs ${moneyK((S.goal.goal - S.goal.actual) / Math.max(1, daysLeft) * 7)}/week to finish.` : 'Goal reached.')),
          h('section', { class: 'panel span2' },
            h('div', { class: 'panel-head' }, h('h3', null, ic('activity'), 'Touches per week'), h('span', { class: 'faint' }, 'last 12 weeks · striped = this week so far')),
            barChart(S.weekly, S.weeks, { height: 150, fmt: (v) => String(Math.round(v)), unit: 'Touches', labelFmt: weekLabel })),
          h('section', { class: 'panel' },
            h('div', { class: 'panel-head' }, h('h3', null, ic('pulse'), 'Book health'), h('a', { class: 'link', href: '#/pulse' }, 'Open Pulse')),
            stackBar(segParts, { height: 16 }),
            h('div', { class: 'sc-mini-stats' },
              h('div', null, h('b', null, `${S.coveredCount}/${S.abCount}`), h('span', null, 'A & B accounts contacted in 30 days')),
              h('div', null, h('b', null, S.alertsHandled), h('span', null, `alerts handled · ${days} days`)),
              h('div', null, h('b', null, S.visits), h('span', null, `visits · ${days} days`)))),
          h('section', { class: 'panel span2' },
            h('div', { class: 'panel-head' }, h('h3', null, ic('bell'), 'Going cold'), h('span', { class: 'faint' }, 'A & B accounts with no contact in 30+ days')),
            S.goingCold.length ? h('div', { class: 'cold-list' }, S.goingCold.map((a) => {
              const m = metrics(a);
              return h('div', { class: 'cold' }, h('span', { class: 'tier ' + a.tier }, a.tier),
                h('div', { class: 'cold-main', onclick: () => openAccountFn(a.id) }, h('b', null, a.name), h('span', { class: 'faint' }, ` · ${m.lastTouch ? 'last contact ' + ago(m.lastTouch.slice(0, 10)) : 'never contacted'} · ${moneyK(m.spend12)} / yr`)),
                h('button', { class: 'btn sm', onclick: () => openLog({ accountId: a.id, contactId: (contactsFor(a.id)[0] || {}).id }) }, ic('phone'), 'Log'));
            })) : h('div', { class: 'empty', style: 'padding:24px' }, h('b', null, 'None'), 'Every A and B account has been contacted in the last 30 days.')))));
  }
  render();
  return { refresh: render };
}
