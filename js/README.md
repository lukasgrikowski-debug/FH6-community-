# Module für die gemeinsamen Inhalte

Klassische Skripte ohne Bundler, geladen nach `app.js` in dieser Reihenfolge: core, video, upload, posts, comments, chat, profiles, notes, dann `auth.js`.
Alle teilen sich den globalen Bereich von `app.js` (S, posts, t(), $(), esc(), ic(), chip(), av(), toast(), view(), drawSheet(), sides(), sheet, tab, room, grid, cat, kind, calm(), when()).
Eine `function name(){}` in einem Modul ersetzt die gleichnamige Funktion aus `app.js`.

- `Actions.name=async(i,b)=>{}`: Klick auf `data-a="name" data-i="..."`, b ist das Element. Hat Vorrang vor app.js.
- `Sheets.name=i=>html`: Inhalt des unteren Fensters. Öffnen: `sheet='name:'+i;drawSheet()`.
- `addText({de:{},en:{}})`: Texte für `t()`. Schlüssel mit Modul-Präfix (core_, up_, post_, com_, chat_, prof_, note_). Immer beide Sprachen, Deutsch in Du-Form, kurz.

## Cloud (js/core.js)
- `Cloud.state` 'load' | 'ok' | 'off', `Cloud.sup` (Super-Upvote diese Woche benutzt), `Cloud.follow`, `Cloud.followers` (Set mit IDs)
- `Cloud.req(path,{method,body,raw,type,prefer})` → `{data,error}`, error = `{status,code,offline}`. `body` wird JSON, `raw` ist ein Blob. Wirft nie.
- `Cloud.rpc(name,args)`, `Cloud.err(error)` → Text, `Cloud.person(id)` → `{id,username,bio,status,car,frame,avatar}` (nie null, für die eigene ID live aus S), `Cloud.addPeople(liste)`
- `Cloud.sign(bucket,pfade)` → Promise auf Objekt `{pfad:url}`, zwischengespeichert
- `Cloud.refresh()` lädt Feed neu und zeichnet nur bei Änderungen neu, `Cloud.start()` nach der Anmeldung, `Cloud.wipeFiles()` löscht alle eigenen Dateien
- `Cloud.every(sekunden,fn)`: regelmäßig, nur wenn die Seite sichtbar und der Nutzer angemeldet ist

## Post in `posts`
`{data:{id,author,kind:'shot'|'vid',text,comp,cat,week,media,thumb,t,likes,liked,fav,re,res,cn,vote,sup,score}, urls:[...], tu:'Vorschaubild-URL'}`

## Server
Tabellen und Funktionen: `supabase/02_community.sql`. Schreiben über `/rest/v1/<tabelle>` mit `prefer:'return=minimal'`, `author`/`who` nie mitschicken. Lesen nur über rpc load_feed, load_comments(p), load_chat(with_user), load_notes.
Fehlercodes: 23505 schon vorhanden, 42501 nicht erlaubt, P0429 zu schnell, 23514 ungültig.

## Regeln
Alles aus dem Netz mit `esc()` ausgeben, Profilbilder nur über `okPic()`. IDs nur in Attribute, nie in JS-Code. Keine neuen Abhängigkeiten. Animationen nur mit transform/opacity und `calm()` beachten. Rahmen (animiert) nur in Profil, Suche und Chat, nicht in Posts, Kommentaren und Benachrichtigungen.

## Fremdes Profil
`Cloud.visit` ist das offene Profil oder null, `Cloud.loadProfile(id)` lädt es über die Serverfunktion `load_profile`, `Cloud.leaveProfile()` schließt es, `Cloud.onvisit` wird nach jedem Laden gerufen. Posts immer mit `post_find(id)` suchen, das findet auch Posts, die nur im Profil stehen. `Cloud.why` enthält den Fehlertext, wenn der Feed nicht lädt. `banner` steht nur in `load_profile`, nicht im Feed.

## Admin
`js/admin.js` und `supabase/03_admin.sql`. Konto und Passwort werden bei jedem Aufruf auf dem Server geprüft. Nie ein Passwort in dieses Repo schreiben. Tests: `supabase/test3.py`, `tests/admin.py`.
`Admin.kill(what,id)` liefert den Löschen-Knopf für Admins. Konto-Passwort und Anmeldung auf weiteren Geräten: `set_login`, `has_login`, `login_id` in `03_admin.sql`, Oberfläche in `auth.js`, Test `tests/geraete.py`.

## Web-App (iPhone)
`web/build.py` macht aus der PC-Datei die Seite für GitHub Pages (Zweig `gh-pages`). Test in WebKit: `xvfb-run python3 tests/iphone.py`.

## Benachrichtigungen (Android)
`android/src/PushJob.java` fragt etwa alle 15 Minuten `push_check`, `js/push.js` ist der Schalter, Server-Teil `supabase/04_push.sql`. Tests: `supabase/test4.py`, `tests/push.py`.
