"""PC: ein Dreh, ein Post, immer mittig. Aufruf: python3 tests/pc_scroll.py [Ordner für Bilder]"""
import sys,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from playwright.sync_api import sync_playwright
from server import Fake
D=sys.argv[1] if len(sys.argv)>1 else '/tmp';F=pathlib.Path(__file__).resolve().parent.parent/'android/out/FH6-Community-PC.html';bad=0
def ok(n,x,i=''):
    global bad;bad+=not x;print('ok    ' if x else 'FEHLER',n,'' if x else str(i)[:300])
with sync_playwright() as p,Fake() as fake:
    c=p.chromium.launch().new_context(viewport={'width':1920,'height':1080},locale='de-DE');fake.attach(c);g=c.new_page();g.goto(F.as_uri());g.wait_for_selector('#un');g.fill('#un','PC_Test');g.fill('#up','test-passwort');g.check('#c1');g.check('#c2');g.click('#ug');g.wait_for_selector('nav button');g.click('[data-a=kind][data-i=vid]')
    for i in range(4):
        with g.expect_file_chooser() as fc: g.click('[data-a=up]')
        fc.value.set_files([fake.mp4(f'{i}.mp4',seconds=3,w=1280 if i!=2 else 720,h=720 if i!=2 else 1280)]);g.wait_for_selector('#cap');g.fill('#cap',f'Clip {i}');g.click('[data-a=post]');g.wait_for_timeout(1800)
    P=lambda:g.evaluate("(()=>{const m=$('m').getBoundingClientRect(),l=[...document.querySelectorAll('.post')],o=l.map(e=>{const r=e.querySelector('.bubble').getBoundingClientRect();return Math.round(r.top+r.height/2-m.top-m.height/2)}),i=o.findIndex(x=>Math.abs(x)<3);return [i,i<0?o:0,l.map(e=>+!e.querySelector('video').paused).join('')]})()")
    def at(n,i): g.wait_for_timeout(1100);x=P();ok(n,len(x[2])>i and x[0]==i and x[2][i]=='1' and x[2].count('1')==1,x)
    for _ in range(80):
        if g.evaluate("document.querySelectorAll('.post').length")==4: break
        g.wait_for_timeout(250)
    ok('alle vier Videos da',g.evaluate("document.querySelectorAll('.post').length")==4);g.evaluate("$('m').scrollTop=0");at('erster mittig und läuft',0);g.mouse.move(900,600)
    g.mouse.wheel(0,100);at('ein Dreh = nächstes Video',1);g.screenshot(path=D+'/s_1.png')
    for x in (90,70,50,30,15,6,2): g.mouse.wheel(0,x);g.wait_for_timeout(30)
    at('Touchpad mit Nachlauf = nur eins',2)
    g.mouse.wheel(0,-100);at('zurück',1);g.keyboard.press('ArrowDown');at('Pfeiltaste runter',2);g.keyboard.press('ArrowUp');at('Pfeiltaste hoch',1)
    g.click('.pc-ud [data-u="1"]');at('Knopf runter',2);g.click('.pc-ud [data-u="1"]');at('Knopf runter, letztes',3);ok('unten gesperrt',g.is_disabled('.pc-ud [data-u="1"]'));g.click('.pc-ud [data-u="-1"]');at('Knopf hoch',2)
    g.keyboard.press('ArrowUp');g.wait_for_timeout(150);g.keyboard.press('ArrowUp');at('zweimal schnell',0);ok('oben gesperrt',g.is_disabled('.pc-ud [data-u="-1"]'))
    g.evaluate("$('m').scrollTop=700");at('Leiste gezogen rastet ein',1);g.keyboard.press('ArrowUp');g.wait_for_timeout(900)
    g.click('#se');g.keyboard.press('ArrowDown');at('im Suchfeld kein Springen',0);g.evaluate('document.activeElement.blur()');g.keyboard.press('ArrowDown');g.wait_for_timeout(900);g.evaluate('Cloud.refresh()');at('Neuladen springt nicht',1)
    for w in (60,200,400): g.evaluate("$('m').scrollTop=0");g.wait_for_timeout(500);g.keyboard.press('ArrowDown');g.wait_for_timeout(w);g.evaluate('view()');at(f'Neuzeichnen nach {w} ms im Scrollen',1)
    v=g.evaluate("document.querySelectorAll('.post')[1].querySelector('.side').id")
    fake.sql("insert into posts(author,kind,caption,media,thumb) select author,kind,'neu',media,thumb from posts limit 1")
    g.evaluate('Cloud.refresh()');at('neuer Post oben, Video bleibt stehen',2);ok('dasselbe Video',g.evaluate("document.querySelectorAll('.post')[2].querySelector('.side').id")==v);fake.sql("delete from posts where caption='neu'");g.evaluate('Cloud.refresh()');at('danach auch',1)
    g.set_viewport_size({'width':1366,'height':768});at('kleineres Fenster bleibt mittig',1);g.screenshot(path=D+'/s_2.png');g.click('nav [data-i=chat]');g.wait_for_timeout(700);ok('Pfeile nur auf Startseite',not g.is_visible('.pc-ud'));ok('keine Fehler',not fake.problems(g),fake.problems(g))
print('ALLES OK' if not bad else f'{bad} FEHLER')
