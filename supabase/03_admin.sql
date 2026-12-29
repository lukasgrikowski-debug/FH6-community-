-- FH6 Community, Teil 3: Admin-Bereich und Anmeldung auf mehreren Geräten. Nach Teil 1 und 2 im SQL-Editor ausführen, geht auch mehrmals.
-- Admin wird nur das Konto mit dem Namen unten. Das Passwort legt es beim ersten Öffnen in der App fest.
-- Passwort vergessen? Dann hier ausführen:  update public.admins set hash = null;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.admins (id uuid primary key references public.profiles (id) on delete cascade, hash text, tries int not null default 0, locked_until timestamptz, open_until timestamptz);
alter table public.admins enable row level security;
revoke all on public.admins from public, anon, authenticated;
insert into public.admins (id) select id from public.profiles where lower(username) = 'lukas_h2r' on conflict do nothing;

-- Ist dieses Konto Admin? null = nein, 'new' = Passwort fehlt noch, 'pw' = Passwort eingeben, 'on' = Admin-Modus läuft
create or replace function public.admin_state() returns text language sql stable security definer set search_path = '' as
$$ select case when hash is null then 'new' when open_until > now() then 'on' else 'pw' end from public.admins where id = auth.uid() $$;

-- Passwort prüfen oder beim ersten Mal festlegen. Danach läuft der Admin-Modus 30 Tage ohne Passwort (pw = null). Nach 5 Fehlversuchen 15 Minuten Pause.
create or replace function public.admin_check(pw text) returns text language plpgsql security definer set search_path = '' as $$
declare a public.admins;
begin
  select * into a from public.admins where id = auth.uid() for update;
  if a.id is null then return 'no'; end if;
  if pw is null and a.hash is not null and a.open_until > now() then return 'ok'; end if;
  if a.locked_until > now() then return 'locked'; end if;
  if a.hash is null then
    if char_length(coalesce(pw, '')) < 8 or octet_length(pw) > 72 then return 'short'; end if;
    update public.admins set hash = extensions.crypt(pw, extensions.gen_salt('bf', 10)), tries = 0, locked_until = null, open_until = now() + interval '30 days' where id = a.id;
    return 'ok';
  end if;
  if extensions.crypt(coalesce(pw, ''), a.hash) is distinct from a.hash then
    update public.admins set tries = case when a.tries >= 4 then 0 else a.tries + 1 end, locked_until = case when a.tries >= 4 then now() + interval '15 minutes' end, open_until = null where id = a.id;
    return case when a.tries >= 4 then 'locked' else 'wrong' end;
  end if;
  update public.admins set tries = 0, locked_until = null, open_until = now() + interval '30 days' where id = a.id;
  return 'ok';
end $$;

create or replace function public.admin_open() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.admins where id = auth.uid() and hash is not null and open_until > now()) $$;

create or replace function public.admin_end() returns void language sql security definer set search_path = '' as
$$ update public.admins set open_until = null where id = auth.uid() $$;

create or replace function public.admin_panel(pw text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s text := public.admin_check(pw);
begin
  if s <> 'ok' then return jsonb_build_object('state', s); end if;
  return jsonb_build_object('state', 'ok',
    'people', (select count(*) from public.profiles), 'today', (select count(*) from public.profiles where created_at > now() - interval '24 hours'),
    'posts', (select count(*) from public.posts), 'bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id in ('posts','chat')),
    'new', coalesce((select jsonb_agg(public.person(p) || jsonb_build_object('t', extract(epoch from p.created_at) * 1000, 'n', (select count(*) from public.posts x where x.author = p.id)) order by p.created_at desc)
      from (select * from public.profiles order by created_at desc limit 50) p), '[]'),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('kind', r.kind, 'target', r.target, 'n', r.n, 't', extract(epoch from r.last) * 1000,
        'text', coalesce(p.caption, c.body, m.body, u.bio, ''), 'media', coalesce(p.thumb, m.media, ''), 'by', (select jsonb_build_object('id', a.id, 'username', a.username) from public.profiles a where a.id = coalesce(p.author, c.author, m.author, u.id))) order by r.n desc, r.last desc)
      from (select kind, target, count(*) n, max(created_at) last from public.reports group by kind, target order by count(*) desc, max(created_at) desc limit 100) r
      left join public.posts p on r.kind = 'post' and p.id::text = r.target left join public.comments c on r.kind = 'comment' and c.id::text = r.target
      left join public.messages m on r.kind = 'message' and m.id::text = r.target left join public.profiles u on r.kind = 'profile' and u.id::text = r.target
      where coalesce(p.author, c.author, m.author, u.id) is not null), '[]'));
