"""Baut die Seite für die App aus den Dateien der Website zusammen."""
import re,shutil,pathlib,sys
VER=sys.argv[1] if len(sys.argv)>1 else '0'
R=pathlib.Path(__file__).resolve().parent.parent;A=R/'android/assets';A.mkdir(exist_ok=True)
t=lambda p:(R/p).read_text('utf-8')
url=re.search(r"SUPABASE_URL = '([^']+)'",t('config.js')).group(1);site="'https://lukasgrikowski-debug.github.io/FH6-community-/'"
shim="if(!screen.orientation||!screen.orientation.unlock){try{Object.defineProperty(screen,'orientation',{value:{lock:async()=>{},unlock(){}},configurable:true})}catch(e){}}\nconst FH_APP='0."+VER+"';"
h=t('index.html')
mods=re.findall(r'<script src="(js/[^"]+)">',h)
fehlt=[m for m in mods if not (R/m).is_file()]
if fehlt: sys.exit('Fehler: Diese Dateien aus index.html fehlen: '+', '.join(fehlt))
link=lambda s:re.sub(r'\blocation\.href\b(?!\s*=[^=])',lambda _:site,s) # Lesen ja, Zuweisen nicht ersetzen
h=re.sub(r'content="default-src[^"]*"',f'''content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' blob: data: {url}/storage/; media-src blob: {url}/storage/; connect-src {url}; base-uri 'none'; form-action 'none'"''',h)
css='\n'.join(t(p) for p in ['app.css']+sorted(p.relative_to(R).as_posix() for p in (R/'js').glob('*.css')))
assert '</style' not in css
h=h.replace('<link rel="stylesheet" href="js/style.css">','').replace('<link rel="stylesheet" href="app.css">','<style>'+css+'</style>')
assert 'rel="stylesheet"' not in h
i=h.index('<script src="config.js">');j=h.index('</body>')
js=[shim,t('config.js'),t('android/mini.js'),link(t('app.js')),*(link(t(m)) for m in mods),t('auth.js')]
assert not any('</script' in x for x in js)
h=h[:i]+''.join(f'<script>\n{x}\n</script>\n' for x in js)+h[j:]
(A/'index.html').write_text(h,'utf-8')
for f in ('datenschutz.html','impressum.html','regeln.html'): shutil.copy(R/f,A/f)
