// Chats: globaler Raum und private Chats unter Freunden. Vertrag: js/README.md
addText({de:{chat_global:'Globaler Chat',chat_all:'Alle Fahrer',chat_none:'Noch keine Freunde. Ihr müsst euch gegenseitig folgen, dann könnt ihr hier schreiben.',chat_load:'Wird geladen…',chat_empty:'Noch keine Nachrichten. Schreib die erste!',chat_ph:'Nachricht',chat_file:'Bild oder Video',chat_send:'Senden',chat_back:'Zurück',chat_more:'Mehr',chat_msg:'Nachricht',chat_del:'Löschen',chat_sure:'Wirklich löschen?',chat_rep:'Melden',chat_repd:'Danke, gemeldet. Du siehst die Nachricht nicht mehr.',chat_wait:'Warte kurz, die letzte Datei wird noch gesendet.',chat_run:'Wird gesendet…',chat_fail:'Nicht gesendet',chat_again:'Nochmal',chat_drop:'Verwerfen',chat_nofr:'Das geht nur, wenn ihr euch gegenseitig folgt.'},
en:{chat_global:'Global chat',chat_all:'All drivers',chat_none:'No friends yet. Follow each other, then you can chat here.',chat_load:'Loading…',chat_empty:'No messages yet. Write the first one!',chat_ph:'Message',chat_file:'Picture or video',chat_send:'Send',chat_back:'Back',chat_more:'More',chat_msg:'Message',chat_del:'Delete',chat_sure:'Really delete?',chat_rep:'Report',chat_repd:'Thanks, reported. You will not see this message again.',chat_wait:'Please wait, the last file is still being sent.',chat_run:'Sending…',chat_fail:'Not sent',chat_again:'Retry',chat_drop:'Discard',chat_nofr:'This only works if you follow each other.'}});
const Chat=(()=>{
const G='Global',rooms=new Map(),gone=new Set();
let stick=true,top=0,pick='',num=0,textBusy=false,fileBusy=false,shown='';
// Je Raum: list = vom Server, pend = noch nicht bestätigt, at = zuletzt erfolgreich geladen
const get=r=>{if(!rooms.has(r))rooms.set(r,{list:[],pend:[],draft:'',at:0,tried:0,err:null,busy:null,again:false});return rooms.get(r)};
const face=(p,live)=>av('',live,/^[a-z]{0,12}$/.test(p.frame||'')?p.frame||'':'',okPic(p.avatar));
const friends=()=>[...Cloud.follow].filter(i=>Cloud.followers.has(i)&&i!=S.uid).map(Cloud.person).sort((a,b)=>a.username.localeCompare(b.username));
const box=()=>{const e=tab=='chat'&&room&&$('m').querySelector('.msgs');return e&&e.dataset.r==room?e:null};
const sigList=()=>Cloud.state+friends().map(p=>p.id+p.username);
const why=(e,r)=>L[S.lang][e.code]||(e.code=='42501'&&r!=G?t('chat_nofr'):Cloud.err(e));

function html(){
if(!room){shown=sigList();const f=friends();
return `<button class="prow g croom" data-a="room" data-i="${G}"><span class="av cglob">${ic('com')}</span><span><b>${t('chat_global')}</b><small>${t('chat_all')}</small></span><i>›</i></button>`+(f.map((p,n)=>`<button class="prow g croom" data-a="room" data-i="${esc(p.id)}">${face(p,n<8)}<span><b>${esc(p.username)}</b><small>${esc(p.status||p.car||'')}</small></span><i>›</i></button>`).join('')||`<p class="none">${t(Cloud.state=='load'?'chat_load':Cloud.state=='off'?'core_off':'chat_none')}</p>`)}
// top statt scrollTop, weil view() die Klasse chat vorher entfernt. view() baut alles neu: Verlauf und Eingabe des gleichen Raums danach wieder einsetzen
const o=box(),i=$('mt'),keep=o&&i?{o,send:i.parentNode,i,focus:document.activeElement==i,a:i.selectionStart,b:i.selectionEnd,y:top}:null;
queueMicrotask(()=>mount(keep));
return `<div class="row chead">${chip('room','','‹').replace('<button','<button aria-label="'+t('chat_back')+'"')}${room==G?`<b>${t('chat_global')}</b>`:`<button class="cname" data-a="prof" data-i="${esc(room)}"><b>${esc(Cloud.person(room).username)}</b></button>`}</div><div class="msgs" data-r="${esc(room)}"></div><div class="send"><button data-a="cattach" aria-label="${t('chat_file')}">＋</button><input id="mt" maxlength="1000" autocomplete="off" enterkeyhint="send" placeholder="${t('chat_ph')}" aria-label="${t('chat_ph')}" value="${esc(get(room).draft)}"><button class="pri" data-a="msend" aria-label="${t('chat_send')}">${ic('share')}</button></div>`}

function mount(k){const e=box();if(!e)return;const R=get(room);
if(k){e.replaceWith(k.o);$('mt').parentNode.replaceWith(k.send);if(!stick)k.o.scrollTop=k.y;if(k.focus){k.i.focus({preventScroll:true});k.i.setSelectionRange(k.a,k.b)}}else stick=true;
paint();if(Date.now()-R.tried>1500)load(room)}

function line(m){const p=Cloud.person(m.author),own=m.author==S.uid,id=esc(p.id),vid=m.blob?Upload.type(m.blob).startsWith('video'):/\.(mp4|webm|mov|mkv|3gp)$/i.test(m.media),src=m.url?`src="${esc(m.url)}"`:`data-src="${esc(m.media)}"`;
return `<div class="line ${own?'own':'them'}${m.state?' '+m.state:''}"><button class="cname cface" data-a="prof" data-i="${id}" aria-label="${esc(p.username)}">${face(p,false)}</button><div class="msg"><button class="cname" data-a="prof" data-i="${id}"><small>${esc(p.username)}</small></button>${m.media||m.url?(vid?`<video ${src} controls playsinline preload="metadata"></video>`:`<img ${src} alt="">`):''}${m.text?`<span>${esc(m.text)}</span>`:''}${m.state=='fail'?`<div class="row"><small>${t('chat_fail')}</small>${chip('chat_again',m.k,t('chat_again'))}${chip('chat_drop',m.k,t('chat_drop'))}</div>`:''}</div><span class="cmeta">${m.state=='wait'?`<time>${t('chat_run')}</time>`:`<time>${when(m.t)}</time>`}${m.id?`<button data-a="chat_menu" data-i="${esc(m.id)}" aria-label="${t('chat_more')}">⋯</button>`:''}</span></div>`}

// Nur Unterschiede einsetzen, vorhandene Zeilen (laufende Videos) bleiben stehen
function paint(){const e=box();if(!e)return;const R=get(room),fresh=[],items=[...R.list.map(m=>({k:'m'+m.id,s:'',m})),...R.pend.map(m=>({k:m.k,s:m.state,m}))];
if(!items.length){const h=R.at?t('chat_empty'):R.err?Cloud.err(R.err):t('chat_load');if(e.textContent!=h||e.children.length!=1)e.innerHTML=`<p class="none">${esc(h)}</p>`;return}
const had=e.querySelector('.line'),want=new Map(items.map(x=>[x.k,x.s])),have=new Map();
[...e.children].forEach(n=>want.has(n.dataset.k)&&want.get(n.dataset.k)==n.dataset.s?have.set(n.dataset.k,n):n.remove());
items.forEach((x,i)=>{let n=have.get(x.k);if(!n){const w=document.createElement('div');w.innerHTML=line(x.m);n=w.firstChild;n.dataset.k=x.k;n.dataset.s=x.s;if(!x.m.old)fresh.push(n);x.m.old=1}
if(e.children[i]!=n)e.insertBefore(n,e.children[i]||null)});
const all=e.children;for(let i=0;i<all.length;i++){const f=all[i].querySelector('.fr');if(f)f.classList.toggle('live',i>=all.length-8)}
if(stick)e.scrollTop=1e9;
if(had&&!calm())fresh.forEach(n=>n.animate([{opacity:0,transform:'translateY(18px) scale(.9)'},{opacity:1,transform:'none'}],{duration:500,easing:'cubic-bezier(.34,1.56,.64,1)'}));
const open=[...e.querySelectorAll('[data-src]')];
if(open.length)Cloud.sign('chat',open.map(n=>n.dataset.src)).then(u=>open.forEach(n=>{const x=u[n.dataset.src];if(x){n.src=x;n.removeAttribute('data-src')}}))}

function merge(R,d){Cloud.addPeople(d.people);const got=d.list||[],old=new Map(R.list.map(m=>[m.id,m]));
const list=got.filter(m=>!gone.has(String(m.id))).map(m=>{if(old.has(m.id))return old.get(m.id);
// Eigene Nachricht ist angekommen: ersetzt die wartende
const p=m.author==S.uid&&R.pend.find(p=>p.armed&&p.text==m.text&&p.media==m.media);
if(p){p.done=true;R.pend=R.pend.filter(x=>x!=p);return {...m,url:p.url,blob:p.blob,old:1}}return m});
// Der Server liefert die letzten 80, ältere schon geladene bleiben
R.list=[...(got.length>=80?R.list.filter(m=>m.id<got[0].id):[]),...list];if(stick)R.list=R.list.slice(-300)}

function load(r){const R=get(r);if(R.busy){R.again=true;return R.busy}
return R.busy=(async()=>{try{do{R.again=false;R.tried=Date.now();const {data,error}=await Cloud.rpc('load_chat',{with_user:r==G?null:r});if(error||!data)R.err=error||{};else{merge(R,data);R.at=Date.now();R.err=null}if(r==room)paint()}while(R.again)}finally{R.busy=null}})()}

function draft(r,v){get(r).draft=v;const i=$('mt');if(i&&r==room)i.value=v}
function add(x){const r=x.blob?pick||room:room;if(!r)return;const R=get(r);
if(x.blob){pick='';if(fileBusy)return toast(t('chat_wait'));const bad=Upload.problem(x.blob);if(bad)return toast(t(bad)+' '+(x.blob.name||''))}
else if(textBusy||!x.text.trim())return;else draft(r,'');
const p={k:'p'+ ++num,author:S.uid,text:x.blob?'':x.text.trim(),media:'',blob:x.blob,url:x.blob?URL.createObjectURL(x.blob):'',t:Date.now(),state:'wait'};
R.pend.push(p);if(r==room){stick=true;paint()}return go(r,p)}

async function go(r,p){const R=get(r);let error=null;p.blob?fileBusy=true:textBusy=true;
try{if(p.blob&&!p.media){const u=await Upload.file('chat',p.blob);error=u.error;p.media=u.path||''}
if(!error){if(!R.at)await load(r); // erst den Verlauf kennen, damit alte gleiche Texte nicht als angekommen gelten
p.armed=true;error=(await Cloud.req('/rest/v1/messages',{method:'POST',body:{peer:r==G?null:r,body:p.text,media:p.media},prefer:'return=minimal'})).error;
if(error&&(error.offline||error.status>=500))await load(r)}}catch(e){console.error(e);error={}}
p.blob?fileBusy=false:textBusy=false;
if(p.done)return;
if(!error){p.state='sent';if(r==room)paint();load(r);return}
p.armed=false;
if(p.blob)p.state='fail';else{R.pend=R.pend.filter(x=>x!=p);const c=get(r).draft;draft(r,p.text+(c?' '+c:''))}
if(r==room)paint();toast(why(error,r))}

function drop(k){const R=get(room),p=R.pend.find(x=>x.k==k);if(!p)return;R.pend=R.pend.filter(x=>x!=p);URL.revokeObjectURL(p.url);if(p.media)Upload.remove('chat',[p.media]);paint()}
function hide(m){gone.add(String(m.id));rooms.forEach(R=>R.list=R.list.filter(x=>x.id!=m.id));sheet='';drawSheet();paint()}
const find=i=>room&&get(room).list.find(m=>String(m.id)==i);

Sheets.chat_msg=i=>{const m=find(i);if(!m)return '';return `<h3>${t('chat_msg')}</h3>${m.text?`<p class="cquote">${esc(m.text)}</p>`:''}<div class="row">${m.author==S.uid?chip('chat_del',esc(i),ic('del')+' '+t('chat_del')):chip('chat_rep',esc(i),t('chat_rep'))+(room==G?Admin.kill('message',i):'')}</div>`};
Object.assign(Actions,{
room(i){room=i;sheet='';view()},
msend(){const i=$('mt');if(i&&i.value.trim())add({text:i.value})},
cattach(){if(fileBusy)return toast(t('chat_wait'));pick=room;mode='chat';const f=$('f');f.accept='image/*,video/*';f.multiple=false;f.value='';f.click()},
chat_menu(i){sheet='chat_msg:'+i;drawSheet()},
async chat_del(i,b){const m=find(i);if(!m)return;if(!b.dataset.sure){b.dataset.sure=1;b.textContent=t('chat_sure');return}
b.disabled=true;const {error}=await Cloud.req('/rest/v1/messages?id=eq.'+encodeURIComponent(m.id),{method:'DELETE',prefer:'return=minimal'});b.disabled=false;
if(error)return toast(Cloud.err(error));if(m.media)Upload.remove('chat',[m.media]);hide(m)},
async chat_rep(i,b){const m=find(i);if(!m)return;b.disabled=true;const {error}=await Cloud.req('/rest/v1/reports',{method:'POST',body:{kind:'message',target:String(m.id)},prefer:'return=minimal'});b.disabled=false;
if(error&&error.code!='23505')return toast(young(error));hide(m);toast(t('chat_repd'))},
chat_again(k){const p=get(room).pend.find(x=>x.k==k);if(!p||p.state!='fail')return;if(fileBusy)return toast(t('chat_wait'));p.state='wait';paint();return go(room,p)},
chat_drop:drop});

const end=()=>{const e=box();if(e&&stick)e.scrollTop=1e9};
document.addEventListener('scroll',e=>{const x=e.target;if(x!=box())return;top=x.scrollTop;stick=x.scrollHeight-x.scrollTop-x.clientHeight<60},true);
document.addEventListener('load',e=>{if(e.target.closest?.('.msgs'))end()},true);
document.addEventListener('loadedmetadata',e=>{if(e.target.closest?.('.msgs'))end()},true);
addEventListener('resize',end);
document.addEventListener('input',e=>{if(e.target.id=='mt'&&room)get(room).draft=e.target.value});
// Tastatur bleibt beim Senden offen
document.addEventListener('mousedown',e=>{if(e.target.closest('[data-a=msend]'))e.preventDefault()});
Cloud.every(4,()=>{if(tab!='chat')return;if(room)return load(room);if(shown!=sigList())view()});
return {html,add,drop:id=>{const m=find(id);if(m)hide(m)}}})();
function chat(){return Chat.html()}
function addMsg(x){return Chat.add(x)}
