// node run.js in.wav out.song.json  -> runs the chordlab web pipeline (serial) on the audio
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
globalThis.self = globalThis;
const lib = fs.readFileSync(process.env.CL_LIB || path.join(__dirname, 'cl-lib.js'), 'utf8');
(0, eval)(lib);
const CL = globalThis.CL;
function pcm(file, sr) {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  return new Float32Array(b.buffer, b.byteOffset, b.length / 4).slice();
}
(async () => {
  const [inp, out] = process.argv.slice(2);
  const wb = fs.readFileSync(process.env.CL_MODELS || 'chordlab-modelos.bin');
  const W = CL.loadWeights(wb.buffer.slice(wb.byteOffset, wb.byteOffset + wb.length));
  const btc = CL.BTC(W);
  const y22 = pcm(inp, 22050), y44 = pcm(inp, 44100);
  const t0 = Date.now();
  const song = await CL.analyze({ y22, y44, btc, mmW: W, cnnW: W['c0.conv1a.weight'] ? W : null, mmMeta: CL.MM_META, nModels: CL.MM_META.models || 3, conf: CL.CONF, title: path.basename(inp), fileName: path.basename(inp) });
  fs.writeFileSync(out, JSON.stringify(song));
  console.log(path.basename(inp), 'secs', ((Date.now() - t0) / 1000).toFixed(0), 'bpm', song.tempo.bpm, 'meter', song.tempo.meter, 'sections', song.sections.map(s => s.label + ':' + s.name + '@' + s.start.toFixed(1) + '/' + s.bars).join(' '));
})().catch(e => { console.error(e); process.exit(1); });
