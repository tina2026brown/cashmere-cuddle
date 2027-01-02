-- Lets members save a horoscope sign, and their hobbies and interests.
-- Run after search-filters.sql: SQL Editor, paste all of it, Run. Safe to run twice.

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

select 'All set. Members can now save a horoscope sign, hobbies and interests.' as result;
