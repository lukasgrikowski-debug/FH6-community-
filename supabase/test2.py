"""Prüft 02_community.sql gegen eine leere lokale Datenbank."""
import subprocess,tempfile,shutil,pathlib,json
P='/usr/lib/postgresql/16/bin';D=tempfile.mkdtemp();H=pathlib.Path(__file__).parent
subprocess.run(['chown','postgres',D]);su=lambda c,i=None:subprocess.run(['su','postgres','-c',c],input=i,capture_output=True,text=True)
su(f"{P}/initdb -D {D}/db -A trust;{P}/pg_ctl -D {D}/db -o '-p 5497 -k {D}' -w start >/dev/null 2>&1")
def q(s,v='sqlstate'): r=su(f"psql -h {D} -p 5497 -XqAt -v ON_ERROR_STOP=1 -v VERBOSITY={v}",s);return (r.stdout.strip() if not r.stderr.strip() or 'ERROR' not in r.stderr else r.stderr.strip().split('\n')[-1])
STUB="""create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid',true),'')::uuid $$;
create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,unique(bucket_id,name));alter table storage.objects enable row level security;
grant usage on schema auth,public,storage to anon,authenticated;grant all on storage.objects to anon,authenticated;alter default privileges in schema public grant all on tables to anon,authenticated;alter default privileges in schema public grant execute on functions to anon,authenticated;"""
if __name__=='__main__':
    print(q(STUB) or 'Grundlage ok',q((H/'schema.sql').read_text(),'default') or '| Teil 1 ok');sql=(H/'02_community.sql').read_text();print(q(sql,'default') or 'Teil 2 ok',q(sql,'default') or '| nochmal ok')
    U={n:f'00000000-0000-0000-0000-00000000000{n}' for n in 'abc'}
    for n,x in U.items(): q(f"insert into auth.users values('{x}');insert into public.profiles(id,username,age_ok,privacy_ok) values('{x}','User_{n}',true,true)")
    bad=0
    def t(name,who,s,want):
        global bad
        o=q((f"set role authenticated;set t.uid='{U[who]}';" if who else "set role anon;")+s);ok=want in o if want!='' else o==''
        bad+=not ok;print('ok    ' if ok else 'FEHLER',name,'' if ok else '-> '+o[:200])
    a,b,c=U['a'],U['b'],U['c'];post=lambda f,comp='false',sig='',k='shot':f"insert into public.posts(kind,caption,comp,cat,media,thumb,sig) values('{k}','GT3',{comp},0,array['{f}/1.jpg'],'{f}/t.jpg','{sig}')"
    t('Post anlegen','a',post(a),'');t('Turnier-Post anlegen','a',post(a,'true','x1'),'');t('gleiches Turnierbild nochmal','b',post(b,'true','x1'),'23505');t('Post mit fremder Datei','b',post(a),'42501');t('Video im Turnier','a',post(a,'true','x2','vid'),'23514')
    t('Post für anderen Autor','b',f"insert into public.posts(author,kind,media,thumb) values('{a}','shot',array['{b}/1'],'{b}/1')",'42501')
    p1=q("select id from public.posts where not comp");p2=q("select id from public.posts where comp")
    t('liken','b',f"insert into public.likes(post) values('{p1}')",'');t('doppelt liken','b',f"insert into public.likes(post) values('{p1}')",'23505');t('Like im Namen anderer','b',f"insert into public.likes(post,who) values('{p1}','{c}')",'42501')
    t('eigenen Post hochvoten','a',f"insert into public.votes(post,value) values('{p2}',1)",'42501');t('hochvoten','b',f"insert into public.votes(post,value) values('{p2}',1)",'');t('Stimme mit 1000 Punkten','c',f"insert into public.votes(post,value) values('{p2}',1000)",'23514');t('normalen Post voten','c',f"insert into public.votes(post,value) values('{p1}',1)",'42501')
    t('Super-Upvote','c',f"insert into public.supers(post) values('{p2}')",'');t('zweiter Super-Upvote','c',f"insert into public.supers(post) values('{p2}')",'23505');t('Super für andere Woche','c',f"insert into public.supers(post,week) values('{p2}',1)",'42501');t('Super für sich selbst','a',f"insert into public.supers(post) values('{p2}')",'42501')
    t('Punkte stimmen (10+50)','a',"select x->>'score' from jsonb_array_elements(public.load_feed()->'posts') x where (x->>'comp')::bool",'60');t('sehen wer gevotet hat','a',"select count(*) from public.votes",'0')
    t('kommentieren','b',f"insert into public.comments(post,body) values('{p1}','Yo')",'');t('leerer Kommentar','b',f"insert into public.comments(post,body) values('{p1}','  ')",'23514');t('Kommentare lesen','c',f"select public.load_comments('{p1}')->0->'by'->>'username'",'User_b');t('fremden Kommentar löschen','c',f"delete from public.comments where post='{p1}';reset role;select count(*) from public.comments",'42501' );t('fremden Post löschen','b',f"with x as (delete from public.posts where id='{p1}' returning id) select count(*) from x",'0')
    t('globaler Chat','a',"insert into public.messages(body) values('Jo guys')",'');t('privat ohne Freundschaft','a',f"insert into public.messages(peer,body) values('{b}','hi')",'42501');t('folgen','a',f"insert into public.follows(target) values('{b}')",'');t('privat bei einseitigem Folgen','a',f"insert into public.messages(peer,body) values('{b}','hi')",'42501');t('zurückfolgen','b',f"insert into public.follows(target) values('{a}')",'');t('privat unter Freunden','a',f"insert into public.messages(peer,body,media) values('{b}','geheim','{a}/x.jpg')",'')
    t('Empfänger liest','b',f"select public.load_chat('{a}')",'geheim');t('Dritter liest mit (1)','c',f"select jsonb_array_length(public.load_chat('{a}')->'list')",'0');t('Dritter liest mit (2)','c',"select position('geheim' in public.load_chat()::text)",'0');t('Dritter liest Tabelle','c',"select body from public.messages",'42501');t('als anderer schreiben','c',f"insert into public.messages(author,body) values('{a}','fake')",'42501')
    q(f"insert into storage.objects(bucket_id,name) values('chat','{a}/x.jpg'),('posts','{a}/1.jpg')")
    f="select count(*) from storage.objects where bucket_id='chat'";t('Chatbild Empfänger','b',f,'1');t('Chatbild Dritter','c',f,'0');t('Postbild','c',"select count(*) from storage.objects where bucket_id='posts'",'1');t('in fremden Ordner hochladen','c',f"insert into storage.objects(bucket_id,name) values('posts','{a}/evil.jpg')",'42501');t('fremde Datei löschen','c',"with x as (delete from storage.objects returning id) select count(*) from x",'0')
    t('Benachrichtigungen','a',"select jsonb_agg(x->>'k' order by x->>'k') from jsonb_array_elements(public.load_notes()) x",'["nc", "nf", "nl"]')
    t('melden','c',f"insert into public.reports(kind,target) values('post','{p1}')",'');t('gemeldeter Post weg','c',"select jsonb_array_length(public.load_feed()->'posts')",'1');t('andere sehen ihn noch','b',"select jsonb_array_length(public.load_feed()->'posts')",'2');t('Meldungen anderer lesen','a',"select count(*) from public.reports",'42501')
    t('Spam-Bremse','b',"do $$ begin for i in 1..25 loop insert into public.messages(body) values('x'); end loop; end $$",'P0429')
    for n,s in [('Posts',"select * from public.posts"),('Feed',"select public.load_feed()"),('Chat',"select public.load_chat()"),('Dateien',"select count(*) from storage.objects where false or true"),('Trigger',"select public.person(null)")]: t('ohne Anmeldung: '+n,None,s,'0' if n=='Dateien' else '42501')
    t('Konto löschen','a',"select public.delete_my_account()",'');print('Rest von a:',q(f"select (select count(*) from public.posts)+(select count(*) from public.likes)+(select count(*) from public.messages where author='{a}')"));print('ALLES OK' if not bad else f'{bad} FEHLER')
    su(f"{P}/pg_ctl -D {D}/db -m immediate stop");shutil.rmtree(D)
