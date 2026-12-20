// Marketing in Simple mode: pick who, see what they get, send it, see who bought.
// Same campaigns, same engine and same URLs as the Nerd mode page.
import { h, ic, icon, moneyK, fmtDate, toast, avatar } from '../ui.js?v=fd59c25f';
import { get, productBySku, brandsList } from '../data.js?v=fd59c25f';
import { go } from '../router.js?v=fd59c25f';
import {
  CHANNELS, STAGES, audiences, audience, audKey, campaigns, campaign, statusOf, dayOf, windowOf, stepsOf,
  draftFor, launch, fastForward, results, ctxFor, fill, titleOf, tagNonBuyers, PLAYBOOKS,
} from '../campaigns.js?v=fd59c25f';
import { messageMock } from './marketing.js?v=fd59c25f';
import { openAccount } from './records.js?v=fd59c25f';

const chIcon = (ch) => h('span', { class: 'chi ch-' + ch, title: CHANNELS[ch].label, html: icon(CHANNELS[ch].icon) });
const audOf = (c) => audience(audKey(c.audience.kind, c.audience.id));
const dayName = (d) => (d ? `Day ${d}` : 'Launch day');
// lower-case the first word for mid-sentence use, but not a brand or a name ("DeWalt", "Milwaukee")
const lower = (s = '') => { const w = s.split(/[\s·,]/)[0]; const keep = /[A-Z].*[A-Z]/.test(w) || brandsList().includes(w) || /^[A-Z]{2,}/.test(w); return (keep ? s : s.replace(/^./, (x) => x.toLowerCase())).replace(/\.$/, ''); };

export function simpleMarketingView(root, param) {
  const page = h('div', { class: 'page sp sp-mk' });
  root.append(page);
  const render = () => { page.replaceChildren(); if (param) campaignPage(page, param, render); else home(page); };
  render();
  return { refresh: render };
}

// ---------------------------------------------------------------------
function home(page) {
  const cs = campaigns();
  const live = new Map(cs.filter((c) => statusOf(c) === 'running').map((c) => [audKey(c.audience.kind, c.audience.id), c]));
  const order = STAGES.map((s) => s.id);
  const auds = audiences().map((a) => ({ a, n: a.members().length })).filter((x) => x.n)
    .sort((x, y) => order.indexOf(x.a.stage) - order.indexOf(y.a.stage) || y.n - x.n);

  page.append(
    h('div', { class: 'sp-top' }, h('div', null, h('div', { class: 'eyebrow' }, 'Marketing'), h('h1', { class: 'display' }, 'Reach the right customers. See who bought.'))),
    h('ol', { class: 'sp-how' }, [
      ['Pick who', 'A group of your customers, like everyone who stopped ordering.'],
      ['We reach out', 'Emails, texts and postcards go out on their own. Calls land on reps’ lists.'],
      ['See who bought', 'Everyone who buys shows up here by name, with what they bought.'],
    ].map(([t, s], i) => h('li', null, h('i', null, i + 1), h('div', null, h('b', null, t), h('span', null, s))))),
    cs.length ? h('section', { class: 'sp-card' },
      h('div', { class: 'sp-h' }, h('h3', null, 'How your campaigns did')),
      h('div', { class: 'sp-list' }, cs.map((c) => {
        const r = results(c), st = statusOf(c), aud = audOf(c);
        return h('a', { class: 'sp-row sp-cmp', href: `#/marketing/${c.id}` },
          h('span', { class: 'sp-state ' + st }, st === 'running' ? `Running · day ${dayOf(c)} of ${windowOf(c)}` : 'Finished'),
          h('div', { class: 'sr-m' }, h('b', null, c.name || titleOf(c)), h('span', null, `${r.accs.length} customers${aud ? ' · ' + aud.name : ''}`)),
          h('div', { class: 'sr-r' }, h('b', null, `${r.buyers.length} bought`), h('span', null, `${moneyK(r.revenue)} in sales`)),
          h('span', { class: 'sp-go', html: icon('chevron') }));
      }))) : null,
    h('section', { class: 'sp-card' },
      h('div', { class: 'sp-h' }, h('h3', null, 'Ready to go'), h('span', { class: 'faint' }, 'a campaign for every group of customers')),
      h('div', { class: 'sp-list' }, auds.map(({ a, n }) => {
        const run = live.get(a.key);
        const about = a.about && a.about.toLowerCase() !== a.name.toLowerCase() ? a.about : '';
        return h('a', { class: 'sp-row sp-aud', href: run ? `#/marketing/${run.id}` : `#/marketing/new.${a.kind}.${a.id}` },
          h('span', { class: 'sa-n' }, h('b', null, n), h('small', null, n === 1 ? 'customer' : 'customers')),
          h('div', { class: 'sr-m' }, h('b', null, titleOf(draftFor(a))), h('span', null, a.name + (about ? ` — ${lower(about)}` : ''))),
          run ? h('span', { class: 'sp-state running' }, 'Running') : h('span', { class: 'btn sm primary sa-go' }, 'Start'));
      }))));
}

