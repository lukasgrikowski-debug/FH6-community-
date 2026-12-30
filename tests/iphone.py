"""Web-App in echter Safari-Technik (WebKitGTK) mit iPhone-Kennung. Braucht webkit2gtk-driver, xvfb, selenium. Aufruf: xvfb-run python3 tests/iphone.py [Ordner]"""
import sys,pathlib,threading,time,mimetypes,re
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from selenium import webdriver
from selenium.webdriver.webkitgtk.options import Options
from selenium.webdriver.webkitgtk.service import Service
from server import Fake
D=sys.argv[1] if len(sys.argv)>1 else '/tmp';W=pathlib.Path(__file__).resolve().parent.parent/'android/out/web';bad=0;L='http://localhost:8099';SB='https://goqatddksjrfcwadyoft.supabase.co'
UA="Object.defineProperty(navigator,'userAgent',{value:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)'});window.E=[];addEventListener('error',e=>E.push(e.message));addEventListener('unhandledrejection',e=>E.push('P '+e.reason));document.addEventListener('securitypolicyviolation',e=>E.push('CSP '+e.violatedDirective+' '+e.blockedURI));"
def ok(n,x,i=''):
    global bad;bad+=not x;print('ok    ' if x else 'FEHLER',n,'' if x else str(i)[:300],flush=True)
with Fake() as fake:
    lock=threading.Lock()
    class H(BaseHTTPRequestHandler):
        def log_message(self,*a): pass
        def go(self):
            b=self.rfile.read(int(self.headers.get('content-length') or 0));p=self.path.split('?')[0]
            if re.match('/(rest|auth|storage)/',p):
                with lock: r=fake.answer(self.command,SB+self.path,{k.lower():v for k,v in self.headers.items()},b)
                s,b,h=r.status,r.body,{**({'content-type':r.type} if r.body or r.status not in (201,204) else {}),**r.headers}
            else:
                f=W/(p.lstrip('/') or 'index.html');s,h,b=(200,{'content-type':mimetypes.guess_type(f.name)[0] or 'text/plain'},f.read_bytes()) if f.is_file() else (404,{},b'')
                if f.name=='index.html': b=b.replace(SB.encode(),L.encode()).replace(b'<script>',b'<script>'+UA.encode()+b'</script><script>',1)
            b=b.encode() if isinstance(b,str) else b or b''
            self.send_response(s);[self.send_header(k,v) for k,v in h.items() if k.lower() not in ('content-length','connection')];self.send_header('content-length',str(len(b)));self.end_headers()
            if self.command!='HEAD': self.wfile.write(b)
        do_GET=do_POST=do_PATCH=do_DELETE=do_PUT=do_HEAD=do_OPTIONS=go
    threading.Thread(target=ThreadingHTTPServer(('localhost',8099),H).serve_forever,daemon=True).start()
    o=Options();o.binary_location='/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';o.add_argument('--automation')
    g=webdriver.WebKitGTK(options=o,service=Service('/usr/bin/WebKitWebDriver'));g.set_window_size(430,900);J=lambda s:g.execute_script('return '+s);q=lambda s:J(f"!!document.querySelector({s!r})")
    def wait(s,n=60):
        for _ in range(n):
            if J(s): return True
            time.sleep(.25)
        return False
    click=lambda s:(g.execute_script(f"document.querySelector({s!r}).click()"),time.sleep(.8));shot=lambda n:g.save_screenshot(f'{D}/i_{n}.png')
    def fill(s,v): g.find_element('css selector',s).send_keys(v)
    try:
        g.get(L+'/');ok('Anleitung zum Installieren',wait("!!document.querySelector('#ios')") and 'Home' in J("document.querySelector('#ios').innerText"));time.sleep(.5);shot(1);click('#ios button');ok('weiter zur Anmeldung',wait("!!document.querySelector('#un')"));shot(2)
        fill('#un','iPhone_Tim');fill('#up','test-passwort');click('#c1');click('#c2');time.sleep(.5);click('#ug');ok('Konto erstellt',wait("!!document.querySelector('nav button')"),J("document.body.innerText")[:200]);ok('Passwort gespeichert',fake.sql("select count(*) from auth.users where encrypted_password<>''").strip()=='1')
        def up(f,t):
            g.execute_script("document.getElementById('f').click=()=>{}");click('[data-a=up]');g.execute_script("document.getElementById('f').hidden=false");g.find_element('id','f').send_keys(str(f));g.execute_script("document.getElementById('f').hidden=true");ok('Vorschau '+t,wait("!!document.querySelector('#cap')"),J('E'));fill('#cap',t);click('[data-a=post]');return wait("!!document.querySelector('.post')",80)
        ok('Bild hochgeladen',up(fake.jpg('a.jpg'),'Vom iPhone'),J("document.querySelector('#toast').innerText"));ok('Bild sichtbar',wait("document.querySelector('.post img')?.naturalWidth>0"));click('.post [data-a=like]');time.sleep(.5);ok('Like',fake.sql('select count(*) from likes').strip()=='1');shot(3)
        click('.post [data-a=full]');ok('Vollbild füllt den Schirm',J("(()=>{const r=document.querySelector('.post.fs').getBoundingClientRect();return r.width>=innerWidth-1&&r.height>=innerHeight-1})()"));click('.post [data-a=full]')
        click('.post [data-a=com]');fill('#com-i','Stark');click('[data-a=comsend]');ok('Kommentar',wait("!!document.querySelector('.com-r')"));shot(4);click('.sheet [data-a=close]')
        click('nav [data-i=chat]');click('.croom');wait("!!document.querySelector('#mt')");fill('#mt','Hallo vom iPhone');click('[data-a=msend]');time.sleep(1);ok('Chat',fake.sql('select body from messages').strip()=='Hallo vom iPhone');shot(5)
        for t in ('rank','me','set'): click(f'nav [data-i={t}]');shot(t)
        ok('nichts breiter als der Schirm',J('document.documentElement.scrollWidth<=innerWidth'))
        g.refresh();ok('nach Neustart angemeldet, ohne Anleitung',wait("!!document.querySelector('nav button')") and not q('#ios'));ok('keine Fehler',not J('E') and not fake.crashes,[J('E'),fake.crashes]);print('Technik: VideoEncoder',J("typeof VideoEncoder"),'| Bildschirm',J('innerWidth'),J('innerHeight'))
    finally: g.quit()
print('ALLES OK' if not bad else f'{bad} FEHLER')
