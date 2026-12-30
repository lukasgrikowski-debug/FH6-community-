// Nur in der Web-App: Anpassungen für iPhone und iPad.
(()=>{
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform=='MacIntel'&&navigator.maxTouchPoints>1;if(!ios)return;
// iPhone-Fotos kommen sonst als HEIC. Mit genauen Typen wandelt iOS sie selbst in JPEG um.
const f=document.getElementById('f'),open=f.click.bind(f);
f.click=()=>{f.accept=f.accept.replace('image/*','image/jpeg,image/png,image/webp,image/gif').replace('video/*','video/mp4,video/quicktime');open()};
// Die Tastatur verdeckt auf iOS den unteren Rand. Die Seite wird so hoch wie der sichtbare Teil.
const v=window.visualViewport,fit=()=>{if(v.scale>1.01)return;const k=innerHeight-v.height>80;document.documentElement.style.height=k?v.height+'px':'';if(k)scrollTo(0,0)};
if(v){v.addEventListener('resize',fit);v.addEventListener('scroll',fit)}
// Anleitung, solange die Seite nur im Browser offen ist. Die Web-App hat einen eigenen Speicher, deshalb erst hinzufügen, dann anmelden.
if(navigator.standalone||matchMedia('(display-mode: standalone)').matches)return;
let seen=false;try{seen=localStorage.getItem('fh6-ios')||localStorage.getItem('fh6')}catch(e){}if(seen)return;
const de=/^de/i.test(navigator.language),d=document.createElement('div'),up='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>';d.id='ios';
d.innerHTML=`<div class="g"><img src="icon-180.png" alt=""><h1>FH6 Community</h1>${de?`<p>So kommt die App auf dein iPhone:</p><ol><li>Öffne diese Seite in <b>Safari</b>.</li><li>Tippe auf <b>Teilen</b> ${up}. Siehst du es nicht, tippe zuerst auf <b>•••</b>.</li><li>Wähle <b>Zum Home-Bildschirm</b> und dann <b>Hinzufügen</b>.</li><li>Öffne die App über das neue Symbol und melde dich dort an.</li></ol><button>Ohne Installieren weiter</button>`:`<p>How to get the app on your iPhone:</p><ol><li>Open this page in <b>Safari</b>.</li><li>Tap <b>Share</b> ${up}. If you cannot see it, tap <b>•••</b> first.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open the app with the new icon and sign in there.</li></ol><button>Continue without installing</button>`}</div>`;
d.querySelector('button').onclick=()=>{try{localStorage.setItem('fh6-ios','1')}catch(e){}d.remove()};document.body.append(d);
})();
