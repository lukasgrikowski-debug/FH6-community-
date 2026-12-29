// Suche, fremde Profile, Folgen und die Listen "Gefolgt" und "Follower".
addText({de:{prof_follow:'Folgen',prof_on:'Gefolgt',prof_fans:'Follower',prof_msg:'Nachricht',prof_both:'Schreiben geht, wenn ihr euch gegenseitig folgt.',prof_back:'Folgt dir. Folge zurück, um zu schreiben.',prof_posts:'Posts',prof_rep:'Melden',prof_sure:'Wirklich melden?',prof_done:'Gemeldet',prof_none1:'Du folgst noch niemandem. Such auf der Startseite nach Namen.',prof_none2:'Dir folgt noch niemand.',prof_load:'Wird geladen…',prof_close:'Zurück',prof_empty:'Noch keine Posts',prof_gone:'Dieses Profil gibt es nicht mehr.',prof_retry:'Nochmal versuchen'},
en:{prof_follow:'Follow',prof_on:'Following',prof_fans:'Followers',prof_msg:'Message',prof_both:'You can write once you follow each other.',prof_back:'Follows you. Follow back to write.',prof_posts:'Posts',prof_rep:'Report',prof_sure:'Really report?',prof_done:'Reported',prof_none1:'You are not following anyone yet. Search for names on Home.',prof_none2:'Nobody follows you yet.',prof_load:'Loading…',prof_close:'Back',prof_empty:'No posts yet',prof_gone:'This profile no longer exists.',prof_retry:'Try again'}});
let pfTab='follow',pfSure='',pfPost='',pfOn='',pfHold=0;
const pfStack=[]; // Weg zurück, solange eine Profilseite offen ist
const pfBusy=new Set(),pfDone=new Set();
const pfThumb=p=>{const u=p.tu||(p.data.kind=='shot'?p.urls[0]:'');return u?`<img src="${esc(u)}" alt="${esc(p.data.text||'')}" loading="lazy">`:''};
function counts(){return {follow:Cloud.follow.size,followers:Cloud.followers.size}}

// Nur neu schreiben, wenn sich etwas geändert hat
const pfHtml=(e,h)=>{if(e.now!==h)e.innerHTML=e.now=h};
function search(){const e=$('se'),r=$('res');e.hidden=tab!='feed'||!!user;if(user){r.hidden=true;return}e.placeholder=S.lang=='de'?'Profile und Posts suchen':'Search profiles and posts';const w=e.value.toLowerCase().split(/\s+/).filter(Boolean),n=++srun;clearTimeout(stimer);r.hidden=e.hidden||!w.length;if(r.hidden){r.innerHTML='';return}document.querySelectorAll('.post video').forEach(v=>v.pause());
if(!$('rp'))r.innerHTML='<div id="rp"></div><div id="ro"></div>';
const hit=posts.filter(p=>{const x=((p.data.text||'')+' '+Cloud.person(p.data.author||S.uid).username).toLowerCase();return w.every(a=>x.includes(a))});
pfHtml($('ro'),hit.length?`<h3>${t('prof_posts')}</h3><div class="grid">${hit.map(p=>`<figure data-a="go" data-i="${esc(p.data.id)}">${pfThumb(p)}<figcaption>${esc(p.data.text||'')}</figcaption></figure>`).join('')}</div>`:'');
const name=e.value.trim().replace(/^@/,'');
if(!/^[A-Za-z0-9_.]{2,20}$/.test(name)){pfHtml($('rp'),hit.length?'':`<p class="none">${t('nohit')}</p>`);return}
if(!$('rp').innerHTML)pfHtml($('rp'),`<p class="none">${t('seek')}</p>`);
stimer=setTimeout(async()=>{let l=null;try{l=await Account.find(name)}catch(x){}if(n!=srun||!$('rp'))return;if(!l){pfHtml($('rp'),`<p class="none">${t('nonet')}</p>`);return}
Cloud.addPeople(l);const k=name.toLowerCase(),rank=p=>{const u=p.username.toLowerCase();return u==k?0:u.startsWith(k)?1:2};l.sort((a,b)=>rank(a)-rank(b)||a.username.localeCompare(b.username));
pfHtml($('rp'),l.length?`<h3>${t('profs')}</h3>${l.map(pRow).join('')}`:hit.length?'':`<p class="none">${t('nohit')}</p>`)},300)}

