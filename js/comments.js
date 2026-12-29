// Kommentare: Fenster 'com:<Post-ID>'. Liste und Eingabe sind getrennt, damit beim Neuzeichnen Fokus, Tastatur und Text bleiben.
addText({de:{com_title:'Kommentare',com_load:'Lädt…',com_none:'Noch keine Kommentare. Schreib den ersten.',com_ph:'Kommentar schreiben',com_send:'Senden',com_del:'Löschen',com_delq:'Wirklich löschen?',com_rep:'Melden',com_repq:'Wirklich melden?',com_reped:'Danke, der Kommentar ist gemeldet und für dich ausgeblendet.',com_retry:'Nochmal versuchen'},
en:{com_title:'Comments',com_load:'Loading…',com_none:'No comments yet. Write the first one.',com_ph:'Write a comment',com_send:'Send',com_del:'Delete',com_delq:'Really delete?',com_rep:'Report',com_repq:'Really report?',com_reped:'Thanks, the comment is reported and hidden for you.',com_retry:'Try again'}});
(()=>{
const drafts={},seen={},failed={},sending=new Set(),acting=new Set();
let run=0,flight=0,sure='',sureT;
const find=post_find;
const openId=()=>sheet.startsWith('com:')?sheet.slice(4):'';
// Nach Cloud.refresh() kann der Post ein neues Objekt ohne Kommentare sein.
const rows=i=>{const p=find(i);if(p&&!p.data.c&&seen[i])p.data.c=seen[i];return p&&p.data.c};
const setRows=(i,l,cn)=>{seen[i]=l;const p=find(i);if(!p)return;p.data.c=l;if(p.data.cn!=cn){p.data.cn=cn;sides()}};

function row(c){const p=Cloud.person(c.author),id=esc(c.id),own=c.author==S.uid,ask=sure==c.id,k=own?'del':'rep';
return `<div class="com-r"><button class="com-a" data-a="prof" data-i="${esc(c.author)}" aria-label="${esc(p.username)}">${av('',0,'',okPic(p.avatar))}</button><div><b>${esc(p.username)}</b> <time>${when(c.t)}</time><p>${esc(c.text)}</p></div><button class="com-x${ask?' ask':''}" data-a="com${k}" data-i="${id}">${t('com_'+k+(ask?'q':''))}</button>${own?'':Admin.kill('comment',c.id)}</div>`}
function html(i){const l=rows(i);if(l)return l.map(row).join('')||`<p class="com-n">${t('com_none')}</p>`;
return failed[i]?`<p class="com-n">${esc(failed[i])}</p><button data-a="comretry" data-i="${esc(i)}">${t('com_retry')}</button>`:`<p class="com-n">${t('com_load')}</p>`}

// Zeichnet nur die Liste und nur bei Änderungen. false = Fenster ist nicht offen.
function draw(end){const i=openId(),l=$('com-l');if(!i||!l||l.dataset.p!=i||l.closest('.out'))return false;
const h=html(i);if(l.now!==h){const y=l.scrollTop,low=l.scrollHeight-y-l.clientHeight<40,f=l.contains(document.activeElement)?document.activeElement.dataset:null;
l.innerHTML=l.now=h;l.scrollTop=low?l.scrollHeight:y;
if(f){const b=[...l.querySelectorAll('button')].find(x=>x.dataset.a==f.a&&x.dataset.i==f.i);if(b)b.focus({preventScroll:true})}}
if(end)l.scrollTop=l.scrollHeight;return true}

async function load(i,end){const n=++run;flight++;const {data,error}=await Cloud.rpc('load_comments',{p:i});flight--;
if(n!=run)return;
if(error||!Array.isArray(data))failed[i]=Cloud.err(error||{});
else{delete failed[i];Cloud.addPeople(data.map(c=>c.by));const l=data.map(c=>({id:c.id,text:c.text,t:c.t,author:c.by.id})),p=find(i);
// Der Server liefert höchstens 200, der Zähler kann höher sein.
setRows(i,l,l.length<200?l.length:Math.max(l.length,p&&p.data.cn||0))}
draw(end)}

Sheets.com=i=>{load(i);return `<div class="com"><h3>${t('com_title')}</h3><div id="com-l" data-p="${esc(i)}">${html(i)}</div><div class="com-b"><input id="com-i" data-p="${esc(i)}" maxlength="300" enterkeyhint="send" autocomplete="off" placeholder="${t('com_ph')}" aria-label="${t('com_ph')}" value="${esc(drafts[i]||'')}"><button class="pri" data-a="comsend" data-i="${esc(i)}" aria-label="${t('com_send')}" aria-disabled="${sending.has(i)}">${ic('share')}</button></div></div>`};

// Ist das Fenster schon offen, bleibt es stehen und nur die Liste ändert sich.
const base=drawSheet;
drawSheet=()=>{const i=openId();if(i&&!find(i))sheet='';else if(i&&draw())return;base();if(openId())draw(true)};

const busy=(i,on)=>{on?sending.add(i):sending.delete(i);const b=document.querySelector('[data-a=comsend]');if(b&&b.dataset.i==i)b.setAttribute('aria-disabled',on)};
async function send(i){const text=(drafts[i]||'').trim();if(!text||sending.has(i))return;busy(i,true);
const old=new Set((rows(i)||[]).map(c=>c.id)),known=!!rows(i);
let {error}=await Cloud.req('/rest/v1/comments',{method:'POST',body:{post:i,body:text},prefer:'return=minimal'});
// Abgebrochene Verbindung: vielleicht kam der Kommentar trotzdem an.
if(error&&error.offline&&known){const r=await Cloud.rpc('load_comments',{p:i});if(!r.error&&Array.isArray(r.data)&&r.data.some(c=>c.by.id==S.uid&&c.text==text&&!old.has(c.id)))error=null}
busy(i,false);
if(error){toast(Cloud.err(error));return}
// Was während des Sendens dazugetippt wurde, bleibt stehen.
const d=(drafts[i]||'').trimStart();drafts[i]=d.startsWith(text)?d.slice(text.length).trimStart():d;
const e=$('com-i');if(e&&e.dataset.p==i)e.value=drafts[i];
await load(i,true)}

const ask=id=>{clearTimeout(sureT);sure=id;if(id)sureT=setTimeout(()=>ask(''),4000);draw()};
async function act(id,del){const i=openId();if(!i||acting.has(id))return;if(sure!=id){ask(id);return}
acting.add(id);ask('');
const {error}=del?await Cloud.req('/rest/v1/comments?id=eq.'+encodeURIComponent(id),{method:'DELETE',prefer:'return=minimal'}):await Cloud.req('/rest/v1/reports',{method:'POST',body:{kind:'comment',target:id},prefer:'return=minimal'});
acting.delete(id);
if(error&&(del||error.code!='23505')){toast(young(error));return}
run++; // ältere Antworten enthalten den Kommentar noch
const l=rows(i)||seen[i]||[],p=find(i);if(l.some(c=>c.id==id))setRows(i,l.filter(c=>c.id!=id),Math.max(0,(p&&p.data.cn||l.length)-1));
draw();if(!del)toast(t('com_reped'))}

Actions.com=i=>{sheet=sheet=='com:'+i?'':'com:'+i;drawSheet()};
Actions.comsend=i=>send(i);
Actions.comdel=id=>act(id,true);
Actions.comrep=id=>act(id,false);
Actions.comretry=i=>{delete failed[i];draw();return load(i)};

document.addEventListener('input',e=>{if(e.target.id=='com-i')drafts[e.target.dataset.p]=e.target.value});
document.addEventListener('keydown',e=>{if(e.key=='Enter'&&!e.isComposing&&e.target.id=='com-i'){e.preventDefault();if(!e.repeat)send(e.target.dataset.p)}});
// Der Senden-Knopf nimmt dem Eingabefeld nicht den Fokus, die Tastatur bleibt offen.
document.addEventListener('mousedown',e=>{if(e.target.closest&&e.target.closest('[data-a=comsend]'))e.preventDefault()});
Cloud.every(10,()=>{const i=openId();if(i&&$('com-l')&&!flight)return load(i)});
})();
