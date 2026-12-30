// node meter.js cache/*.cache  -> meter evidence per song (current rule and candidates)
const fs = require('fs'), path = require('path'), v8 = require('v8');
globalThis.self = globalThis; (0, eval)(fs.readFileSync(path.join(__dirname, process.env.LIB || 'cl-lib.js'), 'utf8')); const CL = globalThis.CL;
const TRUTH = { persiana: 4, fue: 4, juegos: 4, bendicion: 4, godonly: 4, mecano: 4, oceano: 3, estrellitas: 4, cinco: null };
function truthOf(n) { if (n in TRUTH) return TRUTH[n]; const t = ['bench', 'bench2', 'bench3', 'bench4'].map(d => d + '/' + n.replace(/^s_/, '') + '.truth.json').find(f => fs.existsSync(f)); return t ? JSON.parse(fs.readFileSync(t)).meter : null; }
const out = [];
for (const f of process.argv.slice(2)) {
  const n = path.basename(f, '.cache'); const r = v8.deserialize(fs.readFileSync(f));
  const cf = f.replace('.cache', '.cands.json'); let cands;
  if (fs.existsSync(cf)) cands = JSON.parse(fs.readFileSync(cf));
  else { cands = [3, 4].map(m => { const d = CL.dbn(r.act, r.aFr, m); return { m, beats: Array.from(d.beats), pos: Array.from(d.pos), db: d.db }; }); fs.writeFileSync(cf, JSON.stringify(cands)); }
  const fps = 10.8, met = CL.chooseMeter(cands, r.probs, fps, r.dur, 1);
  const ib = []; const b4 = cands[1].beats; for (let i = 1; i < b4.length; i++) ib.push(b4[i] - b4[i - 1]); ib.sort((a, b) => a - b);
  const o = { n, truth: truthOf(n), cur: met.meter, sc: met.info.scores, bpm: +(60 / ib[ib.length >> 1]).toFixed(1) };
  
  if (CL.meterEvidence) Object.assign(o, CL.meterEvidence(cands, r.probs, fps, r.dur));
  out.push(o);
}
for (const o of out) console.log(JSON.stringify(o));
