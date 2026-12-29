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
document.addEventListener('keydown',e=>{if(e.key=='Escape'&&!d.open&&!document.fullscreenElement&&!($('gate').firstChild&&!$('gate').hidden))appBack()});
})();
