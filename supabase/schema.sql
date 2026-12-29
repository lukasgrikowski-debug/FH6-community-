-- FH6 Community: Konten und einmalige Profilnamen.
-- In Supabase unter "SQL Editor" komplett einfügen und ausführen.

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  username   text not null check (username ~ '^[A-Za-z0-9][A-Za-z0-9_.]{1,18}[A-Za-z0-9_]$'),
  bio        text not null default '' check (char_length(bio) <= 200),
  status     text not null default '' check (char_length(status) <= 60),
  car        text not null default '' check (char_length(car) <= 60),
  frame      text not null default '' check (frame ~ '^[a-z]{0,12}$'),
  age_ok     boolean not null check (age_ok),       -- mindestens 16 bestätigt
  privacy_ok boolean not null check (privacy_ok),   -- Datenschutzhinweise gelesen
  created_at timestamptz not null default now()
);

-- Jeder Name nur einmal. Groß- und Kleinschreibung zählt nicht als Unterschied.
-- Der Index entscheidet, auch wenn zwei Leute im selben Moment speichern.
create unique index profiles_username_once on public.profiles (lower(username));

-- Namen, mit denen sich jemand als Team ausgeben könnte.
alter table public.profiles add constraint username_not_reserved check (
  lower(regexp_replace(username, '[_.]', '', 'g')) not in
  ('admin','administrator','moderator','mod','support','system','team','official','offiziell',
   'fh6community','fh6clips','forza','forzahorizon','xbox','microsoft','global')
);

-- Zugriff: erst alles sperren, dann nur das Nötige erlauben.
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select (id, username, bio, status, car, frame, created_at) on public.profiles to authenticated;
grant insert (id, username, age_ok, privacy_ok) on public.profiles to authenticated;
grant update (username, bio, status, car, frame) on public.profiles to authenticated;

create policy "Angemeldete sehen Profile" on public.profiles
  for select to authenticated using (true);
create policy "Nur eigenes Profil anlegen" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "Nur eigenes Profil ändern" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Konto selbst löschen. Entfernt den Login und damit auch das Profil.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
