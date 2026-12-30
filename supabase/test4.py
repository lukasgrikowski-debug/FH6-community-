"""Prüft 04_push.sql."""
from test2 import q,STUB,H,su,P,D
q(STUB);[q((H/f).read_text(),'default') for f in ('schema.sql','02_community.sql','03_admin.sql')];sql=(H/'04_push.sql').read_text();U={n:f'00000000-0000-0000-0000-00000000000{n}' for n in 'abc'};bad=0;K='s'*64
def ok(n,o,w):
    global bad;g=w in o if w else o=='';bad+=not g;print('ok    ' if g else 'FEHLER',n,'' if g else '-> '+o[:300])
def t(n,who,s,w): ok(n,q((f"set role authenticated;set t.uid='{U[who]}';" if who else 'set role anon;')+s),w)
ok('einspielen',q(sql),'PUSH FERTIG');ok('nochmal',q(sql),'PUSH FERTIG');a,b,c=U.values()
for n,x in U.items(): q(f"insert into auth.users values('{x}');insert into public.profiles(id,username,age_ok,privacy_ok) values('{x}','User_{n}',true,true)")
q(f"insert into public.posts(author,kind,media,thumb) values('{a}','shot',array['{a}/1.jpg'],'{a}/t.jpg')");p=q('select id from public.posts');C=f"select public.push_check('{K}')"
t('unbekanntes Handy','',C,'"off": true');t('anmelden nur mit Konto','',f"select public.push_on('{K}')",'42501');t('zu kurz','a',"select public.push_on('kurz')",'42501');t('anmelden','a',f"select public.push_on('{K}')",'');ok('nur Hash gespeichert',q(f"select count(*) from public.push_devices where hash like '%{K}%'"),'0');t('Tabelle gesperrt','a','select * from public.push_devices','42501')
t('nichts Neues','',C,'"new": []');q(f"insert into public.likes(post,who) values('{p}','{a}')");t('eigener Like zählt nicht','',C,'"new": []')
q(f"insert into public.likes(post,who) values('{p}','{b}');insert into public.likes(post,who,created_at) values('{p}','{c}',clock_timestamp()+interval '1 second');insert into public.messages(author,peer,body) values('{b}','{a}','geheimer Text')")
r=q('set role anon;'+C);ok('zwei Likes zusammen',r,'{"k": "nl", "n": 2, "by": "User_c"}');ok('Nachricht ohne Inhalt',r,'{"k": "nm", "n": 1, "by": "User_b"}');ok('kein Text',str('geheim' in r),'False')
q("update public.likes set created_at=now()-interval '1 minute'");t('kein zweites Mal','',C,'"new": []');t('ausschalten','',f"select public.push_off('{K}')",'');t('danach aus','',C,'"off": true')
for i in range(7): q(f"set role authenticated;set t.uid='{a}';select public.push_on('{str(i)*40}')")
ok('höchstens 5 Handys',q('select count(*) from public.push_devices'),'5')
print('ALLES OK' if not bad else f'{bad} FEHLER');su(f"{P}/pg_ctl -D {D}/db stop -m immediate")
