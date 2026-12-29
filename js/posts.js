// Posts aus der Cloud: Anzeige, Likes, Speichern, Reposts, Turnierstimmen, Teilen, Melden und Löschen.
addText({
de:{post_now:'gerade eben',post_min:'vor {n} Min.',post_h:'{n} Std.',post_d:'{n} T.',post_own:'Für eigene Bilder kannst du nicht abstimmen.',post_over:'Diese Runde ist vorbei.',post_rep:'Melden',post_repsure:'Wirklich melden?',post_repok:'Danke, der Post ist gemeldet und ausgeblendet.',post_ready:'Jetzt teilen',post_load:'Wird geladen…',post_off:'Keine Verbindung. Prüf dein Internet.'},
en:{post_now:'just now',post_min:'{n} min ago',post_h:'{n} h',post_d:'{n} d',post_own:'You cannot vote on your own pictures.',post_over:'This round is over.',post_rep:'Report',post_repsure:'Really report?',post_repok:'Thanks, the post was reported and hidden.',post_ready:'Share now',post_load:'Loading…',post_off:'No connection. Check your internet.'}});

function post_own(d){return d.author==S.uid}
function post_ago(ms){const m=Math.floor((Date.now()-ms)/6e4),f=(k,n)=>t(k).replace('{n}',n);return m<1?t('post_now'):m<60?f('post_min',m):m<1440?f('post_h',Math.floor(m/60)):m<43200?f('post_d',Math.floor(m/1440)):when(ms)}
function emptyText(){return Cloud.state=='off'&&Cloud.why||t(Cloud.state=='load'?'post_load':Cloud.state=='off'?'post_off':'empty')}
// Sucht im Feed und im gerade offenen Profil. Beide teilen sich dieselben Post-Objekte.
let post_gone; // Post überall entfernen, wird unten gesetzt
function post_find(i){const f=p=>p.data.id==i;return posts.find(f)||(Cloud.visit?Cloud.visit.posts.find(f):undefined)}
function sides(){const by=new Map([...(Cloud.visit?Cloud.visit.posts:[]),...posts].map(p=>['s'+p.data.id,p]));document.querySelectorAll('.side[id]').forEach(e=>{const p=by.get(e.id);if(p)e.innerHTML=side(p)})}

function score(d){return d.score||0}
function total(){return Math.max(0,posts.filter(p=>mine_(p)&&post_own(p.data)).reduce((a,p)=>a+score(p.data),0))}

function side(p){const d=p.data,own=post_own(d),face=av('',0,'',okPic(Cloud.person(d.author).avatar)),btn=(k,icon,on,label,extra,dim)=>`<button class="${on?'on '+k:k}${dim?' used':''}" data-a="${k}" data-i="${esc(d.id)}" aria-label="${label}"${dim?' aria-disabled="true"':''}>${ic(icon)}${extra==null?'':'<span>'+extra+'</span>'}</button>`;
if(d.comp)return face+btn('vup','up',d.vote==1,'Upvote',score(d),own)+btn('vdown','down',d.vote==-1,'Downvote',null,own)+btn('vsup','sup',d.sup,'Super Upvote',null,own||(Cloud.sup&&!d.sup))+btn('fav','fav',d.fav,'Save')+btn('share','share',0,'Share');
return face+btn('like','like',d.liked,'Like',d.likes||0)+btn('com','com',0,t('com'),d.cn||0)+btn('fav','fav',d.fav,'Save')+btn('re','re',d.re,t('repost'),d.res||0)+btn('share','share',0,'Share')+(d.kind=='vid'?btn('snd',loud?'on':'off',0,'Sound'):'')}

