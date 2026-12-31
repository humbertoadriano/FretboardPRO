// Trabajador de ALN: descarga (una vez) el modelo CTC, lo guarda en la caché del navegador y saca las
// probabilidades por carácter de la voz en tramos de 30 s (avance de 25 s; en tramos de 15 s las intros sin voz descuadraban la letra).
let ort = null, sess = null, inName = 'x', outName = 'logits';
const post = (m, tr) => self.postMessage(m, tr || []);
async function getModel(url, cacheName) {
  let cache = null; try { cache = await caches.open(cacheName); } catch (e) {}
  if (cache) { const hit = await cache.match(url); if (hit) { post({ type: 'prog', stage: 'model', done: 1, total: 1, cached: true }); return new Uint8Array(await hit.arrayBuffer()); } }
  const res = await fetch(url); if (!res.ok) throw new Error('No pude descargar el modelo (' + res.status + ')');
  const total = +res.headers.get('content-length') || 0;
  let buf = total ? new Uint8Array(total) : null, n = 0, parts = [];
  const rd = res.body.getReader(); let last = 0;
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    if (buf && n + value.length <= buf.length) buf.set(value, n); else parts.push(value);
    n += value.length;
    if (n - last > 4e6) { last = n; post({ type: 'prog', stage: 'model', done: n, total }); }
  }
  if (!buf || n !== buf.length) { buf = new Uint8Array(n); let o = 0; if (parts.length && !total) parts.forEach(p => { buf.set(p, o); o += p.length; }); }
  if (cache) { try { await cache.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } })); } catch (e) {} }
  return buf;
}
self.onmessage = async e => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      if (!ort) { const mod = await import(m.ortUrl); ort = mod.InferenceSession ? mod : (mod.default || self.ort); ort.env.wasm.wasmPaths = m.wasmPaths; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1; }
      if (!sess) {
        let buf = await getModel(m.modelUrl, m.cacheName);
        post({ type: 'prog', stage: 'load', done: 0, total: 1 });
        sess = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false });
        buf = null; inName = sess.inputNames[0]; outName = sess.outputNames[0];
      }
      post({ type: 'ready' });
    } else if (m.type === 'run') {
      const pcm = m.pcm, cols = m.cols, SR = 16000, W = 30 * SR, H = 25 * SR, HOP = 320, FPS = 50, keep = 125;
      const T = Math.ceil(pcm.length / HOP) + 1, C = cols.length, q = new Uint8Array(T * C).fill(255);
      const starts = []; for (let p = 0; ; p += H) { starts.push(p); if (p + W >= pcm.length) break; }
      for (let i = 0; i < starts.length; i++) {
        const p = starts[i], seg = pcm.slice(p, Math.min(pcm.length, p + W));
        let mu = 0; for (let k = 0; k < seg.length; k++) mu += seg[k]; mu /= seg.length;
        let sd = 0; for (let k = 0; k < seg.length; k++) sd += (seg[k] - mu) * (seg[k] - mu); sd = Math.sqrt(sd / seg.length) + 1e-7;
        for (let k = 0; k < seg.length; k++) seg[k] = (seg[k] - mu) / sd;
        const out = await sess.run({ [inName]: new ort.Tensor('float32', seg, [1, seg.length]) });
        const lg = out[outName], [, F, V] = lg.dims, data = lg.data;
        const f0 = Math.round(p / HOP), from = i === 0 ? 0 : keep, to = i === starts.length - 1 ? F : Math.round(H / HOP) + keep;
        quantize(data, V, cols, from, Math.min(to, T - f0), q, f0);
        if (lg.dispose) lg.dispose();
        post({ type: 'prog', stage: 'run', done: i + 1, total: starts.length });
      }
      post({ type: 'done', q, T, C }, [q.buffer]);
    }
  } catch (err) { post({ type: 'error', msg: String((err && err.message) || err) }); }
};
function quantize(lg, V, cols, from, to, out, f0) {
  for (let f = from; f < to; f++) {
    const o = f * V; let mx = -Infinity; for (let v = 0; v < V; v++) if (lg[o + v] > mx) mx = lg[o + v];
    let z = 0; for (let v = 0; v < V; v++) z += Math.exp(lg[o + v] - mx);
    const lz = Math.log(z) + mx, w = (f0 + f) * cols.length;
    for (let c = 0; c < cols.length; c++) out[w + c] = Math.min(255, Math.round((lz - lg[o + cols[c]]) * 10));
  }
}
