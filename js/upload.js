// Hochladen: Originaldateien ohne Neuberechnung. Metadaten (GPS, Gerät, Aufnahmezeit) werden immer entfernt.
addText({de:{up_run:'Lädt hoch',up_done:'Hochgeladen',up_big:'Die Datei ist zu groß.',up_many:'Höchstens 10 Bilder pro Post.',up_one:'Bitte nur ein Video pro Post.',up_type:'Dieses Format geht nicht, nimm JPG, PNG, WebP, GIF oder MP4:',up_meta:'Standort und Kameradaten ließen sich nicht sicher entfernen. Die Datei wurde nicht hochgeladen.',up_shot:'Hier gehen nur Bilder.',up_vid:'Hier gehen nur Videos.',up_empty:'Datei ist leer oder nicht lesbar:',up_busy:'Warte kurz, es wird noch hochgeladen.',up_dupe:'Dieses Bild war schon im Turnier.',up_fail:'Hochladen fehlgeschlagen. Versuch es nochmal.'},
en:{up_run:'Uploading',up_done:'Uploaded',up_big:'The file is too large.',up_many:'10 pictures per post at most.',up_one:'Only one video per post, please.',up_type:'This format is not supported, use JPG, PNG, WebP, GIF or MP4:',up_meta:'Location and camera data could not be removed safely. The file was not uploaded.',up_shot:'Only pictures work here.',up_vid:'Only videos work here.',up_empty:'File is empty or unreadable:',up_busy:'Please wait, still uploading.',up_dupe:'This picture was already in the tournament.',up_fail:'Upload failed. Please try again.'}});
const Upload=(()=>{
const MAX=52428800,RAW=800e6;
// Endung je erlaubtem Typ. HEIC und AVIF fehlen absichtlich: Sie lassen sich hier nicht sicher bereinigen.
const EXT={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov','video/x-matroska':'mkv','video/3gpp':'3gp'};
const ALIAS={jpeg:'image/jpeg',jfif:'image/jpeg',m4v:'video/mp4','image/jpg':'image/jpeg','image/pjpeg':'image/jpeg','video/x-m4v':'video/mp4'};
for(const k in EXT)ALIAS[EXT[k]]=k;
// Erlaubter Typ oder ''. Manche Handys liefern keinen Typ, dann zählt die Endung.
function type(b){const m=(b.type||'').toLowerCase().split(';')[0].trim();if(EXT[m])return m;if(ALIAS[m])return ALIAS[m];
return !m||m=='application/octet-stream'?ALIAS[(b.name||'').toLowerCase().split('.').pop()]||'':''}
// Videos dürfen vorher größer sein, sie werden noch umgerechnet (js/video.js)
const problem=b=>!b.size?'up_empty':!type(b)?'up_type':b.size>(type(b).startsWith('video')?RAW:MAX)?'up_big':'';

const ascii=(a,p,s)=>{for(let i=0;i<s.length;i++)if(a[p+i]!=s.charCodeAt(i))return false;return true};
// Drehung aus einem EXIF-Block, 1 = normal oder nicht lesbar
function turn(a,p,end){try{const v=new DataView(a.buffer,a.byteOffset+p,end-p),le=v.getUint16(0)==0x4949,o=v.getUint32(4,le),n=v.getUint16(o,le);
for(let i=0;i<n;i++){const e=o+2+i*12;if(v.getUint16(e,le)==0x112){const r=v.getUint16(e+8,le);return r>=1&&r<=8?r:1}}}catch(e){}return 1}
const tiny=r=>new Uint8Array([255,225,0,34,69,120,105,102,0,0,77,77,0,42,0,0,0,8,0,1,1,18,0,3,0,0,0,1,0,r,0,0,0,0,0,0]);
// Ergebnis: Liste der Teile, die bleiben. Nach dem Bildende folgt oft ein Zweitbild oder Kurzvideo mit eigenen GPS-Daten, das fällt weg.
function jpeg(a){const out=[];let p=2,from=0,seen=false,scan=false;
for(;;){
if(a[p]!=255)throw 0;let q=p;while(a[q]==255)q++;const m=a[q];if(m===undefined)throw 0;
if(m==0xD9){if(!scan)throw 0;out.push(a.subarray(from,q+1));return out}
const len=a[q+1]<<8|a[q+2],end=q+1+len;if(m==0||m==1||(m>=0xD0&&m<=0xD8)||!(len>=2)||end>a.length)throw 0;
const exif=m==0xE1&&ascii(a,q+3,'Exif\0');
if(m==0xE1||m==0xED||(m==0xE2&&ascii(a,q+3,'MPF\0'))){out.push(a.subarray(from,p));from=end;
if(exif&&!seen){seen=true;const r=turn(a,q+9,end);if(r>1)out.push(tiny(r))}}
p=end;
if(m==0xDA){scan=true;for(;;){p=a.indexOf(255,p);if(p<0||p+1>=a.length){out.push(a.subarray(from));return out}
const n=a[p+1];if(n==0||(n>=0xD0&&n<=0xD7))p+=2;else if(n==255)p++;else break}}
}}
function png(a){const out=[a.subarray(0,8)],v=new DataView(a.buffer,a.byteOffset);let p=8;
for(;;){const end=p+12+v.getUint32(p);if(end>a.length)throw 0;
if(!['eXIf','tEXt','iTXt','zTXt'].some(n=>ascii(a,p+4,n)))out.push(a.subarray(p,end));
if(ascii(a,p+4,'IEND'))return out;p=end}}
const view=a=>new DataView(a.buffer,a.byteOffset,a.byteLength);
function gif(a){const out=[];let p=6,from=0;const tab=f=>f&128?3<<((f&7)+1):0,skip=()=>{while(a[p]){p+=a[p]+1;if(p>=a.length)throw 0}p++};
p+=7+tab(a[10]);for(;;){const at=p,b=a[p];if(b==0x3B){out.push(a.subarray(from,p+1));return out}
if(b==0x2C){p+=10+tab(a[p+9])+1;skip()}
else if(b==0x21){const drop=a[p+1]==0xFE||(a[p+1]==0xFF&&!ascii(a,p+3,'NETSCAPE2.0')&&!ascii(a,p+3,'ANIMEXTS1.0'));p+=2;skip();if(drop){out.push(a.subarray(from,at));from=p}}
else throw 0}}
function webp(a){const v=view(a),end=8+v.getUint32(4,true),out=[];if(end>a.length)throw 0;let p=12,size=4;
while(p+8<=end){const n=v.getUint32(p+4,true),q=p+8+n+(n&1);if(p+8+n>end)throw 0;const c=a.slice(p,Math.min(q,end));p=q;
if(ascii(c,0,'EXIF')||ascii(c,0,'XMP '))continue;if(ascii(c,0,'VP8X'))c[8]&=~0x0C;out.push(c);size+=c.length}
const h=a.slice(0,12);view(h).setUint32(4,size,true);return [h,...out]}
// MP4, MOV, 3GP: Angaben an Ort und Stelle mit Nullen überschreiben. Länge, Bild und Ton bleiben gleich.
const name4=(a,p)=>String.fromCharCode(a[p],a[p+1],a[p+2],a[p+3]);
function boxes(a,p,end){const v=view(a),l=[];while(p+8<=end){let n=v.getUint32(p),h=8;if(n==1){n=Number(v.getBigUint64(p+8));h=16}else if(n==0)n=end-p;
if(n<h||p+n>end)break;l.push({t:name4(a,p+4),p,h,b:p+h,e:p+n});p+=n}l.rest=p;return l}
const wipe=(a,x)=>{a.set([102,114,101,101],x.p+4);a.fill(0,x.b,x.e)};
function mp4(a){const v=view(a),top=boxes(a,0,a.length),moov=top.filter(x=>x.t=='moov');if(moov.length!=1||!top.some(x=>x.t=='mdat'))throw 0;
const kid=(x,t)=>x&&boxes(a,x.b,x.e).find(y=>y.t==t);
const times=x=>{if(x)a.fill(0,x.b+4,x.b+4+(a[x.b]==1?16:8))};
// Spuren, die weder Bild noch Ton sind, enthalten oft laufende GPS-Daten: auch deren Inhalt leeren
const samples=trak=>{const st=kid(kid(kid(trak,'mdia'),'minf'),'stbl'),sz=kid(st,'stsz'),sc=kid(st,'stsc'),co=kid(st,'stco'),c8=kid(st,'co64');if(!sz||!sc||!(co||c8))throw 0;
const c=co||c8,chunks=v.getUint32(c.b+4),runs=v.getUint32(sc.b+4),fix=v.getUint32(sz.b+4),total=v.getUint32(sz.b+8);let n=0,r=0;
for(let i=0;i<chunks&&n<total;i++){while(r+1<runs&&v.getUint32(sc.b+8+(r+1)*12)<=i+1)r++;let o=co?v.getUint32(c.b+8+i*4):Number(v.getBigUint64(c.b+8+i*8));
for(let k=v.getUint32(sc.b+12+r*12);k>0&&n<total;k--,n++){const l=fix||v.getUint32(sz.b+12+n*4);if(!top.some(m=>m.t=='mdat'&&o>=m.b&&o+l<=m.e))throw 0;a.fill(0,o,o+l);o+=l}}};
for(const x of boxes(a,moov[0].b,moov[0].e)){
if(x.t=='mvhd')times(x);
else if(x.t=='trak'){const hd=kid(kid(x,'mdia'),'hdlr');if(!hd)throw 0;const kind=name4(a,hd.b+8);
if(!['vide','soun','auxv'].includes(kind)){samples(x);wipe(a,x);continue}
times(kid(x,'tkhd'));times(kid(kid(x,'mdia'),'mdhd'));a.fill(0,hd.b+20,hd.e);
for(const y of boxes(a,x.b,x.e))if(['udta','meta','uuid','tref'].includes(y.t))wipe(a,y)}
else if(x.t!='mvex'&&x.t!='iods')wipe(a,x)}
for(const x of top)if(!['ftyp','styp','moov','mdat','moof','sidx','mfra'].includes(x.t))wipe(a,x);
return [a.subarray(0,top.rest)]}
// WebM, MKV: Titel, Aufnahmezeit, Schlagworte und Anhänge durch leere Füllblöcke ersetzen
function ebml(a){const num=(p,id)=>{let n=1,m=128;while(n<=8&&!(a[p]&m)){m>>=1;n++}if(n>8)throw 0;let x=id?a[p]:a[p]&(m-1),all=(a[p]&(m-1))==m-1;for(let i=1;i<n;i++){x=x*256+a[p+i];all=all&&a[p+i]==255}return[x,n,all]};
const blank=(p,e)=>{const n=e-p;a[p]=0xEC;if(n>=9){let r=n-9;a[p+1]=1;for(let i=8;i>1;i--){a[p+i]=r%256;r=Math.floor(r/256)}a.fill(0,p+9,e)}else{a[p+1]=0x80|(n-2);a.fill(0,p+2,e)}};
const walk=(p,end,inner)=>{while(p<end){const at=p,[id,n]=num(p,true);p+=n;const [len,k,open]=num(p);p+=k;const e=open?end:p+len;if(e>end)throw 0;
if(inner){if([0x7BA9,0x4461,0x73A4,0x7384].includes(id))blank(at,e)}
else if(id==0x18538067)return walk(p,e);
else if(id==0x1254C367||id==0x1941A469)blank(at,e);
else if(id==0x1549A966)walk(p,e,true);
else if(id==0x1F43B675&&open){// Ende unbekannt: bis zum nächsten Block auf dieser Ebene
while(p<end){const [i2,n2]=num(p,true);if([0x1F43B675,0x1C53BB6B,0x1254C367,0x1941A469].includes(i2))break;const [l2,k2,o2]=num(p+n2);if(o2)throw 0;p+=n2+k2+l2}if(p>end)throw 0;continue}
p=e}};walk(0,a.length);return [a]}
// Wirft einen Fehler, wenn sich eine Datei nicht sicher bereinigen lässt. Dann wird sie nicht hochgeladen.
async function clean(blob){const a=new Uint8Array(await blob.arrayBuffer()),m=type(blob);let r;
if(a[0]==255&&a[1]==0xD8)r=[jpeg(a),'image/jpeg'];
else if(ascii(a,0,'\x89PNG\r\n\x1a\n'))r=[png(a),'image/png'];
else if(ascii(a,0,'GIF8'))r=[gif(a),'image/gif'];
else if(ascii(a,0,'RIFF')&&ascii(a,8,'WEBP'))r=[webp(a),'image/webp'];
else if(a[0]==0x1A&&a[1]==0x45&&a[2]==0xDF&&a[3]==0xA3)r=[ebml(a),m=='video/x-matroska'?m:'video/webm'];
else if(m.startsWith('video')&&['ftyp','moov','mdat','wide','free'].includes(name4(a,4)))r=[mp4(a),m];
else throw Error('unbekannt');
return new Blob(r[0],{type:r[1]})}

async function remove(bucket,paths){paths=paths.filter(Boolean);if(!paths.length)return{data:null,error:null};
return Cloud.req('/storage/v1/object/'+bucket,{method:'DELETE',body:{prefixes:paths}})}
// Entfernt Metadaten immer selbst. Fehler: {code:'up_...'} vor dem Senden, sonst der Fehler von Cloud.req.
async function file(bucket,blob,say){const bad=problem(blob);if(bad)return{path:'',error:{status:0,code:bad,offline:false}};
if(type(blob).startsWith('video')){try{blob=await Video.prepare(blob,say)}catch(e){return{path:'',error:e&&e.code?e:{status:0,code:'vid_no',offline:false}}}if(blob.size>MAX)return{path:'',error:{status:0,code:'up_big',offline:false}}}
const m=type(blob);let b;try{b=await clean(blob)}catch(e){return{path:'',error:{status:0,code:'up_meta',offline:false}}}const mime=type(b)||m,path=`${S.uid}/${crypto.randomUUID()}.${EXT[mime]}`;
const {error}=await Cloud.req(`/storage/v1/object/${bucket}/${path}`,{method:'POST',raw:b,type:mime});
// Die Antwort kann verloren gehen, obwohl die Datei ankam
if(error){remove(bucket,[path]);return{path:'',error}}
return{path,error:null}}
return{file,clean,remove,type,problem,busy:false}})();

function publish(text){if(!pend)return;
// Hinweis im Fenster selbst, die normale Meldung läge dahinter
const hint=m=>{const e=$('cap');if(!e)return;let n=$('up_hint');if(!n){n=document.createElement('p');n.id='up_hint';n.setAttribute('role','alert');e.before(n)}n.textContent=m};
if(Upload.busy){hint(t('up_busy'));return}
const job=pend,{x,comp,c,k}=job,vid=k=='vid';pend=null;sheet='';drawSheet();
const stay=m=>{toast(m);clearTimeout($('toast').h)};
if(vid&&x.length>1){toast(t('up_one'));return}
if(x.length>10){toast(t('up_many'));return}
for(const f of x){const bad=Upload.problem(f);if(bad){toast(t(bad)+' '+(f.name||''));return}
if(Upload.type(f).startsWith('video')!=vid){toast(t(vid?'up_vid':'up_shot'));return}}
// Fenster mit Auswahl und Text wieder öffnen, aber nichts stören, was gerade offen ist
const back=m=>{if(sheet){setTimeout(()=>back(m),1000);return}
pend=job;sheet='cap';drawSheet();const e=$('cap');if(e)e.value=text;hint(m)};
const text_=e=>e.code=='23505'?t('up_dupe'):L[S.lang][e.code]||Cloud.err(e)||t('up_fail');
Upload.busy=true;
(async()=>{const paths=[];let keep=false;
const put=async b=>{const r=await Upload.file('posts',b,z=>stay(`${t('vid_run')} ${Math.round(z*100)} %`));if(r.error)throw r.error;paths.push(r.path);return r.path};
try{stay(`${t('up_run')} 1/${x.length}`);
let sig='';if(comp){const h=await crypto.subtle.digest('SHA-256',await (await Upload.clean(x[0]).catch(()=>{throw {status:0,code:'up_meta'}})).arrayBuffer());sig=[...new Uint8Array(h)].map(n=>n.toString(16).padStart(2,'0')).join('')}
const small=await shrink(x[0],vid)||await blank();
const media=[];for(let i=0;i<x.length;i++){stay(`${t('up_run')} ${i+1}/${x.length}`);media.push(await put(x[i]))}
const thumb=await put(small);
const {error}=await Cloud.req('/rest/v1/posts',{method:'POST',body:{kind:k,caption:text,comp,cat:c||0,media,thumb,sig},prefer:'return=minimal'});
if(error){
// Ohne klare Antwort kann der Post trotzdem da sein, dann dürfen seine Dateien nicht weg
let there=false;if(error.offline||error.status>=500){const r=await Cloud.rpc('load_feed');if(r.error||!r.data)keep=true;else there=(r.data.posts||[]).some(p=>p.media&&p.media[0]==media[0])}
if(!there)throw error}
}catch(e){Upload.busy=false;if(!keep)Upload.remove('posts',paths);const m=text_(e&&'status' in e?e:{code:'up_fail'});toast(m);back(m);return}
Upload.busy=false;
try{await Cloud.refresh()}catch(e){}
toast(t('up_done'));$('m').scrollTop=0})();
// Ersatzbild, wenn das Handy die Datei nicht darstellen kann
function blank(){return new Promise((ok,no)=>{const e=document.createElement('canvas');e.width=480;e.height=270;const g=e.getContext('2d');g.fillStyle='#0d1430';g.fillRect(0,0,480,270);e.toBlob(b=>b?ok(b):no(Error()),'image/jpeg',.8)})}}
