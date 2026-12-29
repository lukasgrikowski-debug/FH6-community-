"""Baut aus android/assets eine einzige Datei für den PC. Vorher android/assets.py laufen lassen."""
import re,pathlib
R=pathlib.Path(__file__).resolve().parent.parent;A=R/'android/assets';h=(A/'index.html').read_text('utf-8');t=lambda p:(R/p).read_text('utf-8')
docs=''.join(f'<template id="doc-{n}">{re.search(r"<body[^>]*>(.*)</body>|(<h1.*)",(A/(n+".html")).read_text("utf-8"),re.S).group(0)}</template>' for n in ('datenschutz','impressum','regeln'))
docs=re.sub(r'</?(body|html)[^>]*>','',docs)
i=h.rindex('</body>');h=h[:i]+docs+'<script>\n'+t('pc/pc.js')+'\n</script>'+h[i:];h=h.replace('</head>','<style>'+t('pc/pc.css')+'</style></head>',1) if '</head>' in h else h.replace('</style>','</style><style>'+t('pc/pc.css')+'</style>',1)
for alt,neu in (('Dein Name hängt an diesem Handy. Löschst du die App, ist er weg.','Dein Name hängt an diesem Browser. Löschst du die Browserdaten, ist er weg.'),('Your name is tied to this phone. If you delete the app, it is gone.','Your name is tied to this browser. If you clear its data, it is gone.')):
    assert alt in h; h=h.replace(alt,neu)
O=R/'android/out';O.mkdir(exist_ok=True);(O/'FH6-Community-PC.html').write_text(h,'utf-8');print(len(h)//1024,'KB')
