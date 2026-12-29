// Website: Anmeldung mit Google. App (FH_APP): nur Name wählen, Konto hängt am Gerät. Einmaliger Profilname, Abmelden und Konto löschen.
const Account=(()=>{
  const NAME=/^[A-Za-z0-9][A-Za-z0-9_.]{1,18}[A-Za-z0-9_]$/, FIELDS=['bio','status','car','frame'];
  const T={de:{login:'Mit Google anmelden',setup:'Die Anmeldung ist noch nicht eingerichtet.',pick:'Wähle deinen Namen',rule:'3 bis 20 Zeichen: Buchstaben, Zahlen, _ und .',free:'Noch frei',taken:'Schon vergeben',no:'Dieser Name ist nicht erlaubt',age:'Ich bin mindestens 16 Jahre alt.',priv:'Ich habe die <a href="datenschutz.html" target="_blank">Datenschutzhinweise</a> gelesen.',go:'Los geht’s',err:'Das hat nicht geklappt. Versuch es nochmal.',out:'Abmelden',del:'Konto löschen',sure:'Wirklich alles löschen?',dp:'Datenschutz',imp:'Impressum',rul:'Regeln',acc:'Konto',off:'Keine Verbindung. Prüf dein Internet.',sw:'Die Anmeldung ist in Supabase noch ausgeschaltet.',many:'Zu viele Versuche. Warte kurz.',dev:'Dein Name hängt an diesem Handy. Löschst du die App, ist er weg.'},
  en:{login:'Sign in with Google',setup:'Sign-in is not set up yet.',pick:'Choose your name',rule:'3 to 20 characters: letters, numbers, _ and .',free:'Available',taken:'Already taken',no:'This name is not allowed',age:'I am at least 16 years old.',priv:'I have read the <a href="datenschutz.html" target="_blank">privacy notice</a>.',go:'Let’s go',err:'That did not work. Please try again.',out:'Sign out',del:'Delete account',sure:'Really delete everything?',dp:'Privacy',imp:'Legal notice',rul:'Rules',acc:'Account',off:'No connection. Check your internet.',sw:'Sign-in is still switched off in Supabase.',many:'Too many attempts. Wait a moment.',dev:'Your name is tied to this phone. If you delete the app, it is gone.'}};
  const APP=typeof FH_APP!='undefined';
  const x=k=>(T[S.lang]||T.de)[k], gate=$('gate');
  const legal=()=>`<div class="leg"><a href="datenschutz.html">${x('dp')}</a><a href="impressum.html">${x('imp')}</a><a href="regeln.html">${x('rul')}</a></div>`;
  const show=h=>{gate.hidden=false;gate.innerHTML=`<div class="g">${h}${legal()}</div>`};
  const ready=typeof SUPABASE_URL=='string'&&SUPABASE_URL&&SUPABASE_KEY&&window.supabase;
  const db=ready?window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{flowType:'pkce'}}):null;
  let uid=null,sent='',timer,started=false;
  const snap=()=>JSON.stringify(FIELDS.map(k=>S[k]||''));
  const problem=e=>e&&e.offline?x('off'):e&&e.code=='anonymous_provider_disabled'?x('sw'):e&&e.status==429?x('many'):e&&e.code=='23505'?x('taken'):e&&e.code=='23514'?x('no'):x('err');
  const wipe=()=>new Promise(done=>{try{localStorage.removeItem('fh6')}catch(e){}const q=indexedDB.deleteDatabase('fh6');q.onsuccess=q.onerror=q.onblocked=done});

  function login(msg){show(`<h1>FH6 Community</h1>${ready?`<button class="pri" id="gl">${x('login')}</button>`:`<p>${x('setup')}</p>`}<p id="hint" class="bad" role="status">${msg||''}</p>`);
    if(ready)$('gl').onclick=async()=>{const {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname,scopes:'openid email'}});if(error)login(x('err'))}}

  function choose(){show(`<h1>${x('pick')}</h1><input id="un" maxlength="20" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="${x('pick')}" aria-describedby="hint"><p id="hint" role="status">${x('rule')}</p><label class="ck"><input type="checkbox" id="c1"><span>${x('age')}</span></label><label class="ck"><input type="checkbox" id="c2"><span>${x('priv')}</span></label><button class="pri" id="ug" disabled>${x('go')}</button>${APP?`<p style="font-size:12px;opacity:.75;margin:12px 0 0">${x('dev')}<br>Version ${FH_APP}</p>`:''}`);if(S.name!='Fahrer')$('un').value=S.name;
    let free=false,run=0;const hint=(t,c)=>{$('hint').textContent=t;$('hint').className=c||''},gate_=()=>$('ug').disabled=!(free&&$('c1').checked&&$('c2').checked);
    $('c1').onchange=$('c2').onchange=gate_;
    $('un').oninput=()=>{const v=$('un').value,n=++run;free=false;gate_();if(!NAME.test(v))return hint(x('rule'));if(!uid){free=true;hint('');return gate_()}clearTimeout(timer);timer=setTimeout(async()=>{const t=await taken(v);if(n!=run)return;if(t===null)return hint(x('err'),'bad');free=!t;hint(x(t?'taken':'free'),t?'bad':'ok');gate_()},350)};
    if($('un').value)$('un').oninput();
    $('ug').onclick=async()=>{$('ug').disabled=true;if(!uid){const r=await db.auth.signInAnonymously();if(r.error){hint(problem(r.error),'bad');return gate_()}uid=r.data.session.user.id}const {error}=await db.from('profiles').insert({id:uid,username:$('un').value,age_ok:$('c1').checked,privacy_ok:$('c2').checked});if(error){free=!!error.offline;gate_();return hint(problem(error),'bad')}enter(APP)}}

  // Nur eine Vorschau. Endgültig entscheidet der eindeutige Index in der Datenbank.
  async function taken(v){const {data,error}=await db.from('profiles').select('id').ilike('username',v.replace(/([\\%_])/g,'\\$1')).neq('id',uid).limit(1);return error?null:data.length>0}

  async function enter(fresh){const {data,error}=await db.from('profiles').select('username,bio,status,car,frame').eq('id',uid).maybeSingle();
    if(error&&APP&&S.uid==uid)return open_();if(error)return APP?retry(problem(error)):login(x('err'));if(!data)return choose();
    if(S.uid&&S.uid!=uid&&!(APP&&fresh)){await wipe();location.reload();return}
    S.uid=uid;S.name=data.username;if(!fresh){FIELDS.forEach(k=>S[k]=data[k]);sent=snap()}save();open_()}

  const retry=m=>{show(`<h1>FH6 Community</h1><p class="bad">${m}</p><button class="pri" id="rt">OK</button>`);$('rt').onclick=()=>enter()};
  function open_(){gate.hidden=true;gate.innerHTML='';
    if(!started){started=true;startApp();setInterval(()=>{sync();syncImg('avatar');syncImg('banner')},2000)}else view()}

  let pause=0;
  async function sync(){if(!uid||snap()==sent||Date.now()<pause)return;const now=snap(),row=Object.fromEntries(FIELDS.map(k=>[k,S[k]||'']));sent=now;const {error}=await db.from('profiles').update(row).eq('id',uid);if(error){sent='';pause=Date.now()+20000;if(!error.offline)toast(x('err'))}}

  // Profilbild und Banner verkleinert hochladen, sobald sie sich ändern. Auf einem neuen Gerät kommen sie vom Server.
  const jpeg=(src,draw)=>new Promise(res=>{const im=new Image();im.onload=()=>{try{res(draw(im))}catch(e){res('')}};im.onerror=()=>res('');im.src=src});
  const paint=(im,w,h,q,...cut)=>{const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,...cut,0,0,w,h);return c.toDataURL('image/jpeg',q)};
  const small=src=>jpeg(src,im=>{const k=Math.min(im.width,im.height);return paint(im,160,160,.82,(im.width-k)/2,(im.height-k)/2,k,k)});
  const wide=src=>jpeg(src,im=>{for(let k=Math.min(1,1200/Math.max(im.width,im.height));;k*=.8){const d=paint(im,Math.max(1,Math.round(im.width*k)),Math.max(1,Math.round(im.height*k)),.82);if(d.length<=400000)return d}});
  const IMG={avatar:{k:'pic',up:'picUp',fit:small},banner:{k:'banner',up:'banUp',fit:wide}};
  async function syncImg(col){const o=IMG[col],{k,up}=o,mark=()=>uid+':'+(S[k]?S[k].length+S[k].slice(-40):''),m=mark();
    if(!uid||o.busy||Date.now()<Math.max(pause,o.wait||0)||S[up]==m)return;o.busy=true;
    try{let error=null;
      if(!S[k]&&!(S[up]||'').startsWith(uid+':')){const r=await db.from('profiles').select(col).eq('id',uid).maybeSingle();error=r.error;
        if(S[k])return; // inzwischen selbst eins gewählt
        const d=error?'':okPic(r.data&&r.data[col]);
        if(d){S[k]=d;S[up]=mark();save();if(!/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)&&!document.querySelector('.post.fs'))view();return}
      }else{const d=S[k]?await o.fit(S[k]):'';if(!(S[up]||'').startsWith(uid+':')){S[up]=uid+':?';save()}
        if(d||!S[k])({error}=await db.from('profiles').update({[col]:d}).eq('id',uid))}
      if(!error){S[up]=m;save()}else o.wait=Date.now()+(error.offline?20000:600000); // Spalte fehlt noch: später wieder versuchen
    }finally{o.busy=false}}

  return {
    // old: Diesen Zugang hat der Server abgelehnt (etwa weil die Uhr verstellt wurde), also einen neuen holen.
    async token(old){let s=(await db.auth.getSession()).data.session;
      if(old&&s&&s.access_token==old){if(db.auth.refreshSession)s=(await db.auth.refreshSession()).data.session;
        else{try{const k='fh6-session-'+new URL(SUPABASE_URL).hostname.split('.')[0];localStorage.setItem(k,JSON.stringify({...JSON.parse(localStorage.getItem(k)),expires_at:0}))}catch(e){}s=(await db.auth.getSession()).data.session}}
      return s?s.access_token:null},
    // Profile nach Namen suchen. Ohne die Spalte avatar (02_profilbild.sql) geht es ohne Bilder weiter.
    async find(n){if(!uid)return null;const pat='%'+n.replace(/([\\%_])/g,'\\$1')+'%',get=c=>db.from('profiles').select(c).ilike('username',pat).limit(20),base='id,username,bio,status,car,frame';let r=await get(base+',avatar');if(r.error&&r.error.code=='42703')r=await get(base);return r.error?null:r.data},
    async rename(v){v=v.trim();if(v==S.name)return true;if(!NAME.test(v)){toast(x('rule'));return false}
      const {data,error}=await db.from('profiles').update({username:v}).eq('id',uid).select('username');if(error||!data.length){toast(problem(error));return false}S.name=v;save();return true},
    card:()=>`<div class="g card acc"><b>${x('acc')}</b><p>${esc(S.name)}</p>${APP?`<p style="font-size:13px;opacity:.75">${x('dev')}</p>`:''}<div class="row">${APP?'':`<button data-a="acc" data-i="out">${x('out')}</button>`}<button data-a="acc" data-i="del">${x('del')}</button></div>${legal()}${APP?`<p style="font-size:12px;opacity:.6;text-align:center;margin:10px 0 0">Version ${FH_APP}</p>`:''}</div>${Admin.button()}`,
    async act(what,b){if(what=='out'){await sync();await db.auth.signOut();location.reload();return}
      if(!b.dataset.sure){b.dataset.sure=1;b.textContent=x('sure');return}
      if(!await Cloud.wipeFiles())return toast(x('err'));const {error}=await db.rpc('delete_my_account');if(error)return toast(x('err'));uid=null;await db.auth.signOut({scope:'local'}).catch(()=>{});await wipe();location.reload()},
    async init(){theme();if(!ready)return login();const {data}=await db.auth.getSession();if(!data.session)return APP?choose():login();uid=data.session.user.id;enter()}
  };
})();
Account.init();
