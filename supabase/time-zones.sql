-- Time zones: commission emails show session times in the specialist's own time zone.
-- Run after commission-requests.sql and search-filters.sql: SQL Editor, paste all of it, Run.
-- Safe to run twice.

-- Noted from the member's browser when they use the site. Only they can read it.
alter table public.member_details add column if not exists time_zone text;

create or replace function public.my_time_zone(zone text) returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or exists (select 1 from public.member_details where id = auth.uid() and time_zone = zone) then return; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = zone) then return; end if;
  insert into public.member_details (id, time_zone) select id, zone from public.profiles where id = auth.uid()
    on conflict (id) do update set time_zone = excluded.time_zone;
end $$;
revoke execute on function public.my_time_zone(text) from public, anon, authenticated;
grant execute on function public.my_time_zone(text) to authenticated;

-- A date and time as this member would say it, such as "Friday, January 1 at 5:00 PM Eastern".
-- Pacific is used until we know their time zone.
create or replace function private.la(t timestamptz, who uuid) returns text language sql stable security definer set search_path = ''
as $$ select coalesce((select to_char(t at time zone z.name, 'FMDay, FMMonth FMDD "at" FMHH12:MI AM') || ' ' ||
    case when z.abbrev in ('EST', 'EDT') then 'Eastern' when z.abbrev in ('CST', 'CDT') then 'Central'
      when z.abbrev in ('MST', 'MDT') then 'Mountain' when z.abbrev in ('PST', 'PDT') then 'Pacific'
      when z.abbrev in ('AKST', 'AKDT') then 'Alaska' when z.abbrev = 'HST' then 'Hawaii'
      else '(' || replace(z.name, '_', ' ') || ')' end
  from public.member_details d join pg_catalog.pg_timezone_names z on z.name = d.time_zone where d.id = who), private.la(t)) $$;
revoke execute on function private.la(timestamptz, uuid) from public, anon, authenticated;

-- The two emails to specialists now use it. Nothing else about the commission changes.
do $$ begin
  execute replace(pg_get_functiondef('private.run_commissions()'::regprocedure), 'private.la(b.starts_at)', 'private.la(b.starts_at, b.connoisseur)');
end $$;

select 'All set. Commission emails now use each specialist''s time zone.' as result;
