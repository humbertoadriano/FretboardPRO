// node eval.js [sectionsImpl.js] -> scores CL.sections on bench/*.song.json against *.truth.json
const fs = require('fs'), path = require('path');
globalThis.self = globalThis;
(0, eval)(fs.readFileSync(path.join(__dirname, 'cl-lib.js'), 'utf8'));
const impl = process.argv[2]; if (impl && impl !== "-") (0, eval)(fs.readFileSync(impl, "utf8"));
if (process.env.OPT) Object.assign(globalThis.CL.SECT, JSON.parse(process.env.OPT));
const CL = globalThis.CL, dir = path.join(__dirname, process.argv[3] || 'bench');
if (process.env.DBG) globalThis.DBG = 1;
const verbose = process.env.V;
let T = { hit: 0, ref: 0, est: 0, pairP: 0, pairR: 0, nameOk: 0, nameN: 0, songs: 0 };
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.song.json'))) {
  const song = JSON.parse(fs.readFileSync(path.join(dir, f))), tr = JSON.parse(fs.readFileSync(path.join(dir, f.replace('.song.json', '.truth.json'))));
  const est = CL.sections(song);
  const dur = song.meta.duration, bt = 60 / tr.bpm * tr.meter; // one bar tolerance
  const rb = tr.sections.map(s => s.start).slice(1), eb = est.map(s => s.start).slice(1);
  const used = new Set(); let hit = 0;
  for (const r of rb) { let bi = -1, bd = 1e9; eb.forEach((e, i) => { if (!used.has(i) && Math.abs(e - r) < bd) { bd = Math.abs(e - r); bi = i; } }); if (bi >= 0 && bd <= Math.min(3, bt * 0.75)) { used.add(bi); hit++; } }
  // frame-level pairwise grouping (0.5 s frames), and name accuracy
  const lab = (segs, t, k) => { let r = null; for (const s of segs) if (s.start <= t + 1e-6) r = s; return r ? r[k] : null; };
  const fr = []; for (let t = tr.sections[0].start; t < dur - 2.6; t += 0.5) fr.push([lab(tr.sections, t, 'label'), lab(est, t, 'group'), lab(tr.sections, t, 'kind'), lab(est, t, 'name')]);
  let tp = 0, ep = 0, rp = 0;
  for (let i = 0; i < fr.length; i += 2) for (let j = i + 2; j < fr.length; j += 2) { const a = fr[i][0] === fr[j][0], b = fr[i][1] === fr[j][1]; if (a && b) tp++; if (b) ep++; if (a) rp++; }
  const NM = { intro: 'Intro', verse: 'Estrofa', pre: 'Pre-coro', chorus: 'Coro', bridge: 'Puente', solo: 'Interludio', outro: 'Final', post: 'Post-coro' };
  let nok = 0; fr.forEach(x => { const want = NM[x[2]]; if (x[3] === want || (x[2] === 'solo' && /Puente|Interludio/.test(x[3])) || (x[2] === 'post' && /Post-coro|Interludio/.test(x[3]))) nok++; });
  const P = tp / Math.max(1, ep), R = tp / Math.max(1, rp);
  T.hit += hit; T.ref += rb.length; T.est += eb.length; T.pairP += P; T.pairR += R; T.nameOk += nok; T.nameN += fr.length; T.songs++;
  const bF = 2 * hit / Math.max(1, rb.length + eb.length);
  console.log(f.replace('.song.json', '').padEnd(16), 'lím F', bF.toFixed(2), `(${hit}/${rb.length} ref, ${eb.length} est)`, 'grupo F', (2 * P * R / Math.max(1e-9, P + R)).toFixed(2), 'nombres', (nok / fr.length).toFixed(2));
  if (verbose) { console.log('   ref:', tr.sections.map(s => s.label + '@' + s.start.toFixed(1)).join(' ')); console.log('   est:', est.map(s => s.label + ':' + s.name + '@' + s.start.toFixed(1) + '/' + s.bars).join(' ')); }
}
const P = T.pairP / T.songs, R = T.pairR / T.songs;
console.log('TOTAL lím F', (2 * T.hit / (T.ref + T.est)).toFixed(3), 'P', (T.hit / T.est).toFixed(2), 'R', (T.hit / T.ref).toFixed(2), '| grupo F', (2 * P * R / (P + R)).toFixed(3), '| nombres', (T.nameOk / T.nameN).toFixed(3));
