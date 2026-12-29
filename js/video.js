// Videos vor dem Hochladen auf höchstens 1080p und 30 Sekunden bringen. Bildrate und Ton bleiben.
// Läuft mit WebCodecs auf dem Handy, ohne fremde Bibliothek. Kleine Videos bleiben unverändert.
addText({de:{vid_long:'Videos dürfen höchstens 30 Sekunden lang sein.',vid_no:'Dein Handy kann dieses Video nicht auf 1080p umrechnen. Nimm es bitte direkt in 1080p auf.',vid_run:'Video wird umgerechnet'},
en:{vid_long:'Videos can be 30 seconds long at most.',vid_no:'Your phone cannot convert this video to 1080p. Please record it in 1080p.',vid_run:'Converting video'}});
const Video=(()=>{
const LONG=1920,SHORT=1080,SECONDS=30.5,rate=fps=>fps>35?8e6:5e6;
const fail=code=>({status:0,code,offline:false});
const str=(a,p)=>String.fromCharCode(a[p],a[p+1],a[p+2],a[p+3]);
const dv=a=>new DataView(a.buffer,a.byteOffset,a.byteLength);
function kids(a,p=0,end=a.length){const v=dv(a),o=[];while(p+8<=end){let n=v.getUint32(p),h=8;if(n==1){n=Number(v.getBigUint64(p+8));h=16}else if(!n)n=end-p;if(n<h||p+n>end)break;o.push({t:str(a,p+4),a:a.subarray(p+h,p+n),all:a.subarray(p,p+n)});p+=n}return o}
const kid=(a,...path)=>path.reduce((x,t)=>{const k=x&&kids(x).find(b=>b.t==t);return k&&k.a},a);
// Nur das Inhaltsverzeichnis lesen, nicht das ganze Video
async function moov(f){let p=0;while(p+8<=f.size){const h=new Uint8Array(await f.slice(p,p+16).arrayBuffer()),v=dv(h);let n=v.getUint32(0),k=8;if(n==1){n=Number(v.getBigUint64(8));k=16}else if(!n)n=f.size-p;
if(n<k)return null;if(str(h,4)=='moov')return n<3e7?new Uint8Array(await f.slice(p+k,p+n).arrayBuffer()):null;p+=n}return null}
function track(t){const md=kid(t,'mdia'),hd=kid(md,'hdlr'),mh=kid(md,'mdhd'),st=kid(md,'minf','stbl');if(!hd||!mh||!st)return null;
const kind=str(hd,8),scale=dv(mh).getUint32(mh[0]?20:12),g=n=>{const a=kid(st,n);return a&&dv(a)},sz=g('stsz'),sc=g('stsc'),co=g('stco'),c8=g('co64'),tt=g('stts'),ct=g('ctts'),ss=g('stss');if(!sz||!sc||!tt||!(co||c8))return null;
const n=sz.getUint32(8),fix=sz.getUint32(4),list=[];let r=0,i=0;const c=co||c8,chunks=c.getUint32(4),runs=sc.getUint32(4);
for(let k=0;k<chunks&&i<n;k++){while(r+1<runs&&sc.getUint32(8+(r+1)*12)<=k+1)r++;let off=co?co.getUint32(8+k*4):Number(c8.getBigUint64(8+k*8));for(let m=sc.getUint32(12+r*12);m>0&&i<n;m--,i++){const size=fix||sz.getUint32(12+i*4);list.push({off,size});off+=size}}
let d=0,q=0;for(let e=0;e<tt.getUint32(4);e++){const cnt=tt.getUint32(8+e*8),dur=tt.getUint32(12+e*8);for(let k=0;k<cnt&&q<list.length;k++,q++){list[q].dts=d;list[q].dur=dur;list[q].pts=d;d+=dur}}
if(ct){q=0;for(let e=0;e<ct.getUint32(4);e++){const cnt=ct.getUint32(8+e*8),o=ct.getInt32(12+e*8);for(let k=0;k<cnt&&q<list.length;k++,q++)list[q].pts+=o}}
if(ss){for(let e=0;e<ss.getUint32(4);e++){const s=list[ss.getUint32(8+e*4)-1];if(s)s.key=true}}else list.forEach(s=>s.key=true);
return{t,st,kind,scale,list,dur:d}}
const hex=n=>n.toString(16).padStart(2,'0');
// Beschreibung für den Decoder: H.264, H.265, AV1 oder VP9
function config(st){const e=kids(kid(st,'stsd').subarray(8))[0];if(!e)return null;const w=dv(e.a).getUint16(24),h=dv(e.a).getUint16(26),sub=n=>kid(e.a.subarray(78),n),base={codedWidth:w,codedHeight:h};
if(/^avc[13]$/.test(e.t)){const c=sub('avcC');return c&&{...base,codec:e.t+'.'+hex(c[1])+hex(c[2])+hex(c[3]),description:c}}
if(/^(hvc1|hev1)$/.test(e.t)){const c=sub('hvcC');if(!c)return null;let f=dv(c).getUint32(2),rev=0;for(let i=0;i<32;i++){rev=(rev<<1|f&1)>>>0;f>>>=1}const x=[...c.subarray(6,12)];while(x.length&&!x[x.length-1])x.pop();
return{...base,codec:[e.t,['','A','B','C'][c[1]>>6]+(c[1]&31),rev.toString(16),(c[1]&32?'H':'L')+c[12],...x.map(b=>b.toString(16))].join('.'),description:c}}
if(e.t=='av01'){const c=sub('av1C');return c&&{...base,codec:`av01.${c[1]>>5}.${String(c[1]&31).padStart(2,'0')}${c[2]>>7?'H':'M'}.${c[2]&64?(c[2]&32?'12':'10'):'08'}`}}
if(e.t=='vp09'){const c=sub('vpcC');return c&&{...base,codec:`vp09.${hex(c[4])}.${String(c[5]).padStart(2,'0')}.${String(c[6]>>4).padStart(2,'0')}`}}
return null}
// Schreiben
const u32=(...n)=>{const a=new Uint8Array(n.length*4),v=dv(a);n.forEach((x,i)=>v.setInt32(i*4,x|0));return a};
const join=l=>{const a=new Uint8Array(l.reduce((s,x)=>s+x.length,0));let p=0;for(const x of l){a.set(x,p);p+=x.length}return a};
const box=(t,...l)=>{const b=join(l);return join([u32(b.length+8),new TextEncoder().encode(t),b])};
const runs=(l,f)=>{const o=[];for(const s of l){const x=f(s);if(o.length&&o[o.length-1]==x)o[o.length-2]++;else o.push(1,x)}return[o.length/2,...o]};
const calm0=(a,at)=>{const b=a.slice();b.fill(0,4,4+(b[0]==1?16:8));return at?at(b):b};
function table(tr,sizes){const c=tr.chunks;return[box('stsc',u32(0,c.length,...c.flatMap((x,i)=>[i+1,x.n,1]))),box('stsz',u32(0,0,sizes.length,...sizes)),box('stco',u32(0,c.length,...c.map(x=>x.off)))]}
function cut(list,scale){const o=[];let c=null;for(const s of list){const k=Math.floor(s.dts/scale*2);if(!c||c.k!=k){c={k,n:0,data:[],t:s.dts/scale,size:0,off:0};o.push(c)}c.n++;c.data.push(s.data);c.size+=s.data.length}return o}
function mux(m,v,a,out,avcC,w,h){const D=u32(0),TS=90000;
out.sort((x,y)=>x.n-y.n);const times=out.map(s=>Math.round(s.us*.09)).sort((x,y)=>x-y);out.forEach((s,i)=>{s.dts=times[i];s.off_=Math.round(s.us*.09)-times[i];s.dur=i+1<times.length?times[i+1]-times[i]:i?out[i-1].dur:3000});
const total=out[out.length-1].dts+out[out.length-1].dur,vt={chunks:cut(out,TS)},at=a&&{chunks:cut(a.list,a.scale)},all=[...vt.chunks,...(at?at.chunks:[])].sort((x,y)=>x.t-y.t);
const mv=calm0(kid(m,'mvhd')),ms=dv(mv).getUint32(mv[0]==1?20:12);
const tk=calm0(kid(v.t,'tkhd'),b=>{const d=dv(b),e=b.length;if(b[0]==1)d.setBigUint64(28,BigInt(Math.round(total/TS*ms)));else d.setUint32(20,Math.round(total/TS*ms));d.setUint32(e-8,w*65536);d.setUint32(e-4,h*65536);return b});
const entry=box('avc1',new Uint8Array(6),new Uint8Array([0,1]),new Uint8Array(16),new Uint8Array([w>>8,w&255,h>>8,h&255]),u32(0x480000,0x480000,0),new Uint8Array([0,1]),new Uint8Array(32),new Uint8Array([0,24,255,255]),box('avcC',avcC));
const dinf=box('dinf',box('dref',u32(0,1),box('url ',u32(1))));
const build=()=>{const vtrak=box('trak',box('tkhd',tk),box('mdia',box('mdhd',u32(0,0,0,TS,total),new Uint8Array([0x55,0xC4,0,0])),box('hdlr',u32(0,0),new TextEncoder().encode('vide'),new Uint8Array(13)),box('minf',box('vmhd',u32(1,0,0)),dinf,box('stbl',box('stsd',D,u32(1),entry),box('stts',D,u32(...runs(out,s=>s.dur))),...(out.some(s=>s.off_)?[box('ctts',u32(0x1000000,...runs(out,s=>s.off_)))]:[]),box('stss',D,u32(out.filter(s=>s.key).length,...out.flatMap((s,i)=>s.key?[i+1]:[]))),...table(vt,out.map(s=>s.data.length))))));
const l=[box('mvhd',mv),vtrak];if(at){const md=kid(a.t,'mdia'),mi=kid(md,'minf'),k=n=>kids(a.st).filter(b=>b.t==n).map(b=>b.all),e=kids(a.t).filter(b=>b.t=='edts').map(b=>b.all);
l.push(box('trak',box('tkhd',calm0(kid(a.t,'tkhd'))),...e,box('mdia',box('mdhd',calm0(kid(md,'mdhd'))),box('hdlr',u32(0,0),new TextEncoder().encode('soun'),new Uint8Array(13)),box('minf',box('smhd',u32(0,0)),dinf,box('stbl',...k('stsd'),...k('stts'),...k('sgpd'),...k('sbgp'),...table(at,a.list.map(s=>s.size)))))))}
return box('moov',...l)};
const ftyp=box('ftyp',new TextEncoder().encode('isom'),u32(512),new TextEncoder().encode('isomiso2avc1mp41'));let p=ftyp.length+build().length+8;const size=all.reduce((s,c)=>s+c.size,0);for(const c of all){c.off=p;p+=c.size}
return new Blob([ftyp,build(),u32(size+8),new TextEncoder().encode('mdat'),...all.flatMap(c=>c.data)],{type:'video/mp4'})}
// Samples blockweise aus der Datei lesen
function reader(f){let at=0,buf=new Uint8Array(0);return async(o,n)=>{if(o<at||o+n>at+buf.length){at=o;buf=new Uint8Array(await f.slice(o,o+Math.max(n,4e6)).arrayBuffer())}if(o-at+n>buf.length)throw 0;return buf.slice(o-at,o-at+n)}}
async function convert(f,m,v,a,w,h,fps,say){const cfg=config(v.st);if(!window.VideoDecoder||!window.VideoEncoder||!cfg||!(await VideoDecoder.isConfigSupported(cfg)).supported)throw 0;
let ec=null;for(const codec of ['avc1.64002a','avc1.4d002a','avc1.42002a']){const c={codec,width:w,height:h,bitrate:rate(fps),framerate:Math.round(fps),avc:{format:'avc'}};try{if((await VideoEncoder.isConfigSupported(c)).supported){ec=c;break}}catch(e){}}if(!ec)throw 0;
const cv=new OffscreenCanvas(w,h),g=cv.getContext('2d',{alpha:false}),out=[];let avcC=null,bad=null,done=0,last=-1e9;
const enc=new VideoEncoder({error:e=>bad=e,output:(c,meta)=>{if(meta&&meta.decoderConfig&&meta.decoderConfig.description&&!avcC){const d=meta.decoderConfig.description;avcC=new Uint8Array(d.buffer?d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength):d.slice(0))}const data=new Uint8Array(c.byteLength);c.copyTo(data);out.push({n:out.length,us:c.timestamp,key:c.type=='key',data})}});enc.configure(ec);
const dec=new VideoDecoder({error:e=>bad=e,output:fr=>{try{g.drawImage(fr,0,0,w,h);const key=fr.timestamp-last>=2e6;if(key)last=fr.timestamp;const n=new VideoFrame(cv,{timestamp:fr.timestamp});enc.encode(n,{keyFrame:key});n.close();done++}catch(e){bad=e}fr.close()}});dec.configure(cfg);
try{const read=reader(f),first=v.list.reduce((s,x)=>Math.min(s,x.pts),1/0);let k=0;for(const s of v.list){const data=await read(s.off,s.size);
while(!bad&&(dec.decodeQueueSize>6||enc.encodeQueueSize>4))await new Promise(r=>setTimeout(r,4));if(bad)throw bad;
dec.decode(new EncodedVideoChunk({type:s.key?'key':'delta',timestamp:Math.round((s.pts-first)*1e6/v.scale),data}));if(++k%10==0)say(done/v.list.length)}
await dec.flush();await enc.flush();if(bad)throw bad}finally{for(const c of [dec,enc])if(c.state!='closed')c.close()}
if(!avcC||out.length<v.list.length*.95)throw 0;
if(a){const read=reader(f);for(const s of a.list)s.data=await read(s.off,s.size)}
return mux(m,v,a,out,avcC,w,h)}
// Maße und Länge über den Browser, falls die Datei kein lesbares MP4 ist
const probe=f=>new Promise(r=>{const v=document.createElement('video'),u=URL.createObjectURL(f),end=x=>{URL.revokeObjectURL(u);v.removeAttribute('src');r(x)};v.preload='metadata';v.muted=true;v.onloadedmetadata=()=>{const ok=()=>end({w:v.videoWidth,h:v.videoHeight,s:v.duration});if(v.duration==1/0){v.ondurationchange=()=>v.duration<1/0&&ok();v.currentTime=1e7}else ok()};v.onerror=()=>end(null);setTimeout(()=>end(null),8000);v.src=u});
async function prepare(f,say=()=>{}){let m=null,v=null,a=null;try{m=await moov(f);if(m){const l=kids(m).filter(b=>b.t=='trak').map(b=>track(b.a)).filter(Boolean);v=l.find(x=>x.kind=='vide'&&x.list.length);a=l.find(x=>x.kind=='soun'&&x.list.length)}}catch(e){v=null}
let w,h,s;if(v){const c=dv(kids(kid(v.st,'stsd').subarray(8))[0].a);w=c.getUint16(24);h=c.getUint16(26);s=v.dur/v.scale}else{const p=await probe(f);if(!p||!p.w)throw fail('vid_no');({w,h,s}=p)}
if(!(s<=SECONDS))throw fail('vid_long');
const fps=v?v.list.length/s:30,k=Math.min(1,LONG/Math.max(w,h),SHORT/Math.min(w,h)),heavy=f.size*8/s>rate(fps)*1.5;
if(k==1&&!heavy)return f;
if(v)try{const b=await convert(f,m,v,a,Math.round(w*k/2)*2,Math.round(h*k/2)*2,fps,say);if(k<1||b.size<f.size)return b}catch(e){console.warn('Umrechnen',e)}
if(k<1)throw fail('vid_no');return f}
return{prepare}})();
