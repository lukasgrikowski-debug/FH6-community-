"""Ein Konto auf Handy und PC. Aufruf: python3 tests/geraete.py [Ordner für Bilder]"""
import sys,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from playwright.sync_api import sync_playwright
from server import Fake
D=sys.argv[1] if len(sys.argv)>1 else '/tmp';F=pathlib.Path(__file__).resolve().parent.parent/'android/out/FH6-Community-PC.html';bad=0
def ok(n,x,i=''):
    global bad;bad+=not x;print('ok    ' if x else 'FEHLER',n,'' if x else str(i)[:300])
with sync_playwright() as p,Fake() as fake:
    b=p.chromium.launch();A=fake.phone(b);W=lambda g,ms=1000:g.wait_for_timeout(ms);T=lambda g:g.inner_text('#toast')
    A.wait_for_selector('#un');A.fill('#un','Lukas_H2r');A.check('#c1');A.check('#c2');A.click('#ug');A.wait_for_selector('nav button');fake.sql((F.parent.parent.parent/'supabase/03_admin.sql').read_text())
    A.evaluate("S.bio='Vom Handy';S.pic=(()=>{const c=document.createElement('canvas');c.width=c.height=200;const x=c.getContext('2d');x.fillStyle='#0a0';x.fillRect(0,0,200,200);return c.toDataURL('image/jpeg')})();save()");W(A,5000)
    A.click('nav [data-i=set]');W(A);A.click('[data-a=lgset]');W(A);A.screenshot(path=D+'/g_1.png');A.fill('#lg1','kurz');A.click('[data-a=lgsave]');W(A,300);ok('zu kurz','10 bis' in T(A));A.fill('#lg1','mein-pc-passwort');A.fill('#lg2','mein-pc-passwort');A.click('[data-a=lgsave]');W(A);ok('gespeichert','Gespeichert' in T(A),T(A));ok('nirgends im Klartext','mein-pc' not in A.evaluate('JSON.stringify(localStorage)'))
    c=b.new_context(viewport={'width':1920,'height':1080},locale='de-DE');fake.attach(c);g=c.new_page();g.goto(F.as_uri());g.wait_for_selector('#lk');g.screenshot(path=D+'/g_2.png');g.click('#lk');g.wait_for_selector('#ln');g.screenshot(path=D+'/g_3.png')
    g.fill('#ln','lukas_h2r');g.fill('#lp','falsches-pw');g.click('#lg');W(g);ok('falsches Passwort','stimmt nicht' in g.inner_text('#hint'),g.inner_text('#hint'));g.fill('#ln','Gibtsnicht');g.click('#lg');W(g);ok('unbekannter Name gleich','stimmt nicht' in g.inner_text('#hint'))
    g.fill('#ln','lukas_h2r');g.fill('#lp','mein-pc-passwort');g.press('#lp','Enter');g.wait_for_selector('nav button');W(g,4500);ok('gleiches Konto am PC',g.evaluate("[S.uid,S.name,S.bio]")==A.evaluate("[S.uid,'Lukas_H2r','Vom Handy']"),g.evaluate("[S.uid,S.name,S.bio]"));ok('Profilbild auch',g.evaluate("S.pic.startsWith('data:image/jpeg')"))
    ok('nur ein Profil',fake.sql('select count(*) from profiles').strip()=='1');g.click('nav [data-i=set]');W(g,1500);ok('Admin-Knopf am PC',g.query_selector('.adm-b'));g.click('.adm-b');W(g);g.fill('#adm-1','geheim-123');g.fill('#adm-2','geheim-123');g.click('.adm-go');W(g,1500);ok('Admin am PC',g.evaluate('Admin.on()'));A.reload();A.wait_for_selector('nav button');W(A,4500);ok('dann auch am Handy',A.evaluate('Admin.on()'))
    A.evaluate("S.pic=(()=>{const c=document.createElement('canvas');c.width=c.height=200;const x=c.getContext('2d');x.fillStyle='#00a';x.fillRect(0,0,200,200);return c.toDataURL('image/jpeg')})();save()");W(A,5000);old=g.evaluate('S.pic');g.reload();g.wait_for_selector('nav button');W(g,2500);ok('neues Bild kommt am PC an',g.evaluate('S.pic')!=old and g.evaluate("S.pic")==fake.sql('select avatar from profiles').strip())
    fake.expire();A.evaluate('Cloud.refresh()');g.evaluate('Cloud.refresh()');W(A,1500);ok('beide bleiben angemeldet',A.evaluate('Cloud.state')=='ok' and g.evaluate('Cloud.state')=='ok')
    g.click('nav [data-i=set]');W(g);g.evaluate("sheet='';drawSheet()");W(g);g.click('[data-a=acc][data-i=out]');g.wait_for_selector('#lk');ok('Abmelden am PC',True);A.evaluate('Cloud.refresh()');W(A);ok('Handy bleibt drin',A.evaluate('Cloud.state')=='ok');ok('keine Fehler',not fake.problems(A,g),fake.problems(A,g))
print('ALLES OK' if not bad else f'{bad} FEHLER')
