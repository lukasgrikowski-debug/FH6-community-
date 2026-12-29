-- FH6 Community, Teil 2: Profilbilder, Posts, Turnier, Folgen, Chats, Meldungen.
-- Nach schema.sql im SQL Editor ausführen. Darf mehrfach ausgeführt werden.

alter table public.profiles add column if not exists avatar text not null default ''
  check (char_length(avatar) <= 40000 and avatar ~ '^(data:image/jpeg;base64,[A-Za-z0-9+/=]+)?$');
grant select (avatar), update (avatar) on public.profiles to authenticated;
-- Titelbild fürs Profil. Kommt nur über load_profile, sonst würde der Feed riesig.
alter table public.profiles add column if not exists banner text not null default ''
  check (char_length(banner) <= 400000 and banner ~ '^(data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)?$');
grant select (banner), update (banner) on public.profiles to authenticated;

create or replace function public.week_now() returns int language sql stable set search_path = '' as
$$ select floor(extract(epoch from now() - timestamptz '2026-01-05 00:00+00') / 604800)::int $$;

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('shot','vid')),
  caption text not null default '' check (char_length(caption) <= 200),
  comp boolean not null default false,
  cat int not null default 0 check (cat between 0 and 20),
  week int not null default public.week_now(),
  media text[] not null check (cardinality(media) between 1 and 10),
  thumb text not null,
  sig text not null default '' check (char_length(sig) <= 64),
  created_at timestamptz not null default now(),
  check (kind = 'shot' or cardinality(media) = 1),
  check (kind = 'shot' or not comp)
);
create index if not exists posts_new on public.posts (created_at desc);
create index if not exists posts_author on public.posts (author);
create unique index if not exists posts_comp_once on public.posts (sig) where comp and sig <> '';

create table if not exists public.likes (post uuid references public.posts (id) on delete cascade, who uuid default auth.uid() references public.profiles (id) on delete cascade, created_at timestamptz not null default now(), primary key (post, who));
create table if not exists public.saves (like public.likes including defaults);
create table if not exists public.reposts (like public.likes including defaults);
do $$ declare t text; begin foreach t in array array['saves','reposts'] loop
  if not exists (select 1 from pg_constraint where conname = t || '_pkey') then
    execute format('alter table public.%I add constraint %I primary key (post, who), add foreign key (post) references public.posts (id) on delete cascade, add foreign key (who) references public.profiles (id) on delete cascade', t, t || '_pkey');
  end if; end loop; end $$;
create table if not exists public.votes (post uuid references public.posts (id) on delete cascade, who uuid default auth.uid() references public.profiles (id) on delete cascade, value int not null check (value in (-1, 1)), primary key (post, who));
create table if not exists public.supers (who uuid default auth.uid() references public.profiles (id) on delete cascade, week int not null default public.week_now(), post uuid not null references public.posts (id) on delete cascade, primary key (who, week));
create table if not exists public.comments (id uuid primary key default gen_random_uuid(), post uuid not null references public.posts (id) on delete cascade, author uuid not null default auth.uid() references public.profiles (id) on delete cascade, body text not null check (char_length(btrim(body)) between 1 and 300), created_at timestamptz not null default now());
create index if not exists comments_post on public.comments (post, created_at);
create table if not exists public.follows (who uuid default auth.uid() references public.profiles (id) on delete cascade, target uuid references public.profiles (id) on delete cascade, created_at timestamptz not null default now(), primary key (who, target), check (who <> target));
create table if not exists public.messages (id bigint generated always as identity primary key, author uuid not null default auth.uid() references public.profiles (id) on delete cascade, peer uuid references public.profiles (id) on delete cascade, body text not null default '' check (char_length(body) <= 1000), media text not null default '', created_at timestamptz not null default now(), check (btrim(body) <> '' or media <> ''));
create index if not exists messages_new on public.messages (peer, id desc);
create table if not exists public.reports (id bigint generated always as identity primary key, who uuid not null default auth.uid() references public.profiles (id) on delete cascade, kind text not null check (kind in ('post','comment','message','profile')), target text not null check (char_length(target) <= 40), created_at timestamptz not null default now(), unique (who, kind, target));
create index if not exists reports_target on public.reports (kind, target);

