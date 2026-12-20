// Cache-busting: stamp every script import (and the stylesheet) with a
// version taken from the code itself, so browsers fetch the new files after a
// publish instead of running a cached copy.
//
//   node scripts/stamp.mjs
//
// Run it before committing a release. The version only changes when the code
// does, so running it twice is harmless.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SPEC = /((?:from|import)\s*\(?\s*)(['"])(\.{1,2}\/[^'"?]+?\.js)(?:\?v=\w+)?\2/g;
const strip = (s) => s.replace(SPEC, '$1$2$3$2').replace(/(src\/app\.js|styles\.css)\?v=\w+/g, '$1');

function files(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : [];
  }).sort();
}

const js = files(join(ROOT, 'src'));
const css = join(ROOT, 'styles.css');
const html = join(ROOT, 'index.html');

// version = hash of the code with any old stamps removed
const h = createHash('sha1');
for (const f of [...js, css]) h.update(relative(ROOT, f)).update(strip(readFileSync(f, 'utf8')));
const v = h.digest('hex').slice(0, 8);

let changed = 0;
for (const f of js) {
  const before = readFileSync(f, 'utf8');
  const after = before.replace(SPEC, (m, pre, q, path) => `${pre}${q}${path}?v=${v}${q}`);
  if (after !== before) { writeFileSync(f, after); changed++; }
}
const page = readFileSync(html, 'utf8');
const stamped = page.replace(/src\/app\.js(\?v=\w+)?/, `src/app.js?v=${v}`).replace(/styles\.css(\?v=\w+)?/, `styles.css?v=${v}`);
if (stamped !== page) { writeFileSync(html, stamped); changed++; }
console.log(`version ${v} · ${changed} file(s) updated`);
