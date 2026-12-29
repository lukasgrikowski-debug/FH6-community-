// Nur in der PC-Datei: Rechtstexte im Fenster, Pfeile zum Blättern mit der Maus, Zurück mit Escape.
(()=>{
const d=document.createElement('dialog');d.className='pc-doc';document.body.append(d);
const doc=n=>{const x=document.getElementById('doc-'+n);if(!x)return false;d.innerHTML='<button class="pc-x" aria-label="Schließen">✕</button>'+x.innerHTML;if(!d.open)d.showModal();d.scrollTop=0;return true};
document.addEventListener('click',e=>{
  if(e.target==d||e.target.closest('.pc-x')){d.close();return}
  const a=e.target.closest('a[href]'),m=a&&/^(datenschutz|impressum|regeln)\.html$/.exec(a.getAttribute('href'));
  if(m){e.preventDefault();doc(m[1]);return}
  if(a&&/^(index\.html|\.\/?)$/.test(a.getAttribute('href'))){e.preventDefault();d.close();return}
  const b=e.target.closest('.pc-go');if(b){e.stopPropagation();const p=b.parentNode.querySelector('.pics');p.scrollBy({left:p.clientWidth*(b.dataset.d),behavior:'smooth'})}
},true);
document.addEventListener('pointerover',e=>{const p=e.target.closest&&e.target.closest('.post'),q=p&&p.querySelector('.pics');if(!q||q.children.length<2||q.parentNode.querySelector('.pc-go'))return;
  for(const [x,s] of [[-1,'‹'],[1,'›']]){const b=document.createElement('button');b.className='pc-go '+(x<0?'l':'r');b.dataset.d=x;b.textContent=s;b.setAttribute('aria-label',x<0?'Voriges Bild':'Nächstes Bild');q.parentNode.append(b)}});
// Chat im Breitbild: Liste und Verlauf nebeneinander.
const base=chat;chat=()=>{const r=room;room='';const l=base();room=r;return `<div class="pc-list">${l.replaceAll(`data-i="${esc(r)}"`,m=>r?m+' aria-current="true"':m)}</div>${r?base():`<div class="pc-empty">${S.lang=='de'?'Wähle links einen Chat aus.':'Pick a chat on the left.'}</div>`}`};
// Startseite: Mausrad, Pfeiltasten und Pfeilknöpfe springen genau einen Post weiter.
const m=$('m'),wide=matchMedia('(min-width:900px) and (orientation:landscape)'),ud=document.createElement('div');ud.className='pc-ud';
ud.innerHTML=[[-1,'M5 15l7-7 7 7','Voriger Post'],[1,'M5 9l7 7 7-7','Nächster Post']].map(x=>`<button data-u="${x[0]}" aria-label="${x[2]}"><svg viewBox="0 0 24 24"><path d="${x[1]}"/></svg></button>`).join('');$('app').append(ud);
const on=()=>wide.matches&&m.classList.contains('feed')&&!m.querySelector('.post.fs'),list=()=>[...m.querySelectorAll('.post')];
let goal=-1,until=0,run=0;
// Eigene Bewegung statt der vom Browser: Die bricht ab, wenn die Seite währenddessen neu gezeichnet wird.
function glide(){const id=++run,from=m.scrollTop,dist=()=>goal*m.clientHeight,ms=calm()?1:480,t0=performance.now();until=Date.now()+ms+60;
  const f=t=>{if(id!=run||!on())return;const k=Math.min(1,Math.max(0,(t-t0)/ms)),e=1-Math.pow(1-k,3);m.scrollTop=from+(dist()-from)*e;if(k<1)requestAnimationFrame(f);else{until=0;mark()}};requestAnimationFrame(f)}
const now=()=>Math.round(m.scrollTop/(m.clientHeight||1)),mark=()=>{const n=list().length,i=Date.now()<until?goal:now(),b=ud.children;b[0].disabled=i<=0;b[1].disabled=i>=n-1};
function step(d){const n=list().length,i=Math.max(0,Math.min(n-1,(Date.now()<until?goal:now())+d));if(!n)return;goal=i;glide();mark()}
// Lädt die App mitten im Scrollen neu, bleibt derselbe Post das Ziel, auch wenn oben neue dazugekommen sind.
const sid=e=>e&&e.querySelector('.side')?.id,draw0=view;
view=()=>{const was=on(),mid=Date.now()<until,id=was&&sid(list()[mid?goal:now()]);draw0();if(!was||!id)return;
  queueMicrotask(()=>{if(!on())return;const i=list().findIndex(e=>sid(e)==id),y=i*m.clientHeight;if(i<0||!mid&&Math.abs(m.scrollTop-y)>m.clientHeight*.6)return;const old=goal;goal=i;if(mid){if(i!=old)glide()}else if(Math.abs(m.scrollTop-y)>2)m.scrollTop=y;mark()})};
ud.addEventListener('click',e=>{const b=e.target.closest('[data-u]');if(b)step(+b.dataset.u)});
let seen=0,power=0,free=0;
m.addEventListener('wheel',e=>{if(!on()||e.ctrlKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)||!e.deltaY)return;
  const x=e.target.closest('.info');if(x&&x.scrollHeight>x.clientHeight+2&&(e.deltaY>0?x.scrollTop+x.clientHeight<x.scrollHeight-2:x.scrollTop>0))return;
  // Nachlauf vom Touchpad wird schwächer und zählt nicht als neuer Dreh.
  e.preventDefault();const t=Date.now(),p=Math.abs(e.deltaY),fresh=t-seen>200||p>=power;seen=t;power=p;if(t<free||!fresh)return;free=t+480;step(e.deltaY>0?1:-1)},{passive:false});
m.addEventListener('scroll',mark,{passive:true});m.addEventListener('scrollend',()=>{if(Date.now()<until)return;if(on()&&list().length){goal=now();if(Math.abs(m.scrollTop-goal*m.clientHeight)>2)glide()}mark()});new MutationObserver(()=>requestAnimationFrame(mark)).observe(m,{childList:true,attributes:true,attributeFilter:['class']});
addEventListener('resize',()=>{if(on()&&goal>=0)m.scrollTop=Math.min(goal,list().length-1)*m.clientHeight});
document.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown'].includes(e.key)||!on()||sheet||d.open||!$('res').hidden||/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)||$('gate').firstChild&&!$('gate').hidden)return;e.preventDefault();if(!e.repeat||Date.now()>until)step(e.key=='ArrowDown'?1:-1)});
document.addEventListener('keydown',e=>{if(e.key=='Escape'&&!d.open&&!document.fullscreenElement&&!($('gate').firstChild&&!$('gate').hidden))appBack()});
})();