-- Prüfungen, die mehr sehen müssen als der einzelne Nutzer.
create or replace function public.can_vote(p uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.posts where id = p and comp and author <> auth.uid() and week = public.week_now()) $$;
create or replace function public.friends(other uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.follows where who = auth.uid() and target = other) and exists (select 1 from public.follows where who = other and target = auth.uid()) $$;
create or replace function public.chat_file(f text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.messages where media = f and (peer is null or peer = auth.uid() or author = auth.uid())) $$;
create or replace function public.own_files(f text[]) returns boolean language sql stable set search_path = '' as
$$ select coalesce(bool_and(split_part(x, '/', 1) = auth.uid()::text), false) from unnest(f) x $$;

-- Bremse gegen Spam.
create or replace function public.slow_down() returns trigger language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_table_name = 'messages' then select count(*) into n from public.messages where author = auth.uid() and created_at > now() - interval '1 minute'; if n >= 20 then raise exception 'slow down' using errcode = 'P0429'; end if;
  elsif tg_table_name = 'comments' then select count(*) into n from public.comments where author = auth.uid() and created_at > now() - interval '1 minute'; if n >= 10 then raise exception 'slow down' using errcode = 'P0429'; end if;
  else select count(*) into n from public.posts where author = auth.uid() and created_at > now() - interval '1 day'; if n >= 30 then raise exception 'slow down' using errcode = 'P0429'; end if;
  end if; return new; end $$;

