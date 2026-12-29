# FH6 Community

Fan-Seite für Bilder und Videos aus Forza Horizon 6.

**Stand:** Anmeldung mit Google, einmalige Profilnamen und Profildaten laufen über Supabase.
Posts, Likes, Turnier und Chats liegen noch nur im Browser des jeweiligen Nutzers.

## Einrichten
1. Supabase-Projekt anlegen (Region Frankfurt), `supabase/schema.sql` im SQL Editor ausführen.
2. Google-Login in Supabase unter Authentication > Providers einschalten.
3. Projekt-URL und öffentlichen Schlüssel in `config.js` eintragen. Nie geheime Schlüssel ins Repository legen.
4. Adresse der Website in Supabase als Site URL und Redirect URL eintragen.
5. Gelbe Stellen in `datenschutz.html` und `impressum.html` ausfüllen.

Regeln testen: `bash supabase/test.sh` (braucht Postgres 16).
