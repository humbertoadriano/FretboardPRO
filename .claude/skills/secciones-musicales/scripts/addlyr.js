// node addlyr.js inDir outDir seed -> copies songs adding synthetic synced lyrics from the truth (chorus words repeat,
// verse words are new each time, instrumental parts have none), with timing jitter and pickups
const fs=require('fs'),path=require('path');const [ind,outd,seed]=process.argv.slice(2);fs.mkdirSync(outd,{recursive:true});
let r=+seed||1;const rnd=()=>{r=(r*16807)%2147483647;return r/2147483647;};
const SUNG={verse:1,chorus:1,pre:1,bridge:1,post:0.5};
for(const f of fs.readdirSync(ind).filter(f=>f.endsWith('.song.json'))){
  const song=JSON.parse(fs.readFileSync(path.join(ind,f))),tr=JSON.parse(fs.readFileSync(path.join(ind,f.replace('.song.json','.truth.json'))));
  const bar=60/tr.bpm*tr.meter,beat=60/tr.bpm,dur=song.meta.duration,L=[];const seen={};let vn=0;
  tr.sections.forEach((s,i)=>{const end=i+1<tr.sections.length?tr.sections[i+1].start:dur-2.5;const p=SUNG[s.kind];if(!p||rnd()>p&&s.kind==='post'){if(L.length&&L[L.length-1].text)L.push({t:s.start+rnd()*beat,text:''});return;}
    const nb=Math.round((end-s.start)/bar),key=s.kind==='chorus'||s.kind==='post'||s.kind==='pre'?s.kind:s.kind+(vn++);
    for(let b=0;b<nb;b+=2){const t=s.start+b*bar-(rnd()<0.4?rnd()*beat:0)+rnd()*0.3*beat;L.push({t:Math.max(0,t),text:key+' linea '+(b/2)});}});
  if(L.length&&L[L.length-1].text)L.push({t:dur-3,text:''});
  song.lyrics={source:'synth',synced:L,plain:null};
  fs.writeFileSync(path.join(outd,f),JSON.stringify(song));fs.copyFileSync(path.join(ind,f.replace('.song.json','.truth.json')),path.join(outd,f.replace('.song.json','.truth.json')));
}