// Listen im eigenen Profil
function pfRows(){const l=[...Cloud[pfTab]].map(id=>Cloud.person(id)).sort((a,b)=>a.username.localeCompare(b.username));
return l.map(pRow).join('')||`<p class="none">${t(Cloud.state=='load'?'prof_load':Cloud.state=='off'?'nonet':pfTab=='follow'?'prof_none1':'prof_none2')}</p>`}
function people(){const c=counts(),tb=(k,x)=>`<button class="${pfTab==k?'on':''}" data-a="people" data-i="${k}" aria-pressed="${pfTab==k}">${t(x)} <span data-pf="${k}">${c[k]}</span></button>`;
return `<div class="row pf-head"><button data-a="people" data-i="back" aria-label="${t('prof_close')}">‹</button><span class="g seg">${tb('follow','prof_on')}${tb('followers','prof_fans')}</span></div><div id="pf-list">${pfRows()}</div>`}
Actions.people=i=>{const old=pfTab,to=i=='follow'||i=='followers'?i:'';
if(to&&folks&&$('pf-list')){if(to==old)return;pfTab=to;document.querySelectorAll('.pf-head .seg button').forEach(b=>{const on=b.dataset.i==to;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});const l=$('pf-list');l.innerHTML=pfRows();$('m').scrollTop=0;
if(!calm())l.animate([{opacity:0,transform:`translateX(${to=='followers'?24:-24}px)`},{opacity:1,transform:'none'}],{duration:500,easing:'cubic-bezier(.22,1,.36,1)'});return}
folks=i!='back'&&(!!to||!folks);if(folks)pfTab=to||'follow';user='';view();$('m').scrollTop=0};

// Profilseite: user = offenes Profil, pfPost = angetippter Post (dann die Posts groß untereinander). Der Tab darunter bleibt, wie er ist.
// pfok: war schon einmal geladen, dann bleiben die Daten beim erneuten Laden und ohne Netz stehen.
function pfData(){const v=Cloud.visit&&Cloud.visit.id==user?Cloud.visit:{id:user,state:'load',posts:[]};if(v.state=='ok')v.pfok=true;return v}
function pfAct(id){const on=Cloud.follow.has(id),fan=Cloud.followers.has(id),b=(a,x,c)=>`<button class="ped ${c}" data-a="${a}" data-i="${esc(id)}"${a=='follow'?` aria-pressed="${on}"`:''}>${t(x)}</button>`;
return `<div id="pf-act"><div class="pf-btns">${b('follow',on?'prof_on':'prof_follow',on?'pf-off':'')}${on&&fan?b('profmsg','prof_msg',''):''}</div>${on!=fan?`<p class="pf-hint">${t(fan?'prof_back':'prof_both')}</p>`:''}</div>`}
function pfGrid(v){const l=v.posts,off=!v.pfok&&v.state=='off',say=off?v.error||t('nonet'):l.length?'':t(v.pfok?'prof_empty':'prof_load');
return `<div id="gw">${say?`<p class="none">${esc(say)}</p>`:''}${off?`<button class="pf-mid" data-a="pfretry">${t('prof_retry')}</button>`:''}${l.length?`<div class="grid">${l.map(x=>`<figure class="th" data-a="pfopen" data-i="${esc(x.data.id)}">${pfThumb(x)}${x.data.kind=='vid'?'<i>▶</i>':x.urls.length>1?`<i>${x.urls.length}</i>`:''}</figure>`).join('')}</div>`:''}</div>`}
function pfItems(){const v=pfData();
if(v.state=='none')return [`<p class="none">${t('prof_gone')}</p>`];
if(pfPost)return v.posts.length?v.posts.map(x=>({k:x.data.id+x.urls.map(u=>u?1:0),h:post(x)})):[`<p class="none">${t('prof_empty')}</p>`];
const p={...Cloud.person(user),...v.person},ok=v.pfok;
return [...profile({p,points:ok?v.points:null,follow:ok?v.follow:null,followers:ok?v.followers:null,likes:ok?v.likes:null,act:pfAct(user),body:pfGrid(v)}),
`<button class="pf-rep" data-a="profrep" data-i="${esc(user)}"${pfDone.has(user)?' disabled':''}>${t(pfDone.has(user)?'prof_done':pfSure==user?'prof_sure':'prof_rep')}</button>`]}
// Nur geänderte Abschnitte ersetzen, damit Rahmen, Videos und Scrollposition bleiben. Gibt die neuen Teile zurück.
function pfPut(box,items){const l=items.map(x=>x.h?x:{k:x,h:x}),want=new Set(l.map(x=>x.k)),have=new Map(),fresh=[],a=document.activeElement,f=a&&a!=box&&box.contains(a)&&a.dataset.a?{...a.dataset}:null;
[...box.children].forEach(e=>want.has(e.pfk)?have.set(e.pfk,e):e.remove());
l.forEach((x,n)=>{let e=have.get(x.k);if(!e){const w=document.createElement('div');w.innerHTML=x.h;e=w.firstElementChild;e.pfk=x.k;fresh.push(e)}if(box.children[n]!=e)box.insertBefore(e,box.children[n]||null)});
if(f&&!box.contains(a)){const b=[...box.querySelectorAll('[data-a]')].find(x=>x.dataset.a==f.a&&x.dataset.i==f.i);if(b)b.focus({preventScroll:true})}
return fresh}
function pfView(){const m=$('m'),key=user+' '+pfPost,open=pfOn!=key,v=pfData();
if(!$('pf-back'))$('tb').innerHTML=`<button id="pf-back" class="g" data-a="pfback" aria-label="${t('prof_close')}">‹</button><b id="pf-title"></b>`;
$('pf-title').textContent=pfPost?(v.person||Cloud.person(user)).username:'';
if(open){m.innerHTML='';m.className=pfPost?'feed pf-feed':'';m.scrollTop=0}
const fresh=pfPut(m,pfItems());
fresh.forEach(e=>e.querySelectorAll('.fr.live').forEach(x=>x.getAnimations({subtree:true}).forEach(a=>a.startTime=0)));
if(pfPost)sides();if(open||pfPost&&fresh.length)watch();
if(!open&&!pfPost&&v.pfok&&!m.pfok&&!calm())fresh.filter(e=>e.id=='gw'||e.className=='ban').forEach(e=>e.animate([{opacity:0},{opacity:1}],{duration:400,easing:'ease'}));
pfOn=key;m.pfok=v.pfok}
// view() ruft das auf, bevor es einen normalen Tab zeichnet. true, wenn vorher eine Profilseite offen war
function pfLeave(){if(!pfOn)return false;pfOn=pfPost=pfSure='';pfStack.length=0;cancelAnimationFrame(pfHold);$('m').innerHTML='';Cloud.leaveProfile();return true}
Cloud.onvisit=()=>{if(user)pfView()};
// Im Tab Nachrichten zeichnet posts.js nach dem Entfernen eines Posts nicht neu
Actions.post_rep=(f=>async(i,b)=>{await f(i,b);if(user)pfView()})(Actions.post_rep);

