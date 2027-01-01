-- Sign-up with a profile: people fill in their profile while signing up, and it goes live
-- when they confirm their email.
-- Run after search-filters.sql and commission-requests.sql: SQL Editor, paste all of it, Run.
-- Safe to run twice.

-- Profiles waiting for their email to be confirmed. The website can't read this.
create table if not exists private.signup_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  answers jsonb not null,
  saved_at timestamptz not null default now()
);
alter table private.signup_profiles enable row level security;
revoke all on private.signup_profiles from public, anon, authenticated;

-- The website calls this right after creating the account. It only works once for each new,
-- unconfirmed account, and says nothing about whether the account exists.
create or replace function public.save_signup_profile(member uuid, answers jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if length(answers::text) > 12000 then raise exception 'Your profile is too long.'; end if;
  delete from private.signup_profiles where saved_at < now() - interval '30 days';
  insert into private.signup_profiles (id, answers)
    select u.id, save_signup_profile.answers from auth.users u
    where u.id = member and u.email_confirmed_at is null and u.created_at > now() - interval '1 hour'
    on conflict (id) do nothing;
end $$;
revoke execute on function public.save_signup_profile(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_signup_profile(uuid, jsonb) to anon, authenticated;

-- Confirming the email puts the profile in place. If an answer can't be saved, the email is
-- still confirmed, and the website asks the member to finish their profile.
create or replace function private.finish_signup() returns trigger language plpgsql security definer set search_path = ''
as $$
declare a jsonb;
begin
  delete from private.signup_profiles where id = new.id returning answers into a;
  if a is null then return new; end if;
  begin
    update public.profiles set
      about = left(trim(coalesce(a ->> 'about', '')), 1500),
      hours = left(trim(coalesce(a ->> 'hours', '')), 120),
      can_host = coalesce((a ->> 'can_host')::boolean, false),
      can_travel = coalesce((a ->> 'can_travel')::boolean, false),
      terms_agreed_at = case when role = 'connoisseur' and a ->> 'terms' = 'true' then now() end
    where id = new.id;
    perform private.save_details(new.id, coalesce(a -> 'details', '{}'));
  exception when others then raise warning 'Sign-up profile not saved: %', sqlerrm;
  end;
  return new;
end $$;
revoke execute on function private.finish_signup() from public;

drop trigger if exists finish_signup on auth.users;
create trigger finish_signup after update of email_confirmed_at on auth.users for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.finish_signup();

select 'All set. New members can fill in their profile while signing up.' as result;
