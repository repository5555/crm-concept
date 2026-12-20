// Voice input using the browser's built-in speech recognition (Chrome, Edge,
// Safari). Speech is turned into text in the input box; nothing else changes.
import { h, ic, toast } from './ui.js?v=cc7bb090';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const voiceSupported = !!SR && window.isSecureContext !== false;
let active = null;

/**
 * A mic button that dictates into `input`. While listening, words appear
 * live; `onFinal(text)` runs when speech ends.
 */
export function micButton(input, { onFinal = null, cls = '', title = 'Speak instead of typing' } = {}) {
  const b = h('button', { type: 'button', class: 'mic ' + cls, title: voiceSupported ? title : 'Voice needs Chrome, Edge or Safari on https or localhost', 'aria-label': 'Voice input' }, ic('mic'));
  if (!voiceSupported) b.classList.add('off');
  b.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!voiceSupported) { toast('Voice input needs Chrome, Edge or Safari', 'mic'); return; }
    if (active && active.btn === b) { active.rec.stop(); return; }
    listen(input, b, onFinal);
  });
  return b;
}

export function listen(input, btn = null, onFinal = null) {
  if (!voiceSupported) { toast('Voice input needs Chrome, Edge or Safari', 'mic'); return; }
  if (active) active.rec.abort();
  const rec = new SR();
  rec.lang = navigator.language || 'en-US';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  const base = input.value.trim() ? input.value.trim() + ' ' : '';
  let heard = '';
  active = { rec, btn };
  btn && btn.classList.add('live');
  input.classList.add('listening');
  input.setAttribute('data-ph', input.placeholder);
  input.placeholder = 'Listening…';
  rec.onresult = (e) => {
    heard = '';
    for (let i = 0; i < e.results.length; i++) heard += e.results[i][0].transcript;
    input.value = base + heard.trim();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  rec.onerror = (e) => {
    const msg = { 'not-allowed': 'Microphone is blocked — allow it in the browser’s site settings', 'service-not-allowed': 'Microphone is blocked — allow it in the browser’s site settings', network: 'Voice service is unreachable from this browser', 'no-speech': 'Didn’t catch that — tap the mic and try again', 'audio-capture': 'No microphone found' }[e.error];
    if (msg && e.error !== 'aborted') toast(msg, 'mic');
  };
  rec.onend = () => {
    btn && btn.classList.remove('live');
    input.classList.remove('listening');
    input.placeholder = input.getAttribute('data-ph') || '';
    if (active && active.rec === rec) active = null;
    input.focus();
    if (heard.trim() && onFinal) onFinal(input.value);
  };
  try { rec.start(); } catch { /* already started */ }
}