do $$ declare t text; begin
  foreach t in array array['posts','comments','messages'] loop
    execute format('drop trigger if exists slow_down on public.%I', t);
    execute format('create trigger slow_down before insert on public.%I for each row execute function public.slow_down()', t);
  end loop;
  foreach t in array array['posts','likes','saves','reposts','votes','supers','comments','follows','messages','reports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('drop policy if exists "eigene sehen" on public.%I', t);
    execute format('drop policy if exists "eigene anlegen" on public.%I', t);
    execute format('drop policy if exists "eigene löschen" on public.%I', t);
    execute format('create policy "eigene sehen" on public.%I for select to authenticated using (%I = (select auth.uid()))', t, case when t in ('posts','comments','messages') then 'author' else 'who' end);
    if t <> 'supers' and t <> 'reports' then
      execute format('create policy "eigene löschen" on public.%I for delete to authenticated using (%I = (select auth.uid()))', t, case when t in ('posts','comments','messages') then 'author' else 'who' end);
      execute format('grant delete on public.%I to authenticated', t);
    end if;
  end loop; end $$;

grant select (id, author) on public.posts, public.comments, public.messages to authenticated;
grant select (post, who) on public.likes, public.saves, public.reposts, public.votes to authenticated;
grant select (who, target) on public.follows to authenticated;
grant insert (kind, caption, comp, cat, media, thumb, sig) on public.posts to authenticated;
grant insert (post) on public.likes, public.saves, public.reposts, public.supers to authenticated;
grant insert (post, value) on public.votes to authenticated;
grant insert (post, body) on public.comments to authenticated;
grant insert (target) on public.follows to authenticated;
grant insert (peer, body, media) on public.messages to authenticated;
grant insert (kind, target) on public.reports to authenticated;

create policy "eigene anlegen" on public.posts for insert to authenticated with check (author = (select auth.uid()) and public.own_files(media || thumb));
create policy "eigene anlegen" on public.likes for insert to authenticated with check (who = (select auth.uid()));
create policy "eigene anlegen" on public.saves for insert to authenticated with check (who = (select auth.uid()));
create policy "eigene anlegen" on public.reposts for insert to authenticated with check (who = (select auth.uid()));
create policy "eigene anlegen" on public.votes for insert to authenticated with check (who = (select auth.uid()) and public.can_vote(post));
create policy "eigene anlegen" on public.supers for insert to authenticated with check (who = (select auth.uid()) and public.can_vote(post));
create policy "eigene anlegen" on public.comments for insert to authenticated with check (author = (select auth.uid()));
create policy "eigene anlegen" on public.follows for insert to authenticated with check (who = (select auth.uid()));
create policy "eigene anlegen" on public.messages for insert to authenticated with check (author = (select auth.uid()) and (peer is null or public.friends(peer)) and (media = '' or public.own_files(array[media])));
create policy "eigene anlegen" on public.reports for insert to authenticated with check (who = (select auth.uid()));

-- Lesen läuft nur über diese Funktionen. Sie geben Zahlen heraus, aber nie, wer wie abgestimmt hat.
-- person() absichtlich ohne "set search_path": Nur so setzt Postgres sie direkt in die Abfrage ein und liest nicht für jede Person das große Titelbild mit.
create or replace function public.person(p public.profiles) returns jsonb language sql stable as
$$ select pg_catalog.jsonb_build_object('id', p.id, 'username', p.username, 'bio', p.bio, 'status', p.status, 'car', p.car, 'frame', p.frame, 'avatar', p.avatar) $$;

-- Das Format eines Posts, gemeinsam für load_feed und load_profile. Nur für diese beiden, für Nutzer gesperrt.
-- liked, fav, re, vote und sup gelten immer für den, der gerade fragt.
create or replace function public.posts_json(ids uuid[]) returns jsonb language sql stable set search_path = '' as $$
  select coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'author', p.author, 'kind', p.kind, 'text', p.caption, 'comp', p.comp, 'cat', p.cat, 'week', p.week, 'media', p.media, 'thumb', p.thumb, 't', extract(epoch from p.created_at) * 1000,
      'likes', (select count(*) from public.likes l where l.post = p.id), 'liked', exists (select 1 from public.likes l where l.post = p.id and l.who = (select auth.uid())),
      'fav', exists (select 1 from public.saves l where l.post = p.id and l.who = (select auth.uid())), 're', exists (select 1 from public.reposts l where l.post = p.id and l.who = (select auth.uid())), 'res', (select count(*) from public.reposts l where l.post = p.id),
      'cn', (select count(*) from public.comments c where c.post = p.id), 'vote', coalesce((select v.value from public.votes v where v.post = p.id and v.who = (select auth.uid())), 0), 'sup', exists (select 1 from public.supers s where s.post = p.id and s.who = (select auth.uid())),
      'score', coalesce((select sum(v.value) * 10 from public.votes v where v.post = p.id), 0) + (select count(*) * 50 from public.supers s where s.post = p.id)) order by p.created_at desc) from public.posts p where p.id = any (ids)), '[]') $$;
revoke all on function public.posts_json(uuid[]) from public, anon, authenticated;

create or replace function public.load_feed() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); r jsonb;
begin
  if not exists (select 1 from public.profiles where id = me) then raise exception 'no profile' using errcode = '42501'; end if;
  with hidden as (select target from public.reports where kind = 'post' and who = me union select target from public.reports where kind = 'post' group by target having count(*) >= 5),
  pick as (select p.* from public.posts p where (p.author = me or p.id::text not in (select target from hidden)) and (
      p.id in (select id from public.posts order by created_at desc limit 80) or p.author = me or (p.comp and p.week = public.week_now())
      or exists (select 1 from public.likes l where l.post = p.id and l.who = me) or exists (select 1 from public.saves l where l.post = p.id and l.who = me) or exists (select 1 from public.reposts l where l.post = p.id and l.who = me))
    order by p.created_at desc limit 300)
  select jsonb_build_object(
    'posts', public.posts_json(array(select id from pick)),
    'people', coalesce((select jsonb_agg(public.person(x)) from public.profiles x where x.id = me or x.id in (select author from pick) or x.id in (select target from public.follows where who = me) or x.id in (select who from public.follows where target = me)), '[]'),
    'follow', coalesce((select jsonb_agg(target) from public.follows where who = me), '[]'), 'followers', coalesce((select jsonb_agg(who) from public.follows where target = me), '[]'),
    'sup', exists (select 1 from public.supers where who = me and week = public.week_now()), 'week', public.week_now()) into r;
  return r; end $$;

