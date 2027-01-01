-- Favorites: lets members save specialists they like. Each list is private to its member.
-- Run after schema.sql: SQL Editor, paste all of it, Run. Safe to run twice.

create table if not exists public.favorites (
  member uuid not null references public.profiles (id) on delete cascade,
  specialist uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (member, specialist),
  check (member <> specialist)
);
alter table public.favorites enable row level security;
revoke all on public.favorites from anon, authenticated;
grant select, delete on public.favorites to authenticated;
grant insert (member, specialist) on public.favorites to authenticated;

drop policy if exists "see your favorites" on public.favorites;
create policy "see your favorites" on public.favorites for select to authenticated using (member = auth.uid());
drop policy if exists "save a specialist" on public.favorites;
create policy "save a specialist" on public.favorites for insert to authenticated
  with check (member = auth.uid() and private.bookable(specialist) and not private.blocked(specialist));
drop policy if exists "remove a favorite" on public.favorites;
create policy "remove a favorite" on public.favorites for delete to authenticated using (member = auth.uid());
