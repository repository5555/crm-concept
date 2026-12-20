// Marketing: every tag and list is an audience with a ready-made campaign.
// Home = the customer journey board (+ campaigns running and done);
// a campaign page = journey, message previews, launch, and what happened.
import { h, ic, icon, moneyK, money, fmtDate, toast, confirmDialog, tagChip, avatar } from '../ui.js?v=fd59c25f';
import { db, get, contactsFor, productBySku } from '../data.js?v=fd59c25f';
import { go } from '../router.js?v=fd59c25f';
import {
  CHANNELS, STAGES, PLAYBOOKS, audiences, audience, audKey, campaigns, campaign, statusOf, dayOf, windowOf, stepsOf,
  draftFor, launch, fastForward, results, ctxFor, fill, titleOf, OUTCOME_LABEL, tagNonBuyers, resetMarketing, goalPast, goalDo,
} from '../campaigns.js?v=fd59c25f';
import { startTour } from './tour.js?v=fd59c25f';

let openAccountFn = () => {};
export function registerMarketingOpeners(fn) { openAccountFn = fn; }

const drafts = new Map(); // unsaved edits to ready-made campaigns, by audience key
const pctR = (x) => `${Math.round(x * 100)}%`;
const chIcon = (ch, cls = '') => h('span', { class: 'chi ch-' + ch + ' ' + cls, title: CHANNELS[ch].label, html: icon(CHANNELS[ch].icon) });
const audChip = (aud) => aud.kind === 'tag' ? tagChip(aud.rec, { sm: true }) : h('span', { class: 'lchip' }, ic('list'), aud.name);
const audOf = (c) => audience(audKey(c.audience.kind, c.audience.id));
const audLink = (aud) => aud.kind === 'tag' ? `#/tags/${aud.id}` : `#/lists/${aud.id}`;
const statusChip = (c) => {
  const s = statusOf(c);
  return s === 'running' ? h('span', { class: 'cm-st run' }, h('i'), `Running · day ${dayOf(c)} of ${windowOf(c)}`)
    : s === 'done' ? h('span', { class: 'cm-st done' }, ic('check'), 'Finished') : h('span', { class: 'cm-st draft' }, 'Ready to launch');
};
function strip(steps, { compact = false } = {}) {
  return h('div', { class: 'cm-strip' + (compact ? ' sm' : '') }, steps.filter((s) => s.on !== false).map((s, i) => [
    i ? h('span', { class: 'cm-gap' }) : null,
    h('span', { class: 'cm-sx', title: `Day ${s.day} · ${CHANNELS[s.ch].label}` }, chIcon(s.ch), h('small', null, `D${s.day}`)),
  ]));
}

export function marketingView(root, param) {
  const page = h('div', { class: 'page mkt' });
  root.append(page);
  const render = () => { page.replaceChildren(); if (param) campaignPage(page, param, render); else home(page, render); };
  render();
  return { refresh: render };
}

