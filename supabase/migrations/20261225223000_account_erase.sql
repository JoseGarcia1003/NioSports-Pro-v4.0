-- A person can erase their own account. The log of limit changes stays
-- append-only for everything else: only this function may remove its rows, and
-- only those of the account being erased.
create or replace function public.bankroll_limit_events_immutable()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' and old.user_id = current_setting('nio.erasing', true) then return old; end if;
  raise exception 'Limit history is append-only';
end; $$;

create or replace function public.account_erase(p_user text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or length(p_user) = 0 then raise exception 'Invalid identity'; end if;
  -- Same locks as billing_apply_event and bankroll_apply.
  perform pg_advisory_xact_lock(hashtextextended(p_user, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_user, 1));
  if exists (select 1 from billing_accounts where user_id = p_user and subscription_status in ('active','trialing','past_due')) then
    raise exception 'Active subscription';
  end if;
  perform set_config('nio.erasing', p_user, true);
  delete from ledger_entries where user_id = p_user;
  delete from bankroll_tickets where user_id = p_user;
  delete from bankroll_wallets where user_id = p_user;
  delete from bankroll_limit_events where user_id = p_user;
  delete from bankroll_limits where user_id = p_user;
  delete from billing_events where user_id = p_user;
  delete from billing_accounts where user_id = p_user;
  delete from picks where user_id = p_user;
  delete from bankroll_transactions where user_id = p_user;
  delete from user_profiles where id = p_user;
  perform set_config('nio.erasing', '', true);
end; $$;
revoke all on function public.account_erase(text) from public, anon, authenticated;
grant execute on function public.account_erase(text) to service_role;
