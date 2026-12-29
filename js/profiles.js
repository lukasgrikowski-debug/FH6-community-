// Suche, fremde Profile, Folgen und die Listen "Gefolgt" und "Follower".
addText({de:{prof_follow:'Folgen',prof_on:'Gefolgt',prof_fans:'Follower',prof_msg:'Nachricht',prof_both:'Schreiben geht, wenn ihr euch gegenseitig folgt.',prof_back:'Folgt dir. Folge zurück, um zu schreiben.',prof_posts:'Posts',prof_rep:'Melden',prof_sure:'Wirklich melden?',prof_done:'Gemeldet',prof_none1:'Du folgst noch niemandem. Such auf der Startseite nach Namen.',prof_none2:'Dir folgt noch niemand.',prof_load:'Wird geladen…',prof_close:'Zurück'},
en:{prof_follow:'Follow',prof_on:'Following',prof_fans:'Followers',prof_msg:'Message',prof_both:'You can write once you follow each other.',prof_back:'Follows you. Follow back to write.',prof_posts:'Posts',prof_rep:'Report',prof_sure:'Really report?',prof_done:'Reported',prof_none1:'You are not following anyone yet. Search for names on Home.',prof_none2:'Nobody follows you yet.',prof_load:'Loading…',prof_close:'Back'}});
let pfTab='follow',pfSure='';
const pfBusy=new Set(),pfDone=new Set();
const pfThumb=p=>{const u=p.tu||(p.data.kind=='shot'?p.urls[0]:'');return u?`<img src="${esc(u)}" alt="${esc(p.data.text||'')}" loading="lazy">`:''};
function counts(){return {follow:Cloud.follow.size,followers:Cloud.followers.size}}

function search(){const e=$('se'),r=$('res');e.hidden=tab!='feed';e.placeholder=S.lang=='de'?'Profile und Posts suchen':'Search profiles and posts';const w=e.value.toLowerCase().split(/\s+/).filter(Boolean),n=++srun;clearTimeout(stimer);r.hidden=e.hidden||!w.length;if(r.hidden){r.innerHTML='';return}document.querySelectorAll('.post video').forEach(v=>v.pause());
if(!$('rp'))r.innerHTML='<div id="rp"></div><div id="ro"></div>';
const hit=posts.filter(p=>{const x=((p.data.text||'')+' '+Cloud.person(p.data.author||S.uid).username).toLowerCase();return w.every(a=>x.includes(a))});
$('ro').innerHTML=hit.length?`<h3>${t('prof_posts')}</h3><div class="grid">${hit.map(p=>`<figure data-a="go" data-i="${esc(p.data.id)}">${pfThumb(p)}<figcaption>${esc(p.data.text||'')}</figcaption></figure>`).join('')}</div>`:'';
const name=e.value.trim().replace(/^@/,'');
if(!/^[A-Za-z0-9_.]{2,20}$/.test(name)){$('rp').innerHTML=hit.length?'':`<p class="none">${t('nohit')}</p>`;return}
if(!$('rp').innerHTML)$('rp').innerHTML=`<p class="none">${t('seek')}</p>`;
stimer=setTimeout(async()=>{let l=null;try{l=await Account.find(name)}catch(x){}if(n!=srun||!$('rp'))return;if(!l){$('rp').innerHTML=`<p class="none">${t('nonet')}</p>`;return}
Cloud.addPeople(l);const k=name.toLowerCase(),rank=p=>{const u=p.username.toLowerCase();return u==k?0:u.startsWith(k)?1:2};l.sort((a,b)=>rank(a)-rank(b)||a.username.localeCompare(b.username));
$('rp').innerHTML=l.length?`<h3>${t('profs')}</h3>${l.map(pRow).join('')}`:hit.length?'':`<p class="none">${t('nohit')}</p>`},300)}

// Listen im eigenen Profil
function pfRows(){const l=[...Cloud[pfTab]].map(id=>Cloud.person(id)).sort((a,b)=>a.username.localeCompare(b.username));
return l.map(pRow).join('')||`<p class="none">${t(Cloud.state=='load'?'prof_load':Cloud.state=='off'?'nonet':pfTab=='follow'?'prof_none1':'prof_none2')}</p>`}
function people(){const c=counts(),tb=(k,x)=>`<button class="${pfTab==k?'on':''}" data-a="people" data-i="${k}" aria-pressed="${pfTab==k}">${t(x)} <span data-pf="${k}">${c[k]}</span></button>`;
return `<div class="row pf-head"><button data-a="people" data-i="back" aria-label="${t('prof_close')}">‹</button><span class="g seg">${tb('follow','prof_on')}${tb('followers','prof_fans')}</span></div><div id="pf-list">${pfRows()}</div>`}
Actions.people=i=>{const old=pfTab,to=i=='follow'||i=='followers'?i:'';
if(to&&folks&&$('pf-list')){if(to==old)return;pfTab=to;document.querySelectorAll('.pf-head .seg button').forEach(b=>{const on=b.dataset.i==to;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});const l=$('pf-list');l.innerHTML=pfRows();$('m').scrollTop=0;
if(!calm())l.animate([{opacity:0,transform:`translateX(${to=='followers'?24:-24}px)`},{opacity:1,transform:'none'}],{duration:500,easing:'cubic-bezier(.22,1,.36,1)'});return}
folks=i!='back'&&(!!to||!folks);if(folks)pfTab=to||'follow';user='';view();$('m').scrollTop=0};

