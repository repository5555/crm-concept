// Simple vs Nerd mode: the same CRM and the same data, shown two ways.
// Simple is for a rep who wants to know what to do next; Nerd mode has every
// number, chart and setting. Pages check isSimple() and pick their version,
// so nothing is kept twice.
const KEY = 'ironside-view';
export const isSimple = () => localStorage.getItem(KEY) === 'simple';
export function setSimple(on) {
  localStorage.setItem(KEY, on ? 'simple' : 'nerd');
  document.body.classList.toggle('simple', on);
}
/** Simple versions of shared openers (set by views/simple.js), so records.js needn't import it. */
export const simpleOpeners = { account: null };
