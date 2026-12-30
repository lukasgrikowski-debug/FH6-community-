"""PC-Datei als lokale Datei im Browser, zusammen mit einem Handy. Aufruf: python3 tests/pc.py [Ordner für Bilder]"""
import sys,pathlib,tempfile
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from playwright.sync_api import sync_playwright
from server import Fake
D=sys.argv[1] if len(sys.argv)>1 else '/tmp';F=pathlib.Path(__file__).resolve().parent.parent/'android/out/FH6-Community-PC.html';bad=0
def ok(n,x,i=''):
    global bad;bad+=not x;print('ok    ' if x else 'FEHLER',n,'' if x else str(i)[:300])
with sync_playwright() as p,Fake() as fake:
    b=p.chromium.launch();prof=tempfile.mkdtemp()
    def pc():
        c=p.chromium.launch_persistent_context(prof,viewport={'width':1366,'height':768},locale='de-DE');fake.attach(c);g=c.new_page();g.goto(F.as_uri());return c,g
    def join(g,n): g.wait_for_selector('#un');g.fill('#un',n);g.fill('#up','test-passwort');g.check('#c1');g.check('#c2');g.click('#ug');g.wait_for_selector('nav button')
    H=fake.phone(b);join(H,'Lukas_H2r');c,g=pc();g.wait_for_selector('#un');g.screenshot(path=D+'/pc_1.png')
    g.click('a[href="datenschutz.html"]');g.wait_for_timeout(400);ok('Datenschutz im Fenster','Welche Daten' in g.inner_text('.pc-doc'));g.click('.pc-x');join(g,'PC_Kollege');ok('Anmeldung am PC',True)
    def up(x,fs):
        with x.expect_file_chooser() as fc: x.click('[data-a=up]')
        fc.value.set_files(fs);x.wait_for_selector('#cap');x.click('[data-a=post]');x.wait_for_timeout(3000)
    up(H,[fake.jpg('a.jpg'),fake.jpg('b.jpg',color=(20,90,200))]);g.evaluate('Cloud.refresh()');g.wait_for_timeout(1500);ok('PC sieht Handy-Post',g.evaluate("document.querySelector('.post img')?.naturalWidth>0"))
    g.hover('.post .pics');g.wait_for_selector('.pc-go.r');g.click('.pc-go.r');g.wait_for_timeout(1000);ok('mit Maus blättern',g.evaluate("document.querySelector('.pics').scrollLeft>50"));g.screenshot(path=D+'/pc_2.png')
    g.click('.post [data-a=like]');g.wait_for_timeout(800);ok('Like kommt an',fake.sql('select count(*) from likes').strip()=='1')
    g.click('[data-a=kind][data-i=vid]');up(g,[fake.mp4('v.mp4')]);ok('Video vom PC',fake.sql("select count(*) from posts where kind='vid'").strip()=='1',g.inner_text('#toast'))
    g.click('nav [data-i=chat]');g.click('.croom');g.wait_for_selector('#mt');g.fill('#mt','Hallo vom PC');g.press('#mt','Enter');g.wait_for_timeout(1500);ok('Chat mit Enter',fake.sql('select body from messages').strip()=='Hallo vom PC')
    g.click('nav [data-i=feed]');g.click('[data-a=kind][data-i=shot]');g.wait_for_timeout(800);g.click('.post .side [data-a=prof], .post [data-a=prof]');g.wait_for_timeout(1500);g.screenshot(path=D+'/pc_3.png');ok('Profilseite',g.evaluate("!!user"));g.keyboard.press('Escape');g.wait_for_timeout(900);ok('Escape geht zurück',g.evaluate("!user"))
    ok('keine Fehler',not fake.problems(g),fake.problems(g));c.close();c,g=pc();g.wait_for_selector('nav button');ok('nach Neustart noch angemeldet',g.evaluate('S.name')=='PC_Kollege');c.close()
print('ALLES OK' if not bad else f'{bad} FEHLER')