// =====================================================================
// HOME
// =====================================================================
function home(page, render) {
  const auds = audiences();
  const all = campaigns();
  const rs = all.map((c) => ({ c, r: results(c) }));
  const recent = rs.filter((x) => statusOf(x.c) === 'running' || ((Date.now() - new Date(x.c.launchedAt)) / 864e5) < 120);
  const sum = (f) => recent.reduce((t, x) => t + f(x), 0);
  const reached = sum((x) => x.r.reached), bought = sum((x) => x.r.buyers.length), revenue = sum((x) => x.r.revenue), extra = sum((x) => x.r.extra);
  const running = all.filter((c) => statusOf(c) === 'running').length;
  const people = new Set(auds.flatMap((a) => a.members().map((m) => m.id))).size;

  const tile = (l, v, s, k = '') => h('div', { class: 'kpi-tile ' + k }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v), s ? h('div', { class: 's' }, s) : null);
  page.append(
    h('section', { class: 'mk-hero cm-hero' },
      h('div', { class: 'mh-text' },
        h('div', { class: 'eyebrow' }, 'Marketing · campaigns'),
        h('h2', null, 'Every tag and list is an audience. Every audience has a campaign ready.'),
        h('p', null, `${auds.length} audiences covering ${people} customers around the store. Each one gets a journey built for why they’re in it — emails, texts, postcards and rep calls on the right days. Launch it, and we measure it by what they `, h('b', null, 'actually buy'), '.'),
        h('div', { class: 'cm-hero-acts' },
          h('button', { class: 'btn primary cm-tourbtn', onclick: () => startTour() }, ic('play'), 'Take the demo tour', h('small', null, '10 steps · 5 min')),
          h('button', { class: 'btn ghost sm', onclick: async () => { if (await confirmDialog('Reset the marketing demo?', 'Removes campaigns you launched, their tasks and the purchases they made, and puts back the starting campaigns.', 'Reset')) { resetMarketing(); toast('Marketing demo reset'); } } }, ic('refresh'), 'Reset demo'))),
      h('div', { class: 'kpi-row mk-kpis' },
        tile('Running now', running, `${all.length} campaigns in all`),
        tile('Customers reached', reached, 'last 120 days'),
        tile('Bought', `${bought}`, `${moneyK(revenue)} in sales`),
        tile('Extra sales', moneyK(extra), 'beyond what they’d have bought anyway', 'hot'))));

  // ---- campaigns ----
  page.append(h('div', { class: 'cm-sh' }, h('h3', null, ic('megaphone'), 'Campaigns'), h('span', { class: 'faint' }, 'running first · click for who bought')),
    h('div', { class: 'cm-cards' }, rs.sort((x, y) => (statusOf(x.c) === 'running' ? -1 : 0) - (statusOf(y.c) === 'running' ? -1 : 0)).map(({ c, r }) => {
      const aud = audOf(c);
      return h('a', { class: 'cm-card', href: `#/marketing/${c.id}`, dataset: { id: c.id } },
        h('div', { class: 'cc-top' }, statusChip(c), h('span', { class: 'faint' }, `Launched ${fmtDate(c.launchedAt, false)}`)),
        h('div', { class: 'cc-name' }, c.name),
        h('div', { class: 'cc-aud' }, aud ? audChip(aud) : null, h('span', null, `${c.members.length} customers`)),
        strip(stepsOf(c), { compact: true }),
        statusOf(c) === 'running' ? h('div', { class: 'cc-prog' }, h('i', { style: `width:${(dayOf(c) / windowOf(c)) * 100}%` })) : null,
        h('div', { class: 'cc-res' },
          h('div', null, h('b', null, r.buyers.length), h('span', null, `bought · ${pctR(r.rate)}`)),
          h('div', null, h('b', null, pctR(r.usual)), h('span', null, 'anyway')),
          h('div', null, h('b', null, moneyK(r.revenue)), h('span', null, 'sales')),
          h('div', { class: 'hot' }, h('b', null, '+' + moneyK(r.extra)), h('span', null, 'extra'))));
    })));

  // ---- the journey board ----
  const lastRun = (aud) => all.find((c) => c.audience.kind === aud.kind && c.audience.id === aud.id);
  page.append(
    h('div', { class: 'cm-sh' }, h('h3', null, ic('route'), 'The customer journey'), h('span', { class: 'faint' }, 'a ready-made campaign for every tag and list, grouped by where the customer is')),
    h('div', { class: 'cm-board' }, STAGES.map((st, si) => {
      const here = auds.filter((a) => a.stage === st.id);
      return h('section', { class: 'cm-col', dataset: { stage: st.id } },
        h('header', null, h('span', { class: 'cm-num' }, si + 1), h('div', null, h('b', null, st.label), h('span', null, st.about))),
        here.length ? here.map((aud) => {
          const n = aud.members().length, pb = PLAYBOOKS[aud.play], last = lastRun(aud);
          const draft = { ...draftFor(aud), ...(drafts.get(aud.key) || {}) };
          return h('a', { class: 'cm-aud', href: last && statusOf(last) === 'running' ? `#/marketing/${last.id}` : `#/marketing/new.${aud.kind}.${aud.id}`, dataset: { key: aud.key } },
            h('div', { class: 'ca-top' }, audChip(aud), h('b', null, n)),
            h('div', { class: 'ca-play' }, titleOf(draft)),
            strip(stepsOf(draft), { compact: true }),
            h('div', { class: 'ca-foot' }, last ? h('span', { class: 'ca-last ' + statusOf(last) }, statusOf(last) === 'running' ? `Running · day ${dayOf(last)}` : `${results(last).buyers.length} bought · ran ${fmtDate(last.launchedAt, false)}`) : h('span', { class: 'ca-ready' }, 'Ready'),
              h('span', { class: 'ca-goal' }, `${pb.window} days`)));
        }) : h('div', { class: 'cm-none' }, 'No tags or lists here yet.'));
    })),
    h('p', { class: 'faint cm-foot' }, 'Make a tag or a list and it shows up here with a campaign to match. Opens and clicks are simulated for the demo; purchases come from each customer’s order history.'));
}

