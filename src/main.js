import './style.css';
import { createScene } from './scene.js';
import { decodeTo16k, forensicCues, modelCheck, startMeter } from './audio.js';
import { analyseWords, SAMPLE, newFamilyCode } from './scam.js';

const $ = id => document.getElementById(id);
const scene = createScene($('scene'));
const st = { voice: null, words: null };

// tabs
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
  ['voice', 'words', 'code'].forEach(t => $('pane-' + t).hidden = t !== b.dataset.tab);
}));

// recording
let rec, chunks, stopMeter, timer;
$('recBtn').addEventListener('click', async () => {
  if (rec && rec.state === 'recording') { rec.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
    chunks = []; rec = new MediaRecorder(stream); stopMeter = startMeter(stream, scene.setLevel);
    rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = () => { clearTimeout(timer); stopMeter(); stream.getTracks().forEach(t => t.stop()); $('recBtn').textContent = '● Record'; $('recBtn').classList.remove('rec'); runVoice(new Blob(chunks, { type: rec.mimeType })); };
    rec.start(); timer = setTimeout(() => rec.state === 'recording' && rec.stop(), 12000);
    $('recBtn').textContent = '■ Stop'; $('recBtn').classList.add('rec'); $('voiceStatus').textContent = 'Listening… hold the phone speaker near the mic.';
  } catch { $('voiceStatus').textContent = 'Microphone blocked — upload an audio file instead.'; }
});
$('fileIn').addEventListener('change', e => { const f = e.target.files[0]; if (f) runVoice(f); });

async function runVoice(blob) {
  const p = $('player'); p.src = URL.createObjectURL(blob); p.hidden = false;
  $('voiceStatus').textContent = 'Analysing on your device…'; scene.setBusy(true);
  try {
    const a = await decodeTo16k(blob);
    if (a.duration < 2) throw new Error('Clip too short — please give at least 3 seconds of speech.');
    const cues = forensicCues(a.raw, a.rawRate);
    const m = await modelCheck(a.pcm, pct => $('voiceStatus').textContent = `Loading AI model (~90 MB, first time only)… ${pct}%`);
    st.voice = { cues, model: m, duration: a.duration };
    $('voiceStatus').textContent = m.ok ? 'Done. See the result.' : 'Done (basic mode — AI model unavailable offline).';
  } catch (e) { st.voice = null; $('voiceStatus').textContent = e.message || 'Could not read that audio.'; }
  scene.setBusy(false); show();
}

// words
$('sampleBtn').addEventListener('click', () => { $('words').value = SAMPLE; });
$('wordsBtn').addEventListener('click', () => {
  const t = $('words').value.trim(); if (!t) return;
  st.words = { ...analyseWords(t), text: t }; show();
});

// family code
const setCode = () => $('codeBox').textContent = newFamilyCode();
$('codeBtn').addEventListener('click', setCode); setCode();
$('copyBtn').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('codeBox').textContent); $('copyBtn').textContent = 'Copied ✓'; setTimeout(() => $('copyBtn').textContent = 'Copy', 1500); } catch {} });
$('closeRes').addEventListener('click', () => { $('result').hidden = true; document.body.classList.remove('has-result'); scene.setRisk(0); });

function esc(s) { return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function show() {
  const v = st.voice, w = st.words; if (!v && !w) return;
  let vs = 0, why = [];
  if (v) {
    if (v.model.ok) { vs = 0.75 * v.model.p + 0.25 * v.cues.score; why.push(`AI voice model: ${Math.round(v.model.p * 100)}% chance this voice is synthetic`); }
    else { vs = v.cues.score * 0.7; why.push('Basic acoustic check only (AI model could not run)'); console.warn('model:', v.model.reason); window.__modelErr = v.model.reason; }
    v.cues.cues.forEach(c => why.push(c));
  }
  const ws = w ? w.score : 0;
  if (w) w.hits.length ? w.hits.forEach(h => why.push(`<b>${h.cat}:</b> “${h.phrases.map(esc).join('”, “')}”`)) : why.push('No scam-pressure phrases found');
  const risk = 1 - (1 - vs) * (1 - ws);
  const lvl = risk < 0.3 ? 0 : risk < 0.6 ? 1 : 2;
  const names = ['Low risk', 'Be careful', 'Likely a scam'], cols = ['#00c2a8', '#ffb21e', '#ff1f6b'];
  const dos = [
    ['Still confirm: call them back on a number you already have.', 'Ask for your family code.', 'Never rely on a voice alone for money.'],
    ['Hang up and call them back on their saved number.', 'Ask for your family code — a clone can’t know it.', 'Pause any payment for 30 minutes.'],
    ['Hang up now. Do not send money, gift cards or codes.', 'Call the real person on their saved number.', 'Report it: ftc.gov/complaint (US) or your local police.']
  ][lvl];
  $('result').hidden = false; document.body.classList.add('has-result'); $('result').style.setProperty('--risk', cols[lvl]);
  $('meterFill').style.background = cols[lvl]; $('meterFill').style.width = '0';
  requestAnimationFrame(() => $('meterFill').style.width = Math.max(6, Math.round(risk * 100)) + '%');
  $('verdict').textContent = `${names[lvl]} · ${Math.round(risk * 100)}%`;
  $('why').innerHTML = why.map(x => `<li>${x}</li>`).join('');
  $('doList').innerHTML = dos.map(x => `<li>${x}</li>`).join('');
  scene.setRisk(risk);
}
