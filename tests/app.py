"""Kompletter Durchlauf mit drei Handys gegen den nachgebauten Server. Aufruf: python3 tests/app.py [Ordner für Bilder]"""
import sys,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from playwright.sync_api import sync_playwright
from server import Fake
OUT=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else None
bad=0
def ok(name,cond,info=''):
    global bad;bad+=not cond;print('ok    ' if cond else 'FEHLER',name,'' if cond else info)
def wait(g,js,ms=9000):
    # Eigene Schleife, weil die CSP der Seite wait_for_function blockiert
    for _ in range(ms//150):
        try:
            if g.evaluate(f'!!({js})'): return True
        except Exception: pass
        g.wait_for_timeout(150)
    return False
def tab(g,n): g.click(f'nav [data-i={n}]');g.wait_for_timeout(900)
def close(g):
    if g.query_selector('.sheet:not(.out) [data-a=close]'): g.click('.sheet:not(.out) [data-a=close]')
    g.wait_for_timeout(900)
def shot(g,n): OUT and g.screenshot(path=str(OUT/f'e_{n}.png'))
def signup(g,n):
    g.wait_for_selector('#un');g.fill('#un',n);g.check('#c1');g.check('#c2');g.click('#ug');g.wait_for_selector('nav button')
def upload(g,files,text,btn='[data-a=up]'):
    with g.expect_file_chooser() as c: g.click(btn)
    c.value.set_files(files);g.wait_for_selector('#cap');g.fill('#cap',text);g.click('[data-a=post]')
def refresh(g): g.evaluate('Cloud.refresh()');g.wait_for_timeout(700)
with sync_playwright() as p,Fake() as fake:
    b=p.chromium.launch();A,B,C=[fake.phone(b) for _ in range(3)]
    for g,n in ((A,'Lukas_H2r'),(B,'Mika'),(C,'Tarek')): signup(g,n)
    ok('leerer Feed',wait(A,"Cloud.state=='ok'") and 'Noch nichts' in A.inner_text('#m'),A.inner_text('#m'))
    upload(A,[fake.jpg('a.jpg'),fake.jpg('b.jpg')],'Porsche 959');ok('A lädt 2 Bilder hoch',wait(A,'posts.length==1'),A.inner_text('#toast'))
    refresh(B);ok('B sieht den Post',B.locator('.post').count()==1 and 'Lukas_H2r' in B.inner_text('.post') and 'Porsche 959' in B.inner_text('.post'))
    ok('Knöpfe gleich groß',B.evaluate("new Set([...document.querySelectorAll('.post .side button')].map(x=>Math.round(x.offsetWidth))).size")==1);ok('B sieht das Bild wirklich',wait(B,"document.querySelector('.post img').naturalWidth>0"));shot(B,1)
    B.click('.post [data-a=like]');B.wait_for_timeout(500);B.click('.post [data-a=re]');B.wait_for_timeout(500);C.evaluate('Cloud.refresh()');C.wait_for_timeout(600);C.click('.post [data-a=like]');C.wait_for_timeout(500);refresh(A)
    ok('A sieht 2 Likes',A.evaluate('posts[0].data.likes')==2)
    B.click('.post [data-a=com]');B.wait_for_timeout(900);inp=B.locator('.sheet input,.sheet textarea').first;inp.fill('Yo crazy pic <img src=x onerror=alert(1)>');inp.press('Enter');ok('B kommentiert',wait(B,'posts[0].data.cn==1'));shot(B,2);close(B)
    refresh(A);A.click('.post [data-a=com]');ok('A liest den Kommentar',wait(A,"document.querySelector('.sheet').innerText.includes('Yo crazy pic')"));ok('kein eingeschleuster Code',A.locator('.sheet img[src=x]').count()==0);close(A)
    wait(A,"document.querySelector('#bell b')",50000);A.click('#bell');A.wait_for_timeout(1200);n=A.inner_text('.sheet');ok('Benachrichtigungen','Mika' in n and 'Post' in n,n);shot(A,3);close(A)
    with B.expect_file_chooser() as c: B.click('[data-a=kind][data-i=vid]');B.wait_for_timeout(300);B.click('[data-a=up]')
    c.value.set_files(fake.mp4());B.wait_for_selector('#cap');B.fill('#cap','Drift');B.click('[data-a=post]');ok('B lädt ein Video hoch',wait(B,'posts.length==2',15000),B.inner_text('#toast'))
    A.click('[data-a=kind][data-i=vid]');refresh(A);ok('A kann das Video abspielen',wait(A,"document.querySelector('.post video')&&document.querySelector('.post video').readyState>=2"))
    # Suche, Folgen, privater Chat
    def find(g,who):
        tab(g,'feed');g.fill('#se',who);g.wait_for_selector('.prow');g.wait_for_timeout(400);g.click(f'.prow:has-text("{who}")');g.wait_for_timeout(1000)
    find(A,'Mika');A.click('.sheet [data-a=follow]');A.wait_for_timeout(700);shot(A,4);ok('Nachricht erst bei Gegenseitigkeit',fake.sql('select count(*) from follows').strip()=='1' and not A.query_selector('.sheet button:has-text("Nachricht")'));close(A);A.fill('#se','')
    find(B,'Lukas');B.click('.sheet [data-a=follow]');ok('Freunde: Nachricht-Knopf',wait(B,"[...document.querySelectorAll('.sheet button')].some(x=>x.textContent.includes('Nachricht'))"));B.click('.sheet button:has-text("Nachricht")');B.wait_for_selector('#mt')
    B.fill('#mt','geheim 123');B.press('#mt','Enter');B.wait_for_timeout(900);refresh(A);tab(A,'chat');ok('A sieht Mika als Freund','Mika' in A.inner_text('#m'),A.inner_text('#m'));A.click('[data-a=room]:has-text("Mika")');ok('private Nachricht kommt an',wait(A,"document.querySelector('.msgs').innerText.includes('geheim 123')"))
    A.fill('#mt','halb getippt');B.fill('#mt','noch eine');B.press('#mt','Enter');ok('neue Nachricht ohne Tippverlust',wait(A,"document.querySelector('.msgs').innerText.includes('noch eine')") and A.input_value('#mt')=='halb getippt')
    for g in (A,B,C): tab(g,'chat');g.click('[data-a=room]:has-text("Globaler Chat")');g.wait_for_selector('#mt')
    A.fill('#mt','Jo guys');A.press('#mt','Enter');ok('Globaler Chat für alle',all(wait(g,"document.querySelector('.msgs').innerText.includes('Jo guys')") for g in (B,C)));ok('C sieht nichts Privates','geheim' not in C.inner_text('#m'))
    B.set_input_files('#f',[]);
    with B.expect_file_chooser() as c: B.click('[data-a=cattach]')
    c.value.set_files(fake.jpg('c.jpg'));ok('Bild im Chat',wait(A,"[...document.querySelectorAll('.msg img')].some(x=>x.naturalWidth>0)",12000));shot(A,5)
    # Turnier
    tab(A,'rank');upload(A,[fake.jpg('t.jpg',size=(1280,720))] if False else [fake.jpg('t.jpg')],'Offroad','.go');ok('Turnier-Post',wait(A,'posts.some(x=>x.data.comp)'),A.inner_text('#toast'))
    refresh(B);tab(B,'rank');B.wait_for_selector('.turn .post');B.click('.turn [data-a=vup]');B.wait_for_timeout(800);ok('Konto von heute darf nicht voten',fake.sql('select count(*) from votes').strip()=='0');ok('Hinweis dazu','Tag' in B.inner_text('#toast'),B.inner_text('#toast'));ok('Anzeige zurückgesetzt',B.evaluate('posts.find(x=>x.data.comp).data.score')==0)
    fake.sql("update profiles set created_at=now()-interval '2 days'");B.click('.turn [data-a=vup]');B.wait_for_timeout(700);B.click('.turn [data-a=vsup]');B.wait_for_timeout(700);A.wait_for_selector('.turn [data-a=vup]');A.evaluate("document.querySelector('.turn [data-a=vup]').click()");A.wait_for_timeout(500);refresh(A)
    ok('60 Punkte, eigene Stimme zählt nicht',A.evaluate('total()')==60,str(A.evaluate('total()')));tab(A,'rank');ok('Rang Silber','Silber' in A.inner_text('#rc').split('\n')[1] or 'Silber' in A.inner_text('#rc b'),A.inner_text('#rc')[:60]);shot(A,6)
    # Schlechtes Netz
    tab(C,'feed');C.click('[data-a=kind][data-i=shot]') if C.query_selector('[data-a=kind][data-i=shot]') else None;C.wait_for_timeout(500);v=C.evaluate("posts.find(x=>x.data.kind=='shot'&&!x.data.comp).data.likes");fake.offline=True;C.click('.post [data-a=like]');C.wait_for_timeout(900);ok('ohne Netz: Like springt zurück',C.evaluate("posts.find(x=>x.data.kind=='shot'&&!x.data.comp).data.likes")==v);fake.offline=False
    # Eigene und fremde Dinge entfernen
    C.click('.post [data-a=share]');C.wait_for_timeout(900);ok('Teilen-Link führt zur App','invalid' not in C.evaluate("document.querySelector('.sheet a').href"));ok('fremder Post: melden statt löschen','Melden' in C.inner_text('.sheet') and 'Löschen' not in C.inner_text('.sheet'));close(C)
    tab(A,'feed');A.click('[data-a=kind][data-i=shot]');A.wait_for_timeout(500);A.click('.post [data-a=share]');A.wait_for_timeout(900);A.click('.sheet [data-a=del]');A.wait_for_timeout(300);A.click('.sheet [data-a=del]');A.wait_for_timeout(1200);ok('A löscht den Post',fake.sql("select count(*) from posts where caption='Porsche 959'").strip()=='0')
    tab(A,'me');shot(A,7);ok('Profil: Follower',A.inner_text('.stats').replace('\n',' ').count('1')>=2,A.inner_text('.stats'));tab(A,'set');A.click('[data-a=bug]');A.wait_for_timeout(900);ok('Bug-Knopf: Discord','lukas_h2r' in A.inner_text('.sheet'));close(A)
    me=A.evaluate('S.uid');A.click('[data-a=acc][data-i=del]');A.click('[data-a=acc][data-i=del]');A.wait_for_selector('#un',timeout=15000);ok('Konto weg samt Dateien',fake.sql(f"select (select count(*) from profiles where id='{me}')+(select count(*) from storage.objects where name like '{me}%')+(select count(*) from messages where author='{me}')").strip()=='0')
    for g in (A,B,C):
        x=fake.problems(g);ok('keine Fehler im Browser',not x,str(x)[:400])
print('ALLES OK' if not bad else f'{bad} FEHLER')
