"""Baut aus der PC-Datei die Web-App für iPhone (und jeden anderen Browser) nach android/out/web. Vorher pc/build.py laufen lassen."""
import json,pathlib,sys
from PIL import Image
R=pathlib.Path(__file__).resolve().parent.parent;O=R/'android/out/web';O.mkdir(parents=True,exist_ok=True);t=lambda p:(R/p).read_text('utf-8')
h=t('android/out/FH6-Community-PC.html')
def r(a,b):
    global h
    if h.count(a)!=1: sys.exit(f'Fehler: {h.count(a)}x gefunden: {a}')
    h=h.replace(a,b)
r('https://github.com/lukasgrikowski-debug/FH6-community-/releases/latest/download/FH6-Community.apk','https://lukasgrikowski-debug.github.io/FH6-community-/')
r("base-uri 'none';","manifest-src 'self'; base-uri 'none';")
r('<title>FH6 Community</title>','<title>FH6 Community</title><meta name="robots" content="noindex"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="FH6"><meta name="apple-mobile-web-app-status-bar-style" content="black"><meta name="theme-color" content="#000000"><link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" href="icon-180.png"><link rel="manifest" href="app.webmanifest"><style>'+t('web/web.css')+'</style>')
i=h.rindex('</body>');h=h[:i]+'<script>\n'+t('web/web.js')+'\n</script>'+h[i:]
(O/'index.html').write_text(h,'utf-8');(O/'.nojekyll').write_text('')
D=R/'android/res/drawable-xxxhdpi';bg,fg=(Image.open(D/f'icon_{n}.png').convert('RGBA') for n in ('bg','fg'));im=Image.alpha_composite(bg.resize(fg.size),fg);w=im.width;c=round(w*18/108);im=im.crop((c,c,w-c,w-c)).convert('RGB')
for n in (180,512): im.resize((n,n),Image.LANCZOS).save(O/f'icon-{n}.png')
(O/'app.webmanifest').write_text(json.dumps({'name':'FH6 Community','short_name':'FH6','lang':'de','start_url':'./','scope':'./','display':'standalone','background_color':'#0d1430','theme_color':'#000000','icons':[{'src':f'icon-{n}.png','sizes':f'{n}x{n}','type':'image/png'} for n in (180,512)]}),'utf-8')
print('Web-App',len(h)//1024,'KB')
