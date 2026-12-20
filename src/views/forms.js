// Field-driven create/edit forms in a modal.
import { h, openModal, toast } from '../ui.js?v=cc7bb090';
import { db, create, update, INDUSTRIES, STAGES, STAGE_PROB, LEAD_STATUSES, LEAD_SOURCES, geocodeTown, fullName, TOWN_CENTERS } from '../data.js?v=cc7bb090';
import { REPS } from '../config.js?v=cc7bb090';

const towns = Object.keys(TOWN_CENTERS);
const accountOptions = () => db.accounts.slice().sort((a, b) => a.name.localeCompare(b.name)).map((a) => [a.id, a.name]);

export const FIELDS = {
  accounts: [
    { k: 'name', l: 'Company name', req: true, full: true },
    { k: 'industry', l: 'Industry', type: 'select', opts: INDUSTRIES },
    { k: 'tier', l: 'Tier', type: 'select', opts: ['A', 'B', 'C'] },
    { k: 'owner', l: 'Account owner', type: 'select', opts: REPS },
    { k: 'employees', l: 'Employees', type: 'number' },
    { k: 'phone', l: 'Phone', type: 'tel' },
    { k: 'website', l: 'Website' },
    { k: 'street', l: 'Street', full: true },
    { k: 'city', l: 'City', list: towns },
    { k: 'zip', l: 'ZIP' },
    { k: 'paymentTerms', l: 'Payment terms', type: 'select', opts: ['Net 30', 'Net 15', 'Due on receipt'] },
    { k: 'creditLimit', l: 'Credit limit ($)', type: 'number' },
    { k: 'notes', l: 'Notes', type: 'textarea', full: true },
  ],
  contacts: [
    { k: 'firstName', l: 'First name', req: true },
    { k: 'lastName', l: 'Last name', req: true },
    { k: 'title', l: 'Title' },
    { k: 'accountId', l: 'Account', type: 'select', opts: accountOptions, blank: '— No account —' },
    { k: 'email', l: 'Email', type: 'email' },
    { k: 'phone', l: 'Phone', type: 'tel' },
    { k: 'primary', l: 'Primary contact for this account', type: 'check', full: true },
    { k: 'notes', l: 'Notes', type: 'textarea', full: true },
  ],
  leads: [
    { k: 'company', l: 'Company', req: true, full: true },
    { k: 'firstName', l: 'First name' },
    { k: 'lastName', l: 'Last name' },
    { k: 'title', l: 'Title' },
    { k: 'industry', l: 'Industry', type: 'select', opts: INDUSTRIES },
    { k: 'email', l: 'Email', type: 'email' },
    { k: 'phone', l: 'Phone', type: 'tel' },
    { k: 'status', l: 'Status', type: 'select', opts: LEAD_STATUSES.filter((s) => s !== 'Converted') },
    { k: 'source', l: 'Source', type: 'select', opts: LEAD_SOURCES },
    { k: 'city', l: 'City', list: towns },
    { k: 'estValue', l: 'Est. value ($)', type: 'number' },
    { k: 'owner', l: 'Owner', type: 'select', opts: REPS },
    { k: 'score', l: 'Score (0–100)', type: 'number' },
    { k: 'interest', l: 'Interested in', full: true },
    { k: 'notes', l: 'Notes', type: 'textarea', full: true },
  ],
  opportunities: [
    { k: 'name', l: 'Opportunity name', req: true, full: true },
    { k: 'accountId', l: 'Account', type: 'select', opts: accountOptions, req: true },
    { k: 'contactId', l: 'Contact', type: 'select', opts: (v) => db.contacts.filter((c) => c.accountId === v.accountId).map((c) => [c.id, fullName(c) + ' · ' + c.title]), blank: '— None —', dependsOn: 'accountId' },
    { k: 'stage', l: 'Stage', type: 'select', opts: STAGES },
    { k: 'amount', l: 'Amount ($)', type: 'number' },
    { k: 'closeDate', l: 'Close date', type: 'date' },
    { k: 'owner', l: 'Owner', type: 'select', opts: REPS },
    { k: 'nextStep', l: 'Next step', full: true },
    { k: 'notes', l: 'Notes', type: 'textarea', full: true },
  ],
};

