-- Cashmere Cuddle members: accounts, profiles, bookings, messages.
-- Run this once in a new Supabase project: SQL Editor, paste all of it, Run.
-- The website's public key can only do what the rules below allow.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private; -- helpers the website can't call directly

create function private.commission_rate() returns numeric language sql immutable
as $$ select 0.12 $$; -- 12%. If you change it, change members/js/config.js too.

/* ---------- Tables ---------- */
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('cuddlee', 'connoisseur')),
  display_name text not null check (display_name ~ '^[A-Za-z0-9_]{3,20}$'), -- the username
  city text not null default '' check (length(city) <= 60),
  state text not null default '' check (length(state) <= 30),
  about text not null default '' check (length(about) <= 1500),
  rate numeric check (rate between 20 and 500),
  hours text not null default '' check (length(hours) <= 120),
  can_host boolean not null default false,
  can_travel boolean not null default false,
  photo_path text,
  status text not null default 'approved' check (status in ('pending', 'approved', 'suspended')),
  created_at timestamptz not null default now(),
  check (role = 'cuddlee' or rate is not null)
);
create unique index one_owner_per_username on public.profiles (lower(display_name));

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  cuddlee uuid references public.profiles (id) on delete set null,
  connoisseur uuid references public.profiles (id) on delete set null,
  starts_at timestamptz not null,
  hours numeric not null check (hours in (1, 1.5, 2, 3, 4)),
  place text not null check (place in ('host', 'travel')),
  note text not null default '' check (length(note) <= 500),
  rate numeric not null,
  commission numeric not null,
  commission_status text not null default 'due' check (commission_status in ('due', 'review', 'paid', 'waived')),
  status text not null default 'requested' check (status in ('requested', 'accepted', 'declined', 'cancelled')),
  rated boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.bookings (cuddlee);
create index on public.bookings (connoisseur);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references public.profiles (id) on delete cascade,
  recipient uuid not null references public.profiles (id) on delete cascade,
  body text not null check (length(body) between 1 and 2000),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (sender <> recipient)
);
create index on public.messages (sender, created_at);
create index on public.messages (recipient, created_at);

create table public.impressions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  connoisseur uuid not null references public.profiles (id) on delete cascade,
  diamonds int not null check (diamonds between 1 and 5),
  words text not null default '' check (length(words) <= 500),
  created_at timestamptz not null default now()
);
create index on public.impressions (connoisseur);

create table public.blocks (
  blocker uuid not null references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade,
  primary key (blocker, blocked)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references public.profiles (id) on delete set null,
  reported uuid references public.profiles (id) on delete set null,
  reason text not null check (length(reason) <= 100),
  details text not null check (length(details) <= 1500),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create table private.admins (id uuid primary key references auth.users (id) on delete cascade);
create table private.signin_tries (username text not null, tried_at timestamptz not null default now());
create index on private.signin_tries (username, tried_at);

/* ---------- Helpers ---------- */
create function private.is_admin() returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.admins where id = auth.uid()) $$;

create function private.is_active() returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = auth.uid() and status <> 'suspended') $$;

create function private.blocked(other uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.blocks
  where (blocker = auth.uid() and blocked = other) or (blocker = other and blocked = auth.uid())) $$;

create function private.bookable(other uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = other and role = 'connoisseur' and status = 'approved') $$;

-- Have these two already been in touch?
create function private.knows(other uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.messages
    where (sender = auth.uid() and recipient = other) or (sender = other and recipient = auth.uid()))
  or exists (select 1 from public.bookings
    where (cuddlee = auth.uid() and connoisseur = other) or (cuddlee = other and connoisseur = auth.uid())) $$;

/* ---------- Automatic steps ---------- */
-- Signing up creates the profile
create function private.new_member() returns trigger language plpgsql security definer set search_path = ''
as $$
declare m jsonb := new.raw_user_meta_data; r text := coalesce(m ->> 'role', 'cuddlee');
begin
  if (m ->> 'adult') is distinct from 'true' or (m ->> 'agreed') is distinct from 'true' then
    raise exception 'Members must be 18 or older and agree to the rules.';
  end if;
  insert into public.profiles (id, role, display_name, city, state, rate, status)
  values (new.id, r, m ->> 'display_name', coalesce(m ->> 'city', ''), coalesce(m ->> 'state', ''),
    case when r = 'connoisseur' then (m ->> 'rate')::numeric end,
    case when r = 'connoisseur' then 'pending' else 'approved' end);
  return new;
end $$;
create trigger new_member after insert on auth.users for each row execute function private.new_member();

-- The price comes from the connoisseur's profile, never from the browser
create function private.new_booking() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.starts_at < now() then raise exception 'Choose a time in the future.'; end if;
  select rate into new.rate from public.profiles where id = new.connoisseur;
  new.commission := round(new.rate * new.hours * private.commission_rate(), 2);
  return new;
end $$;
create trigger new_booking before insert on public.bookings for each row execute function private.new_booking();