// =====================================================================
// CAMPAIGN PAGE (draft, running or done)
// =====================================================================
function campaignPage(page, param, render) {
  let c, aud, isDraft = false;
  if (param.startsWith('new.')) {
    const [, kind, id] = param.split('.');
    aud = audience(audKey(kind, id));
    if (!aud) { page.append(h('div', { class: 'empty' }, 'That audience is gone.')); return; }
    c = { ...draftFor(aud), ...(drafts.get(aud.key) || {}) };
    c.members = aud.members().map((a) => a.id);
    isDraft = true;
  } else {
    c = campaign(param);
    if (!c) { page.append(h('div', { class: 'empty' }, 'Campaign not found.')); return; }
    aud = audOf(c);
  }
  const pb = PLAYBOOKS[c.play];
  const name = c.name || titleOf(c);
  const st = isDraft ? 'draft' : statusOf(c);
  const steps = stepsOf(c);
  const r = isDraft ? null : results(c);
  const accs = c.members.map((id) => get('accounts', id)).filter(Boolean);
  const ctx0 = ctxFor(c, null);
  const saveDraft = (patch) => { drafts.set(aud.key, { ...(drafts.get(aud.key) || {}), ...patch }); render(); };

  // ---- header ----
  page.append(h('div', { class: 'cp-head' },
    h('a', { class: 'cp-back', href: '#/marketing' }, ic('arrow'), 'Marketing'),
    h('div', { class: 'cp-title' },
      h('div', { class: 'cp-meta' }, isDraft ? h('span', { class: 'cm-st draft' }, 'Ready-made · not launched') : statusChip(c), aud ? h('a', { href: audLink(aud), class: 'cp-aud' }, 'Audience: ', audChip(aud)) : null),
      h('h1', null, name),
      h('p', { class: 'cp-why' }, fill(pb.why, ctx0))),
    h('div', { class: 'cp-facts' },
      h('div', null, h('span', null, 'Audience'), h('b', null, `${accs.length} customers`), h('small', null, aud ? (aud.about || '') : '')),
      h('div', null, h('span', null, 'Goal'), h('b', null, goalDo(c.goal)), h('small', null, `within ${pb.window} days of launch`)),
      h('div', null, h('span', null, 'Offer'), h('b', null, fill(c.offer || pb.offer, ctx0).replace(/^./, (x) => x.toUpperCase())), h('small', null, 'stops for anyone who buys')))));

  // ---- results (running / done) ----
  if (r) page.append(resultsBlock(c, r, render));

  // ---- the journey ----
  let sel = Math.max(0, steps.findIndex((s) => s.on));
  const jr = h('section', { class: 'panel jr-panel' });
  const preview = h('div', { class: 'cp-preview' });
  let sample = accs[0] || null;
  function drawJourney() {
    const W = pb.window;
    jr.replaceChildren(
      h('div', { class: 'panel-head' }, h('h3', null, ic('route'), 'The journey'), h('span', { class: 'faint' }, isDraft ? 'click a step to preview it · switch steps on or off' : 'click a step to see what customers got')),
      h('div', { class: 'jr' },
        h('div', { class: 'jr-axis' }, h('span', { class: 'jr-line' }), ...[0, W].map((d) => h('span', { class: 'jr-tick', style: `left:${(d / W) * 100}%` }, `Day ${d}`)),
          !isDraft && st === 'running' ? h('span', { class: 'jr-now', style: `left:${(dayOf(c) / W) * 100}%` }, 'today') : null),
        h('div', { class: 'jr-steps' }, steps.map((s) => {
          const bs = r ? r.byStep.find((x) => x.i === s.i) : null;
          return h('div', { class: 'jr-step' + (s.on ? '' : ' off') + (sel === s.i ? ' on' : '') + (CHANNELS[s.ch].task ? ' jr-rep' : ''), onclick: () => { sel = s.i; drawJourney(); drawPreview(); } },
            h('div', { class: 'js-top' }, chIcon(s.ch), h('b', null, `Day ${s.day}`), h('span', null, CHANNELS[s.ch].label)),
            h('div', { class: 'js-t' }, fill(s.title, ctx0)),
            bs && bs.sent ? h('div', { class: 'js-stats' }, h('span', null, `${bs.sent} ${CHANNELS[s.ch].task ? 'done' : 'sent'}`), h('span', null, `${bs.engaged} ${s.ch === 'call' ? 'talked' : s.ch === 'visit' ? 'visited' : 'engaged'}`), bs.buyers ? h('span', { class: 'hot' }, `${bs.buyers} bought after`) : null)
              : !isDraft && s.on ? h('div', { class: 'js-stats' }, h('span', null, `Day ${s.day} · scheduled`)) : null,
            CHANNELS[s.ch].task ? h('div', { class: 'js-rep' }, ic('user'), `Task for each rep`) : null,
            isDraft ? h('label', { class: 'js-on', onclick: (e) => e.stopPropagation() }, (() => { const x = h('input', { type: 'checkbox', checked: s.on }); x.onchange = () => { const off = new Set(c.off || []); if (x.checked) off.delete(s.i); else off.add(s.i); saveDraft({ off: [...off] }); }; return x; })(), 'Include') : null);
        }), h('div', { class: 'jr-step jr-goal' }, h('div', { class: 'js-top' }, h('span', { class: 'chi ch-goal', html: icon('target') }), h('b', null, `By day ${W}`), h('span', null, 'Goal')), h('div', { class: 'js-t' }, goalPast(c.goal).replace(/^./, (x) => x.toUpperCase())), h('div', { class: 'js-stats' }, h('span', null, 'Anyone who buys stops getting messages'))))));
  }
  function drawPreview() {
    const s = steps.find((x) => x.i === sel) || steps[0];
    const a = sample;
    const n = accs.length;
    const mock = messageMock(c, s, a);
    const pick = h('select', { class: 'input' }, accs.slice(0, 60).map((x) => h('option', { value: x.id, selected: sample && x.id === sample.id ? true : null }, x.name)));
    pick.onchange = () => { sample = get('accounts', pick.value); drawPreview(); };
    const what = CHANNELS[s.ch].task
      ? [`Puts a ${s.ch} task on each rep’s list for their own customers — ${n} tasks, due day ${s.day}.`, 'They show up in Today and in Impact 10, with the script above.', 'Skipped automatically for anyone who has already bought.']
      : [`Goes to ${n} customers on day ${s.day}, written to each one — their name, their rep, what they buy.`, s.ch === 'mail' ? 'Printed and mailed to the shop address on file.' : `Costs about ${CHANNELS[s.ch].cost * n < 1 ? 'less than $1' : money(CHANNELS[s.ch].cost * n)} to send.`, 'Not sent to anyone who has already bought.'];
    preview.replaceChildren(
      h('div', { class: 'cpv-l' }, h('div', { class: 'cpv-bar' }, h('span', null, `Step ${steps.filter((x) => x.on).indexOf(s) + 1 || '—'} · ${CHANNELS[s.ch].label} · day ${s.day}`), accs.length ? h('label', null, 'Preview as', pick) : null), mock),
      h('div', { class: 'cpv-r' }, h('div', { class: 'lbl' }, 'What happens'), h('ul', null, what.map((w) => h('li', null, w))),
        !isDraft && sample ? journeyRow(c, sample) : null));
  }
  drawJourney(); drawPreview();
  page.append(jr, h('section', { class: 'panel cp-pvp' }, h('div', { class: 'panel-head' }, h('h3', null, ic('eye'), 'What customers get')), preview));

  // ---- launch (draft) ----
  if (isDraft) {
    const on = steps.filter((s) => s.on);
    const tasks = on.filter((s) => CHANNELS[s.ch].task).length * accs.length;
    const sends = on.filter((s) => !CHANNELS[s.ch].task).length * accs.length;
    page.append(h('section', { class: 'cp-launch' },
      h('div', null, h('div', { class: 'eyebrow' }, 'Launch'), h('h3', null, `Send to ${accs.length} customers`),
        h('ul', null, h('li', null, `${sends} messages over ${Math.max(...on.map((s) => s.day))} days`), tasks ? h('li', null, `${tasks} rep tasks land on reps’ lists (Today and Impact 10)`) : null, h('li', null, `Measured on: ${goalPast(c.goal).replace(/^./, (x) => x.toLowerCase())} within ${pb.window} days`))),
      h('button', { class: 'btn primary cp-go', disabled: !accs.length || !on.length ? true : null, onclick: () => {
        const made = launch({ ...c, name });
        drafts.delete(aud.key);
        toast(tasks ? `Launched · ${tasks} rep tasks are on reps’ lists` : `Launched to ${accs.length} customers`);
        go('marketing', null, made.id);
      } }, ic('megaphone'), 'Launch campaign')));
  }

  // ---- audience ----
  page.append(audiencePanel(c, accs, r));
}