// Profilfenster
function pfAct(id){const on=Cloud.follow.has(id),fan=Cloud.followers.has(id),b=(a,x,c)=>`<button class="${c}" data-a="${a}" data-i="${esc(id)}"${a=='follow'?` aria-pressed="${on}"`:''}>${t(x)}</button>`;
return `<div class="pf-btns">${b('follow',on?'prof_on':'prof_follow',on?'':'pri')}${on&&fan?b('profmsg','prof_msg','pri'):''}</div>${on&&fan?'':`<p class="pf-hint">${t(fan?'prof_back':'prof_both')}</p>`}`}
Sheets.pr=id=>{const p=Cloud.person(id),own=id==S.uid,l=own?[]:posts.filter(x=>x.data.author==id);
return `<div class="pcard">${pAv(p,'big')}<h2>${esc(p.username)}</h2>${p.status?`<p><em>${esc(p.status)}</em></p>`:''}${p.bio?`<p class="bio">${esc(p.bio)}</p>`:''}${p.car?`<span class="bdg g">${esc(p.car)}</span>`:''}</div>`+(own?'':`<div id="pf-act" data-id="${esc(id)}">${pfAct(id)}</div>${l.length?`<h3>${t('prof_posts')}</h3><div class="grid pf-grid">${l.map(x=>`<figure class="th" data-a="go" data-i="${esc(x.data.id)}">${pfThumb(x)}${x.data.kind=='vid'?'<i>▶</i>':x.urls.length>1?`<i>${x.urls.length}</i>`:''}</figure>`).join('')}</div>`:''}<button class="pf-rep" data-a="profrep" data-i="${esc(id)}"${pfDone.has(id)?' disabled':''}>${t(pfDone.has(id)?'prof_done':pfSure==id?'prof_sure':'prof_rep')}</button>`)};
// app.js zeichnet 'pr' über profSheet
function profSheet(id){return Sheets.pr(id)}
Actions.prof=i=>{if(!i)return;pfSure='';sheet='pr:'+i;drawSheet();Cloud.refresh().then(()=>pfSync(i));const s=$('sh').firstElementChild;if(s)s.scrollTop=0};
// Ein Post aus dem Profilfenster schließt das Fenster, bevor 'go' neu zeichnet.
document.addEventListener('click',e=>{if(e.target.closest('.pf-grid [data-a=go]'))sheet=''},true);

// Nur die betroffenen Stellen ändern, damit das Fenster und die Rahmen nicht neu starten.
function pfSync(id){const a=$('pf-act');if(a&&a.dataset.id==id){const f=a.contains(document.activeElement);a.innerHTML=pfAct(id);if(f)a.querySelector('button').focus({preventScroll:true})}
const c=counts();document.querySelectorAll('[data-pf]').forEach(x=>x.textContent=c[x.dataset.pf]);const l=$('pf-list');if(l&&pfTab=='follow')l.innerHTML=pfRows()}
Actions.follow=async id=>{if(!id||id==S.uid||pfBusy.has(id))return;const on=!Cloud.follow.has(id),set=v=>{v?Cloud.follow.add(id):Cloud.follow.delete(id);pfSync(id)};
pfBusy.add(id);set(on);
const {error}=on?await Cloud.req('/rest/v1/follows',{method:'POST',body:{target:id},prefer:'return=minimal'}):await Cloud.req('/rest/v1/follows?who=eq.'+encodeURIComponent(S.uid)+'&target=eq.'+encodeURIComponent(id),{method:'DELETE',prefer:'return=minimal'});
pfBusy.delete(id);const bad=error&&!(on&&error.code=='23505');
// Ein Neuladen kann die Listen inzwischen ersetzt haben, deshalb das Ergebnis immer nachziehen.
if(Cloud.follow.has(id)!=(bad?!on:on))set(bad?!on:on);if(bad)toast(Cloud.err(error));else if(on)Cloud.refresh().then(()=>pfSync(id))};
Actions.profmsg=id=>{if(!Cloud.follow.has(id)||!Cloud.followers.has(id))return pfSync(id);edit='';folks=false;user='';tab='chat';room=id;sheet='';view()};
Actions.profrep=async(id,b)=>{if(pfDone.has(id)||b.disabled)return;if(pfSure!=id){pfSure=id;b.textContent=t('prof_sure');return}
pfSure='';b.disabled=true;const {error}=await Cloud.req('/rest/v1/reports',{method:'POST',body:{kind:'profile',target:id},prefer:'return=minimal'}),ok=!error||error.code=='23505';
if(ok)pfDone.add(id);else toast(young(error));
const x=[...document.querySelectorAll('.pf-rep')].find(y=>y.dataset.i==id);if(x){x.disabled=ok;x.textContent=t(ok?'prof_done':'prof_rep')}};