end $$;

-- Meldung erledigen. del = true löscht auch den Inhalt und gibt seine Dateien zurück, damit die App sie entfernt.
create or replace function public.admin_solve(pw text, what text, item text, del boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s text := public.admin_check(pw); f text[] := '{}';
begin
  if s <> 'ok' then return jsonb_build_object('state', s); end if;
  if del and what = 'post' then delete from public.posts where id::text = item returning media || thumb into f;
  elsif del and what = 'comment' then delete from public.comments where id::text = item;
  elsif del and what = 'message' then delete from public.messages where id::text = item returning array[media] into f; end if;
  delete from public.reports where kind = what and target = item;
  return jsonb_build_object('state', 'ok', 'files', (select coalesce(jsonb_agg(x), '[]') from unnest(coalesce(f, '{}')) x where x <> ''));
end $$;

revoke all on function public.admin_check(text), public.admin_state(), public.admin_open(), public.admin_end(), public.admin_panel(text), public.admin_solve(text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.admin_state(), public.admin_open(), public.admin_end(), public.admin_panel(text), public.admin_solve(text, text, text, boolean) to authenticated;
-- Dateien gemeldeter Inhalte ansehen und löschen, nur solange der Admin-Modus läuft.
drop policy if exists "fh6 admin ansehen" on storage.objects;
drop policy if exists "fh6 admin löschen" on storage.objects;
create policy "fh6 admin ansehen" on storage.objects for select to authenticated using (bucket_id in ('posts','chat') and (select public.admin_open()));
create policy "fh6 admin löschen" on storage.objects for delete to authenticated using (bucket_id in ('posts','chat') and (select public.admin_open()));

-- Dasselbe Konto auf mehreren Geräten: Das Konto bekommt ein Passwort. Die Adresse ist nur ein Platzhalter, dorthin geht nie Post.
create or replace function public.set_login(pw text) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then return 'no'; end if;
  if char_length(coalesce(pw, '')) < 10 or octet_length(pw) > 72 then return 'short'; end if;
  update auth.users set email = id::text || '@konto.fh6community.invalid', encrypted_password = extensions.crypt(pw, extensions.gen_salt('bf', 10)), email_confirmed_at = coalesce(email_confirmed_at, now()), is_anonymous = false, updated_at = now()
    where id = auth.uid() and (coalesce(email, '') = '' or email = id::text || '@konto.fh6community.invalid');
  return case when found then 'ok' else 'no' end;
end $$;
create or replace function public.has_login() returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce(encrypted_password, '') <> '' from auth.users where id = auth.uid() $$;
-- Name zu Kontokennung, für die Anmeldung. Unbekannte Namen bekommen eine erfundene.
create or replace function public.login_id(name text) returns uuid language sql stable security definer set search_path = '' as
$$ select coalesce((select id from public.profiles where lower(username) = lower(btrim(name))), md5('fh6' || lower(btrim(name)))::uuid) $$;
revoke all on function public.set_login(text), public.has_login(), public.login_id(text) from public, anon, authenticated;
grant execute on function public.set_login(text), public.has_login() to authenticated;
grant execute on function public.login_id(text) to anon, authenticated;
notify pgrst, 'reload schema';
select case when exists (select 1 from public.admins) then 'ADMIN FERTIG' else 'KONTO Lukas_H2r NICHT GEFUNDEN' end as ergebnis;
