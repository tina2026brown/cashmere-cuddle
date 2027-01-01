-- Visitors: each member sees the last 20 people who opened their page.
-- Reviews: shows the reviewer's username to signed-in members.
-- Run after search-filters.sql: SQL Editor, paste all of it, Run. Safe to run twice.

/* ---------- Visitors ---------- */
create table if not exists public.profile_visits (
  page uuid not null references public.profiles (id) on delete cascade,
  visitor uuid not null references public.profiles (id) on delete cascade,
  visited_at timestamptz not null default now(),
  primary key (page, visitor)
);
alter table public.profile_visits enable row level security;
revoke all on public.profile_visits from anon, authenticated; -- only reached through the two functions below

create or replace function public.record_visit(member uuid) returns void language plpgsql security definer set search_path = ''
as $$ begin
  if auth.uid() is null or member = auth.uid() or not private.is_active() or private.blocked(member)
    or not (private.bookable(member) or private.listed(member)) then return; end if;
  insert into public.profile_visits (page, visitor) values (member, auth.uid())
    on conflict (page, visitor) do update set visited_at = now();
  -- Older visits aren't kept
  delete from public.profile_visits v where v.page = member and v.visitor not in
    (select x.visitor from public.profile_visits x where x.page = member order by x.visited_at desc limit 20);
end $$;

create or replace function public.my_visitors() returns table (id uuid, display_name text, photo_path text, visited_at timestamptz, can_open boolean)
language sql stable security definer set search_path = ''
as $$ select p.id, p.display_name, p.photo_path, v.visited_at, private.bookable(p.id) or private.listed(p.id)
  from public.profile_visits v join public.profiles p on p.id = v.visitor
  where v.page = auth.uid() and p.status <> 'suspended' and not private.blocked(p.id)
  order by v.visited_at desc limit 20 $$;

revoke execute on function public.record_visit(uuid), public.my_visitors() from public, anon, authenticated;
grant execute on function public.record_visit(uuid), public.my_visitors() to authenticated;

/* ---------- Usernames on reviews ---------- */
-- Reviews left before this change were promised to be unnamed, so they stay that way
alter table public.impressions add column if not exists signed boolean not null default false;
grant insert (signed) on public.impressions to authenticated;

create or replace view public.reviews as
  select i.id, i.connoisseur, i.diamonds, i.words, i.created_at,
    case when i.signed and auth.uid() is not null then p.display_name end as username
  from public.impressions i join public.bookings b on b.id = i.booking_id left join public.profiles p on p.id = b.cuddlee;
revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to anon, authenticated;

notify pgrst, 'reload schema';