function pfMove(d){const m=$('m');clearTimeout(m.et);m.classList.remove('enter');if(d>0&&!pfPost){m.classList.add('enter');m.et=setTimeout(()=>m.classList.remove('enter'),1800)}
if(!calm())m.animate([{opacity:.4,transform:`translateX(${d*36}px)`},{opacity:1,transform:'none'}],{duration:550,easing:'cubic-bezier(.22,1,.36,1)'})}
// Merkt sich das oberste sichtbare Element einer Liste. Höhen ändern sich noch, wenn Bilder laden, deshalb kurz nachführen.
const pfMark=x=>x.closest('.post')||x;
function pfSpot(box){if(!box)return null;const top=box.getBoundingClientRect().top,e=[...box.querySelectorAll('.side[id],.line[data-k]')].find(x=>pfMark(x).getBoundingClientRect().bottom>top+1);
return {y:box.scrollTop,sel:e&&(e.id?'#'+CSS.escape(e.id):`[data-k="${CSS.escape(e.dataset.k)}"]`),d:e?pfMark(e).getBoundingClientRect().top-top:0}}
function pfGo(get,spot){cancelAnimationFrame(pfHold);const end=performance.now()+1500,go=()=>{const box=get();if(!box)return;const e=spot.sel&&box.querySelector(spot.sel);
if(e){const n=pfMark(e).getBoundingClientRect().top-box.getBoundingClientRect().top-spot.d;if(Math.abs(n)>1)box.scrollTop+=n}else if(Math.abs(box.scrollTop-spot.y)>1)box.scrollTop=spot.y;
if(performance.now()<end)pfHold=requestAnimationFrame(go)};go()}
for(const k of ['pointerdown','wheel','keydown'])document.addEventListener(k,()=>cancelAnimationFrame(pfHold),{capture:true,passive:true});

