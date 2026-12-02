// Everything here runs locally in the browser. Nothing is uploaded.
const MODEL_ID = 'ai8shiro/deepfake-audio-wav2vec2-ONNX';
let clfPromise = null;

export async function decodeTo16k(blobOrFile, maxSec = 12) {
  const buf = await blobOrFile.arrayBuffer();
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const dec = await ctx.decodeAudioData(buf); ctx.close();
  const len = Math.min(dec.length, Math.floor(dec.sampleRate * maxSec));
  const mono = new Float32Array(len);
  for (let c = 0; c < dec.numberOfChannels; c++) { const d = dec.getChannelData(c); for (let i = 0; i < len; i++) mono[i] += d[i] / dec.numberOfChannels; }
  const off = new OfflineAudioContext(1, Math.ceil(len * 16000 / dec.sampleRate), 16000);
  const src = off.createBufferSource(); const b = off.createBuffer(1, len, dec.sampleRate); b.copyToChannel(mono, 0); src.buffer = b; src.connect(off.destination); src.start();
  const out = await off.startRendering();
  return { pcm: out.getChannelData(0).slice(), rawRate: dec.sampleRate, raw: mono, duration: len / dec.sampleRate };
}

// --- small FFT ---
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) { const a = i + j, b = i + j + len / 2; const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; }
    }
  }
}

// Forensic cues (heuristic). These are weak signals, shown as supporting evidence only.
export function forensicCues(x, sr) {
  const N = 1024, hop = 512, frames = [];
  const win = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)));
  const rms = [], flat = [], hf = [];
  for (let s = 0; s + N <= x.length; s += hop) {
    const re = new Float32Array(N), im = new Float32Array(N); let e = 0;
    for (let i = 0; i < N; i++) { const v = x[s + i]; re[i] = v * win[i]; e += v * v; }
    rms.push(Math.sqrt(e / N)); fft(re, im);
    let lsum = 0, sum = 0, high = 0, tot = 0; const half = N / 2;
    for (let k = 1; k < half; k++) { const p = re[k] * re[k] + im[k] * im[k] + 1e-12; lsum += Math.log(p); sum += p; tot += p; if (k > half * 0.8) high += p; }
    flat.push(Math.exp(lsum / half) / (sum / half)); hf.push(high / tot);
  }
  if (rms.length < 8) return { score: 0.3, cues: [], ok: false };
  const sorted = [...rms].sort((a, b) => a - b), floor = sorted[Math.floor(sorted.length * 0.05)], peak = sorted[Math.floor(sorted.length * 0.95)];
  const mean = rms.reduce((a, b) => a + b, 0) / rms.length, sd = Math.sqrt(rms.reduce((a, b) => a + (b - mean) ** 2, 0) / rms.length);
  const cv = sd / (mean + 1e-9), dyn = 20 * Math.log10((peak + 1e-9) / (floor + 1e-9)), hfm = hf.reduce((a, b) => a + b, 0) / hf.length;
  const cues = []; let s = 0.25;
  if (floor < 1e-4) { s += 0.2; cues.push('Unnaturally clean silence (no room or line noise)'); }
  if (cv < 0.45) { s += 0.15; cues.push('Very even loudness — little natural variation'); }
  if (dyn > 55) { s += 0.1; cues.push('Extreme gaps between loud and quiet parts'); }
  if (sr >= 16000 && hfm < 0.002) { s += 0.1; cues.push('Almost no high-frequency detail'); }
  if (!cues.length) cues.push('No strong synthetic cues in loudness or noise floor');
  return { score: Math.max(0.05, Math.min(0.85, s)), cues, ok: true };
}

async function getClassifier(onProgress) {
  if (!clfPromise) clfPromise = (async () => {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.allowLocalModels = false;
    const opts = { progress_callback: p => p.status === 'progress' && onProgress?.(Math.round(p.progress || 0)) };
    try { return await pipeline('audio-classification', MODEL_ID, { ...opts, dtype: 'q4' }); }
    catch (e) { console.warn('q4 failed', e); return await pipeline('audio-classification', MODEL_ID, { ...opts, dtype: 'fp32' }); }
  })();
  return clfPromise;
}

const FAKE = /fake|spoof|synth|deepfake|\bai\b|generated|cloned|bonafide_no/i, REAL = /real|bona|human|genuine|authentic/i;
export async function modelCheck(pcm, onProgress) {
  try {
    const clf = await getClassifier(onProgress);
    const win = 16000 * 6, scores = [];
    for (let s = 0; s < Math.max(1, pcm.length - win / 2); s += win) {
      const seg = pcm.slice(s, s + win); if (seg.length < 16000) break;
      const out = await clf(seg, { top_k: 5 });
      let f = out.find(o => FAKE.test(o.label)), r = out.find(o => REAL.test(o.label));
      if (f) scores.push(f.score); else if (r) scores.push(1 - r.score); else return { ok: false, reason: 'unmapped labels: ' + out.map(o => o.label).join(',') };
    }
    if (!scores.length) return { ok: false, reason: 'clip too short' };
    return { ok: true, p: scores.reduce((a, b) => a + b, 0) / scores.length };
  } catch (e) { console.warn('model error', e); return { ok: false, reason: String((e && e.message) || e) }; }
}

export function startMeter(stream, onLevel) {
  const ctx = new AudioContext(), an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an);
  const d = new Uint8Array(an.fftSize); let on = true;
  (function loop() { if (!on) return; an.getByteTimeDomainData(d); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v - 128)); onLevel(m / 128); requestAnimationFrame(loop); })();
  return () => { on = false; ctx.close(); onLevel(0); };
}
