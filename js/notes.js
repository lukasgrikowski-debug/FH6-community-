// Benachrichtigungen: Glocke, Liste und kurzer Hinweis bei Neuem
addText({de:{note_nl:'gefällt dein Post',note_nc:'hat kommentiert',note_nr:'hat deinen Post geteilt',note_nf:'folgt dir jetzt',note_nm:'hat dir geschrieben',note_more:'und {n} weitere',note_one:'und 1 weitere',note_now:'gerade eben',note_min:'vor {n} Min.',note_h:'vor {n} Std.',note_d1:'gestern',note_d:'vor {n} Tagen',note_load:'Lädt…',note_new:'neu'},
en:{note_nl:'liked your post',note_nc:'commented',note_nr:'shared your post',note_nf:'now follows you',note_nm:'sent you a message',note_more:'and {n} others',note_one:'and 1 other',note_now:'just now',note_min:'{n} min ago',note_h:'{n} h ago',note_d1:'yesterday',note_d:'{n} days ago',note_load:'Loading…',note_new:'new'}});

const Notes=(()=>{
  const KIND={nl:['like','#ff3b72'],nc:['com','#6a35f5'],nr:['re','#12a876'],nf:['user','#0090d6'],nm:['share','#e07b00']};
  let all=null,sig='',fail='',busy=null,mark=0,toasted=0;
  const fill=(k,n)=>t(k).replace('{n}',n);
  const list=()=>(all||[]).filter(n=>n.t>(S.noteClear||0));
  const top=()=>(all||[]).reduce((m,n)=>Math.max(m,n.t),0);
  const fresh=()=>list().filter(n=>n.t>(S.noteSeen||0)).length;
  const open=()=>sheet=='note';
  const seen=()=>{const n=top();if(n>(S.noteSeen||0)){S.noteSeen=n;save()}};
  const ago=x=>{const m=Math.floor((Date.now()-x)/60000),h=Math.floor(m/60),d=Math.floor(h/24);return m<1?t('note_now'):m<60?fill('note_min',m):h<24?fill('note_h',h):d<2?t('note_d1'):fill('note_d',d)};

  // Likes auf denselben Post werden eine Zeile, an der Stelle des neuesten.
  function rows(){const by=new Map(),out=[];
    list().forEach(n=>{const g=n.k=='nl'&&by.get(n.post);if(g){g.more++;return}
      const r={...n,more:0};out.push(r);if(n.k=='nl')by.set(n.post,r)});
    return out}

  function row(n){const [icon,color]=KIND[n.k],p=n.by,isNew=n.t>mark;
    const act=n.k=='nf'?['prof',p.id]:n.k=='nm'?['note_chat',p.id]:posts.some(x=>x.data.id==n.post)?['go',n.post]:null;
    const more=n.more?' '+(n.more==1?t('note_one'):fill('note_more',n.more)):'';
    return `<button class="note_row${isNew?' new':''}" ${act?`data-a="${act[0]}" data-i="${esc(act[1])}"`:'disabled'}><span class="note_av">${av('',1,'',okPic(p.avatar))}<i style="background:${color}">${ic(icon)}</i></span><span class="note_tx"><b>${esc(p.username)}${more}</b> ${t('note_'+n.k)}<small>${ago(n.t)}</small></span>${isNew?`<em aria-label="${t('note_new')}"></em>`:''}</button>`}

  function html(){const r=rows();
    return (r.length?`<button class="nclear" data-a="nclear">${t('nclear')}</button>`:'')+`<h3>${t('note')}</h3>`+(r.length?r.map(row).join(''):`<p>${all?t('nnone'):fail?esc(fail):t('note_load')}</p>`)}

  function hint(old){if(open()||document.hidden||Date.now()-toasted<60000)return;
    const n=list().find(x=>x.t>old&&!(x.k=='nm'&&tab=='chat'&&room==x.by.id));
    if(n){toasted=Date.now();toast(n.by.username+' '+t('note_'+n.k))}}

  function load(){return busy||(busy=(async()=>{try{
    const {data,error}=await Cloud.rpc('load_notes');
    if(error||!Array.isArray(data)){if(!all){const f=Cloud.err(error||{});if(f!=fail){fail=f;if(open())drawSheet()}}return}
    const next=data.filter(n=>n&&n.by&&Object.hasOwn(KIND,n.k)),s=JSON.stringify(next);
    if(all&&s==sig)return;
    const first=!all,old=top();all=next;sig=s;fail='';
    Cloud.addPeople(next.map(n=>n.by));
    if(open())seen();
    bell();if(open())drawSheet();
    if(!first)hint(old)
  }finally{busy=null}})())}

  return {fresh,html,load,
    toggle(){if(open())sheet='';else{mark=S.noteSeen||0;sheet='note';seen();load()}bell();drawSheet()},
    clear(){S.noteClear=Math.max(S.noteClear||0,top());seen();save();bell();drawSheet()},
    person:id=>{const n=(all||[]).find(x=>x.by.id==id);return n&&n.by}};
})();

function bell(){const e=$('bell'),n=Notes.fresh(),x=n>9?'9+':''+(n||''),k=S.lang+x;if(e.dataset.n==k)return;
  e.dataset.n=k;e.setAttribute('aria-label',t('note')+(n?`, ${x} ${t('note_new')}`:''));e.innerHTML=ic('bell')+(n?`<b>${x}</b>`:'')}
Sheets.note=()=>Notes.html();
Actions.bell=()=>Notes.toggle();
Actions.nclear=()=>Notes.clear();
Actions.note_chat=id=>{edit='';user='';folks=false;tab='chat';room=id;sheet='';view()};

// Vor dem eigentlichen Klick: Fenster schließen (Post) oder Profil bereitlegen (Follower).
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.note_row');if(!b)return;const {a,i}=b.dataset;
  if(a=='go'){if(!posts.some(p=>p.data.id==i)){e.stopPropagation();return}sheet='';drawSheet()}
  if(a=='prof'&&!found[i]){const p=Notes.person(i);if(p)found[i]=p}},true);

// Erster Abruf direkt nach der Anmeldung, danach alle 45 Sekunden.
startApp=(start=>function(){const r=start.apply(this,arguments);Notes.load();return r})(startApp);
Cloud.every(45,()=>Notes.load());
