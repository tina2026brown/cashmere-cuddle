-- Commission requests: emails each connoisseur 4 hours after a session ends,
-- gives them 48 hours to pay, and pauses their account until it's paid.
-- Run once, after schema.sql: SQL Editor, paste all of it, Run.
-- Emails only go out once a Resend key named "resend_key" is saved in Supabase Vault.

create extension if not exists pg_net;
create extension if not exists pg_cron;

/* ---------- New columns ---------- */
alter table public.profiles drop constraint profiles_status_check,
  add constraint profiles_status_check check (status in ('pending', 'approved', 'paused', 'suspended')),
  add column terms_agreed_at timestamptz; -- when they agreed to the commission terms

alter table public.bookings drop constraint bookings_commission_status_check,
  add constraint bookings_commission_status_check check (commission_status in ('due', 'claimed', 'review', 'paid', 'waived')),
  add column mail_id bigint,              -- the email being sent
  add column mail_at timestamptz,         -- when we tried to send it
  add column mail_tries int not null default 0,
  add column grace_hours int not null default 48,
  add column requested_at timestamptz,    -- when the email was accepted for delivery
  add column due_by timestamptz,          -- requested_at + grace_hours
  add column overdue boolean not null default false;

/* ---------- Sending email ---------- */
-- Returns null, and sends nothing, until the key is in Vault
create function private.send_email(recipient text, subject text, message text) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_key';
  if k is null or recipient is null then return null; end if;
  return net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k),
    body := jsonb_build_object('from', 'Cashmere Cuddle <hello@cashmerecuddle.com>', 'reply_to', 'cashmere.2026.cuddle@gmail.com',
      'to', recipient, 'subject', subject, 'html',
      '<div style="font:16px/1.6 Arial,sans-serif;color:#26305e;max-width:560px">' || message || '<p>Cashmere Cuddle</p></div>'));
end $$;

create function private.la(t timestamptz) returns text language sql stable set search_path = ''
as $$ select to_char(t at time zone 'America/Los_Angeles', 'FMDay, FMMonth FMDD "at" FMHH12:MI AM') || ' Pacific' $$;

create function private.pay_link(amount numeric) returns text language sql immutable set search_path = ''
as $$ select 'https://cash.app/$Cashmerecuddle/' || to_char(amount, 'FM999990.00') $$;

/* ---------- Runs every 5 minutes ---------- */
create function private.run_commissions() returns void language plpgsql security definer set search_path = ''
as $$
declare b record; code int; found_reply boolean; mail text; usd text;
begin
  -- 1. Did the emails we sent get through? The 48 hours start only when one does.
  for b in select * from public.bookings where commission_status = 'due' and mail_id is not null and requested_at is null for update skip locked loop
    select true, r.status_code into found_reply, code from net._http_response r where r.id = b.mail_id;
    if code between 200 and 299 then
      update public.bookings set requested_at = now(), due_by = now() + grace_hours * interval '1 hour' where id = b.id;
    elsif found_reply or b.mail_at < now() - interval '30 minutes' then
      update public.bookings set mail_id = null where id = b.id; -- try again below
    end if;
    code := null; found_reply := null;
  end loop;

  -- 2. Ask for the commission, 4 hours after the session ends
  for b in select x.*, p.display_name, u.email from public.bookings x
      join public.profiles p on p.id = x.connoisseur join auth.users u on u.id = p.id
      where x.status = 'accepted' and x.commission_status = 'due' and x.requested_at is null and x.mail_id is null and x.mail_tries < 5
        and p.terms_agreed_at is not null and x.starts_at + (x.hours + 4) * interval '1 hour' <= now()
      order by x.starts_at limit 5 for update of x skip locked loop
    usd := '$' || to_char(b.commission, 'FM999990.00');
    update public.bookings set mail_at = now(), mail_id = private.send_email(b.email, 'Commission due: ' || usd,
      '<p>Hi ' || b.display_name || ',</p><p>Thank you for your session on ' || private.la(b.starts_at) || '. The 12% commission is <strong>' || usd || '</strong>.</p>'
      || '<p>Please pay it to <strong>$Cashmerecuddle</strong> on Cash App within ' || b.grace_hours || ' hours of this email.</p>'
      || '<p><a href="' || private.pay_link(b.commission) || '">Pay ' || usd || ' on Cash App</a></p>'
      || '<p>Then open <a href="https://cashmerecuddle.com/members/#sessions">your Sessions page</a> and choose <strong>I''ve paid</strong>. If the session didn''t happen, you can tell us there too.</p>'
      || '<p>If it isn''t paid in time, your account is suspended until it is.</p>') where id = b.id returning mail_id::text into mail;
    if mail is not null then update public.bookings set mail_tries = mail_tries + 1 where id = b.id; end if;
  end loop;

  -- 3. Not paid in time: pause the account
  for b in select x.*, p.display_name, p.status as member_status, u.email from public.bookings x
      join public.profiles p on p.id = x.connoisseur join auth.users u on u.id = p.id
      where x.status = 'accepted' and x.commission_status = 'due' and not x.overdue and x.due_by < now() for update of x skip locked loop
    update public.bookings set overdue = true where id = b.id;
    update public.profiles set status = 'paused' where id = b.connoisseur and status = 'approved';
    if found then
      usd := '$' || to_char(b.commission, 'FM999990.00');
      perform private.send_email(b.email, 'Your account is suspended until your commission is paid',
        '<p>Hi ' || b.display_name || ',</p><p>We haven''t received the <strong>' || usd || '</strong> commission for your session on ' || private.la(b.starts_at) || ', so your account is suspended.</p>'
        || '<p>You''re hidden from search and can''t accept new sessions. Sessions you already accepted are still on.</p>'
        || '<p><a href="' || private.pay_link(b.commission) || '">Pay ' || usd || ' on Cash App</a>, then choose <strong>I''ve paid</strong> on <a href="https://cashmerecuddle.com/members/#sessions">your Sessions page</a>. We''ll turn your account back on once we see the payment.</p>');
    end if;
  end loop;
