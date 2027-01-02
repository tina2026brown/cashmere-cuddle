-- Search filters and profile facts: age, orientation, last online, ethnicity, and searching for
-- members who aren't specialists.
-- Run after schema.sql: SQL Editor, paste all of it, Run. Safe to run twice.

/* ---------- Private details ---------- */
-- Kept apart from profiles, so nobody else can read a member's birthday
create table if not exists public.member_details (
  id uuid primary key references public.profiles (id) on delete cascade,
  birth_date date,
  orientation text check (orientation in ('Straight', 'Gay', 'Lesbian', 'Bisexual', 'Asexual', 'Other')),
  listed boolean not null default false, -- a member who isn't a specialist chose to appear in search
  last_seen timestamptz
);
-- Updates earlier versions of this script, if one was run. Saved answers are kept.
drop view if exists public.member_search;
drop function if exists public.save_my_details(date, text, boolean);
drop function if exists public.save_my_details(date, text, text, boolean);
alter table public.member_details add column if not exists ethnicity text
  check (ethnicity in ('Black', 'Asian', 'White', 'Indian', 'Hispanic/Latino', 'Middle Eastern', 'Native American', 'Pacific Islander', 'Interracial')),
  add column if not exists facts jsonb not null default '{}',
  add column if not exists listed_chosen boolean not null default false, -- has this member decided about appearing in search?
  add column if not exists public boolean not null default false; -- also visible to people who aren't signed in. Only the member turns this on.

alter table public.member_details enable row level security;
revoke all on public.member_details from anon, authenticated;
grant select on public.member_details to authenticated;
drop policy if exists "see your own details" on public.member_details;
create policy "see your own details" on public.member_details for select to authenticated using (id = auth.uid());

-- Start "last online" from each member's most recent sign-in
insert into public.member_details (id, last_seen)
  select p.id, u.last_sign_in_at from public.profiles p join auth.users u on u.id = p.id
  on conflict (id) do nothing;

/* ---------- Actions the website can call ---------- */
-- Checks and saves one member's answers. supabase/signup-profile.sql uses it too.
create or replace function private.save_details(who uuid, details jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare born date := nullif(details ->> 'birth_date', '')::date; kept jsonb;
  shown boolean := coalesce((details ->> 'listed')::boolean, false);
begin
  if born > current_date - interval '18 years' then raise exception 'Members must be 18 or older. Check your date of birth.'; end if;
  if born < current_date - interval '120 years' then raise exception 'Check your date of birth.'; end if;
  -- Keep only the facts the website asks for, and only short answers
  select coalesce(jsonb_object_agg(key, left(trim(value), case when key = 'hobbies' then 500 else 80 end)), '{}') into kept
    from jsonb_each_text(coalesce(details -> 'facts', '{}'))
    where trim(value) <> '' and key in ('gender', 'status', 'days', 'times', 'music', 'city2', 'height', 'body', 'pets', 'drinks', 'smokes', 'job', 'horoscope', 'hobbies');
  insert into public.member_details (id, birth_date, orientation, ethnicity, facts, listed, public, listed_chosen, last_seen)
    values (who, born, details ->> 'orientation', details ->> 'ethnicity', kept, shown, shown and coalesce((details ->> 'public')::boolean, false), true, now())
  on conflict (id) do update set birth_date = excluded.birth_date, orientation = excluded.orientation,
    ethnicity = excluded.ethnicity, facts = excluded.facts, listed = excluded.listed, public = excluded.public, listed_chosen = true, last_seen = now();
end $$;
revoke execute on function private.save_details(uuid, jsonb) from public;

create or replace function public.save_my_details(details jsonb) returns void
language plpgsql security definer set search_path = ''
as $$ begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  perform private.save_details(auth.uid(), details);
end $$;

create or replace function public.im_online() returns void language sql security definer set search_path = ''
as $$ insert into public.member_details (id, last_seen) select id, now() from public.profiles where id = auth.uid()
  on conflict (id) do update set last_seen = now() $$;

revoke execute on function public.save_my_details(jsonb), public.im_online() from public, anon, authenticated;
grant execute on function public.save_my_details(jsonb), public.im_online() to authenticated;

/* ---------- What search can see ---------- */
-- Visitors see approved specialists, and members who chose Everyone. Signed-in members also see
-- orientation, ethnicity, the other facts, and members who chose signed-in members only. Birthdays never leave.
create view public.member_search as
  select p.id, p.role, p.display_name, p.city, p.state, p.about, p.rate, p.hours, p.can_host, p.can_travel, p.photo_path, p.status,
    (select count(*)::int from public.impressions i where i.connoisseur = p.id) as impressions_count,
    (select round(avg(i.diamonds), 2)::float from public.impressions i where i.connoisseur = p.id) as score,
    extract(year from age(current_date, d.birth_date))::int as age,
    floor(extract(epoch from now() - d.last_seen) / 86400)::int as seen_days,
    case when auth.uid() is not null then d.orientation end as orientation,
    case when auth.uid() is not null then d.ethnicity end as ethnicity,
    case when auth.uid() is not null then d.facts end as facts,
    d.facts ->> 'city2' as city2, p.created_at,
    coalesce(d.listed, false) as listed
  from public.profiles p left join public.member_details d on d.id = p.id
  where p.status = 'approved'
    and (p.role = 'connoisseur' or (d.listed and (d.public or auth.uid() is not null)))
    and not exists (select 1 from public.blocks b
      where (b.blocker = auth.uid() and b.blocked = p.id) or (b.blocker = p.id and b.blocked = auth.uid()));
revoke all on public.member_search from anon, authenticated;
grant select on public.member_search to anon, authenticated;

/* ---------- Messaging members who chose to appear in search ---------- */
create or replace function private.listed(other uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles p join public.member_details d on d.id = p.id
  where p.id = other and p.status = 'approved' and d.listed) $$;
revoke execute on function private.listed(uuid) from public;
grant execute on function private.listed(uuid) to authenticated;

drop policy if exists "send a message" on public.messages;
create policy "send a message" on public.messages for insert to authenticated
  with check (sender = auth.uid() and private.is_active() and not private.blocked(recipient)
    and (private.bookable(recipient) or private.listed(recipient) or private.knows(recipient) or private.is_admin()));
