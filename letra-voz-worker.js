// Tocar · Letra: reconocimiento de voz en el teléfono para alinear la letra con la grabación. Va en un worker para que la pantalla no se congele.
// Recibe los dos canales a 16 kHz, aísla la voz, busca dónde se canta y transcribe solo esos tramos.
const TJS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0';
const SR = 16000, HOP = 256, N = 1024;
const post = (type, data) => postMessage(Object.assign({ type }, data));

function fft(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) { const j = i + k + len / 2, vr = re[j] * cr - im[j] * ci, vi = re[j] * ci + im[j] * cr;
        re[j] = re[i + k] - vr; im[j] = im[i + k] - vi; re[i + k] += vr; im[i + k] += vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
// Lo que suena igual en ambos canales y en la banda de la voz se queda; además mide, cuadro a cuadro, la energía de esa voz.
function isolate(L, R, keep) {
  const n = L.length, out = new Float32Array(n), win = new Float32Array(N), frames = Math.max(0, Math.floor((n - N) / HOP) + 1), act = new Float32Array(frames);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const lo = Math.floor(120 / SR * N), hi = Math.ceil(5000 / SR * N), vlo = Math.floor(250 / SR * N), vhi = Math.ceil(3500 / SR * N);
  const lr = new Float32Array(N), li = new Float32Array(N), rr = new Float32Array(N), ri = new Float32Array(N);
  for (let f = 0; f < frames; f++) {
    const s = f * HOP;
    for (let i = 0; i < N; i++) { lr[i] = L[s + i] * win[i]; rr[i] = (R ? R[s + i] : L[s + i]) * win[i]; li[i] = 0; ri[i] = 0; }
    fft(lr, li, false); fft(rr, ri, false);
    let e = 0;
    for (let k = 0; k < N; k++) {
      const kk = k <= N / 2 ? k : N - k, mr = (lr[k] + rr[k]) / 2, mi = (li[k] + ri[k]) / 2;
      const al = Math.hypot(lr[k], li[k]), ar = Math.hypot(rr[k], ri[k]), am = Math.hypot(mr, mi);
      const c = al + ar > 1e-9 ? (2 * am) / (al + ar) : 0, g = keep ? ((kk >= lo && kk <= hi) ? c ** 6 : 0) : 1;
      lr[k] = mr * g; li[k] = mi * g;
      if (k <= N / 2 && kk >= vlo && kk <= vhi) e += (mr * mr + mi * mi) * (R ? c ** 6 : 1);
    }
    act[f] = e;
    fft(lr, li, true);
    for (let i = 0; i < N; i++) out[s + i] += lr[i] * 0.5;
  }
  let pk = 0; for (let i = 0; i < n; i++) { const v = Math.abs(out[i]); if (v > pk) pk = v; }
  if (pk > 0) for (let i = 0; i < n; i++) out[i] *= 0.9 / pk;
  return { pcm: out, act };
}
// Tramos con sonido: energía del centro suavizada medio segundo, por encima del fondo de la canción.
// Silencios de menos de 5 s se unen; cada tramo se corta en piezas de 28 s como mucho por su punto más bajo.
function segments(act, n) {
  const fs = SR / HOP, w = Math.round(fs * 0.25), m = act.length, sm = new Float32Array(m);
  const db = Array.from(act, v => 10 * Math.log10(v + 1e-10));
  for (let i = 0; i < m; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - w); j <= Math.min(m - 1, i + w); j++) { s += db[j]; c++; } sm[i] = s / c; }
  const sorted = Array.from(sm).sort((a, b) => a - b), p05 = sorted[Math.floor(m * 0.05)];
  const thr = p05 + 4; // solo deja fuera silencios y colas: la energía no distingue un solo de guitarra de la voz
  let segs = [], st = -1;
  for (let i = 0; i <= m; i++) { const on = i < m && sm[i] > thr; if (on && st < 0) st = i; if (!on && st >= 0) { segs.push([st, i]); st = -1; } }
  const gap = Math.round(fs * 5), pad = Math.round(fs * 1.0), merged = [];
  for (const s of segs) { const L = merged[merged.length - 1]; if (L && s[0] - L[1] < gap) L[1] = s[1]; else merged.push(s.slice()); }
  const out = [], maxF = Math.round(fs * 28);
  for (let [a, b] of merged) {
    a = Math.max(0, a - pad); b = Math.min(m, b + pad); if (b - a < fs * 0.6) continue;
    while (b - a > maxF) { let cut = a + maxF, lowV = Infinity; for (let i = a + Math.round(maxF * 0.6); i < a + maxF; i++) if (sm[i] < lowV) { lowV = sm[i]; cut = i; } out.push([a, cut]); a = cut; }
    out.push([a, b]);
  }
  return out.map(([a, b]) => [a * HOP, Math.min(n, b * HOP + N)]);
}
// Whisper a veces se queda repitiendo una frase en un tramo sin voz clara: más de 2 repeticiones seguidas se recortan.
function unloop(words) {
  const out = [];
  for (const w of words) {
    out.push(w);
    for (let k = 1; k <= 6; k++) {
      if (out.length < k * 3) continue;
      const tail = i => out.slice(out.length - k * (i + 1), out.length - k * i).map(x => x.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')).join(' ');
      if (tail(0) === tail(1) && tail(1) === tail(2)) { out.splice(out.length - k, k); break; }
    }
  }
  return out;
}

// frases que Whisper inventa en tramos sin voz (vienen de los subtítulos con que se entrenó)
const JUNK = /(subt[ií]tulos?\s+(realizados\s+)?por|amara\s*\.?\s*org|gracias\s+por\s+ver|suscr[ií]bete|thanks\s+for\s+watching|subtitles\s+by)/i;
function dropJunk(ws) {
  const txt = ws.map(w => w.text).join(' '); if (!JUNK.test(txt)) return ws;
  const keep = []; let buf = [];
  const flush = () => { if (!JUNK.test(buf.map(w => w.text).join(' '))) keep.push(...buf); buf = []; };
  for (const w of ws) { buf.push(w); if (/[.!?]$/.test(w.text)) flush(); } flush();
  return keep;
}
let asr = null, asrModel = null;
onmessage = async ({ data }) => {
  try {
    const t0 = performance.now();
    post('status', { text: data.iso ? 'Aislando la voz…' : 'Preparando el audio…', p: 0.04 });
    const { pcm, act } = isolate(data.L, data.R, data.iso);
    const segs = segments(act, pcm.length), voiced = segs.reduce((s, [a, b]) => s + (b - a), 0) / SR;
    const prepS = (performance.now() - t0) / 1000;
    post('status', { text: `Encontré voz en ${segs.length} tramos (${Math.round(voiced)} s). Cargando el modelo…`, p: 0.06 });
    const { pipeline, env } = await import(TJS);
    env.allowLocalModels = false;
    const files = {}, tL = performance.now();
    if (!asr || asrModel !== data.model) {
      asr = await pipeline('automatic-speech-recognition', data.model, {
        dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'wasm',
        progress_callback: p => { if (p.status === 'progress' && p.total) { files[p.file] = [p.loaded, p.total]; const v = Object.values(files), a = v.reduce((x, y) => x + y[0], 0), b = v.reduce((x, y) => x + y[1], 0); post('status', { text: `Descargando el modelo: ${(a / 1e6).toFixed(0)} de ${(b / 1e6).toFixed(0)} MB`, p: 0.06 + 0.3 * a / b }); } },
      });
      asrModel = data.model;
    }
    const loadS = (performance.now() - tL) / 1000, dlMB = Object.values(files).reduce((x, y) => x + y[1], 0) / 1e6;
    const tT = performance.now(); let words = [], done = 0;
    for (const [a, b] of segs) {
      const r = await asr(pcm.subarray(a, b), { return_timestamps: 'word', task: 'transcribe', max_new_tokens: 120, ...(data.lang ? { language: data.lang } : {}) });
      const off = a / SR;
      const ws = (r.chunks || []).map(c => ({ t: off + (c.timestamp[0] || 0), e: off + (c.timestamp[1] ?? c.timestamp[0] ?? 0), text: c.text.trim() })).filter(w => w.text && !/^[\[\(♪]/.test(w.text));
      words = words.concat(unloop(dropJunk(ws)));
      done += (b - a) / SR;
      post('partial', { text: ws.map(w => w.text).join(' '), p: 0.36 + 0.62 * done / Math.max(1, voiced), elapsed: (performance.now() - tT) / 1000 });
    }
    words = unloop(words);
    post('done', { words, prepS, loadS, dlMB, trS: (performance.now() - tT) / 1000, segs: segs.length, voiced });
  } catch (e) { post('error', { text: String(e && e.message || e) }); }
};
