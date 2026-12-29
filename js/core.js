// Verbindung zu Supabase: Anfragen, Feed, Profile und Links zu Dateien. Vertrag: js/README.md
addText({
  de:{core_load:'Wird geladen…',core_off:'Gerade keine Verbindung. Wir versuchen es weiter.',core_fast:'Zu schnell. Warte kurz.',core_dup:'Das gibt es schon.',core_deny:'Das ist nicht erlaubt.',core_big:'Die Datei ist zu groß (höchstens 50 MB).',core_setup:'Der Server ist noch nicht fertig eingerichtet (Schritt 1: SQL ausführen).',core_login:'Deine Anmeldung wurde nicht erkannt. Starte die App neu.',core_gone:'Das gibt es nicht mehr.',core_self:'Dein Profil wurde auf dem Server nicht gefunden. Starte die App neu.',core_err:'Das hat nicht geklappt. Versuch es nochmal.'},
  en:{core_load:'Loading…',core_off:'No connection right now. We keep trying.',core_fast:'Too fast. Wait a moment.',core_dup:'This already exists.',core_deny:'This is not allowed.',core_big:'The file is too large (50 MB at most).',core_setup:'The server is not fully set up yet (step 1: run the SQL).',core_login:'Your sign-in was not recognized. Restart the app.',core_gone:'This no longer exists.',core_self:'Your profile was not found on the server. Restart the app.',core_err:'That did not work. Please try again.'}
});
// Meldung immer ganz oben: Als Popover liegt sie auch über Fenstern und echtem Vollbild. Tippen geht durch sie hindurch.
function toast(x){const e=$('toast');clearTimeout(e.h);if(e.showPopover&&e.matches(':popover-open'))e.hidePopover();
  e.textContent=x||'';e.hidden=!x;if(!x)return;
  if(e.showPopover)try{e.popover='manual';e.showPopover()}catch(y){}
  e.h=setTimeout(()=>toast(''),6000)}
