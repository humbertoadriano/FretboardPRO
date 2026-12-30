// node harmonix2truth.js harmonixset/dataset NOMBRE_ARCHIVO out.truth.json
// Pasa una anotación del Harmonix Set (Nieto et al., 2019) al formato de bench-real (start, label, kind).
const fs = require('fs'), path = require('path');
const [dir, id, out] = process.argv.slice(2);
const meta = fs.readFileSync(path.join(dir, 'metadata.csv'), 'utf8').split('\n').find(l => l.startsWith(id + ','));
if (!meta) throw new Error('no está en metadata.csv: ' + id);
const cols = meta.match(/("[^"]*"|[^,]*)(,|$)/g).map(c => c.replace(/,$/, '').replace(/^"|"$/g, ''));
const [, title, artist, release, duration, bpm, , ts] = cols;
const KIND = { intro: 'intro', verse: 'verse', prechorus: 'pre', chorus: 'chorus', postchorus: 'post', bridge: 'bridge',
  inst: 'solo', solo: 'solo', instrumental: 'solo', break: 'solo', raps: 'verse', rap: 'verse', outro: 'outro', silence: null, end: null };
const segs = fs.readFileSync(path.join(dir, 'segments', id + '.txt'), 'utf8').trim().split('\n').map(l => l.trim().split(/\s+/))
  .map(([t, lab]) => ({ start: +t, raw: lab.toLowerCase().replace(/\d+$/, '') }))
  .filter(s => KIND[s.raw] !== null).map(s => ({ start: +s.start.toFixed(2), label: s.raw, kind: KIND[s.raw] || 'solo' }));
fs.writeFileSync(out, JSON.stringify({ title: title + ' (' + artist + ')', recording: release + ', ' + (+duration).toFixed(1) + ' s',
  bpm: +bpm, meter: +(ts || '4|4').split('|')[0] || 4, source: 'Harmonix Set (Nieto et al., 2019), ' + id, sections: segs }, null, 1));
console.log(id, segs.map(s => s.label).join(' '));
