-- Forum: discussions and replies, for signed-in members only.
-- Run after search-filters.sql: SQL Editor, paste all of it, Run. Safe to run twice.

create table if not exists public.forum_topics (
  id uuid primary key default gen_random_uuid(),
  author uuid not null references public.profiles (id) on delete cascade,
  title text not null check (length(trim(title)) between 3 and 120),
  body text not null check (length(trim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);
create table if not exists public.forum_replies (
  id uuid primary key default gen_random_uuid(),
  topic uuid not null references public.forum_topics (id) on delete cascade,
  author uuid not null references public.profiles (id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 3000),
  created_at timestamptz not null default now()
);
create index if not exists forum_topics_author on public.forum_topics (author, created_at);
create index if not exists forum_replies_topic on public.forum_replies (topic, created_at);
create index if not exists forum_replies_author on public.forum_replies (author, created_at);

-- Slows down spam: 10 posts in 10 minutes
create or replace function private.forum_pace() returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  if (select count(*) from public.forum_topics where author = new.author and created_at > now() - interval '10 minutes')
    + (select count(*) from public.forum_replies where author = new.author and created_at > now() - interval '10 minutes') >= 10
  then raise exception 'You''re posting quickly. Wait a few minutes, then try again.'; end if;
  return new;
end $$;
revoke execute on function private.forum_pace() from public;
drop trigger if exists forum_pace on public.forum_topics;
create trigger forum_pace before insert on public.forum_topics for each row execute function private.forum_pace();
drop trigger if exists forum_pace on public.forum_replies;
create trigger forum_pace before insert on public.forum_replies for each row execute function private.forum_pace();

alter table public.forum_topics enable row level security;
alter table public.forum_replies enable row level security;
revoke all on public.forum_topics, public.forum_replies from anon, authenticated;
grant insert (author, title, body), select (id, author), delete on public.forum_topics to authenticated;
grant insert (topic, author, body), select (id, author), delete on public.forum_replies to authenticated;

drop policy if exists "find your own or moderate" on public.forum_topics;
create policy "find your own or moderate" on public.forum_topics for select to authenticated using (author = auth.uid() or private.is_admin());
drop policy if exists "start a discussion" on public.forum_topics;
create policy "start a discussion" on public.forum_topics for insert to authenticated with check (author = auth.uid() and private.is_active());
drop policy if exists "delete your own or moderate" on public.forum_topics;
create policy "delete your own or moderate" on public.forum_topics for delete to authenticated using (author = auth.uid() or private.is_admin());
drop policy if exists "find your own or moderate" on public.forum_replies;
create policy "find your own or moderate" on public.forum_replies for select to authenticated using (author = auth.uid() or private.is_admin());
drop policy if exists "reply" on public.forum_replies;
create policy "reply" on public.forum_replies for insert to authenticated with check (author = auth.uid() and private.is_active());
drop policy if exists "delete your own or moderate" on public.forum_replies;
create policy "delete your own or moderate" on public.forum_replies for delete to authenticated using (author = auth.uid() or private.is_admin());

-- What members read. Posts by blocked or suspended members are left out.
create or replace view public.forum_posts as
  select r.id, r.topic, r.author, r.body, r.created_at, p.display_name, p.photo_path, private.bookable(p.id) or private.listed(p.id) as can_open
  from public.forum_replies r join public.profiles p on p.id = r.author
  where auth.uid() is not null and p.status <> 'suspended' and not private.blocked(p.id);
create or replace view public.forum_list as
  select t.id, t.author, t.title, t.body, t.created_at, p.display_name, p.photo_path, private.bookable(p.id) or private.listed(p.id) as can_open,
    (select count(*)::int from public.forum_posts r where r.topic = t.id) as replies,
    greatest(t.created_at, (select max(r.created_at) from public.forum_posts r where r.topic = t.id)) as last_at
  from public.forum_topics t join public.profiles p on p.id = t.author
  where auth.uid() is not null and p.status <> 'suspended' and not private.blocked(p.id);
revoke all on public.forum_posts, public.forum_list from anon, authenticated;
grant select on public.forum_posts, public.forum_list to authenticated;

notify pgrst, 'reload schema';