function pfPush(){const c=tab=='chat'&&!user&&$('m').querySelector('.msgs');
pfStack.push({user,visit:Cloud.visit,post:pfPost,sheet:/^(com:|note$)/.test(sheet)?sheet:'',spot:pfSpot($('m')),res:$('res').scrollTop,chat:c&&c.scrollHeight-c.scrollTop-c.clientHeight>60?pfSpot(c):null})}
Actions.prof=id=>{if(!id)return;
if(id==S.uid){edit='';sheet='';user='';folks=false;room='';tab='me';view();return}
if(id==user){sheet='';if(pfPost)return pfBack();drawSheet();$('m').scrollTo({top:0,behavior:calm()?'auto':'smooth'});return}
if(document.activeElement&&document.activeElement!=document.body)document.activeElement.blur();
pfPush();sheet='';pfSure='';pfPost='';user=id;Cloud.loadProfile(id);view();pfMove(1)};
Actions.pfopen=i=>{pfPush();sheet='';pfPost=i;view();pfMove(1);pfGo(()=>$('m'),{sel:'#'+CSS.escape('s'+i),d:2,y:0})};
Actions.pfretry=()=>{Cloud.loadProfile(user);pfView()};
function pfBack(){const s=pfStack.pop();if(!s){user='';sheet='';view();return}
const other=s.user&&s.user!=user;user=s.user;pfSure='';pfPost=s.post;sheet=s.sheet;
// Der letzte Stand ist sofort wieder da und wird im Hintergrund erneuert
if(other){Cloud.visit=s.visit;Cloud.loadProfile(user)}
view();pfMove(-1);$('res').scrollTop=s.res;
if(s.chat)requestAnimationFrame(()=>pfGo(()=>$('m').querySelector('.msgs'),s.chat));else if(!(tab=='chat'&&room&&!user))pfGo(()=>$('m'),s.spot)}
Actions.pfback=()=>{sheet='';pfBack()};

// Nur die betroffenen Stellen ändern, damit die Seite und die Rahmen nicht neu starten.
function pfSync(id){if(user==id)pfView();
const c=counts();document.querySelectorAll('[data-pf]').forEach(x=>x.textContent=c[x.dataset.pf]);const l=$('pf-list');if(l&&pfTab=='follow')l.innerHTML=pfRows()}
Actions.follow=async id=>{if(!id||id==S.uid||pfBusy.has(id))return;const on=!Cloud.follow.has(id);
const set=v=>{if(Cloud.follow.has(id)!=v){v?Cloud.follow.add(id):Cloud.follow.delete(id);const x=Cloud.visit;if(x&&x.id==id&&x.followers!=null)x.followers=Math.max(0,x.followers+(v?1:-1))}pfSync(id)};
let error=null;pfBusy.add(id);
try{set(on);
({error}=on?await Cloud.req('/rest/v1/follows',{method:'POST',body:{target:id},prefer:'return=minimal'}):await Cloud.req('/rest/v1/follows?who=eq.'+encodeURIComponent(S.uid)+'&target=eq.'+encodeURIComponent(id),{method:'DELETE',prefer:'return=minimal'}))}
catch(e){console.error(e);error={}}
finally{pfBusy.delete(id)}
const bad=error&&!(on&&error.code=='23505');
// Ein Neuladen kann die Listen inzwischen ersetzt haben, deshalb das Ergebnis immer nachziehen.
set(bad?!on:on);if(bad)toast(Cloud.err(error));
if(!bad&&on)Cloud.refresh().then(()=>pfSync(id));if(user==id&&!(error&&error.offline))Cloud.loadProfile(id)};
Actions.profmsg=id=>{if(!Cloud.follow.has(id)||!Cloud.followers.has(id))return pfSync(id);edit='';folks=false;user='';tab='chat';room=id;sheet='';view()};
Actions.profrep=async(id,b)=>{if(pfDone.has(id)||b.disabled)return;if(pfSure!=id){pfSure=id;b.textContent=t('prof_sure');return}
pfSure='';b.disabled=true;const {error}=await Cloud.req('/rest/v1/reports',{method:'POST',body:{kind:'profile',target:id},prefer:'return=minimal'}),ok=!error||error.code=='23505';
if(ok)pfDone.add(id);else toast(young(error));
const x=[...document.querySelectorAll('.pf-rep')].find(y=>y.dataset.i==id);if(x){x.disabled=ok;x.textContent=t(ok?'prof_done':'prof_rep')}};
