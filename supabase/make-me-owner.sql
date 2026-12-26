-- Run this after you sign up on your own site. It opens the Review desk,
-- where you approve new connoisseurs. Put your email between the quotes first.
insert into private.admins (id)
select id from auth.users where email = lower('YOUR-EMAIL-HERE')
returning 'You are now the owner' as result;
