-- FH6 Community, Teil 4: Benachrichtigungen auf dem Handy. Nach Teil 1 bis 3 im SQL-Editor ausführen, geht auch mehrmals.
-- Jedes Handy hat ein eigenes Geheimnis. Gespeichert wird nur dessen Hash. Damit kann es nur fragen, ob es Neues gibt, sonst nichts.
create table if not exists public.push_devices (hash text primary key, owner uuid not null references public.profiles (id) on delete cascade, seen timestamptz not null default now());
create index if not exists push_owner on public.push_devices (owner);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from public, anon, authenticated;

-- Handy anmelden oder "alles bis jetzt gesehen" melden. Höchstens 5 Handys pro Konto.
create or replace function public.push_on(secret text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or char_length(coalesce(secret, '')) not between 32 and 100 then raise exception 'no' using errcode = '42501'; end if;
  insert into public.push_devices (hash, owner) values (encode(sha256(convert_to(secret, 'UTF8')), 'hex'), auth.uid())
    on conflict (hash) do update set owner = excluded.owner, seen = now();
  delete from public.push_devices where owner = auth.uid() and hash not in (select hash from public.push_devices where owner = auth.uid() order by seen desc limit 5);
end $$;
create or replace function public.push_off(secret text) returns void language sql security definer set search_path = '' as
$$ delete from public.push_devices where hash = encode(sha256(convert_to(secret, 'UTF8')), 'hex') $$;

-- Was ist seit dem letzten Mal passiert? Nur Art, Name und Anzahl, nie der Inhalt von Nachrichten.
create or replace function public.push_check(secret text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d public.push_devices; r jsonb;
begin
  select * into d from public.push_devices where hash = encode(sha256(convert_to(coalesce(secret, ''), 'UTF8')), 'hex') for update;
  if d.hash is null then return jsonb_build_object('off', true); end if;
  select coalesce(jsonb_agg(jsonb_build_object('k', x.k, 'by', p.username, 'n', x.n)), '[]') into r from (
    select k, count(distinct who) n, (array_agg(who order by at desc))[1] who from (
      select 'nl' k, l.who, l.created_at at from public.likes l join public.posts o on o.id = l.post where o.author = d.owner
      union all select 'nc', c.author, c.created_at from public.comments c join public.posts o on o.id = c.post where o.author = d.owner
      union all select 'nr', s.who, s.created_at from public.reposts s join public.posts o on o.id = s.post where o.author = d.owner
      union all select 'nf', f.who, f.created_at from public.follows f where f.target = d.owner
      union all select 'nm', m.author, m.created_at from public.messages m where m.peer = d.owner
    ) u where who <> d.owner and at > greatest(d.seen, now() - interval '2 days') group by k) x join public.profiles p on p.id = x.who;
  update public.push_devices set seen = now() where hash = d.hash;
  return jsonb_build_object('new', r);
end $$;
revoke all on function public.push_on(text), public.push_off(text), public.push_check(text) from public, anon, authenticated;
grant execute on function public.push_on(text) to authenticated;
grant execute on function public.push_off(text), public.push_check(text) to anon, authenticated;
notify pgrst, 'reload schema';
select case when to_regprocedure('public.push_check(text)') is not null then 'PUSH FERTIG' else 'FEHLT NOCH ETWAS' end as ergebnis;
