// Anmeldung mit Google, einmaliger Profilname, Abmelden und Konto löschen.
const Account=(()=>{
  const NAME=/^[A-Za-z0-9][A-Za-z0-9_.]{1,18}[A-Za-z0-9_]$/, FIELDS=['bio','status','car','frame'];
  const T={de:{login:'Mit Google anmelden',setup:'Die Anmeldung ist noch nicht eingerichtet.',pick:'Wähle deinen Namen',rule:'3 bis 20 Zeichen: Buchstaben, Zahlen, _ und .',free:'Noch frei',taken:'Schon vergeben',no:'Dieser Name ist nicht erlaubt',age:'Ich bin mindestens 16 Jahre alt.',priv:'Ich habe die <a href="datenschutz.html" target="_blank">Datenschutzhinweise</a> gelesen.',go:'Los geht’s',err:'Das hat nicht geklappt. Versuch es nochmal.',out:'Abmelden',del:'Konto löschen',sure:'Wirklich alles löschen?',dp:'Datenschutz',imp:'Impressum',acc:'Konto'},
  en:{login:'Sign in with Google',setup:'Sign-in is not set up yet.',pick:'Choose your name',rule:'3 to 20 characters: letters, numbers, _ and .',free:'Available',taken:'Already taken',no:'This name is not allowed',age:'I am at least 16 years old.',priv:'I have read the <a href="datenschutz.html" target="_blank">privacy notice</a>.',go:'Let’s go',err:'That did not work. Please try again.',out:'Sign out',del:'Delete account',sure:'Really delete everything?',dp:'Privacy',imp:'Legal notice',acc:'Account'}};
  const x=k=>(T[S.lang]||T.de)[k], gate=$('gate');
  const legal=()=>`<div class="leg"><a href="datenschutz.html">${x('dp')}</a><a href="impressum.html">${x('imp')}</a></div>`;
  const show=h=>{gate.hidden=false;gate.innerHTML=`<div class="g">${h}${legal()}</div>`};
  const ready=typeof SUPABASE_URL=='string'&&SUPABASE_URL&&SUPABASE_KEY&&window.supabase;
  const db=ready?window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{flowType:'pkce'}}):null;
  let uid=null,sent='',timer,started=false;
  const snap=()=>JSON.stringify(FIELDS.map(k=>S[k]||''));
  const problem=e=>e&&e.code=='23505'?x('taken'):e&&e.code=='23514'?x('no'):x('err');
  const wipe=()=>new Promise(done=>{try{localStorage.removeItem('fh6')}catch(e){}const q=indexedDB.deleteDatabase('fh6');q.onsuccess=q.onerror=q.onblocked=done});

  function login(msg){show(`<h1>FH6 Community</h1>${ready?`<button class="pri" id="gl">${x('login')}</button>`:`<p>${x('setup')}</p>`}<p id="hint" class="bad" role="status">${msg||''}</p>`);
    if(ready)$('gl').onclick=async()=>{const {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname,scopes:'openid email'}});if(error)login(x('err'))}}

  function choose(){show(`<h1>${x('pick')}</h1><input id="un" maxlength="20" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="${x('pick')}" aria-describedby="hint"><p id="hint" role="status">${x('rule')}</p><label class="ck"><input type="checkbox" id="c1"><span>${x('age')}</span></label><label class="ck"><input type="checkbox" id="c2"><span>${x('priv')}</span></label><button class="pri" id="ug" disabled>${x('go')}</button>`);
    let free=false,run=0;const hint=(t,c)=>{$('hint').textContent=t;$('hint').className=c||''},gate_=()=>$('ug').disabled=!(free&&$('c1').checked&&$('c2').checked);
    $('c1').onchange=$('c2').onchange=gate_;
    $('un').oninput=()=>{const v=$('un').value,n=++run;free=false;gate_();if(!NAME.test(v))return hint(x('rule'));clearTimeout(timer);timer=setTimeout(async()=>{const t=await taken(v);if(n!=run)return;if(t===null)return hint(x('err'),'bad');free=!t;hint(x(t?'taken':'free'),t?'bad':'ok');gate_()},350)};
    $('ug').onclick=async()=>{$('ug').disabled=true;const {error}=await db.from('profiles').insert({id:uid,username:$('un').value,age_ok:$('c1').checked,privacy_ok:$('c2').checked});if(error){free=false;return hint(problem(error),'bad')}enter()}}

  // Nur eine Vorschau. Endgültig entscheidet der eindeutige Index in der Datenbank.
  async function taken(v){const {data,error}=await db.from('profiles').select('id').ilike('username',v.replace(/([\\%_])/g,'\\$1')).neq('id',uid).limit(1);return error?null:data.length>0}

  async function enter(){const {data,error}=await db.from('profiles').select('username,bio,status,car,frame').eq('id',uid).maybeSingle();
    if(error)return login(x('err'));if(!data)return choose();
    if(S.uid&&S.uid!=uid){await wipe();location.reload();return}
    S.uid=uid;S.name=data.username;FIELDS.forEach(k=>S[k]=data[k]);save();sent=snap();gate.hidden=true;gate.innerHTML='';
    if(!started){started=true;startApp();setInterval(sync,2000)}else view()}

  async function sync(){if(!uid||snap()==sent)return;const now=snap(),row=Object.fromEntries(FIELDS.map(k=>[k,S[k]||'']));sent=now;const {error}=await db.from('profiles').update(row).eq('id',uid);if(error){sent='';toast(x('err'))}}

  return {
    async rename(v){v=v.trim();if(v==S.name)return true;if(!NAME.test(v)){toast(x('rule'));return false}
      const {data,error}=await db.from('profiles').update({username:v}).eq('id',uid).select('username');if(error||!data.length){toast(problem(error));return false}S.name=v;save();return true},
    card:()=>`<div class="g card acc"><b>${x('acc')}</b><p>${esc(S.name)}</p><div class="row"><button data-a="acc" data-i="out">${x('out')}</button><button data-a="acc" data-i="del">${x('del')}</button></div>${legal()}</div>`,
    async act(what,b){if(what=='out'){await sync();await db.auth.signOut();location.reload();return}
      if(!b.dataset.sure){b.dataset.sure=1;b.textContent=x('sure');return}
      const {error}=await db.rpc('delete_my_account');if(error)return toast(x('err'));uid=null;await db.auth.signOut({scope:'local'}).catch(()=>{});await wipe();location.reload()},
    async init(){theme();if(!ready)return login();const {data}=await db.auth.getSession();if(!data.session)return login();uid=data.session.user.id;enter()}
  };
})();
Account.init();
