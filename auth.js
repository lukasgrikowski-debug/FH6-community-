// Website: Anmeldung mit Google. App (FH_APP): nur Name wählen, Konto hängt am Gerät. Einmaliger Profilname, Abmelden und Konto löschen.
const Account=(()=>{
  const NAME=/^[A-Za-z0-9][A-Za-z0-9_.]{1,18}[A-Za-z0-9_]$/, FIELDS=['bio','status','car','frame'];
  const T={de:{login:'Mit Google anmelden',setup:'Die Anmeldung ist noch nicht eingerichtet.',pick:'Konto erstellen',un:'Benutzername',np:'Passwort',npi:'Mindestens 10 Zeichen. Schreib es dir auf, es gibt kein „Passwort vergessen“.',npok:'Passwort passt',see:'Passwort anzeigen',pfail:'Dein Konto ist da, aber das Passwort wurde nicht gespeichert. Leg es bitte in den Einstellungen fest.',rule:'3 bis 20 Zeichen: Buchstaben, Zahlen, _ und .',free:'Noch frei',taken:'Schon vergeben',no:'Dieser Name ist nicht erlaubt',age:'Ich bin mindestens 16 Jahre alt.',priv:'Ich habe die <a href="datenschutz.html" target="_blank">Datenschutzhinweise</a> gelesen.',go:'Los geht’s',err:'Das hat nicht geklappt. Versuch es nochmal.',out:'Abmelden',del:'Konto löschen',sure:'Wirklich alles löschen?',dp:'Datenschutz',imp:'Impressum',rul:'Regeln',acc:'Konto',off:'Keine Verbindung. Prüf dein Internet.',sw:'Die Anmeldung ist in Supabase noch ausgeschaltet.',many:'Zu viele Versuche. Warte kurz.',dev:'Mit Name und Passwort kommst du auch auf anderen Geräten in dein Konto.',have:'Ich habe schon ein Konto',back:'Neues Konto machen',lt:'Anmelden',nm:'Dein Name',pw:'Konto-Passwort',pw2:'Passwort wiederholen',lgo:'Anmelden',lbad:'Name oder Passwort stimmt nicht.',lno:'Du hast noch kein Passwort? Öffne die App auf deinem Handy, geh in die Einstellungen und tippe auf „Konto-Passwort festlegen“.',lset:'Konto-Passwort festlegen',lchg:'Konto-Passwort ändern',linfo:'Damit meldest du dich auf anderen Geräten mit demselben Namen an, zum Beispiel am PC oder auf einem neuen Handy. Mindestens 10 Zeichen. Es gibt kein „Passwort vergessen“, also merk es dir gut.',lshort:'Das Passwort braucht 10 bis 72 Zeichen.',ldiff:'Die beiden Passwörter sind verschieden.',lok:'Gespeichert. Damit kannst du dich jetzt auch woanders anmelden.',save:'Speichern'},
  en:{login:'Sign in with Google',setup:'Sign-in is not set up yet.',pick:'Create account',un:'Username',np:'Password',npi:'At least 10 characters. Write it down, there is no “forgot password”.',npok:'Password is fine',see:'Show password',pfail:'Your account exists, but the password was not saved. Please set it in settings.',rule:'3 to 20 characters: letters, numbers, _ and .',free:'Available',taken:'Already taken',no:'This name is not allowed',age:'I am at least 16 years old.',priv:'I have read the <a href="datenschutz.html" target="_blank">privacy notice</a>.',go:'Let’s go',err:'That did not work. Please try again.',out:'Sign out',del:'Delete account',sure:'Really delete everything?',dp:'Privacy',imp:'Legal notice',rul:'Rules',acc:'Account',off:'No connection. Check your internet.',sw:'Sign-in is still switched off in Supabase.',many:'Too many attempts. Wait a moment.',dev:'Your name and password also work on other devices.',have:'I already have an account',back:'Create a new account',lt:'Sign in',nm:'Your name',pw:'Account password',pw2:'Repeat password',lgo:'Sign in',lbad:'Wrong name or password.',lno:'No password yet? Open the app on your phone, go to settings and tap “Set account password”.',lset:'Set account password',lchg:'Change account password',linfo:'Use it to sign in on other devices with the same name, for example on a PC or a new phone. At least 10 characters. There is no “forgot password”, so keep it safe.',lshort:'The password needs 10 to 72 characters.',ldiff:'The two passwords do not match.',lok:'Saved. You can now sign in elsewhere too.',save:'Save'}};
  const APP=typeof FH_APP!='undefined';
  const x=k=>(T[S.lang]||T.de)[k], gate=$('gate');
  const legal=()=>`<div class="leg"><a href="datenschutz.html">${x('dp')}</a><a href="impressum.html">${x('imp')}</a><a href="regeln.html">${x('rul')}</a></div>`;
  const show=h=>{gate.hidden=false;gate.innerHTML=`<div class="g">${h}${legal()}</div>`};
  const ready=typeof SUPABASE_URL=='string'&&SUPABASE_URL&&SUPABASE_KEY&&window.supabase;
  const db=ready?window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{flowType:'pkce'}}):null;
  let uid=null,sent='',timer,started=false,has=false;
  const snap=()=>JSON.stringify(FIELDS.map(k=>S[k]||''));
  const problem=e=>e&&e.offline?x('off'):e&&e.code=='anonymous_provider_disabled'?x('sw'):e&&e.status==429?x('many'):e&&e.code=='23505'?x('taken'):e&&e.code=='23514'?x('no'):x('err');
  const wipe=()=>new Promise(done=>{try{localStorage.removeItem('fh6')}catch(e){}const q=indexedDB.deleteDatabase('fh6');q.onsuccess=q.onerror=q.onblocked=done});

  function login(msg){show(`<h1>FH6 Community</h1>${ready?`<button class="pri" id="gl">${x('login')}</button>`:`<p>${x('setup')}</p>`}<p id="hint" class="bad" role="status">${msg||''}</p>`);
    if(ready)$('gl').onclick=async()=>{const {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname,scopes:'openid email'}});if(error)login(x('err'))}}

  function choose(){show(`<h1>${x('pick')}</h1><input id="un" maxlength="20" autocapitalize="off" autocomplete="username" spellcheck="false" placeholder="${x('un')}" aria-label="${x('un')}" aria-describedby="hint"><p id="hint" role="status">${x('rule')}</p>${APP?`<input id="up" type="password" maxlength="72" autocomplete="new-password" placeholder="${x('np')}" aria-label="${x('np')}" aria-describedby="hint2"><p id="hint2" role="status">${x('npi')}</p><label class="ck"><input type="checkbox" id="c3"><span>${x('see')}</span></label>`:''}<label class="ck"><input type="checkbox" id="c1"><span>${x('age')}</span></label><label class="ck"><input type="checkbox" id="c2"><span>${x('priv')}</span></label><button class="pri" id="ug" disabled>${x('go')}</button>${APP?`<p style="font-size:12px;opacity:.75;margin:12px 0 0">${x('dev')}<br>Version ${FH_APP}</p><button id="lk" style="margin-top:12px">${x('have')}</button>`:''}`);if($('lk'))$('lk').onclick=()=>signin();if(S.name!='Fahrer')$('un').value=S.name;
    let free=false,run=0;const hint=(t,c)=>{$('hint').textContent=t;$('hint').className=c||''},pwOk=()=>!APP||$('up').value.length>=10&&new TextEncoder().encode($('up').value).length<=72,gate_=()=>$('ug').disabled=!(free&&pwOk()&&$('c1').checked&&$('c2').checked);
    if(APP){$('up').oninput=()=>{const k=pwOk();$('hint2').textContent=x(k?'npok':'npi');$('hint2').className=k?'ok':'';gate_()};$('c3').onchange=()=>$('up').type=$('c3').checked?'text':'password'}
    $('c1').onchange=$('c2').onchange=gate_;
    $('un').oninput=()=>{const v=$('un').value,n=++run;free=false;gate_();if(!NAME.test(v))return hint(x('rule'));if(!uid){free=true;hint('');return gate_()}clearTimeout(timer);timer=setTimeout(async()=>{const t=await taken(v);if(n!=run)return;if(t===null)return hint(x('err'),'bad');free=!t;hint(x(t?'taken':'free'),t?'bad':'ok');gate_()},350)};
    if($('un').value)$('un').oninput();
    $('ug').onclick=async()=>{$('ug').disabled=true;if(!uid){const r=await db.auth.signInAnonymously();if(r.error){hint(problem(r.error),'bad');return gate_()}uid=r.data.session.user.id}const {error}=await db.from('profiles').insert({id:uid,username:$('un').value,age_ok:$('c1').checked,privacy_ok:$('c2').checked});if(error){free=!!error.offline;gate_();return hint(problem(error),'bad')}
      if(APP){const r=await db.rpc('set_login',{pw:$('up').value});has=!r.error&&r.data=='ok';if(!has)setTimeout(()=>toast(x('pfail')),1500)}
      enter(APP)}}

  // Dasselbe Konto auf einem weiteren Gerät: Name und Konto-Passwort (set_login in 03_admin.sql).
  function signin(){show(`<h1>${x('lt')}</h1><input id="ln" maxlength="20" autocapitalize="off" autocomplete="username" spellcheck="false" placeholder="${x('nm')}" aria-label="${x('nm')}"><input id="lp" type="password" maxlength="72" autocomplete="current-password" placeholder="${x('pw')}" aria-label="${x('pw')}"><p id="hint" class="bad" role="status"></p><button class="pri" id="lg">${x('lgo')}</button><p style="font-size:12px;opacity:.75">${x('lno')}</p><button id="lb">${x('back')}</button>`);
    $('lb').onclick=()=>choose();$('ln').onkeydown=$('lp').onkeydown=e=>{if(e.key=='Enter'){e.preventDefault();$(e.target.id=='ln'?'lp':'lg')[e.target.id=='ln'?'focus':'click']()}};
    $('lg').onclick=async()=>{const n=$('ln').value.trim(),p=$('lp').value,b=$('lg');if(!n||!p||b.disabled)return;b.disabled=true;$('hint').textContent='';
      const id=await db.rpc('login_id',{name:n}),r=id.error?id:await db.auth.signInWithPassword({email:id.data+'@konto.fh6community.invalid',password:p});
      if(r.error){b.disabled=false;$('hint').textContent=r.error.status==400?x('lbad'):problem(r.error);return}
      uid=r.data.session.user.id;enter()}}

  const lgBtn=()=>`<button data-a="lgset">${x(has?'lchg':'lset')}</button>${has?`<button data-a="acc" data-i="out">${x('out')}</button>`:''}`;
  async function askLogin(){if(!APP||!uid)return;const {data,error}=await db.rpc('has_login');if(!error&&!!data!=has){has=!!data;const e=$('lgs');if(e)e.innerHTML=lgBtn()}}
  if(APP){Sheets.lg=()=>`<h3>${x(has?'lchg':'lset')}</h3><p>${x('linfo')}</p><label>${x('pw')}<input type="password" id="lg1" maxlength="72" autocomplete="new-password"></label><label>${x('pw2')}<input type="password" id="lg2" maxlength="72" autocomplete="new-password"></label><button class="pri" style="width:100%;margin-top:10px" data-a="lgsave">${x('save')}</button>`;
    Actions.lgset=()=>{sheet='lg';drawSheet()};
    Actions.lgsave=async(i,b)=>{const p=$('lg1').value;if(p.length<10||new TextEncoder().encode(p).length>72)return toast(x('lshort'));if(p!=$('lg2').value)return toast(x('ldiff'));
      b.disabled=true;const {data,error}=await Cloud.rpc('set_login',{pw:p});b.disabled=false;if(error||data!='ok')return toast(error?Cloud.err(error):x(data=='short'?'lshort':'err'));
      has=true;sheet='';drawSheet();const e=$('lgs');if(e)e.innerHTML=lgBtn();toast(x('lok'))}}

  // Nur eine Vorschau. Endgültig entscheidet der eindeutige Index in der Datenbank.
  async function taken(v){const {data,error}=await db.from('profiles').select('id').ilike('username',v.replace(/([\\%_])/g,'\\$1')).neq('id',uid).limit(1);return error?null:data.length>0}

  async function enter(fresh){const {data,error}=await db.from('profiles').select('username,bio,status,car,frame').eq('id',uid).maybeSingle();
    if(data&&APP)pull();
    if(error&&APP&&S.uid==uid)return open_();if(error)return APP?retry(problem(error)):login(x('err'));if(!data)return choose();
    if(S.uid&&S.uid!=uid&&!(APP&&fresh)){await wipe();location.reload();return}
    S.uid=uid;S.name=data.username;if(!fresh){FIELDS.forEach(k=>S[k]=data[k]);sent=snap()}save();open_()}

  // Bild oder Banner auf einem anderen Gerät geändert: beim Start übernehmen, außer hier wartet selbst eine Änderung.
  async function pull(){const {data}=await db.from('profiles').select('avatar,banner').eq('id',uid).maybeSingle();if(!data)return;
    for(const [col,{k,up}] of Object.entries(IMG)){const v=data[col]||'',h=v.length+v.slice(-40),here=uid+':'+(S[k]?S[k].length+S[k].slice(-40):'');if(S[up]!=here)continue;
      if(S[up+'H']&&S[up+'H']!=h){S[k]=okPic(v);S[up]=uid+':'+(S[k]?S[k].length+S[k].slice(-40):'')}S[up+'H']=h}
    save();if(started&&!sheet&&tab=='me'&&!edit)view()}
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
        if(d){S[k]=d;S[up]=mark();S[up+'H']=d.length+d.slice(-40);save();if(!/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)&&!document.querySelector('.post.fs'))view();return}
      }else{const d=S[k]?await o.fit(S[k]):'';if(!(S[up]||'').startsWith(uid+':')){S[up]=uid+':?';save()}
        if(d||!S[k]){({error}=await db.from('profiles').update({[col]:d}).eq('id',uid));if(!error)S[up+'H']=d.length+d.slice(-40)}}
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
    card:()=>`<div class="g card acc"><b>${x('acc')}</b><p>${esc(S.name)}</p>${APP?`<p style="font-size:13px;opacity:.75">${x('dev')}</p>`:''}<div class="row" id="lgs">${APP?(askLogin(),lgBtn()):`<button data-a="acc" data-i="out">${x('out')}</button>`}</div><div class="row" style="margin-top:8px"><button data-a="acc" data-i="del">${x('del')}</button></div>${legal()}${APP?`<p style="font-size:12px;opacity:.6;text-align:center;margin:10px 0 0">Version ${FH_APP}</p>`:''}</div>${Push.card()}${Admin.button()}`,
    async act(what,b){if(what=='out'){await sync();await Push.stop();await db.auth.signOut();location.reload();return}
      if(!b.dataset.sure){b.dataset.sure=1;b.textContent=x('sure');return}
      if(!await Cloud.wipeFiles())return toast(x('err'));const {error}=await db.rpc('delete_my_account');if(error)return toast(x('err'));uid=null;await db.auth.signOut({scope:'local'}).catch(()=>{});await wipe();location.reload()},
    async init(){theme();if(!ready)return login();const {data}=await db.auth.getSession();if(!data.session)return APP?choose():login();uid=data.session.user.id;enter()}
  };
})();
Account.init();
