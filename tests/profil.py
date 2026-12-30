import sys,pathlib,re
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from playwright.sync_api import sync_playwright
from server import Fake
D=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else '/tmp');bad=0
def ok(n,c,i=''):
    global bad;bad+=not c;print('ok    ' if c else 'FEHLER',n,'' if c else str(i)[:300],flush=True)
def wait(g,js,ms=9000):
    for _ in range(ms//100):
        try:
            if g.evaluate(f'!!({js})'):return True
        except Exception:pass
        g.wait_for_timeout(100)
    return False
def shot(g,n):g.screenshot(path=str(D/f'{n}.png'))
def signup(g,n):
    g.wait_for_selector('#un');g.fill('#un',n);g.fill('#up','test-passwort');g.check('#c1');g.check('#c2');g.click('#ug');g.wait_for_selector('nav button')
def up(g,files,text,btn='[data-a=up]'):
    n=g.evaluate('posts.length')
    with g.expect_file_chooser() as c:g.click(btn)
    c.value.set_files(files);g.wait_for_selector('#cap');g.fill('#cap',text);g.click('[data-a=post]');assert wait(g,f'posts.length=={n+1}',20000),g.inner_text('#toast')
def find(g,w):
    g.fill('#se',w);g.wait_for_selector(f'.prow:has-text("{w}")');g.wait_for_timeout(300);g.click(f'.prow:has-text("{w}")');g.wait_for_timeout(1500)
Y="document.querySelector('#m').scrollTop"
with sync_playwright() as p,Fake() as fake:
    b=p.chromium.launch();A,B,C=[fake.phone(b) for _ in range(3)]
    for g,n in((A,'Lukas_H2r'),(B,'Mika'),(C,'Tarek')):signup(g,n)
    cols=[(200,40,60),(30,120,200),(30,160,90),(180,120,20),(120,40,170)]
    for i in range(5):up(B,[fake.jpg(f'p{i}.jpg',color=cols[i],w=640,h=480+i*120)]+([fake.jpg('z.jpg')] if i==1 else []),f'Runde {i}')
    B.click('[data-a=kind][data-i=vid]');up(B,fake.mp4(seconds=6),'Drift');
    ban=B.evaluate("(()=>{const c=document.createElement('canvas');c.width=800;c.height=400;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,800,400);g.addColorStop(0,'#ff7a00');g.addColorStop(1,'#1b2cff');x.fillStyle=g;x.fillRect(0,0,800,400);x.fillStyle='#fff';x.font='90px sans-serif';x.fillText('BANNER',200,200);return c.toDataURL('image/jpeg',.8)})()")
    B.evaluate("([b])=>{S.bio='Drift & JDM <b>x</b>';S.status='Touge bei Nacht';S.car='Nissan Silvia S15';S.frame='varg';S.banner=b;const c=document.createElement('canvas');c.width=c.height=300;const x=c.getContext('2d');x.fillStyle='#25c';x.fillRect(0,0,300,300);x.fillStyle='#fd0';x.beginPath();x.arc(150,150,90,0,7);x.fill();S.pic=c.toDataURL('image/jpeg',.9);save()}",[ban])
    B.click('nav [data-i=me]');B.wait_for_timeout(5000)
    me=B.evaluate('S.uid')
    if not fake.sql(f"select banner from profiles where id='{me}'").strip():print('   (Banner lädt die App noch nicht hoch, setze es per SQL)');fake.sql(f"update profiles set banner='{ban}' where id='{me}'")
    A.evaluate('Cloud.refresh()');A.wait_for_timeout(800)
    A.click('[data-a=kind][data-i=shot]');A.wait_for_timeout(500);A.evaluate("$('m').scrollTop=700");A.wait_for_timeout(500);y0=A.evaluate(Y)
    find(A,'Mika');ok('Seite offen, kein Fenster',A.evaluate("user")==me and not A.query_selector('.sheet'));ok('Posts da',wait(A,"document.querySelectorAll('#m .th').length==6"),A.inner_text('#m'))
    ok('kein Code aus Bio',A.locator('#m .bio b').count()==0);shot(A,'fremd');shot(B,'eigen')
    ok('Suche weg',A.evaluate("$('se').hidden&&$('res').hidden"));ok('keine Stifte/privaten Reiter',A.locator('#m .pen,#m [data-a=grid],#m [data-a=pedit]').count()==0)
    q="(()=>{const r=s=>{const e=document.querySelector('#m '+s);if(!e)return null;const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(Math.round)};return ['.ban','.ptop .av','.say','.nm h2','.sub','.bio','.ped','.stats','.gtabs','.grid'].map(s=>[s,r(s)])})()"
    ga,gb=A.evaluate(q),B.evaluate(q);print('   fremd',ga);print('   eigen',gb)
    # Folgen
    ok('kein Nachricht-Knopf',A.locator('[data-a=profmsg]').count()==0)
    fw="document.querySelectorAll('#m .stats b')[1].textContent"
    fake.delay_ms=500;A.evaluate("document.querySelector('#m [data-a=follow]').click()")
    ok('sofort Gefolgt und 1',A.evaluate("document.querySelector('#m [data-a=follow]').textContent")=='Gefolgt' and A.evaluate(fw)=='1',A.evaluate(fw));A.wait_for_timeout(2500);fake.delay_ms=0
    ok('bleibt 1',A.evaluate(fw)=='1' and fake.sql('select count(*) from follows')=='1')
    fake.offline=True;A.click('#m [data-a=follow]');ok('ohne Netz: springt zurück',wait(A,"!pfBusy.size") and A.evaluate(fw)=='1' and A.evaluate("document.querySelector('#m [data-a=follow]').textContent")=='Gefolgt' and A.evaluate("!$('toast').hidden"),A.evaluate(fw));fake.offline=False
    A.evaluate("window.R=Cloud.req;Cloud.req=()=>{throw 1};0");A.click('#m [data-a=follow]');A.wait_for_timeout(200);ok('Absturz: pfBusy frei',A.evaluate('pfBusy.size')==0 and A.evaluate(fw)=='1');A.evaluate('Cloud.req=R;0')
    A.click('#m [data-a=follow]');wait(A,"!pfBusy.size");A.wait_for_timeout(600);ok('entfolgt',fake.sql('select count(*) from follows')=='0' and A.evaluate(fw)=='0')
    A.click('#m [data-a=follow]');A.wait_for_timeout(600);fake.sql(f"insert into follows(who,target) select '{me}',id from profiles where username='Lukas_H2r'")
    # Neu laden stört nicht
    A.evaluate("window.K=document.querySelector('#m .ptop .fr');window.G=document.querySelector('#m .grid');$('m').scrollTop=150");A.evaluate('Cloud.refresh()');A.wait_for_timeout(900);A.evaluate('view()')
    ok('Neuladen: Rahmen, Raster, Scroll bleiben',A.evaluate("K.isConnected&&G.isConnected")and A.evaluate(Y)==150,A.evaluate(Y));ok('Nachricht bei Gegenseitigkeit',A.locator('#m [data-a=profmsg]').count()==1);shot(A,'freund')
    # Post groß
    ids=A.evaluate("[...document.querySelectorAll('#m .th')].map(x=>x.dataset.i)");A.evaluate("document.querySelector('#m .th:nth-child(4)').click()");A.wait_for_timeout(2000)
    top="Math.round(document.getElementById('s'+pfPost).closest('.post').getBoundingClientRect().top-$('m').getBoundingClientRect().top)"
    ok('Post groß an der Stelle',A.locator('#m .post').count()==6 and abs(A.evaluate(top))<8,(A.evaluate(top),A.evaluate(Y)));shot(A,'post')
    i=ids[3];A.click(f'#s{i} [data-a=like]' if not i[0].isdigit() else f'[id="s{i}"] [data-a=like]');A.wait_for_timeout(500);ok('Like geht',fake.sql('select count(*) from likes')=='1' and '1' in A.inner_text(f'[id="s{i}"] [data-a=like]'))
    y=A.evaluate(Y);A.evaluate("window.K=document.querySelectorAll('#m .post')[3]");A.evaluate('Cloud.refresh()');A.wait_for_timeout(800);A.evaluate('view()');ok('Neuladen im Post',A.evaluate('K.isConnected') and abs(A.evaluate(Y)-y)<2)
    A.click(f'[id="s{i}"] [data-a=com]');A.wait_for_timeout(700);ok('Kommentare',A.locator('.sheet #com-i').count()==1);ok('Zurück-Taste: Fenster',A.evaluate('appBack()') and A.evaluate('pfPost')==i);A.wait_for_timeout(800)
    ok('Zurück-Taste: Post',A.evaluate('appBack()') and A.evaluate("user&&!pfPost"));A.wait_for_timeout(400);ok('Raster-Scroll zurück',abs(A.evaluate(Y)-150)<3,A.evaluate(Y))
    A.click(f'#m .th[data-i="{ids[0]}"]');A.wait_for_timeout(1500);ok('Video läuft',wait(A,"!document.querySelector('#m .post video').paused"));A.wait_for_timeout(700);t0=A.evaluate("document.querySelector('#m .post video').currentTime");A.evaluate("window.V=document.querySelector('#m .post video')");A.evaluate('Cloud.refresh()');A.wait_for_timeout(700);A.evaluate('view()');ok('Video läuft weiter',A.evaluate('V.isConnected&&!V.paused&&V.currentTime')>t0);shot(A,'video');A.click('#pf-back');A.wait_for_timeout(700)
    # Zurück zur Suche
    ok('Zurück-Taste: Seite',A.evaluate('appBack()'));A.wait_for_timeout(700);ok('Suche wieder da',A.input_value('#se')=='Mika' and A.is_visible('.prow') and not A.evaluate('user'));shot(A,'zurueck');A.wait_for_timeout(1200)
    A.fill('#se','');ok('Feed-Scroll',abs(A.evaluate(Y)-y0)<30,(A.evaluate(Y),y0));ok('Zurück-Taste: nichts mehr',A.evaluate('appBack()')==False)
    # aus Feed, Avatar im Kommentar, Kette, Benachrichtigung
    A.evaluate("$('m').scrollTop=600");A.wait_for_timeout(600);tt="[...document.querySelectorAll('.post')].map(e=>Math.round(e.getBoundingClientRect().top)).find(x=>x>-200)";f0=A.evaluate(tt);A.evaluate("[...document.querySelectorAll('.post [data-a=prof]')].find(e=>e.getBoundingClientRect().top>150).click()");A.wait_for_timeout(1500);ok('Name am Post',A.evaluate('user')==me);A.click('#pf-back');A.wait_for_timeout(1800);ok('Feed wieder an der Stelle',abs(A.evaluate(tt)-f0)<4,(A.evaluate(tt),f0))
    fake.sql(f"insert into comments(post,author,body) select '{i}',id,'Stark!' from profiles where username='Tarek'")
    A.evaluate(f"sheet='com:{i}';drawSheet()");A.wait_for_selector('.com-a');A.wait_for_timeout(900);A.click('.com-a');A.wait_for_timeout(1500);ok('Leeres Profil','Noch keine Posts' in A.inner_text('#m') and 'Tarek' in A.inner_text('#m'),A.inner_text('#m'));shot(A,'leer')
    A.click('#pf-back');A.wait_for_timeout(900);ok('Kommentare wieder offen',A.locator('.com-r').count()==1);A.evaluate("sheet='';drawSheet()")
    A.evaluate(f"Actions.prof('{me}')");A.wait_for_timeout(900);A.evaluate("$('m').scrollTop=120");A.evaluate(f"Actions.pfopen('{i}')");A.wait_for_timeout(500);A.evaluate(f"sheet='com:{i}';drawSheet()");A.wait_for_selector('.com-a');A.wait_for_timeout(900);A.click('.com-a');A.wait_for_timeout(900);ok('Kette: C über B',A.inner_text('#m h2')=='Tarek')
    A.click('#pf-back');A.wait_for_timeout(500);ok('zurück zum Post von B',A.evaluate('pfPost')==i and A.locator('#m .post').count()==6);A.evaluate('appBack();appBack()');A.wait_for_timeout(600);ok('Raster von B',A.inner_text('#m h2')=='Mika' and A.locator('#m .th').count()==6 and abs(A.evaluate(Y)-120)<3)
    A.click('nav [data-i=feed]');A.wait_for_timeout(600);ok('Tab-Leiste verlässt Seite',A.evaluate("!user&&!pfStack.length&&!Cloud.visit&&!$('pf-back')&&!!$('top')&&!$('se').hidden"))
    A.click('nav [data-i=feed]')
    # Nur im Profil bekannter Post
    A.evaluate(f"posts=posts.filter(x=>x.data.id!='{i}');window.F=Cloud.refresh;Cloud.refresh=async()=>true;0");A.evaluate(f"Actions.prof('{me}')");wait(A,"document.querySelectorAll('#m .th').length==6");A.click(f'.th[data-i="{i}"]');A.wait_for_timeout(1200);ok('Post ohne Feed',A.evaluate(top)<8 and not A.evaluate(f"posts.some(x=>x.data.id=='{i}')"))
    A.click(f'[id="s{i}"] [data-a=fav]');A.wait_for_timeout(500);ok('Speichern ohne Feed',fake.sql('select count(*) from saves')=='1');A.click(f'[id="s{i}"] [data-a=com]');A.wait_for_timeout(900);ok('Kommentare ohne Feed (js/comments.js)',A.locator('.com-r').count()==1);A.evaluate("sheet='';drawSheet()")
    A.click(f'[id="s{i}"] [data-a=share]');A.wait_for_timeout(900);ok('Teilen-Fenster ohne Feed',A.locator('.sheet [data-a=post_rep]').count()==1);A.evaluate("sheet='';drawSheet();Cloud.refresh=F;0");A.wait_for_timeout(700)
    # Nachricht, Chatraum, Listen
    A.evaluate('appBack()');A.wait_for_timeout(500);A.click('#m [data-a=profmsg]');A.wait_for_selector('#mt');ok('Nachricht öffnet Chat',A.evaluate("room")==me and not A.evaluate('user'));
    for n in range(30):fake.sql(f"insert into messages(author,peer,body) select '{me}',id,'Nachricht {n}' from profiles where username='Lukas_H2r'")
    wait(A,"document.querySelectorAll('.line').length>=30");A.fill('#mt','halb');A.wait_for_timeout(400);A.evaluate("document.querySelector('.msgs').scrollTop=300");A.wait_for_timeout(400)
    A.click('.chead [data-a=prof]');A.wait_for_timeout(1200);ok('aus dem Chat',A.inner_text('#m h2')=='Mika');A.wait_for_timeout(4500);A.click('#pf-back');A.wait_for_timeout(1700);ok('Chat samt Text und Stelle',A.input_value('#mt')=='halb' and abs(A.evaluate("document.querySelector('.msgs').scrollTop")-300)<4,(A.input_value('#mt'),A.evaluate("document.querySelector('.msgs').scrollTop")))
    A.click('nav [data-i=me]');A.wait_for_timeout(600);A.click('.stats [data-i=follow]');A.wait_for_timeout(500);A.click('#pf-list .prow');A.wait_for_timeout(900);A.click('#pf-back');A.wait_for_timeout(500);ok('Liste Gefolgt',A.is_visible('#pf-list .prow'))
    A.click('#bell');A.wait_for_timeout(1500);r=A.query_selector('.note_row[data-a=prof]');ok('Benachrichtigung',bool(r));r and r.click();A.wait_for_timeout(1000);ok('... öffnet Seite',A.evaluate('user')==me);A.click('#pf-back');A.wait_for_timeout(700);ok('... Fenster wieder da',A.evaluate('sheet')=='note');A.evaluate('appBack()')
    A.evaluate("Actions.prof(S.uid)");A.wait_for_timeout(500);ok('eigene ID -> Profil',A.evaluate("tab=='me'&&!user") and A.locator('.ped[data-a=pedit]').count()==1)
    # Bild groß, Melden, Fehler, weg
    A.click('nav [data-i=feed]');A.evaluate(f"Actions.prof('{me}')");A.wait_for_timeout(900);A.click('#m [data-a=picview]');A.wait_for_timeout(600);ok('Profilbild groß',A.locator('.modal img').count()==1);A.evaluate('appBack()');A.wait_for_timeout(500)
    A.locator('.pf-rep').scroll_into_view_if_needed();A.click('.pf-rep');ok('Melden fragt',A.inner_text('.pf-rep')=='Wirklich melden?');shot(A,'unten')
    acts=A.evaluate("[...document.querySelectorAll('[data-a]')].map(e=>e.dataset.a).filter(a=>!Object.hasOwn(Actions,a))");src=pathlib.Path('/home/claude/fh6-community-/app.js').read_text();ok('alle Knöpfe haben eine Aktion',all(f"a=='{x}'" in src for x in set(acts)),set(acts))
    tid=fake.sql("select id from profiles where username='Tarek'");A.evaluate('Cloud.leaveProfile();user="";view()');fake.offline=True;A.evaluate(f"Actions.prof('{tid}')");A.wait_for_timeout(900);ok('ohne Netz: Fehler und Nochmal',A.locator('[data-a=pfretry]').count()==1);shot(A,'fehler');fake.offline=False;A.click('[data-a=pfretry]');ok('Nochmal klappt',wait(A,"$('m').innerText.includes('Noch keine Posts')"))
    A.evaluate("Actions.prof('00000000-0000-4000-8000-000000000000')");A.wait_for_timeout(700);ok('gelöschtes Profil','nicht mehr' in A.inner_text('#m'),A.inner_text('#m'));A.click('#pf-back');A.wait_for_timeout(300)
    A.evaluate("S.lite=true;S.lang='en';view()");A.evaluate(f"appBack();Actions.prof('{me}')");A.wait_for_timeout(900);ok('Englisch, Flüssig-Modus ohne Animation','Message' in A.inner_text('#m') and A.evaluate("$('m').getAnimations().length")==0);shot(A,'englisch')
    A.evaluate("S.bg='#f2f3f7';S.lang='de';view()");A.wait_for_timeout(400);shot(A,'hell')
    for g in(A,B,C):
        x=fake.problems(g);ok('keine Fehler im Browser',not x,x)
print('ALLES OK' if not bad else f'{bad} FEHLER')