/** One step as the customer sees it: an email, a text, a postcard or a rep task. */
export function messageMock(c, s, a) {
  const ctx = ctxFor(c, a);
  const ct = a ? contactsFor(a.id)[0] : null;
  const to = ct ? `${ct.firstName} ${ct.lastName} <${ct.email}>` : 'customer';
  let mock;
  if (s.ch === 'email' || s.ch === 'event') {
    mock = h('div', { class: 'mock m-email' },
      h('div', { class: 'me-h' }, h('div', null, h('span', null, 'From'), `${ctx.repFirst} at Ironside Tool & Supply`), h('div', null, h('span', null, 'To'), to), h('div', { class: 'me-s' }, fill(s.subject || s.title, ctx))),
      h('div', { class: 'me-b' },
        h('div', { class: 'me-brand' }, h('span', { html: '<svg width="18" height="18" viewBox="0 0 32 32"><path d="M4 4h24v6H19v12h9v6H4v-6h9V10H4z" fill="currentColor"/></svg>' }), 'IRONSIDE'),
        h('p', null, `Hi ${ctx.first},`), h('p', null, fill(s.body, ctx)),
        h('span', { class: 'me-cta' }, s.ch === 'event' ? 'Save my spot' : /reorder/i.test(s.title) ? 'Reorder now' : 'See the offer'),
        h('p', { class: 'me-sig' }, `— ${a ? a.owner : 'Your rep'}, ${'Ironside Tool & Supply'}`)));
  } else if (s.ch === 'text') {
    mock = h('div', { class: 'mock m-phone' }, h('div', { class: 'ph-top' }, h('b', null, 'Ironside Tool'), h('span', null, 'Text message')), h('div', { class: 'ph-bub' }, fill(s.body, ctx)), h('div', { class: 'ph-meta' }, 'Reply STOP to opt out'));
  } else if (s.ch === 'mail') {
    mock = h('div', { class: 'mock m-card' }, h('div', { class: 'pc-l' }, h('div', { class: 'pc-big' }, '$50'), h('div', null, 'off a $500 order'), h('small', null, 'Bring this card in · 30 days')), h('div', { class: 'pc-r' }, h('span', { class: 'pc-stamp' }), h('div', null, ct ? `${ct.firstName} ${ct.lastName}` : 'Owner'), h('div', null, a ? a.name : 'Company'), h('div', null, a ? a.street : 'Street'), h('div', null, a ? `${a.city}, ${a.state} ${a.zip}` : 'City')));
  } else {
    mock = h('div', { class: 'mock m-task' }, h('div', { class: 'tk-h' }, chIcon(s.ch), h('b', null, `${s.ch === 'call' ? 'Call' : 'Visit'} task · due day ${s.day}`)),
      h('div', { class: 'tk-t' }, fill(s.title, ctx)), h('div', { class: 'tk-who' }, a ? avatar(a.owner) : null, h('span', null, `${a ? a.owner : 'Rep'} · ${a ? a.name : ''}${ct ? ` · ${ct.firstName} ${ct.lastName}` : ''}`)),
      h('div', { class: 'tk-script' }, h('span', null, 'What to say'), fill(s.body, ctx)));
  }
  return mock;
}