create function private.new_impression() returns trigger language plpgsql security definer set search_path = ''
as $$ begin update public.bookings set rated = true where id = new.booking_id; return new; end $$;
create trigger new_impression after insert on public.impressions for each row execute function private.new_impression();

/* ---------- Who may read and change what ---------- */
alter table public.profiles enable row level security;
alter table public.bookings enable row level security;
alter table public.messages enable row level security;
alter table public.impressions enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table private.admins enable row level security;
alter table private.signin_tries enable row level security;

revoke all on public.profiles, public.bookings, public.messages, public.impressions, public.blocks, public.reports from anon, authenticated;
grant usage on schema private to authenticated;
revoke all on all tables in schema private from anon, authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.is_admin(), private.is_active(), private.blocked(uuid), private.bookable(uuid), private.knows(uuid) to authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, city, state, about, rate, hours, can_host, can_travel, photo_path) on public.profiles to authenticated;
create policy "see yourself, connoisseurs and people you know" on public.profiles for select to authenticated
  using (id = auth.uid() or private.is_admin() or (not private.blocked(id) and (private.bookable(id) or private.knows(id))));
create policy "edit yourself" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

grant select on public.bookings to authenticated;
grant insert (cuddlee, connoisseur, starts_at, hours, place, note) on public.bookings to authenticated;
create policy "see your sessions" on public.bookings for select to authenticated using (auth.uid() in (cuddlee, connoisseur));
create policy "request a session" on public.bookings for insert to authenticated
  with check (cuddlee = auth.uid() and connoisseur <> auth.uid() and private.is_active() and private.bookable(connoisseur) and not private.blocked(connoisseur));

grant select on public.messages to authenticated;
grant insert (sender, recipient, body) on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
create policy "see your messages" on public.messages for select to authenticated
  using ((sender = auth.uid() and not private.blocked(recipient)) or (recipient = auth.uid() and not private.blocked(sender)));
create policy "send a message" on public.messages for insert to authenticated
  with check (sender = auth.uid() and private.is_active() and not private.blocked(recipient)
    and (private.bookable(recipient) or private.knows(recipient) or private.is_admin()));
create policy "mark as read" on public.messages for update to authenticated using (recipient = auth.uid()) with check (recipient = auth.uid());

-- Impressions are public, but never say which booking they came from
grant select (id, connoisseur, diamonds, words, created_at) on public.impressions to anon, authenticated;
grant insert (booking_id, connoisseur, diamonds, words) on public.impressions to authenticated;
create policy "read impressions" on public.impressions for select to anon, authenticated using (true);
create policy "leave one after your session" on public.impressions for insert to authenticated
  with check (private.is_active() and exists (select 1 from public.bookings b where b.id = booking_id and b.cuddlee = auth.uid()
    and b.connoisseur = impressions.connoisseur and b.status = 'accepted' and b.starts_at + b.hours * interval '1 hour' < now()));

grant select, insert on public.blocks to authenticated;
create policy "see your blocks" on public.blocks for select to authenticated using (blocker = auth.uid());
create policy "block someone" on public.blocks for insert to authenticated with check (blocker = auth.uid());

grant select on public.reports to authenticated;
grant insert (reporter, reported, reason, details) on public.reports to authenticated;
create policy "the owner reads reports" on public.reports for select to authenticated using (private.is_admin());
create policy "send a report" on public.reports for insert to authenticated with check (reporter = auth.uid());

-- What visitors can browse: approved connoisseurs and their scores
create view public.connoisseurs as
  select p.id, p.role, p.display_name, p.city, p.state, p.about, p.rate, p.hours, p.can_host, p.can_travel, p.photo_path, p.status,
    (select count(*)::int from public.impressions i where i.connoisseur = p.id) as impressions_count,
    (select round(avg(i.diamonds), 2)::float from public.impressions i where i.connoisseur = p.id) as score
  from public.profiles p
  where p.role = 'connoisseur' and p.status = 'approved'
    and not exists (select 1 from public.blocks b
      where (b.blocker = auth.uid() and b.blocked = p.id) or (b.blocker = p.id and b.blocked = auth.uid()));
revoke all on public.connoisseurs from anon, authenticated;
grant select on public.connoisseurs to anon, authenticated;

/* ---------- Actions the website can call ---------- */
create function public.username_free(name text) returns boolean language sql stable security definer set search_path = ''
as $$ select not exists (select 1 from public.profiles where lower(display_name) = lower(name)) $$;

-- Lets members sign in with a username. It gives back the email only when the
-- password is right, and stops after 10 wrong tries in 15 minutes.
create function public.email_for_signin(name text, pass text) returns text language plpgsql volatile security definer set search_path = ''
as $$
declare found_email text;
begin
  delete from private.signin_tries where tried_at < now() - interval '15 minutes';
  if (select count(*) from private.signin_tries where username = lower(name)) >= 10 then return 'wait'; end if;
  insert into private.signin_tries (username) values (left(lower(name), 60));
  select u.email into found_email from public.profiles p join auth.users u on u.id = p.id
    where lower(p.display_name) = lower(name) and u.encrypted_password = extensions.crypt(pass, u.encrypted_password);
  if found_email is not null then delete from private.signin_tries where username = lower(name); end if;
  return found_email;
