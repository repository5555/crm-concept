// Generic, keyboard-friendly sortable table.
import { h } from '../ui.js?v=fd59c25f';

/**
 * cols: [{ key, label, render(row) -> node|string, sort(row) -> value, cls, hideSm, right }]
 * opts: { rows, onOpen(row), sortKey, sortDir, empty }
 */
export function dataTable(cols, opts) {
  let sortKey = opts.sortKey || null;
  let sortDir = opts.sortDir || 'asc';
  let sel = -1;
  const wrap = h('div', { class: 'table-wrap' });
  const table = h('table', { class: 'grid' });
  const thead = h('thead');
  const tbody = h('tbody');
  table.append(thead, tbody);
  wrap.append(table);
  let rows = [];

  function sorted() {
    const col = cols.find((c) => c.key === sortKey);
    const r = opts.rows().slice();
    if (col && col.sort) {
      const dir = sortDir === 'asc' ? 1 : -1;
      r.sort((a, b) => {
        const x = col.sort(a), y = col.sort(b);
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir;
      });
    }
    return r;
  }
  function renderHead() {
    thead.replaceChildren(h('tr', null, cols.map((c) => h('th', {
      class: [c.right ? 'r' : '', c.hideSm ? 'hide-sm' : ''].join(' '),
      style: c.width ? `width:${c.width}` : null,
      onclick: () => {
        if (!c.sort) return;
        if (sortKey === c.key) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        else { sortKey = c.key; sortDir = c.defaultDir || 'asc'; }
        render();
      },
    }, c.label, sortKey === c.key ? h('span', { class: 'arr' }, sortDir === 'asc' ? '↑' : '↓') : null))));
  }
  function render() {
    renderHead();
    rows = sorted();
    if (!rows.length) {
      tbody.replaceChildren(h('tr', null, h('td', { colspan: cols.length }, h('div', { class: 'empty' }, opts.empty || 'Nothing here yet.'))));
      return;
    }
    tbody.replaceChildren(...rows.map((row, i) => h('tr', {
      class: i === sel ? 'sel' : '',
      onclick: () => { sel = i; mark(); opts.onOpen(row); },
    }, cols.map((c) => h('td', { class: [c.right ? 'r num' : '', c.hideSm ? 'hide-sm' : '', c.cls || ''].join(' ') }, c.render(row))))));
  }
  function mark() {
    [...tbody.children].forEach((tr, i) => tr.classList.toggle('sel', i === sel));
    const tr = tbody.children[sel];
    if (tr) tr.scrollIntoView({ block: 'nearest' });
  }
  function onKey(e) {
    if (!rows.length) return false;
    if (e.key === 'ArrowDown' || e.key === 'j') { sel = Math.min(rows.length - 1, sel + 1); mark(); return true; }
    if (e.key === 'ArrowUp' || e.key === 'k') { sel = Math.max(0, sel - 1); mark(); return true; }
    if (e.key === 'Enter' && sel >= 0) { opts.onOpen(rows[sel]); return true; }
    return false;
  }
  render();
  return { el: wrap, render, onKey, count: () => rows.length };
}
