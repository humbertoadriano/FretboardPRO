// node asm.js cache/X.cache out.song.json  -> assemble from cached pipeline outputs with the current cl-lib.js
const fs = require('fs'), path = require('path'), v8 = require('v8');
globalThis.self = globalThis; (0, eval)(fs.readFileSync(path.join(__dirname, process.env.LIB || 'cl-lib.js'), 'utf8')); const CL = globalThis.CL;
const [f, out] = process.argv.slice(2); const r = v8.deserialize(fs.readFileSync(f));
const cf = f.replace('.cache', '.cands.json'); let cands;
if (fs.existsSync(cf)) cands = JSON.parse(fs.readFileSync(cf));
else { cands = [3, 4].map(m => { const d = CL.dbn(r.act, r.aFr, m); return { m, beats: Array.from(d.beats), pos: Array.from(d.pos), db: d.db }; }); fs.writeFileSync(cf, JSON.stringify(cands)); }
const song = CL.assemble({ probs: r.probs, mag: r.mag, nFr: r.nFr, tuning: r.tuning, dur: r.dur, cands, nModels: r.nModels, cnn: r.cnn, cnnT: r.cnnT }, { conf: CL.CONF, title: path.basename(f, '.cache'), fileName: path.basename(f) });
fs.writeFileSync(out, JSON.stringify(song));
console.log(path.basename(f, '.cache').padEnd(12), song.tempo.bpm, song.tempo.meter + '/4', song.sections.map(s => s.label + ':' + s.name + '@' + s.start.toFixed(0) + '/' + s.bars).join(' '));
