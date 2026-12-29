#!/bin/bash
# Prüft die Regeln aus schema.sql gegen eine leere lokale Postgres-Datenbank.
P=/usr/lib/postgresql/16/bin; D=$(mktemp -d); H=$(cd "$(dirname "$0")"; pwd); cp "$H/schema.sql" $D/; chown -R postgres $D
as(){ su postgres -c "$1"; }
as "$P/initdb -D $D/db -A trust >/dev/null && $P/pg_ctl -D $D/db -o '-p 5499 -k $D' -w start >/dev/null"
q(){ echo "$1" | su postgres -c "psql -h $D -p 5499 -XqAt 2>&1"; }
q "create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as \$\$ select nullif(current_setting('t.uid',true),'')::uuid \$\$;
grant usage on schema auth, public to anon, authenticated;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a','a@x'),('00000000-0000-0000-0000-00000000000b','b@x');"
as "psql -h $D -p 5499 -Xq -v ON_ERROR_STOP=1 -f $D/schema.sql" || exit 1
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b; F=0
t(){ # name, rolle, uid, sql, erwartetes Muster
  o=$(q "set role $2; set t.uid='$3'; $4" | tr '\n' ' '); if [[ "$o" =~ $5 ]]; then echo "ok    $1"; else echo "FEHLER $1 -> $o"; F=1; fi; }
I="insert into public.profiles(id,username,age_ok,privacy_ok) values"
t "Profil anlegen" authenticated $A "$I('$A','Lukas_H2r',true,true) returning username" '^Lukas_H2r'
t "gleicher Name abgelehnt" authenticated $B "$I('$B','Lukas_H2r',true,true)" 'profiles_username_once'
t "gleicher Name klein geschrieben abgelehnt" authenticated $B "$I('$B','lukas_h2r',true,true)" 'profiles_username_once'
t "ähnliche fremde Buchstaben abgelehnt" authenticated $B "$I('$B','Lukаs_H2r',true,true)" 'username_check'
t "HTML im Namen abgelehnt" authenticated $B "$I('$B','<script>',true,true)" 'username_check'
t "Team-Name abgelehnt" authenticated $B "$I('$B','Ad_min',true,true)" 'username_not_reserved'
t "ohne Altersbestätigung abgelehnt" authenticated $B "$I('$B','Mika',false,true)" 'age_ok_check'
t "Profil für andere anlegen abgelehnt" authenticated $A "$I('$B','Mika',true,true)" 'row-level security'
t "zweites Konto anlegen" authenticated $B "$I('$B','Mika',true,true) returning username" '^Mika'
t "fremdes Profil ändern wirkungslos" authenticated $B "update public.profiles set bio='hack' where id='$A' returning id" '^ *$'
t "eigenes Profil ändern" authenticated $A "update public.profiles set bio='Hi' where id='$A' returning bio" '^Hi'
t "auf vergebenen Namen umbenennen abgelehnt" authenticated $A "update public.profiles set username='MIKA' where id='$A'" 'profiles_username_once'
t "Konto-ID ändern abgelehnt" authenticated $A "update public.profiles set id='$B' where id='$A'" 'permission denied'
t "Profil direkt löschen abgelehnt" authenticated $A "delete from public.profiles" 'permission denied'
t "Bestätigungen anderer lesen abgelehnt" authenticated $A "select age_ok from public.profiles" 'permission denied'
t "E-Mails lesen abgelehnt" authenticated $A "select email from auth.users" 'permission denied'
t "ohne Anmeldung nichts lesen" anon "" "select username from public.profiles" 'permission denied'
t "ohne Anmeldung nichts anlegen" anon "" "$I('$A','Gast',true,true)" 'permission denied'
t "ohne Anmeldung kein Löschen" anon "" "select public.delete_my_account()" 'permission denied'
t "eigenes Konto löschen" authenticated $B "select public.delete_my_account(); select count(*) from public.profiles" '1 *$'
q "select 'Login entfernt: '||(count(*)=1) from auth.users"
as "$P/pg_ctl -D $D/db -m immediate stop >/dev/null"; rm -rf $D; [ $F = 0 ] && echo "ALLES OK"; exit $F