function post(p){const d=p.data,n=p.urls.length;return `<article class="post"><div class="bubble"><div class="pics">${p.urls.map(u=>d.kind=='vid'?`<video poster="${esc(p.tu||'')}" src="${esc(u||'')}" playsinline preload="metadata" data-a="play"></video>`:`<img src="${esc(u||'')}" alt="" decoding="async" loading="lazy">`).join('')}</div><button class="full" data-a="full">${S.lang=='de'?'Vollbild':'Full screen'}</button><div class="info"><b role="button" data-a="prof" data-i="${esc(d.author)}">${esc(Cloud.person(d.author).username)}</b> · <small>${post_ago(d.t)}</small>${post_own(d)?'':Admin.kill('post',d.id)}${d.re?' · '+t('repost'):''}${d.text?'<br>'+esc(d.text):''}${n>1?`<br><span class="nr">1/${n}</span> ⇆`:''}</div><div class="side" id="s${esc(d.id)}">${side(p)}</div></div></article>`}

function gridHtml(){const own=posts.filter(p=>grid=='all'?post_own(p.data):p.data[grid]);return own.length?`<div class="grid">${own.map(p=>`<figure class="th" data-a="go" data-i="${esc(p.data.id)}"><img src="${esc(p.tu||(p.data.kind=='shot'&&p.urls[0])||'')}" alt="${esc(p.data.text||'')}">${p.data.kind=='vid'?'<i>▶</i>':p.urls.length>1?`<i>${p.urls.length}</i>`:''}</figure>`).join('')}</div>`:`<p class="none">${t(grid=='all'&&Cloud.state=='load'?'post_load':'gnone')}</p>`}

