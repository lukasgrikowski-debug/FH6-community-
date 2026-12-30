"""Schalter für Benachrichtigungen, Android-Seite nachgebildet. Aufruf: python3 tests/push.py [Ordner]"""
import sys,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from playwright.sync_api import sync_playwright
from server import Fake,ROOT
D=sys.argv[1] if len(sys.argv)>1 else '/tmp';bad=0
STUB="<script>window.FHPush={v:localStorage.getItem('po')=='1',allow:true,isOn(){return this.v},secret(){return 'g'.repeat(64)},off(){this.v=false;localStorage.setItem('po','0')},ask(k,l){window.asked=(window.asked||0)+1;setTimeout(()=>{this.v=this.allow;localStorage.setItem('po',+this.v);Push.answer(this.allow)},50)}}</script>"
def ok(n,x,i=''):
    global bad;bad+=not x;print('ok    ' if x else 'FEHLER',n,'' if x else str(i)[:300])
with sync_playwright() as p,Fake() as fake:
    h=(ROOT/'android/assets/index.html').read_text('utf-8').replace('<script>',STUB+'<script>',1).encode();A=fake.phone(p.chromium.launch(),files={'index.html':h});W=lambda ms=900:A.wait_for_timeout(ms);n=lambda:fake.sql('select count(*) from push_devices').strip()
    A.wait_for_selector('#un');A.fill('#un','Lukas_H2r');A.fill('#up','test-passwort');A.check('#c1');A.check('#c2');A.click('#ug');A.wait_for_selector('nav button');W(7500);ok('fragt einmal von selbst und meldet an',n()=='1' and A.evaluate('asked')==1,n());ok('Hinweis','sind an' in A.inner_text('#toast'))
    A.reload();A.wait_for_selector('nav button');W(7500);ok('fragt nicht nochmal',A.evaluate('window.asked||0')==0)
    A.click('nav [data-i=set]');W();A.evaluate("document.getElementById('push').scrollIntoView()");W();A.screenshot(path=D+'/push.png');A.click('[data-a=push]');W();ok('ausschalten',n()=='0' and 'Einschalten' in A.inner_text('#push'));A.evaluate('FHPush.allow=false');A.click('[data-a=push]');W();ok('blockiert',n()=='0' and 'blockiert' in A.inner_text('#toast'));A.evaluate('FHPush.allow=true');A.click('[data-a=push]');W();ok('wieder an',n()=='1');A.click('[data-a=acc][data-i=out]');A.wait_for_selector('#lk');ok('Abmelden schaltet aus',n()=='0');ok('keine Fehler',not fake.problems(A),fake.problems(A))
print('ALLES OK' if not bad else f'{bad} FEHLER')