-- Profilseite einer Person. Nur Zahlen zum Folgen, keine Namen. Punkte wie total() in js/posts.js: Turnier-Posts dieser Woche.
create or replace function public.load_profile(target uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); r jsonb;
begin
  if not exists (select 1 from public.profiles where id = me) then raise exception 'no profile' using errcode = '42501'; end if;
  select public.person(x) || jsonb_build_object('banner', x.banner) into r from public.profiles x where x.id = load_profile.target;
  if r is null then return null; end if;
  return jsonb_build_object('person', r,
    'posts', public.posts_json(array(select p.id from public.posts p where p.author = load_profile.target and (p.author = me or p.id::text not in (
      select h.target from public.reports h where h.kind = 'post' and h.who = me union select h.target from public.reports h where h.kind = 'post' group by h.target having count(*) >= 5))
      order by p.created_at desc limit 300)),
    'follow', (select count(*) from public.follows f where f.who = load_profile.target), 'followers', (select count(*) from public.follows f where f.target = load_profile.target),
    'likes', (select count(*) from public.likes l join public.posts p on p.id = l.post where p.author = load_profile.target),
    'points', greatest(0, (select coalesce(sum(v.value) * 10, 0) from public.votes v join public.posts p on p.id = v.post where p.author = load_profile.target and p.comp and p.week = public.week_now())
      + (select count(*) * 50 from public.supers s join public.posts p on p.id = s.post where p.author = load_profile.target and p.comp and p.week = public.week_now()))); end $$;

create or replace function public.load_comments(p uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'text', c.body, 't', extract(epoch from c.created_at) * 1000, 'by', public.person(a)) order by c.created_at), '[]')
  from (select * from public.comments where post = p and auth.uid() is not null and id::text not in (select target from public.reports where kind = 'comment' and who = auth.uid()) order by created_at desc limit 200) c join public.profiles a on a.id = c.author $$;

create or replace function public.load_chat(with_user uuid default null) returns jsonb language sql stable security definer set search_path = '' as $$
  with m as (select * from public.messages where auth.uid() is not null and id::text not in (select target from public.reports where kind = 'message' and who = auth.uid())
    and case when with_user is null then peer is null else (author = auth.uid() and peer = with_user) or (author = with_user and peer = auth.uid()) end order by id desc limit 80)
  select jsonb_build_object('list', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'author', author, 'text', body, 'media', media, 't', extract(epoch from created_at) * 1000) order by id) from m), '[]'),
    'people', coalesce((select jsonb_agg(public.person(x)) from public.profiles x where x.id in (select author from m)), '[]')) $$;

create or replace function public.load_notes() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('k', n.k, 'post', n.post, 't', extract(epoch from n.at) * 1000, 'by', public.person(a)) order by n.at desc), '[]') from (
    select * from (
      select 'nl' k, l.post, l.who, l.created_at at from public.likes l join public.posts p on p.id = l.post where p.author = auth.uid()
      union all select 'nc', c.post, c.author, c.created_at from public.comments c join public.posts p on p.id = c.post where p.author = auth.uid()
      union all select 'nr', r.post, r.who, r.created_at from public.reposts r join public.posts p on p.id = r.post where p.author = auth.uid()
      union all select 'nf', null, f.who, f.created_at from public.follows f where f.target = auth.uid()
      union all select 'nm', null, m.author, max(m.created_at) from public.messages m where m.peer = auth.uid() group by m.author
    ) u where who <> auth.uid() and at > now() - interval '30 days' order by at desc limit 50) n join public.profiles a on a.id = n.who $$;