end $$;

/* ---------- Actions the website can call ---------- */
create function public.agree_to_terms() returns void language plpgsql security definer set search_path = ''
as $$ begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  update public.profiles set terms_agreed_at = now() where id = auth.uid() and terms_agreed_at is null;
end $$;

-- "I've paid" stops the clock and tells the owner to look in Cash App
create function public.claim_paid(booking uuid) returns void language plpgsql security definer set search_path = ''
as $$
declare b record;
begin
  update public.bookings x set commission_status = 'claimed' from public.profiles p
    where x.id = booking and x.connoisseur = auth.uid() and p.id = x.connoisseur and x.status = 'accepted' and x.commission_status = 'due'
      and x.starts_at + x.hours * interval '1 hour' < now()
    returning x.starts_at, x.commission, p.display_name into b;
  if not found then raise exception 'This commission can''t be marked as paid now.'; end if;
  perform private.send_email('cashmere.2026.cuddle@gmail.com', b.display_name || ' says they paid $' || to_char(b.commission, 'FM999990.00'),
    '<p><strong>' || b.display_name || '</strong> says they paid the <strong>$' || to_char(b.commission, 'FM999990.00') || '</strong> commission for the session on ' || private.la(b.starts_at) || '.</p>'
    || '<p>Check Cash App, then open your <a href="https://cashmerecuddle.com/members/#admin">Review desk</a> and choose <strong>Mark as received</strong> or <strong>Not received</strong>.</p>');
end $$;

create or replace function public.session_didnt_happen(booking uuid) returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.bookings set commission_status = 'review' where id = booking and connoisseur = auth.uid() and status = 'accepted'
    and commission_status = 'due' and not overdue and (due_by is null or due_by > now()) and starts_at + hours * interval '1 hour' < now();
  if not found then raise exception 'This session can''t be changed now. Please email us.'; end if;
end $$;

create or replace function public.settle_commission(booking uuid, new_status text) returns void language plpgsql security definer set search_path = ''
as $$
declare b public.bookings; who text;
begin
  if not private.is_admin() then raise exception 'Only the owner can do this.'; end if;
  if new_status not in ('due', 'paid', 'waived') then raise exception 'Unknown status.'; end if;
  select * into b from public.bookings where id = booking for update;
  if new_status = 'due' then -- ask again: 24 hours if a payment never arrived, otherwise 48
    update public.bookings set commission_status = 'due', mail_id = null, mail_at = null, mail_tries = 0, requested_at = null, due_by = null,
      grace_hours = case when b.commission_status = 'claimed' then 24 else 48 end where id = booking;
    return;
  end if;
  update public.bookings set commission_status = new_status, overdue = false where id = booking;
  -- Turn a paused account back on once nothing is overdue
  update public.profiles p set status = 'approved' where p.id = b.connoisseur and p.status = 'paused'
    and not exists (select 1 from public.bookings x where x.connoisseur = p.id and x.overdue);
  if found then
    select u.email into who from auth.users u where u.id = b.connoisseur;
    perform private.send_email(who, 'Your account is active again', '<p>Thank you. Your commission is settled and your account is active again.</p>');
  end if;
end $$;

drop function public.commissions_due();
create function public.commissions_due() returns table (id uuid, connoisseur uuid, display_name text, starts_at timestamptz, total numeric,
  commission numeric, status text, rated boolean, debit_at timestamptz, problem text, auto_debit boolean, bank_linked boolean,
  requested_at timestamptz, due_by timestamptz, overdue boolean, mail_tries int)
language sql stable security definer set search_path = ''
as $$ select b.id, b.connoisseur, coalesce(p.display_name, 'Former member'), b.starts_at, b.rate * b.hours, b.commission, b.commission_status,
    b.rated, null::timestamptz, '', false, false, b.requested_at, b.due_by, b.overdue, b.mail_tries
  from public.bookings b left join public.profiles p on p.id = b.connoisseur
  where private.is_admin() and b.status = 'accepted' and b.commission_status in ('due', 'claimed', 'review')
    and b.starts_at + b.hours * interval '1 hour' < now() order by b.commission_status = 'claimed' desc, b.starts_at $$;

-- Accepting a session now needs an active account and the commission terms
create function private.check_accept() returns trigger language plpgsql security definer set search_path = ''
as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = new.connoisseur;
  if p.status = 'paused' then raise exception 'Your account is suspended until your commission is paid. Then you can accept new sessions.'; end if;
  if p.terms_agreed_at is null then raise exception 'Agree to the commission terms on your Profile page first.'; end if;
  return new;
end $$;
create trigger check_accept before update of status on public.bookings for each row
  when (new.status = 'accepted' and old.status is distinct from 'accepted') execute function private.check_accept();

/* ---------- Who may call what ---------- */
revoke execute on function private.send_email(text, text, text), private.la(timestamptz), private.pay_link(numeric),
  private.run_commissions(), private.check_accept() from public, anon, authenticated;
revoke execute on function public.agree_to_terms(), public.claim_paid(uuid), public.commissions_due() from public, anon, authenticated;
grant execute on function public.agree_to_terms(), public.claim_paid(uuid), public.commissions_due() to authenticated;

select cron.schedule('commission-requests', '*/5 * * * *', 'select private.run_commissions()');
