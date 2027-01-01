-- Photos: up to 20 pictures on each member's profile.
-- Run after search-filters.sql: SQL Editor, paste all of it, Run. Safe to run twice.

create table if not exists public.member_photos (
  id uuid primary key default gen_random_uuid(),
  member uuid not null references public.profiles (id) on delete cascade,
  path text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists member_photos_member on public.member_photos (member, created_at);

-- Keep the photo each member already has
insert into public.member_photos (member, path)
  select id, photo_path from public.profiles where photo_path is not null
  on conflict (path) do nothing;

-- The limit. If you change it, change MAX_PHOTOS in members/js/app.js too.
create or replace function private.photo_limit() returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  perform 1 from public.profiles where id = new.member for update; -- one upload counted at a time
  if (select count(*) from public.member_photos where member = new.member) >= 20 then
    raise exception 'You can have up to 20 photos. Remove one to add another.';
  end if;
  return new;
end $$;
revoke execute on function private.photo_limit() from public;
drop trigger if exists photo_limit on public.member_photos;
create trigger photo_limit before insert on public.member_photos for each row execute function private.photo_limit();

alter table public.member_photos enable row level security;
revoke all on public.member_photos from anon, authenticated;
grant select, delete on public.member_photos to authenticated;
grant insert (member, path) on public.member_photos to authenticated;

-- Signed-in members see the photos of anyone whose profile they can open
drop policy if exists "see photos" on public.member_photos;
create policy "see photos" on public.member_photos for select to authenticated
  using (member = auth.uid() or private.is_admin()
    or (not private.blocked(member) and (private.bookable(member) or private.listed(member) or private.knows(member))));
drop policy if exists "add your photos" on public.member_photos;
create policy "add your photos" on public.member_photos for insert to authenticated
  with check (member = auth.uid() and split_part(path, '/', 1) = auth.uid()::text);
drop policy if exists "remove your photos" on public.member_photos;
create policy "remove your photos" on public.member_photos for delete to authenticated using (member = auth.uid());

notify pgrst, 'reload schema';
select 'All set. Members can now add up to 20 photos.' as result;
