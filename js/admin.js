// Admin-Bereich. Geschützt wird er auf dem Server (supabase/03_admin.sql), nicht hier: Konto und Passwort müssen beide stimmen.
addText({de:{adm:'Admin',adm_t:'Admin-Bereich',adm_new:'Leg dein Admin-Passwort fest. Mindestens 8 Zeichen, und nimm keins, das du schon woanders benutzt.',adm_pw:'Passwort',adm_pw2:'Passwort wiederholen',adm_go:'Öffnen',adm_set:'Festlegen',adm_wrong:'Das Passwort stimmt nicht.',adm_locked:'Zu viele Versuche. Warte 15 Minuten.',adm_short:'Das Passwort muss 8 bis 72 Zeichen haben.',adm_diff:'Die beiden Passwörter sind verschieden.',adm_no:'Dieses Konto ist kein Admin.',adm_people:'Mitglieder',adm_day:'Neu in 24 h',adm_posts:'Posts',adm_mem:'Speicher',adm_last:'Zuletzt beigetreten',adm_rep:'Meldungen',adm_none:'Keine offenen Meldungen.',adm_n:'mal gemeldet',adm_del:'Löschen',adm_sure:'Wirklich löschen?',adm_ok:'Ist in Ordnung',adm_done:'Erledigt',adm_post:'Post',adm_comment:'Kommentar',adm_message:'Nachricht',adm_profile:'Profil'},
en:{adm:'Admin',adm_t:'Admin area',adm_new:'Set your admin password. At least 8 characters, and not one you use elsewhere.',adm_pw:'Password',adm_pw2:'Repeat password',adm_go:'Open',adm_set:'Set',adm_wrong:'Wrong password.',adm_locked:'Too many attempts. Wait 15 minutes.',adm_short:'The password needs 8 to 72 characters.',adm_diff:'The two passwords do not match.',adm_no:'This account is not an admin.',adm_people:'Members',adm_day:'New in 24 h',adm_posts:'Posts',adm_mem:'Storage',adm_last:'Newest members',adm_rep:'Reports',adm_none:'No open reports.',adm_n:'times reported',adm_del:'Delete',adm_sure:'Really delete?',adm_ok:'It is fine',adm_done:'Done',adm_post:'Post',adm_comment:'Comment',adm_message:'Message',adm_profile:'Profile'}});
const Admin=(()=>{
let state=null,asked=0,pw='',data=null,pics={},busy=false;
const button=()=>state?`<button class="adm-b" data-a="adm">${t('adm')}</button>`:'';
// Nur das Admin-Konto bekommt den Knopf überhaupt zu sehen.
async function ask(){if(state||Date.now()-asked<15000||!S.uid)return;asked=Date.now();const {data:d}=await Cloud.rpc('admin_state');if(d){state=d;const e=$('adm');if(e)e.innerHTML=button()}}
const date=x=>new Date(+x).toLocaleString(S.lang=='de'?'de-DE':'en-GB',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const forget=()=>{pw='';data=null;pics={}};
function login(){const n=state=='new',f=(id,k)=>`<label>${t(k)}<input type="password" id="${id}" maxlength="72" autocomplete="${n?'new':'current'}-password"></label>`;
return `<h3>${t('adm_t')}</h3>${n?`<p>${t('adm_new')}</p>`:''}${f('adm-1','adm_pw')}${n?f('adm-2','adm_pw2'):''}<button class="pri adm-go" data-a="admgo">${t(n?'adm_set':'adm_go')}</button>`}
const person=p=>`<button class="prow g" data-a="prof" data-i="${esc(p.id)}">${pAv(p)}<span><b>${esc(p.username)}</b><small>${date(p.t)} · ${+p.n} ${t('adm_posts')}</small></span><i>›</i></button>`;
function report(r){const u=pics[r.media],k=r.kind+':'+r.target,b=(a,x,c)=>`<button class="${c||''}" data-a="${a}" data-i="${esc(k)}">${t(x)}</button>`;
return `<div class="g adm-r">${u?/\.(mp4|webm|mov|mkv|3gp)$/i.test(r.media)?`<video src="${esc(u)}" controls playsinline preload="metadata"></video>`:`<img src="${esc(u)}" alt="">`:''}<b>${t('adm_'+r.kind)} · ${esc(r.by.username)}</b><small>${+r.n} ${t('adm_n')} · ${date(r.t)}</small>${r.text?`<p>${esc(r.text)}</p>`:''}<div class="row">${r.kind=='profile'?`<button data-a="prof" data-i="${esc(r.by.id)}">${t('adm_profile')}</button>`:b('admdel','adm_del','pri')}${b('admok','adm_ok')}</div></div>`}
function panel(){const d=data,mb=d.bytes/1048576,s=(v,k)=>`<span><b>${v}</b>${t(k)}</span>`;
return `<h3>${t('adm_t')}</h3><div class="stats adm-s">${s(+d.people,'adm_people')}${s(+d.today,'adm_day')}${s(+d.posts,'adm_posts')}${s((mb<10?mb.toFixed(1):Math.round(mb))+' MB','adm_mem')}</div><h3>${t('adm_rep')} (${d.reports.length})</h3>${d.reports.map(report).join('')||`<p class="none">${t('adm_none')}</p>`}<h3>${t('adm_last')}</h3>${d.new.map(person).join('')}`}
Sheets.adm=()=>`<div class="adm">${data?panel():login()}</div>`;
const bad=(error,s)=>toast(error?Cloud.err(error):t('adm_'+(['wrong','locked','short'].includes(s)?s:'no')));
async function open(){const {data:d,error}=await Cloud.rpc('admin_panel',{pw});if(error||!d||d.state!='ok'){pw='';bad(error,d&&d.state);return false}
state='pw';Cloud.addPeople(d.new);const of=k=>d.reports.filter(r=>r.kind==k&&r.media).map(r=>r.media);pics={...await Cloud.sign('posts',of('post')),...await Cloud.sign('chat',of('message'))};data=d;return true}
Actions.adm=()=>{forget();sheet='adm';drawSheet()};
Actions.admgo=async(i,b)=>{if(busy)return;const a=$('adm-1').value,c=$('adm-2');if(!a)return;if(c&&(a.length<8||new TextEncoder().encode(a).length>72))return toast(t('adm_short'));if(c&&c.value!=a)return toast(t('adm_diff'));
busy=true;b.disabled=true;pw=a;try{const ok=await open();if(sheet!='adm')return forget();if(ok)drawSheet();else $('adm-1').value=''}finally{busy=false;b.disabled=false}};
async function solve(k,b,del){if(busy)return;if(del&&!b.dataset.sure){b.dataset.sure=1;b.textContent=t('adm_sure');return}
const n=k.indexOf(':'),what=k.slice(0,n),item=k.slice(n+1);busy=true;b.disabled=true;
try{const {data:d,error}=await Cloud.rpc('admin_solve',{pw,what,item,del});if(error||d.state!='ok')return bad(error,d&&d.state);
if(d.files.length)await Upload.remove(what=='post'?'posts':'chat',d.files);toast(t('adm_done'));if(del)Cloud.refresh();
if(data){data.reports=data.reports.filter(r=>r.kind!=what||r.target!=item);if(del&&what=='post')data.posts--;if(sheet=='adm')drawSheet()}}finally{busy=false;b.disabled=false}}
Actions.admdel=(k,b)=>solve(k,b,true);
Actions.admok=(k,b)=>solve(k,b,false);
document.addEventListener('keydown',e=>{if(e.key=='Enter'&&/^adm-[12]$/.test(e.target.id)){e.preventDefault();const b=document.querySelector('.adm-go');if(b)b.click()}});
return{button:()=>{ask();return `<div id="adm">${button()}</div>`}}})();