// Startet das Vollbild erst nach der Meldung, muss sie wieder nach oben.
document.addEventListener('fullscreenchange',()=>{const e=$('toast');if(!e.hidden&&e.showPopover)try{e.hidePopover();e.showPopover()}catch(y){}});
const Cloud=(()=>{
  const HOUR=36e5, TTL=24*HOUR, known=new Map(), links=new Map(), wait=ms=>new Promise(r=>setTimeout(r,ms));
  const SETUP=['PGRST202','PGRST204','PGRST205','42P01','42883','42703','Bucket not found'];
  let on=false, first=true, dirty=false, busy=null, at=0, writes=0, open=0, held=0, told='', job=null, later=0;

  // --- Anfragen ---
  // Auch das Erneuern der Anmeldung darf nicht ewig hängen, sonst reagiert der Knopf nie wieder.
  const token_=old=>Promise.race([Account.token(old),wait(20000).then(()=>{throw 0})]);
  async function send(path,{method,body,raw,type,prefer},old){
    const stop=new AbortController();let timer=0;
    try{
      const token=await token_(old);
      if(!token)return {data:null,error:{status:401}};
      if(!raw)timer=setTimeout(()=>stop.abort(),20000);
      const headers={apikey:SUPABASE_KEY,Authorization:'Bearer '+token};
      if(raw)headers['Content-Type']=type||raw.type||'application/octet-stream';
      else if(body!==undefined)headers['Content-Type']='application/json';
      if(prefer)headers.Prefer=prefer;
      const r=await fetch(SUPABASE_URL+path,{method:method||(raw||body!==undefined?'POST':'GET'),headers,body:raw||(body===undefined?undefined:JSON.stringify(body)),signal:stop.signal});
      const text=await r.text();let d=null;try{d=text?JSON.parse(text):null}catch(e){}
      // Anmeldung abgelehnt: einmal erneuern und nochmal versuchen.
      if(!r.ok&&!old&&(r.status==401||path.startsWith('/storage/')&&/\b(jwt|jws|exp)\b/i.test(d&&d.message||'')))return send(path,{method,body,raw,type,prefer},token);
      // Der Dateispeicher meldet den echten Status oft nur im Text der Antwort.
      return r.ok?{data:d,error:null}:{data:null,error:{status:+(d&&d.statusCode)||r.status,code:d&&(d.code||d.error),self:!!d&&d.code=='23503'&&/_(who|author)_fkey/.test(d.message)}}; // self: das eigene Profil fehlt
    }catch(e){return {data:null,error:{offline:true}}}
    finally{clearTimeout(timer)}
  }
  // Schreibzugriffe zählen, damit refresh() keinen veralteten Stand über einen frischen Klick legt.
  async function req(path,o={}){
    const w=path.startsWith('/rest/v1/')&&!path.startsWith('/rest/v1/rpc/')&&(o.method||(o.body?'POST':'GET'))!='GET';
    if(w){writes++;open++}
    try{return await send(path,o)}finally{if(w){writes++;open--}}
  }
  const rpc=(name,args)=>req('/rest/v1/rpc/'+name,{method:'POST',body:args||{}});
  function err(e){
    const {offline,status,code,self}=e||{};
    return t(offline?'core_off':SETUP.includes(code)?'core_setup':code=='23503'?(self?'core_self':'core_gone'):status==401?'core_login':code=='P0429'||status==429?'core_fast':code=='23505'||code=='Duplicate'?'core_dup':code=='42501'||status==403?'core_deny':status==413?'core_big':'core_err');
  }

  // --- Profile ---
  const addPeople=l=>(l||[]).forEach(p=>p&&known.set(p.id,p));
  function person(id){
    const p={id,username:'…',bio:'',status:'',car:'',frame:'',avatar:'',...known.get(id)};
    return id&&id==S.uid?{...p,username:S.name,bio:S.bio||'',status:S.status||'',car:S.car||'',frame:S.frame||'',avatar:okPic(S.pic)}:p;
  }

  // --- Links zu Dateien: gelten 24 Stunden, werden 4 Stunden vorher erneuert ---
  async function sign(bucket,paths){
    const all=[...new Set(paths.filter(Boolean))], now=Date.now(), key=p=>bucket+'/'+p, jobs=[];
    const need=all.filter(p=>!(links.get(key(p))?.renew>now));
    for(let i=0;i<need.length;i+=200)jobs.push(req('/storage/v1/object/sign/'+bucket,{method:'POST',body:{expiresIn:TTL/1000,paths:need.slice(i,i+200)}}));
    for(const {data} of await Promise.all(jobs))for(const x of data||[])
      links.set(key(x.path),x.signedURL?{url:encodeURI(SUPABASE_URL+'/storage/v1'+x.signedURL),renew:now+TTL-4*HOUR,end:now+TTL}:{url:'',renew:now+HOUR/6,end:0}); // fehlende Datei: erst in 10 Minuten wieder fragen
    return Object.fromEntries(all.map(p=>{const l=links.get(key(p));return [p,l&&l.end>now?l.url:'']}));
  }
  // Erneuerte Links in die Seite einsetzen, ohne laufende Videos zu stören.
  function relink(){
    const base=SUPABASE_URL+'/storage/v1/object/sign/', fresh=new Map([...links.values()].filter(l=>l.url).map(l=>[l.url.split('?')[0],l.url]));
    document.querySelectorAll('#app img,#app video').forEach(e=>{
      if(e.tagName=='VIDEO'&&!e.paused)return;
      for(const a of ['src','poster']){const u=e.getAttribute(a)||'',n=u.startsWith(base)&&fresh.get(u.split('?')[0]);if(n&&n!=u)e.setAttribute(a,n)}
    });
  }

  // --- Feed ---
  // Neu zeichnen. Liegt ein Finger auf dem Bildschirm, erst danach, sonst ginge der Tipp verloren. Bei offener Eingabe oder Vollbild warten, sonst ginge Text verloren.
  function draw(){
    dirty=true;
    if(Date.now()-held<5000||document.fullscreenElement||document.querySelector('.post.fs,#m input,#m textarea,#sh>:not(.out) input,#sh>:not(.out) textarea')){clearTimeout(later);later=setTimeout(()=>{if(dirty)draw()},700);return}
    dirty=false;if(tab=='set')return;
    const m=$('m'), top=m.getBoundingClientRect().top, y=e=>e.getBoundingClientRect().top;
    const seen=m.scrollTop>40&&[...m.querySelectorAll('.side[id]')].find(e=>e.getBoundingClientRect().bottom>top), old=seen&&y(seen);
    view();
    const same=seen&&$(seen.id);if(same)m.scrollTop+=y(same)-old; // derselbe Post bleibt im Bild
  }
  const lift=()=>{if(held)setTimeout(()=>{held=0;if(dirty)draw()},60)};
  document.addEventListener('pointerdown',()=>held=Date.now(),true);
  for(const n of ['pointerup','pointercancel'])document.addEventListener(n,lift,true);
  window.addEventListener('blur',lift);
  function setState(s,e){const why=e?err(e):'';if((api.state!=s||api.why!=why)&&!posts.length)dirty=true;api.state=s;api.why=why;
    // Fehlt etwas am Server oder an der Anmeldung, hilft Warten nicht: einmal deutlich sagen.
    if(e&&(SETUP.includes(e.code)||e.status==401)&&told!=why){told=why;toast(why)}}
  // Rohdaten zu Post-Objekten. Was es im Feed oder im offenen Profil schon gibt, bleibt dasselbe Objekt.
  function merge(list,urls){
    const old=new Map([...(api.visit?api.visit.posts:[]),...posts].map(p=>[p.data.id,p]));let filled=false;
    const next=list.map(x=>{
      const p=old.get(x.id)||{data:{},urls:[],tu:''}, u=x.media.map((f,i)=>urls[f]||p.urls[i]||''), tu=urls[x.thumb]||p.tu;
      if(old.has(x.id)&&(u.some((l,i)=>l&&!p.urls[i])||tu&&!p.tu))filled=true;
      Object.assign(p.data,x);p.urls=u;p.tu=tu;return p; // geladene Kommentare (data.c) bleiben erhalten
    });
    return {next,filled};
  }

  async function load(){
    let r;
    for(let n=0;;n++){
      const w=writes;r=await rpc('load_feed');
      if(r.error||!r.data){setState('off',r.error||{});if(dirty)draw();return false}
      if(w==writes&&!open||first)break;
      if(n==4)return false; // Nutzer tippt gerade viel, der nächste Lauf holt es nach
      await wait(400);
    }
    const d=r.data, w=writes, urls=await sign('posts',d.posts.flatMap(p=>[...p.media,p.thumb]));
    if(w!=writes&&!first)return load();
    addPeople(d.people);
    api.follow=new Set(d.follow);api.followers=new Set(d.followers);api.sup=d.sup;
    const {next,filled}=merge(d.posts,urls);
    const changed=first||filled||next.length!=posts.length||next.some((p,i)=>p!=posts[i]);
    posts=next;setState('ok');first=false;at=Date.now();
    if(changed||dirty)draw();else sides();
    relink();return true;
  }
  const refresh=()=>(busy||(busy=load().catch(e=>{console.error(e);setState('off',{});return false}).finally(()=>busy=null)))
    .then(async ok=>{if(ok&&api.visit)await visitRun(api.visit);return ok});

  // --- Offenes Profil (Cloud.visit). Jeder Besuch ist ein eigenes Objekt, Antworten für einen alten Besuch verfallen. ---
  async function visitLoad(v){
    for(let n=0;;n++){
      const w=writes, {data:d,error}=await rpc('load_profile',{target:v.id});
      if(api.visit!==v)return;
      if(error){v.state='off';v.error=err(error);return}
      if(!d){Object.assign(v,{state:'none',error:'',person:null,posts:[],follow:0,followers:0,likes:0,points:0});return}
      const list=d.posts||[], urls=await sign('posts',list.flatMap(p=>[...p.media,p.thumb]));
      if(api.visit!==v)return;
      if(w!=writes||open){if(n<4){await wait(400);if(api.visit!==v)return;continue}if(v.state=='ok')return}
      const {banner,...p}=d.person;addPeople([p]); // das große Banner bleibt nur beim Besuch
      Object.assign(v,{state:'ok',error:'',person:{...person(v.id),banner:okPic(v.id==S.uid?S.banner:banner)},posts:merge(list,urls).next,
        follow:+d.follow||0,followers:+d.followers||0,likes:+d.likes||0,points:+d.points||0});
      return relink();
    }
  }
  function visitRun(v){
    if(job&&job.v===v)return job.p;
    const p=visitLoad(v).catch(e=>{console.error(e);v.state='off';v.error=err({})}).then(()=>{
      if(job&&job.p===p)job=null;
      if(api.visit===v&&api.onvisit)try{api.onvisit()}catch(e){console.error(e)}
    });
    job={v,p};return p;
  }
  async function loadProfile(id){
    if(api.visit&&api.visit.id==id)Object.assign(api.visit,{state:'load',error:''});
    else api.visit={id,state:'load',error:'',person:{banner:'',...person(id)},posts:posts.filter(p=>p.data.author==id),follow:0,followers:0,likes:0,points:0};
    await visitRun(api.visit);return api.visit;
  }
  const leaveProfile=()=>{api.visit=null};

  // --- Regelmäßig, nie doppelt. Nach einer Pause im Hintergrund sofort. ---
  function every(sec,fn){
    let last=Date.now(), run=false;
    const go=async()=>{
      if(run||!on||document.hidden||Date.now()-last<sec*1000-50)return;
      run=true;last=Date.now();try{await fn()}catch(e){console.error(e)}run=false;
    };
    const id=setInterval(go,sec*1000);document.addEventListener('visibilitychange',go);
    return ()=>{clearInterval(id);document.removeEventListener('visibilitychange',go)};
  }
  function start(){
    if(!on){on=true;every(45,refresh)}
    return refresh();
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-a="tab"]');
    if(on&&b&&['feed','rank','me'].includes(b.dataset.i)&&Date.now()-at>15000)refresh();
  });

  // Vor dem Löschen des Kontos aufrufen. true, wenn wirklich nichts mehr da ist.
  async function wipeFiles(){
    if(!S.uid)return false;
    for(const bucket of ['posts','chat'])for(;;){
      const l=await req('/storage/v1/object/list/'+bucket,{method:'POST',body:{prefix:S.uid,limit:1000}});
      if(l.error||!l.data)return false;
      if(!l.data.length)break;
      const x=await req('/storage/v1/object/'+bucket,{method:'DELETE',body:{prefixes:l.data.map(f=>S.uid+'/'+f.name)}});
      if(x.error||!x.data||!x.data.length)return false;
    }
    links.clear();return true;
  }

  const api={state:'load',why:'',visit:null,onvisit:null,loadProfile,leaveProfile,sup:false,follow:new Set(),followers:new Set(),req,rpc,err,person,addPeople,sign,refresh,start,wipeFiles,every};
  return api;
})();