const DEFAULTS = {
  accounts: () => ({ industry: INDUSTRIES[0], tier: 'C', owner: REPS[0], state: 'OH', city: 'Columbus', paymentTerms: 'Net 30', creditLimit: 5000, orders: [] }),
  contacts: () => ({ primary: false }),
  leads: () => ({ status: 'New', source: 'Walk-in', owner: REPS[0], score: 50, state: 'OH', city: 'Columbus' }),
  opportunities: () => ({ stage: 'Prospecting', owner: REPS[0], amount: 0 }),
};
const TITLES = { accounts: 'account', contacts: 'contact', leads: 'lead', opportunities: 'opportunity' };

export function openForm(kind, rec = null, preset = {}, onSaved) {
  const isNew = !rec;
  const v = { ...(isNew ? DEFAULTS[kind]() : rec), ...preset };
  const fields = FIELDS[kind];
  const form = h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); save(); } });
  const controls = {};

  function control(f) {
    const val = v[f.k];
    let el;
    if (f.type === 'select') {
      const opts = typeof f.opts === 'function' ? f.opts(v) : f.opts;
      el = h('select', { class: 'input', name: f.k },
        f.blank ? h('option', { value: '' }, f.blank) : null,
        opts.map((o) => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return h('option', { value: ov, selected: String(val ?? '') === String(ov) ? true : null }, ol); }));
      el.addEventListener('change', () => { v[f.k] = el.value; fields.filter((x) => x.dependsOn === f.k).forEach((x) => { v[x.k] = ''; rebuild(x); }); });
    } else if (f.type === 'textarea') {
      el = h('textarea', { class: 'input', name: f.k }, val || '');
    } else if (f.type === 'check') {
      el = h('input', { type: 'checkbox', name: f.k, checked: !!val });
    } else {
      el = h('input', { class: 'input', name: f.k, type: f.type || 'text', value: val ?? '', required: f.req ? true : null, list: f.list ? `dl-${f.k}` : null });
    }
    controls[f.k] = el;
    if (f.type === 'check') return h('label', { class: 'check full' }, el, f.l);
    return h('label', { class: f.full ? 'full' : '', dataset: { k: f.k } }, f.l, el,
      f.list ? h('datalist', { id: `dl-${f.k}` }, f.list.map((t) => h('option', { value: t }))) : null);
  }
  function rebuild(f) {
    const old = form.querySelector(`label[data-k="${f.k}"]`);
    if (old) old.replaceWith(control(f));
  }
  fields.forEach((f) => form.append(control(f)));
  form.append(h('div', { class: 'form-actions full', style: 'grid-column:1/-1' },
    h('button', { type: 'button', class: 'btn ghost', onclick: () => m.close() }, 'Cancel'),
    h('button', { type: 'submit', class: 'btn primary' }, isNew ? `Create ${TITLES[kind]}` : 'Save changes')));

  const m = openModal(isNew ? `New ${TITLES[kind]}` : `Edit ${TITLES[kind]}`, form, { wide: true });

  function save() {
    const out = {};
    for (const f of fields) {
      const el = controls[f.k];
      if (!el) continue;
      if (f.type === 'check') out[f.k] = el.checked;
      else if (f.type === 'number') out[f.k] = el.value === '' ? null : Number(el.value);
      else out[f.k] = el.value.trim();
    }
    if (kind === 'opportunities' && out.stage) out.probability = STAGE_PROB[out.stage];
    if ((kind === 'accounts' || kind === 'leads') && (isNew || out.city !== rec.city)) Object.assign(out, geocodeTown(out.city));
    if (kind === 'contacts' && out.primary && out.accountId) db.contacts.forEach((c) => { if (c.accountId === out.accountId && (!rec || c.id !== rec.id)) c.primary = false; });
    let saved;
    if (isNew) saved = create(kind, { ...v, ...out });
    else saved = update(kind, rec.id, out);
    m.close();
    toast(isNew ? `${cap(TITLES[kind])} created` : 'Saved');
    onSaved && onSaved(saved);
  }
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
