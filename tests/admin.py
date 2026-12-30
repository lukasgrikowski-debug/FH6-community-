"""Admin-Bereich mit zwei Handys. Aufruf: python3 tests/admin.py [Ordner für Bilder]"""
import sys,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from playwright.sync_api import sync_playwright
from server import Fake
D=sys.argv[1] if len(sys.argv)>1 else '/tmp';bad=0
def ok(n,x,i=''):
    global bad;bad+=not x;print('ok    ' if x else 'FEHLER',n,'' if x else str(i)[:300])
with sync_playwright() as p,Fake() as fake:
    b=p.chromium.launch();P=[]
    for n in ('Lukas_H2r','Mika'):
        A=fake.phone(b);A.wait_for_selector('#un');A.fill('#un',n);A.fill('#up','test-passwort');A.check('#c1');A.check('#c2');A.click('#ug');A.wait_for_selector('nav button');P.append(A)
    A,B=P;fake.sql((pathlib.Path(__file__).parent.parent/'supabase/03_admin.sql').read_text());fake.sql("update public.profiles set created_at=now()-interval '2 days'")
    W=lambda g,ms=900:g.wait_for_timeout(ms);tab=lambda g,i:(g.click(f'nav [data-i={i}]'),W(g,1200))
    with B.expect_file_chooser() as c: B.click('[data-a=up]')
    c.value.set_files([fake.jpg('a.jpg')]);B.wait_for_selector('#cap');B.fill('#cap','<b>Mist</b>');B.click('[data-a=post]');W(B,3000);pid=fake.sql('select id from public.posts').strip()
    A.evaluate("Cloud.refresh()");W(A);A.evaluate(f"Cloud.rpc;Cloud.req('/rest/v1/reports',{{method:'POST',body:{{kind:'post',target:'{pid}'}},prefer:'return=minimal'}})");W(A)
    tab(B,'set');ok('Mika sieht keinen Admin-Knopf',not B.query_selector('.adm-b'));tab(A,'set');ok('Lukas sieht den Knopf',A.query_selector('.adm-b'));A.evaluate("$('m').scrollTop=9999");W(A);A.screenshot(path=D+'/a_1.png')
    A.click('.adm-b');W(A);A.screenshot(path=D+'/a_2.png');T=lambda:A.inner_text('#toast')
    A.fill('#adm-1','kurz');A.click('.adm-go');W(A,300);ok('zu kurz','8 bis' in T(),T());A.fill('#adm-1','geheim-123');A.fill('#adm-2','geheim-124');A.click('.adm-go');W(A,300);ok('verschieden','verschieden' in T(),T())
    A.fill('#adm-2','geheim-123');A.click('.adm-go');W(A,2500);x=A.inner_text('.sheet');ok('Panel offen','Zuletzt beigetreten' in x and x.count('Mika')>=2 and 'Mitglieder' in x,x);ok('Meldung als Text','<b>Mist</b>' in x);ok('Bild geladen',A.evaluate("document.querySelector('.adm-r img')?.naturalWidth>0"));ok('Avatare rund',A.evaluate("[...document.querySelectorAll('.adm .av')].every(e=>e.offsetWidth==e.offsetHeight)"));A.screenshot(path=D+'/a_3.png')
    ok('Passwort nirgends gespeichert','geheim-123' not in A.evaluate('JSON.stringify(localStorage)+JSON.stringify(S)'))
    A.click('[data-a=admdel]');W(A,300);ok('fragt nach',fake.sql('select count(*) from public.posts').strip()=='1');A.click('[data-a=admdel]');W(A,1500);ok('Post samt Dateien weg',fake.sql('select (select count(*) from public.posts)+(select count(*) from storage.objects)').strip()=='0',fake.sql('select name from storage.objects'));ok('Meldung weg','Keine offenen' in A.inner_text('.sheet'));B.evaluate('Cloud.refresh()');W(B);ok('bei Mika auch weg',B.evaluate('posts.length')==0)
    A.click('.adm .prow:has-text("Mika")');W(A,1500);ok('Profil öffnen',A.query_selector('#m [data-a=follow]'));ok('Admin-Fenster zu',not A.query_selector('.adm'))
    # Überall löschen, ohne das Passwort nochmal einzugeben
    for f in ('b.jpg','c.jpg'):
        tab(B,'feed')
        with B.expect_file_chooser() as c: B.click('[data-a=up]')
        c.value.set_files([fake.jpg(f)]);B.wait_for_selector('#cap');B.fill('#cap',f);B.click('[data-a=post]');W(B,2500)
    pid=fake.sql("select id from public.posts where caption='b.jpg'").strip()
    fake.sql(f"insert into public.comments(post,author,body) select '{pid}',id,'fies' from public.profiles where username='Mika';insert into public.messages(author,body) select id,'fiese Nachricht' from public.profiles where username='Mika'")
    A.reload();A.wait_for_selector('nav button');W(A,5500);ok('nach Neustart noch Admin',A.evaluate('Admin.on()'));tab(A,'feed');ok('Knopf an fremden Posts',A.locator('.post .adm-k').count()==2,A.locator('.post .adm-k').count());A.screenshot(path=D+'/a_4.png')
    B.evaluate('Cloud.refresh()');W(B);ok('Mika hat keinen',B.locator('.adm-k').count()==0)
    A.evaluate(f"Actions.com('{pid}')");W(A);A.click('.com-r .adm-k');A.click('.com-r .adm-k');W(A,1200);ok('Kommentar weg',fake.sql('select count(*) from public.comments').strip()=='0' and not A.query_selector('.com-r'));A.click('.sheet [data-a=close]');W(A)
    A.click('.post .adm-k');W(A,200);ok('fragt erst nach',fake.sql('select count(*) from public.posts').strip()=='2');A.click('.post .adm-k');W(A,1500);ok('Post weg',fake.sql('select count(*) from public.posts').strip()=='1' and A.evaluate('posts.length')==1)
    A.evaluate("Actions.prof(posts[0].data.author)");W(A,1500);A.click('#gw figure');W(A);A.click('.post .adm-k');A.click('.post .adm-k');W(A,1500);ok('auch auf der Profilseite, Dateien weg',fake.sql('select (select count(*) from public.posts)+(select count(*) from storage.objects)').strip()=='0')
    tab(A,'chat');A.click('.croom');W(A,1200);A.click('[data-a=chat_menu]');W(A);A.click('.sheet .adm-k');A.click('.sheet .adm-k');W(A,1200);ok('Nachricht weg',fake.sql('select count(*) from public.messages').strip()=='0' and 'fiese' not in A.inner_text('#m'))
    tab(A,'set');A.click('.adm-b');W(A,1500);ok('Bereich öffnet direkt',A.query_selector('.adm-s'));A.click('.adm-e');W(A,1500);ok('Admin-Modus beendet',not A.evaluate('Admin.on()'))
    A.click('.adm-b');W(A);ok('fragt danach neu',A.query_selector('#adm-1') and not A.query_selector('#adm-2'));A.fill('#adm-1','falsch-123');A.press('#adm-1','Enter');W(A);ok('falsches Passwort','stimmt nicht' in T(),T());A.fill('#adm-1','geheim-123');A.press('#adm-1','Enter');W(A,1500);ok('Enter öffnet',A.query_selector('.adm-s'))
    for g in P: ok('keine Fehler im Browser',not fake.problems(g),fake.problems(g))
print('ALLES OK' if not bad else f'{bad} FEHLER')
