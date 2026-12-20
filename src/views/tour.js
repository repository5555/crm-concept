// A guided demo of marketing: a small coach card that walks through the
// loop — audience → journey → launch → results → next audience — moving the
// app to each screen and pointing at the part that matters.
import { h, ic } from '../ui.js?v=cc7bb090';

const KEY = 'ironside-tour';
const STEPS = [
  { route: '#/marketing', sel: '.cm-board', title: 'Every tag and list is an audience',
    body: 'This is the customer journey around the store: just started, growing, at risk, gone quiet. Each card is one of your tags or lists, and each already has a campaign built for why those customers are in it.' },
  { route: '#/marketing', sel: '.cm-card[data-id="cmp_001"]', title: 'Here’s one that already ran',
    body: '“Win them back” went to customers who hadn’t ordered in 90 days: an email with $50 off, a text, a postcard, then a call from their rep. Let’s see what happened.' },
  { route: '#/marketing/cmp_001', sel: '.cr-vs', title: 'Did it work? Measured by what they bought',
    body: 'Not opens and clicks — purchases. We count who bought inside the window, and compare it with what these same customers would have bought anyway. The gap is the extra sales the campaign earned.' },
  { route: '#/marketing/cmp_001', sel: '.cr-buyers', title: 'Who bought, what, and what got them',
    body: 'Every buyer, what they bought and the touch right before the sale. The dots are each customer’s journey — sent, opened, clicked, talked to their rep. Click a row to open the customer.' },
  { route: '#/marketing/cmp_001', sel: '.cr-next', title: 'Close the loop',
    body: 'The customers who didn’t buy become a new tag in one click — and like every tag, they get a follow-up campaign of their own.' },
  { route: '#/marketing/new.list.list_006', sel: '.jr-panel', title: 'Now launch a new one',
    body: 'The list “DeWalt shops, no Milwaukee” gets a Switch & save journey: a trade-in email, a reminder text, then the rep drops off a demo kit. Every step can be switched on or off.' },
  { route: '#/marketing/new.list.list_006', sel: '.cp-pvp', title: 'See exactly what each customer gets',
    body: 'Messages are written to each customer — their name, their rep, their shop. Pick anyone in the audience to preview it. Rep steps become real tasks with a script.' },
  { route: '#/marketing/new.list.list_006', sel: '.cp-launch', title: 'Launch it',
    body: 'One click. Messages go out on their days, and the rep visits land on each rep’s Today list and in Impact 10.',
    action: { label: 'Launch it', run: () => document.querySelector('.cp-go')?.click(), waitFor: /#\/marketing\/cmp_\d+/ } },
  { route: 'made', sel: '.cr-ff', title: 'It’s live',
    body: 'Day 0: the first messages are out and the rep tasks are on their lists. In real life you’d wait a month — for the demo, jump to the end.',
    action: { label: 'Fast-forward 30 days', run: () => document.querySelector('.cr-ff button')?.click(), stay: true } },
  { route: 'made', sel: '.cr-vs', title: 'That’s the loop',
    body: 'Tag or list → ready-made journey → launch → who bought and what it was worth → the non-buyers become the next audience. Every customer’s campaigns also show on their profile.' },
];

let card = null, hi = null;
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } };
const save = (s) => (s ? sessionStorage.setItem(KEY, JSON.stringify(s)) : sessionStorage.removeItem(KEY));

export function startTour() { save({ i: 0, made: '' }); show(); }
export function endTour() { save(null); if (card) card.remove(); card = null; if (hi) hi.classList.remove('tour-hi'); hi = null; }
/** Called after every route change so the tour can carry on. */
export function resumeTour() { if (load()) show(false); }

function routeOf(step, st) { return step.route === 'made' ? (st.made ? `#/marketing/${st.made}` : '#/marketing') : step.route; }

function show(navigate = true) {
  const st = load();
  if (!st) return;
  const step = STEPS[st.i];
  const want = routeOf(step, st);
  if (navigate && location.hash !== want) { location.hash = want; return; } // the route change calls resumeTour
  draw(st, step);
  point(step.sel);
}

function point(sel, tries = 0) {
  if (hi) hi.classList.remove('tour-hi');
  const el = document.querySelector(sel);
  if (!el) { if (tries < 25) setTimeout(() => point(sel, tries + 1), 80); return; }
  hi = el;
  el.classList.add('tour-hi');
  el.scrollIntoView({ block: el.offsetHeight > innerHeight * 0.6 ? 'start' : 'center', behavior: 'smooth' });
}

function go(i) {
  const st = load();
  if (!st) return;
  st.i = Math.max(0, Math.min(STEPS.length - 1, i));
  save(st);
  show();
}

function draw(st, step) {
  if (!card) { card = h('div', { class: 'tour', role: 'dialog', 'aria-label': 'Demo tour' }); document.body.append(card); }
  const last = st.i === STEPS.length - 1;
  const act = step.action;
  card.replaceChildren(
    h('div', { class: 'tr-top' }, h('span', null, ic('play'), `Demo tour · ${st.i + 1} of ${STEPS.length}`), h('button', { class: 'tr-x', title: 'End the tour', onclick: endTour }, ic('x'))),
    h('div', { class: 'tr-dots' }, STEPS.map((_, i) => h('i', { class: i < st.i ? 'done' : i === st.i ? 'on' : '' }))),
    h('h4', null, step.title),
    h('p', null, step.body),
    h('div', { class: 'tr-acts' },
      st.i ? h('button', { class: 'btn ghost sm', onclick: () => go(st.i - 1) }, 'Back') : h('span'),
      act ? h('button', { class: 'btn primary sm', onclick: () => {
        act.run();
        if (act.stay) { setTimeout(() => go(st.i + 1), 350); return; }
        if (act.waitFor) {
          let n = 0;
          const t = setInterval(() => {
            const m = location.hash.match(/cmp_\d+/);
            if ((m && act.waitFor.test(location.hash)) || ++n > 40) { clearInterval(t); const s2 = load(); if (s2 && m) { s2.made = m[0]; s2.i = st.i + 1; save(s2); show(); } }
          }, 100);
        }
      } }, act.label) : null,
      !act || st.i === 0 ? h('button', { class: 'btn ' + (act ? 'sm' : 'primary sm'), onclick: () => (last ? endTour() : go(st.i + 1)) }, last ? 'Finish' : 'Next', last ? null : ic('arrow')) : h('button', { class: 'btn ghost sm', onclick: () => go(st.i + 1) }, 'Skip')));
}
