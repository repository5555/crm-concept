// Tiny hash router: #/view/param?key=value
const subs = new Set();
export function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, q] = raw.split('?');
  const [view = 'today', param = null] = path.split('/').filter(Boolean);
  return { view, param, query: Object.fromEntries(new URLSearchParams(q || '')) };
}
export function go(view, query = null, param = null) {
  const qs = query ? '?' + new URLSearchParams(query).toString() : '';
  const next = `#/${view}${param ? '/' + param : ''}${qs}`;
  if (location.hash === next) subs.forEach((f) => f(parseHash()));
  else location.hash = next;
}
export function onRoute(fn) { subs.add(fn); }
window.addEventListener('hashchange', () => subs.forEach((f) => f(parseHash())));