end $$;

create function public.am_i_admin() returns boolean language sql stable security definer set search_path = ''
as $$ select private.is_admin() $$;

create function public.set_booking(booking uuid, new_status text) returns void language plpgsql security definer set search_path = ''
as $$
declare b public.bookings; me uuid := auth.uid();
begin
  select * into b from public.bookings where id = booking and me in (cuddlee, connoisseur) for update;
  if b.id is null then raise exception 'Session not found.'; end if;
  if b.starts_at + b.hours * interval '1 hour' < now() then raise exception 'This session is already over.'; end if;
  if new_status in ('accepted', 'declined') then
    if b.connoisseur is distinct from me or b.status <> 'requested' then raise exception 'This request can''t be answered now.'; end if;
    if new_status = 'accepted' then
      if not private.is_active() then raise exception 'Your account is suspended.'; end if;
      perform 1 from public.profiles where id = me for update; -- one answer at a time
      if exists (select 1 from public.bookings x where x.connoisseur = me and x.status = 'accepted'
        and x.starts_at < b.starts_at + b.hours * interval '1 hour' and x.starts_at + x.hours * interval '1 hour' > b.starts_at)
      then raise exception 'You already have a session at that time.'; end if;
    end if;
  elsif new_status = 'cancelled' then
    if b.status not in ('requested', 'accepted') then raise exception 'This session is already closed.'; end if;
  else raise exception 'Unknown status.';
  end if;
  update public.bookings set status = new_status where id = booking;
end $$;

create function public.session_didnt_happen(booking uuid) returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.bookings set commission_status = 'review' where id = booking and connoisseur = auth.uid() and status = 'accepted'
    and commission_status = 'due' and now() between starts_at + hours * interval '1 hour' and starts_at + hours * interval '1 hour' + interval '2 days';
  if not found then raise exception 'This session can''t be changed now. Please email us.'; end if;
end $$;

-- No bank details are collected or stored
create function public.my_bank() returns jsonb language sql stable set search_path = ''
as $$ select '{"required": false, "linked": false}'::jsonb $$;

create function public.commissions_due() returns table (id uuid, connoisseur uuid, display_name text, starts_at timestamptz, total numeric,
  commission numeric, status text, rated boolean, debit_at timestamptz, problem text, auto_debit boolean, bank_linked boolean)
language sql stable security definer set search_path = ''
as $$ select b.id, b.connoisseur, coalesce(p.display_name, 'Former member'), b.starts_at, b.rate * b.hours, b.commission, b.commission_status,
    b.rated, b.starts_at + b.hours * interval '1 hour' + interval '2 days', '', false, false
  from public.bookings b left join public.profiles p on p.id = b.connoisseur
  where private.is_admin() and b.status = 'accepted' and b.commission_status in ('due', 'review')
    and b.starts_at + b.hours * interval '1 hour' < now() order by b.starts_at $$;

create function public.settle_commission(booking uuid, new_status text) returns void language plpgsql security definer set search_path = ''
as $$ begin
  if not private.is_admin() then raise exception 'Only the owner can do this.'; end if;
  if new_status not in ('due', 'paid', 'waived') then raise exception 'Unknown status.'; end if;
  update public.bookings set commission_status = new_status where id = booking;
end $$;

create function public.set_member_status(member uuid, new_status text) returns void language plpgsql security definer set search_path = ''
as $$ begin
  if not private.is_admin() then raise exception 'Only the owner can do this.'; end if;
  update public.profiles set status = new_status where id = member;
end $$;

create function public.resolve_report(report uuid) returns void language plpgsql security definer set search_path = ''
as $$ begin
  if not private.is_admin() then raise exception 'Only the owner can do this.'; end if;
  update public.reports set resolved = true where id = report;
end $$;

create function public.delete_my_account() returns void language plpgsql security definer set search_path = ''
as $$ begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  update public.bookings set status = 'cancelled' where auth.uid() in (cuddlee, connoisseur) and status in ('requested', 'accepted') and starts_at > now();
  update public.bookings set note = '' where cuddlee = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.username_free(text), public.email_for_signin(text, text), public.am_i_admin(), public.set_booking(uuid, text),
  public.session_didnt_happen(uuid), public.my_bank(), public.commissions_due(), public.settle_commission(uuid, text),
  public.set_member_status(uuid, text), public.resolve_report(uuid), public.delete_my_account() from public, anon, authenticated;
grant execute on function public.username_free(text), public.email_for_signin(text, text) to anon, authenticated;
grant execute on function public.am_i_admin(), public.set_booking(uuid, text), public.session_didnt_happen(uuid), public.my_bank(),
  public.commissions_due(), public.settle_commission(uuid, text), public.set_member_status(uuid, text), public.resolve_report(uuid),
  public.delete_my_account() to authenticated;

/* ---------- Profile photos ---------- */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 5000000, array['image/jpeg', 'image/png', 'image/webp']);
create policy "see your own photo files" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "add your own photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "remove your own photo" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