function journeyRow(c, a) {
  const j = resultsJourney(c, a);
  return h('div', { class: 'cp-one' }, h('div', { class: 'lbl' }, `${a.name}’s journey`), dots(j), j.bought ? h('div', { class: 'cp-onebuy' }, ic('cart'), `Bought ${moneyK(j.revenue)} on ${fmtDate(j.buys[0].order.date, false)}`) : h('div', { class: 'faint' }, 'Hasn’t bought yet'));
}
const resultsJourney = (c, a) => results(c).js.find((x) => x.a.id === a.id)?.j || { steps: [], buys: [], bought: false };
function dots(j) {
  return h('div', { class: 'cm-dots' }, j.steps.map((s) => h('span', { class: 'dot-s ' + s.st + (s.credited ? ' cred' : ''), title: `Day ${s.day} · ${CHANNELS[s.ch].label}: ${OUTCOME_LABEL[s.st] || s.st}${s.credited ? ' — then they bought' : ''}`, html: icon(CHANNELS[s.ch].icon) })),
    j.bought ? h('span', { class: 'dot-s buy', title: 'Bought', html: icon('cart') }) : null);
}

// =====================================================================
// RESULTS
// =====================================================================
function resultsBlock(c, r, render) {
  const n = r.accs.length;
  const funnel = [['In the audience', n], ['Reached', r.reached], ['Engaged', r.engaged], ['Bought', r.buyers.length]];
  const maxD = Math.max(1, ...r.daily);
  const steps = stepsOf(c).filter((s) => s.on);
  const tile = (l, v, s, k = '') => h('div', { class: 'kpi-tile ' + k }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v), s ? h('div', { class: 's' }, s) : null);
  const wrap = h('div', { class: 'cr' });

  wrap.append(h('div', { class: 'kpi-row cr-kpis' },
    tile('Bought', `${r.buyers.length} of ${n}`, `${pctR(r.rate)} of the audience`),
    tile('Sales from them', moneyK(r.revenue), `${moneyK(r.buyers.length ? r.revenue / r.buyers.length : 0)} each`),
    tile('Extra sales', '+' + moneyK(r.extra), 'beyond what they’d have bought anyway', 'hot'),
    tile('Cost', moneyK(r.cost), r.cost && r.extra ? `${(r.extra / r.cost).toFixed(1)}× back on extra sales` : 'sends, offers and rep time')));

  // the number that matters
  wrap.append(h('div', { class: 'cr-grid' },
    h('section', { class: 'panel cr-vs' },
      h('div', { class: 'panel-head' }, h('h3', null, ic('target'), 'Did it work?'), h('span', { class: 'faint' }, `first ${r.day} days`)),
      h('p', { class: 'cr-say' }, r.day === 0 && !r.buyers.length ? h('span', null, h('b', null, 'Just launched. '), 'The first messages went out today and the rep tasks are on their lists. Purchases show up here as they happen.') : r.extra > 0 ? h('span', null, 'Yes. ', h('b', null, pctR(r.rate)), ` of them ${goalPast(c.goal)}. Without the campaign we’d expect about `, h('b', null, pctR(r.usual)), ' — so it brought in about ', h('b', { class: 'hl' }, '+' + moneyK(r.extra)), ' in extra sales.')
        : h('span', null, 'Not yet. ', h('b', null, pctR(r.rate)), ` ${goalPast(c.goal)} — about what they’d have done anyway (${pctR(r.usual)}).`)),
      h('div', { class: 'cr-bars' },
        h('div', null, h('span', null, 'Anyway'), h('div', { class: 'crb' }, h('i', { class: 'u', style: `width:${Math.max(1, r.usual * 100)}%` })), h('b', null, pctR(r.usual))),
        h('div', null, h('span', null, 'With it'), h('div', { class: 'crb' }, h('i', { class: 't', style: `width:${Math.max(1, r.rate * 100)}%` })), h('b', null, pctR(r.rate)))),
      h('p', { class: 'faint cr-how' }, `“Anyway” = how many of these ${n} customers would have ${goalPast(c.goal)} in these ${r.day} days without the campaign. In this demo we know which purchases the campaign drove; live, a 10% hold-out group that never gets the campaign tells you.`)),
    h('section', { class: 'panel cr-fun' },
      h('div', { class: 'panel-head' }, h('h3', null, ic('funnel'), 'From send to sale')),
      h('div', { class: 'cr-funnel' }, funnel.map(([l, v], i) => h('div', { class: 'cf-row' + (i === 3 ? ' hot' : '') }, h('span', null, l), h('div', { class: 'cf-bar' }, h('i', { style: `width:${(v / Math.max(1, n)) * 100}%` })), h('b', null, v)))),
      h('div', { class: 'cr-days' },
        h('div', { class: 'lbl' }, 'Purchases by day', h('span', { class: 'r' }, 'icons = touches')),
        h('div', { class: 'cd-plot' }, r.daily.map((v, d) => h('div', { class: 'cd-col' + (d > r.day ? ' fut' : ''), title: `Day ${d}: ${v} bought` },
          h('div', { class: 'cd-touch' }, steps.filter((s) => s.day === d).map((s) => chIcon(s.ch, 'xs'))),
          h('i', { style: `height:${(v / maxD) * 100}%` })))),
        h('div', { class: 'cd-ax' }, h('span', null, 'Day 0'), h('span', null, `Day ${r.W}`))))));

  // demo fast-forward
  if (statusOf(c) === 'running') wrap.append(h('div', { class: 'cr-ff' },
    h('div', null, h('b', null, `Day ${r.day} of ${r.W}.`), ` ${steps.filter((s) => s.day > r.day).length} touches still to go. Want to see how it ends?`),
    h('button', { class: 'btn', onclick: () => { fastForward(c); toast('Jumped ahead to the end of the campaign'); render(); } }, ic('ff'), `Fast-forward to day ${r.W}`, h('small', null, 'demo'))));

  // who bought
  const credit = (j) => j.credit ? h('span', { class: 'cr-credit' }, chIcon(j.credit.ch, 'xs'), `Day ${j.credit.day} ${CHANNELS[j.credit.ch].label.toLowerCase()}`) : null;
  const what = (j) => {
    const it = j.buys[0].order.items.map((x) => ({ p: productBySku.get(x.sku), x })).filter((y) => y.p);
    return it.slice(0, 2).map((y) => `${y.x.qty > 1 ? y.x.qty + '× ' : ''}${y.p.brand} ${y.p.name}`).join(', ') + (it.length > 2 ? ` +${it.length - 2}` : '');
  };
  wrap.append(h('section', { class: 'panel cr-buyers' },
    h('div', { class: 'panel-head' }, h('h3', null, ic('cart'), `Who bought`), h('span', { class: 'faint' }, `${r.buyers.length} customers · ${moneyK(r.revenue)} · newest first`)),
    r.buyers.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'grid cr-tbl' },
      h('thead', null, h('tr', null, ['Customer', 'Their journey', 'Bought', 'What', 'Amount', 'What got them'].map((x) => h('th', null, x)))),
      h('tbody', null, r.buyers.map(({ a, j }) => h('tr', { onclick: () => openAccountFn(a.id) },
        h('td', null, h('b', null, a.name), h('div', { class: 'faint' }, a.owner)),
        h('td', null, dots(j)),
        h('td', { class: 'nowrap' }, fmtDate(j.buys[0].order.date, false), h('div', { class: 'faint' }, `day ${j.buyDay}`)),
        h('td', { class: 'cr-what' }, what(j)),
        h('td', { class: 'num' }, h('b', null, money(j.revenue))),
        h('td', null, credit(j))))))) : h('div', { class: 'empty' }, 'Nobody has bought yet.')));

  // close the loop (once it has run its course)
  const non = r.nonBuyers;
  if (statusOf(c) === 'done') wrap.append(h('section', { class: 'panel cr-next' },
    h('div', { class: 'panel-head' }, h('h3', null, ic('refresh'), 'Close the loop'), h('span', { class: 'faint' }, `${non.length} haven’t bought`)),
    h('div', { class: 'cn-body' },
      h('div', { class: 'cn-who' }, non.slice(0, 14).map((a) => h('button', { class: 'cn-chip', onclick: () => openAccountFn(a.id) }, a.name)), non.length > 14 ? h('span', { class: 'faint' }, `+${non.length - 14} more`) : null),
      h('div', { class: 'cn-acts' },
        h('button', { class: 'btn primary', disabled: non.length ? null : true, onclick: () => { const t = tagNonBuyers(c); toast(`Tagged ${non.length} customers — their campaign is ready`); go('marketing', null, `new.tag.${t.id}`); } }, ic('tag'), 'Tag them & plan the follow-up'),
        h('span', { class: 'faint' }, 'Makes a tag of the non-buyers. Like every tag, it gets a campaign of its own.')))));
  return wrap;
}