{
const busy=new Set(),find=post_find;
const once=async(k,fn)=>{if(busy.has(k))return;busy.add(k);try{await fn()}finally{busy.delete(k)}};
const add=(table,body)=>Cloud.req('/rest/v1/'+table,{method:'POST',body,prefer:'return=minimal'});
const drop=(table,q)=>Cloud.req(`/rest/v1/${table}?${q}`,{method:'DELETE',prefer:'return=minimal'});
const mineRow=i=>`post=eq.${encodeURIComponent(i)}&who=eq.${encodeURIComponent(S.uid)}`;
// Immer über die ID ändern: Cloud.refresh() kann den Post während der Anfrage ersetzen. Mehrfaches Setzen zählt nicht doppelt.
const change=(i,fn)=>{const p=find(i);if(p)fn(p.data);sides();const c=$('rc');if(c)c.outerHTML=rankCard()};
const setVote=v=>d=>{d.score=score(d)+(v-(d.vote||0))*10;d.vote=v};
const setSup=on=>d=>{if(!!d.sup!=on)d.score=score(d)+(on?50:-50);d.sup=on};

const flag=(table,key,count)=>i=>once(table+i,async()=>{const p=find(i);if(!p)return;const on=!p.data[key];
const set=v=>{const q=find(i);if(q){const d=q.data;if(count&&!!d[key]!=v)d[count]=Math.max(0,(d[count]||0)+(v?1:-1));d[key]=v}sides()};
set(on);const {error}=on?await add(table,{post:i}):await drop(table,mineRow(i));
const bad=error&&!(on&&error.code=='23505');set(bad?!on:on);if(bad)toast(Cloud.err(error))});
Actions.like=flag('likes','liked','likes');
Actions.fav=flag('saves','fav');
Actions.re=flag('reposts','re','res');

const votable=p=>{if(!p)return false;if(post_own(p.data)){toast(t('post_own'));return false}if(!mine_(p)){toast(t('post_over'));return false}return true};
const vote=v=>i=>once('vote'+i,async()=>{const p=find(i);if(!votable(p))return;const old=p.data.vote||0,now=old==v?0:v;
change(i,setVote(now));let end=now,{error}=await drop('votes',mineRow(i));
if(error)end=old;else if(now){({error}=await add('votes',{post:i,value:now}));if(error)end=0} // alte Stimme ist dann schon weg
change(i,setVote(end));if(error)toast(young(error))});
Actions.vup=vote(1);
Actions.vdown=vote(-1);
Actions.vsup=i=>once('sup',async()=>{if(!votable(find(i)))return;if(Cloud.sup){toast(t('supno'));return}
Cloud.sup=true;change(i,setSup(true));const {error}=await add('supers',{post:i}),used=error&&error.code=='23505';
Cloud.sup=!error||used;change(i,setSup(!error));if(error)toast(used?t('supno'):young(error))});

let ready=null; // fertig geladene Dateien, falls das Teilen einen neuen Tipp braucht
// In der App gibt es keine Internetadresse zum Teilen, deshalb der Link zur App
const shareUrl=()=>typeof FH_APP!='undefined'?'https://github.com/lukasgrikowski-debug/FH6-community-/releases/latest/download/FH6-Community.apk':location.href;
Sheets.share=i=>{const p=find(i);if(!p)return '';const e=encodeURIComponent(shareUrl()),id=esc(p.data.id);
return `<div class="row">${[['WhatsApp','https://wa.me/?text='],['Telegram','https://t.me/share/url?url='],['X','https://x.com/intent/post?url='],['Facebook','https://www.facebook.com/sharer/sharer.php?u=']].map(a=>`<a href="${a[1]+e}" target="_blank" rel="noopener"><button>${a[0]}</button></a>`).join('')}${chip('file',id,ready&&ready.i==i?t('post_ready'):'Instagram / '+t('file'))}${chip('copy','',t('copy'))}${post_own(p.data)?chip('del',id,ic('del')+' '+t('del')):chip('post_rep',id,t('post_rep'))}</div>`};

Actions.file=(i,b)=>once('file',async()=>{const p=find(i);if(!p)return;if(!navigator.share){toast(t('soon'));return}
try{if(!ready||ready.i!=i){ready=null;const media=p.data.media,urls=await Cloud.sign('posts',media);
const files=await Promise.all(media.map(async(m,n)=>{const r=await fetch(urls[m]);if(!r.ok)throw 0;const x=await r.blob();return new File([x],`fh6-${n+1}.${m.split('.').pop()}`,{type:x.type})}));ready={i,files}}
await navigator.share({files:ready.files});ready=null}
catch(e){if(e&&e.name=='NotAllowedError'&&ready&&b.textContent!=t('post_ready')){b.textContent=t('post_ready');return}ready=null;if(!e||e.name!='AbortError')toast(t('soon'))}});

Actions.share=i=>{sheet=sheet=='share:'+i?'':'share:'+i;drawSheet()};
const gone=i=>{const keep=p=>p.data.id!=i;posts=posts.filter(keep);if(Cloud.visit)Cloud.visit.posts=Cloud.visit.posts.filter(keep);if(sheet=='share:'+i)sheet='';if(tab!='chat')view();else drawSheet()};
post_gone=gone;
const sure=(b,text)=>{if(b.dataset.sure)return true;b.dataset.sure=1;b.textContent=text;return false};
Actions.post_rep=(i,b)=>once('rep'+i,async()=>{if(!sure(b,t('post_repsure')))return;
const {error}=await add('reports',{kind:'post',target:i});if(error&&error.code!='23505'){toast(young(error));return}gone(i);toast(t('post_repok'))});
Actions.del=(i,b)=>once('del'+i,async()=>{const p=find(i);if(!p||!post_own(p.data)||!sure(b,t('del')+'?'))return;
const {error}=await drop('posts','id=eq.'+encodeURIComponent(i));if(error){toast(Cloud.err(error));return}gone(i);
const wipe=()=>Cloud.req('/storage/v1/object/posts',{method:'DELETE',body:{prefixes:[...p.data.media,p.data.thumb]}});
if((await wipe()).error)setTimeout(wipe,8000)});
}

// Abstimmen und Melden geht erst mit einem einen Tag alten Konto (old_enough in 02_community.sql)
addText({de:{post_young:'Abstimmen und Melden geht erst, wenn dein Konto einen Tag alt ist.'},en:{post_young:'You can vote and report once your account is one day old.'}});
function young(e){return e.code=='42501'?t('post_young'):Cloud.err(e)}
