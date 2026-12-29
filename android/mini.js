// Kleiner Supabase-Zugang nur für die App: ohne fremde Bibliothek, nur was auth.js braucht.
window.supabase={createClient(url,key){
  const K='fh6-session-'+new URL(url).hostname.split('.')[0],read=()=>{try{return JSON.parse(localStorage.getItem(K))}catch(e){return null}},write=s=>{if(s)localStorage.setItem(K,JSON.stringify(s));else localStorage.removeItem(K)};
  async function call(path,{method='GET',body,token,prefer}={}){
    try{const h={apikey:key};if(body)h['Content-Type']='application/json';if(token)h.Authorization='Bearer '+token;if(prefer)h.Prefer=prefer;
      const r=await fetch(url+path,{method,headers:h,body:body&&JSON.stringify(body),signal:AbortSignal.timeout?AbortSignal.timeout(20000):undefined}),t=await r.text();let d=null;try{d=t?JSON.parse(t):null}catch(e){}
      return r.ok?{data:d,error:null}:{data:null,error:{status:r.status,code:d&&(d.error_code||d.code)}}}
    catch(e){return {data:null,error:{offline:true}}}}
  const keep=d=>{const s={access_token:d.access_token,refresh_token:d.refresh_token,expires_at:Date.now()+d.expires_in*1000,user:{id:d.user.id}};write(s);return s};
  let busy=null;
  async function session(){let s=read();if(!s||s.expires_at-Date.now()>60000)return s;
    busy=busy||call('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:s.refresh_token}}).then(r=>{if(r.data)return keep(r.data);if(r.error.status==400||r.error.status==403){write(null);return null}return s}).finally(()=>busy=null);
    return busy}
  const authed=async(path,o)=>{const s=await session();return call(path,{...o,token:s?s.access_token:/^ey/.test(key)?key:undefined})};
  return {
    auth:{getSession:async()=>({data:{session:await session()}}),
      signInAnonymously:async()=>{const r=await call('/auth/v1/signup',{method:'POST',body:{data:{}}});return r.error?r:{data:{session:keep(r.data)},error:null}},
      signInWithPassword:async b=>{const r=await call('/auth/v1/token?grant_type=password',{method:'POST',body:b});return r.error?r:{data:{session:keep(r.data)},error:null}},
      signOut:async()=>{write(null);return{}}},
    rpc:(n,b)=>authed('/rest/v1/rpc/'+n,{method:'POST',body:b||{}}),
    from(table){const q=new URLSearchParams();let o={},one=false;
      const b={select(c){q.set('select',c);if(o.method)o.prefer='return=representation';return b},insert(r){o={method:'POST',body:r,prefer:'return=minimal'};return b},update(r){o={method:'PATCH',body:r,prefer:'return=minimal'};return b},
        eq(k,v){q.append(k,'eq.'+v);return b},neq(k,v){q.append(k,'neq.'+v);return b},ilike(k,v){q.append(k,'ilike.'+v);return b},limit(n){q.set('limit',n);return b},maybeSingle(){one=true;return b},
        then(a,c){return authed('/rest/v1/'+table+'?'+q,o).then(r=>one&&r.data?{...r,data:r.data[0]||null}:r).then(a,c)}};return b}}}};