function audiencePanel(c, accs, r) {
  const rows = accs.slice().sort((x, y) => x.name.localeCompare(y.name));
  const js = r ? new Map(r.js.map((x) => [x.a.id, x.j])) : null;
  return h('section', { class: 'panel cp-audp' },
    h('div', { class: 'panel-head' }, h('h3', null, ic('users'), 'Who’s in it'), h('span', { class: 'faint' }, r ? `${accs.length} customers, snapshotted at launch` : `${accs.length} customers right now — the list is locked in when you launch`)),
    h('div', { class: 'cp-who' }, rows.map((a) => {
      const j = js ? js.get(a.id) : null;
      return h('button', { class: 'cp-wrow' + (j && j.bought ? ' bought' : ''), onclick: () => openAccountFn(a.id) },
        h('span', { class: 'cw-n' }, h('b', null, a.name), h('small', null, `${a.owner} · ${a.city}`)),
        j ? dots(j) : null);
    })));
}

/** Account profile: the campaigns this customer has been in. */
export function accountJourneys(list) {
  if (!list.length) return null;
  return h('div', { class: 'section' }, h('h3', null, 'Campaigns', h('span', { class: 'r faint' }, `${list.length} · newest first`)),
    h('div', { class: 'aj' }, list.map(({ c, j }) => h('a', { class: 'aj-row', href: `#/marketing/${c.id}` },
      h('div', { class: 'aj-t' }, h('b', null, c.name), statusChip(c)),
      dots(j),
      h('div', { class: 'aj-r' }, j.bought ? h('span', { class: 'aj-buy' }, ic('cart'), `Bought ${moneyK(j.revenue)} on day ${j.buyDay}${j.credit ? ` — after the ${CHANNELS[j.credit.ch].label.toLowerCase()}` : ''}`) : h('span', { class: 'faint' }, statusOf(c) === 'done' ? 'Didn’t buy in the window' : 'No purchase yet'))))));
}

/** A small "run a campaign" link for tag and list pages. */
export function campaignLink(kind, id) {
  const last = campaigns().find((c) => c.audience.kind === kind && c.audience.id === id);
  const aud = audience(audKey(kind, id));
  if (!aud) return null;
  return h('a', { class: 'btn cm-link', href: last && statusOf(last) === 'running' ? `#/marketing/${last.id}` : `#/marketing/new.${kind}.${id}` }, ic('megaphone'),
    last && statusOf(last) === 'running' ? `Campaign running · day ${dayOf(last)}` : `Campaign: ${titleOf({ ...draftFor(aud) })}`);
}
