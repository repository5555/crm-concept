// One entry point for "turn this sentence into a list". The UI only calls
// interpret()/interpretSync(); swap or add interpreters here.

import { AI } from '../config.js?v=cc7bb090';
import { db, brandsList, categoriesList, INDUSTRIES } from '../data.js?v=cc7bb090';
import { parseRules } from './rules.js?v=cc7bb090';
import { normalizeSpec, isEmptySpec } from './segment.js?v=cc7bb090';
import { todayISO } from '../ui.js?v=cc7bb090';

export function vocabulary() {
  return {
    today: todayISO(),
    brands: brandsList(),
    categories: categoriesList(),
    industries: INDUSTRIES,
    cities: [...new Set(db.accounts.map((a) => a.city))].sort(),
    owners: [...new Set(db.accounts.map((a) => a.owner))].sort(),
  };
}

/** Instant, offline interpretation (used for live previews while typing). */
export function interpretSync(text) {
  const { spec, understood } = parseRules(text, vocabulary());
  const s = normalizeSpec(spec);
  return { spec: s, understood, source: 'rules', empty: isEmptySpec(s) };
}

/**
 * Full interpretation. If an AI endpoint is enabled in config.js it is asked
 * first (it must return the same spec shape); any failure falls back to rules.
 */
export async function interpret(text) {
  if (AI.enabled) {
    try {
      const res = await fetch(AI.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, vocabulary: vocabulary() }),
      });
      if (res.ok) {
        const { spec } = await res.json();
        const s = normalizeSpec(spec);
        if (!isEmptySpec(s)) return { spec: s, understood: [], source: 'ai', empty: false };
      }
    } catch (e) {
      console.warn('AI interpreter unavailable, using rules', e);
    }
  }
  return interpretSync(text);
}
