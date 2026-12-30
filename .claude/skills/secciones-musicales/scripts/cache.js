// node cache.js in.mp3 out.cache  -> saves the expensive pipeline outputs (probs, mag, cnn, beat activations, dbn cands)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), v8 = require('v8');
globalThis.self = globalThis; (0, eval)(fs.readFileSync(path.join(__dirname, 'cl-lib.js'), 'utf8')); const CL = globalThis.CL;
function pcm(file, sr) { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }); return new Float32Array(b.buffer, b.byteOffset, b.length / 4).slice(); }
(async () => {
  const [inp, out] = process.argv.slice(2);
  const wb = fs.readFileSync('/home/claude/fretboardpro/chordlab-modelos.bin');
  const W = CL.loadWeights(wb.buffer.slice(wb.byteOffset, wb.byteOffset + wb.length)); const btc = CL.BTC(W);
  const y22 = pcm(inp, 22050), y44 = pcm(inp, 44100); const dur = y22.length / 22050;
  const tuning = CL.estimateTuning(y22, 22050); const st = CL.chunkStarts(y22.length), parts = [];
  for (let i = 0; i < st.length; i++) parts.push(CL.chunkProbs(y22.subarray(st[i], st[i] + 220500), tuning, btc));
  const nFr = parts.reduce((a, p) => a + p.nFr, 0), mag = new Float32Array(nFr * 144), probs = new Float32Array(nFr * 170);
  let o = 0; for (const p of parts) { mag.set(p.mag, o * 144); probs.set(p.probs, o * 170); o += p.nFr; }
  const cnnT = 1 + Math.floor(y22.length / 512), cnn = new Float32Array(cnnT * 100); const ws = CL.cnnChunks(cnnT, CL.CNN_FPS);
  for (let i = 0; i < ws.length; i++) cnn.set(CL.cnnWindow(y22, tuning, W, [0, 1], ws[i]), ws[i].a * 100);
  const nM = CL.MM_META.models || 3; const { act, nFr: aFr } = await CL.mmActivations(y44, W, CL.MM_META, nM);
  fs.writeFileSync(out, v8.serialize({ probs, mag, nFr, tuning, dur, cnn, cnnT, act, aFr, nModels: nM }));
  console.log('ok', out);
})().catch(e => { console.error(e); process.exit(1); });
