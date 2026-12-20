// Tags: live behaviour rules (a segment spec) or hand-picked accounts.
// Tags marked `alert` feed each rep's queue until handled or dismissed.
import { db, dataVersion, get, metrics, touch, me } from './data.js?v=fd59c25f';
import { evaluate } from './nlq/segment.js?v=fd59c25f';
import { todayISO } from './ui.js?v=fd59c25f';

let cache = { v: -1, rows: new Map(), byAcc: null };
function fresh() { if (cache.v !== dataVersion()) cache = { v: dataVersion(), rows: new Map(), byAcc: null }; }

/** Accounts carrying a tag, each with a short reason (`why`). */
export function tagRows(tag) {
  fresh();
  let r = cache.rows.get(tag.id);
  if (!r) {
    if (tag.manual) {
      r = (tag.members || []).map((id) => get('accounts', id)).filter(Boolean).map((a) => {
        const m = metrics(a);
        return { account: a, m, spend: m.spend12, qty: 0, last: m.lastDate, products: [], why: ['Added by hand'] };
      });
    } else r = evaluate(tag.rule || {});
    cache.rows.set(tag.id, r);
  }
  return r;
}
export const tagCount = (tag) => tagRows(tag).length;

/** Tags on one account, with the reason for each. */
export function tagsForAccount(accountId) {
  fresh();
  if (!cache.byAcc) {
    cache.byAcc = new Map();
    for (const t of db.tags) for (const r of tagRows(t)) {
      const list = cache.byAcc.get(r.account.id) || [];
      list.push({ tag: t, why: r.why });
      cache.byAcc.set(r.account.id, list);
    }
  }
  return cache.byAcc.get(accountId) || [];
}

// ---------- alerts ----------
export const alertKey = (tag, accountId) => `${tag.id}|${accountId}`;
/** Open alerts for a rep (or everyone with 'all'): alert-tag members not yet handled. */
export function openAlerts(owner = me()) {
  const out = [];
  for (const t of db.tags) {
    if (!t.alert) continue;
    for (const r of tagRows(t)) {
      if (owner !== 'all' && r.account.owner !== owner) continue;
      const key = alertKey(t, r.account.id);
      if (db.alertState[key]) continue;
      out.push({ tag: t, row: r, key });
    }
  }
  return out;
}
export function resolveAlert(key, status = 'dismissed') { db.alertState[key] = { status, at: todayISO() }; touch('alerts'); }
export function reopenAlert(key) { delete db.alertState[key]; touch('alerts'); }

// ---------- hand-picked tags ----------
export function toggleMember(tag, accountId) {
  const set = new Set(tag.members || []);
  if (set.has(accountId)) set.delete(accountId); else set.add(accountId);
  tag.members = [...set];
  touch('tags');
}