// ---------------------------------------------------------------------
function campaignPage(page, param, render) {
  let c, aud, isDraft = false;
  if (param.startsWith('new.')) {
    const [, kind, id] = param.split('.');
    aud = audience(audKey(kind, id));
    if (!aud) { page.append(h('div', { class: 'sp-empty' }, 'That group of customers is gone.')); return; }
    c = draftFor(aud);
    c.members = aud.members().map((a) => a.id);
    isDraft = true;
  } else {
    c = campaign(param);
    if (!c) { page.append(h('div', { class: 'sp-empty' }, 'Campaign not found.')); return; }
    aud = audOf(c);
  }
  const pb = PLAYBOOKS[c.play];
  const name = c.name || titleOf(c);
  const steps = stepsOf(c).filter((s) => s.on);
  const accs = c.members.map((id) => get('accounts', id)).filter(Boolean);
  const ctx0 = ctxFor(c, null);
  const st = isDraft ? 'draft' : statusOf(c);

  page.append(h('div', { class: 'sp-ctop' },
    h('a', { class: 'cp-back', href: '#/marketing' }, ic('arrow'), 'Marketing'),
    !isDraft ? h('span', { class: 'sp-state ' + st }, st === 'running' ? `Running · day ${dayOf(c)} of ${windowOf(c)}` : 'Finished') : null,
    h('h1', { class: 'display' }, name),
    h('p', { class: 'sp-why' }, fill(pb.why, ctx0))));

  const step = (n, title, ...kids) => h('section', { class: 'sp-step' + (kids.length ? '' : ' dim') }, h('div', { class: 'ss-n' }, n), h('div', { class: 'ss-b' }, h('h3', null, title), ...kids));

  if (isDraft) {
    const calls = steps.filter((s) => CHANNELS[s.ch].task).length * accs.length;
    page.append(
      step(1, 'Who gets it',
        h('p', null, h('b', null, `${accs.length} customers`), aud.about ? ` — ${lower(aud.about)}.` : '.'),
        h('div', { class: 'sp-names' }, accs.slice(0, 10).map((a) => h('button', { onclick: () => openAccount(a.id) }, a.name)), accs.length > 10 ? h('span', null, `and ${accs.length - 10} more`) : null)),
      step(2, 'What they get', h('p', null, `${steps.length} messages over ${windowOf(c)} days. Each one is written to that customer: their name, their rep, what they buy. Tap one to see it.`), messages(c, steps, accs[0] || null, ctx0, steps[0] ? steps[0].i : -1)),
      step(3, 'Send it',
        h('p', null, calls ? `Emails, texts and postcards go out on their own. ${calls} calls or visits go on reps’ lists, in Today and Impact 10.` : 'Everything goes out on its own. Nobody has to remember a thing.'),
        h('p', { class: 'faint' }, 'Anyone who buys stops getting messages.'),
        h('button', { class: 'btn primary lg sp-launch', disabled: accs.length && steps.length ? null : true, onclick: () => {
          const made = launch({ ...c, name });
          toast(calls ? `Launched · ${calls} calls and visits are on reps’ lists` : `Launched to ${accs.length} customers`);
          go('marketing', null, made.id);
        } }, ic('megaphone'), `Launch to ${accs.length} customers`)),
      step(4, 'See who bought', h('p', { class: 'faint' }, 'Once it’s running, this page shows everyone who buys: what they bought, and which message came just before.')));
    return;
  }

  // ---- launched: the result first ----
  const r = results(c);
  const n = r.accs.length;
  const goalItem = (j) => { const o = j.buys[0].order; const it = o.items.slice().sort((x, y) => y.qty * y.price - x.qty * x.price)[0]; const p = it && productBySku.get(it.sku); return p ? `${p.brand} ${p.name}` : 'an order'; };
  page.append(h('section', { class: 'sp-result' },
    st === 'running' && r.day === 0 ? h('div', { class: 'spr-say' }, h('b', null, 'Just launched. '), 'The first messages went out today and the calls are on reps’ lists. Buyers show up here as they happen.')
      : h('div', { class: 'spr-big' },
        h('div', null, h('b', null, `${r.buyers.length} of ${n}`), h('span', null, st === 'running' ? 'have bought so far' : 'bought')),
        h('div', null, h('b', null, moneyK(r.revenue)), h('span', null, 'in sales from them')),
        r.extra > 0 ? h('div', { class: 'hot' }, h('b', null, '+' + moneyK(r.extra)), h('span', null, 'more than they’d have bought without it')) : null),
    st === 'running' ? h('div', { class: 'spr-run' },
      h('div', { class: 'spr-bar' }, h('i', { style: `width:${(r.day / r.W) * 100}%` })), h('span', null, `Day ${r.day} of ${r.W}`),
      h('button', { class: 'btn sm', onclick: () => { fastForward(c); toast('Skipped ahead to the end'); render(); } }, ic('ff'), 'Skip to the end', h('small', null, 'demo'))) : null));

  page.append(step(r.buyers.length ? '✓' : '…', 'Who bought',
    r.buyers.length ? h('div', { class: 'sp-buyers' }, r.buyers.map(({ a, j }) => h('button', { class: 'sp-buyer', onclick: () => openAccount(a.id) },
      avatar(a.name, 'sm'),
      h('div', { class: 'sb-m' }, h('b', null, a.name), h('span', null, `${goalItem(j)} · ${fmtDate(j.buys[0].order.date, false)}`)),
      h('div', { class: 'sb-r' }, h('b', null, moneyK(j.revenue)), j.credit ? h('span', null, `after the ${CHANNELS[j.credit.ch].label.toLowerCase()}`) : null))))
      : h('p', { class: 'faint' }, st === 'running' ? 'Nobody yet. Purchases show up here as they happen.' : 'Nobody bought this time.')));

  if (st === 'done') {
    const non = r.nonBuyers.length;
    page.append(step('→', 'Next: try again with the rest',
      h('p', null, non ? `${non} customers didn’t buy. Give them a second try with a different message.` : 'Everyone bought. Nice.'),
      non ? h('button', { class: 'btn primary', onclick: () => { const t = tagNonBuyers(c); toast(`Grouped the ${non} who didn’t buy — their campaign is ready`); go('marketing', null, `new.tag.${t.id}`); } }, ic('tag'), `Plan a follow-up for the ${non}`) : null));
  }
  page.append(step('✉', 'What they got', messages(c, steps, accs[0] || null, ctx0, -1)));
}

/** The journey as a list; tap a step to see it as the customer did. */
function messages(c, steps, sample, ctx0, startOpen) {
  let openI = startOpen;
  const wrap = h('div', { class: 'sp-msgs' });
  const draw = () => wrap.replaceChildren(...steps.map((s) => h('div', { class: 'sp-msg' + (openI === s.i ? ' open' : '') },
    h('button', { class: 'sm-row', onclick: () => { openI = openI === s.i ? -1 : s.i; draw(); } },
      h('span', { class: 'sm-day' }, dayName(s.day)), chIcon(s.ch),
      h('span', { class: 'sm-t' }, h('b', null, CHANNELS[s.ch].task ? `${CHANNELS[s.ch].label} (on the rep’s list)` : CHANNELS[s.ch].label), h('span', null, fill(s.title, ctx0))),
      h('span', { class: 'sm-p' }, openI === s.i ? 'Hide' : 'See it')),
    openI === s.i ? h('div', { class: 'sm-mock' }, messageMock(c, s, sample)) : null)));
  draw();
  return wrap;
}