do $$ declare f text; begin
  foreach f in array array['week_now()','can_vote(uuid)','friends(uuid)','chat_file(text)','own_files(text[])','person(public.profiles)','load_feed()','load_profile(uuid)','load_comments(uuid)','load_chat(uuid)','load_notes()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated'; end loop;
  execute 'revoke all on function public.slow_down() from public, anon, authenticated'; end $$;

-- Dateien: nicht öffentlich, höchstens 50 MB, jeder schreibt nur in seinen eigenen Ordner.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
select b, b, false, 52428800, array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime','video/x-matroska','video/3gpp'] from unnest(array['posts','chat']) b
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "fh6 hochladen" on storage.objects;
drop policy if exists "fh6 ansehen" on storage.objects;
drop policy if exists "fh6 löschen" on storage.objects;
create policy "fh6 ansehen" on storage.objects for select to authenticated using (bucket_id = 'posts' or (bucket_id = 'chat' and (split_part(name, '/', 1) = (select auth.uid())::text or public.chat_file(name))));
create policy "fh6 löschen" on storage.objects for delete to authenticated using (bucket_id in ('posts','chat') and split_part(name, '/', 1) = (select auth.uid())::text);

-- Nachgeschärft nach der Sicherheitsprüfung: Dateinamen, Speichergrenzen, Fake-Konten, abgeschlossene Wochen.
create or replace function public.own_files(f text[]) returns boolean language sql stable set search_path = '' as
$$ select coalesce(bool_and(coalesce(x ~ ('^' || auth.uid()::text || '/[A-Za-z0-9._-]{1,80}$'), false)), false) from unnest(f) x $$;
create index if not exists messages_media on public.messages (media) where media <> '';
create or replace function public.chat_file(f text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.messages where media = f and media <> '' and (peer is null or peer = auth.uid() or author = auth.uid())) $$;
create index if not exists messages_author on public.messages (author, created_at);
create index if not exists comments_author on public.comments (author, created_at);
alter policy "eigene löschen" on public.votes using (who = (select auth.uid()) and public.can_vote(post));
create or replace function public.old_enough() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and created_at < now() - interval '1 day') $$;
revoke all on function public.old_enough() from public, anon; grant execute on function public.old_enough() to authenticated;
alter policy "eigene anlegen" on public.votes with check (who = (select auth.uid()) and public.can_vote(post) and public.old_enough());
alter policy "eigene anlegen" on public.supers with check (who = (select auth.uid()) and public.can_vote(post) and public.old_enough());
alter policy "eigene anlegen" on public.reports with check (who = (select auth.uid()) and public.old_enough());
create or replace function public.has_room() returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce(sum((metadata->>'size')::bigint), 0) < 900000000 and coalesce(sum((metadata->>'size')::bigint) filter (where split_part(name, '/', 1) = auth.uid()::text), 0) < 100000000 and count(*) filter (where split_part(name, '/', 1) = auth.uid()::text) < 300 from storage.objects where bucket_id in ('posts','chat') $$;
revoke all on function public.has_room() from public, anon; grant execute on function public.has_room() to authenticated;
create policy "fh6 hochladen" on storage.objects for insert to authenticated with check (bucket_id in ('posts','chat') and split_part(name, '/', 1) = (select auth.uid())::text and exists (select 1 from public.profiles where id = (select auth.uid())) and (select public.has_room()));

-- Die Schnittstelle soll die neuen Spalten und Funktionen sofort kennen.
notify pgrst, 'reload schema';
select case when to_regclass('public.follows') is not null and to_regprocedure('public.load_profile(uuid)') is not null then 'ALLES FERTIG' else 'FEHLT NOCH ETWAS' end as ergebnis;
