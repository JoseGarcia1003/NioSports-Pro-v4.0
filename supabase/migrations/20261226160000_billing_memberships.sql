-- Subscriptions no longer depend on Stripe, which does not accept accounts from
-- Ecuador. Same table, neutral names. One payer may cover two accounts, so the
-- customer stops being unique; a subscription still belongs to one account only.
alter table public.billing_accounts rename column stripe_customer_id to customer_id;
alter table public.billing_accounts rename column stripe_subscription_id to subscription_id;
alter table public.billing_accounts drop constraint billing_accounts_stripe_customer_id_key;
drop function public.billing_apply_event(text,text,bigint,text,text,text,text,text,timestamptz);

-- p_updated: when the membership last changed at the processor, in milliseconds.
create function public.billing_apply_membership(p_event text, p_type text, p_user text, p_customer text,
  p_membership text, p_plan text, p_status text, p_end timestamptz, p_updated bigint)
returns boolean language plpgsql security invoker set search_path = public as $$
declare old public.billing_accounts; known boolean; inserted integer;
begin
  if p_event is null or p_user is null or p_membership is null or p_updated is null then raise exception 'Incomplete membership'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user, 0));
  select * into old from billing_accounts where user_id = p_user;
  known := found;
  -- Nothing to take away, and a late notice must not bring back an erased account.
  if not known and p_plan = 'free' then return false; end if;
  insert into billing_events(event_id,user_id,event_type,event_created) values(p_event,p_user,p_type,p_updated) on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return false; end if;
  if known and old.subscription_id = p_membership then
    if old.last_event_created > p_updated then return false; end if;
  elsif known and old.subscription_id is not null then
    -- Another membership of the same person only counts if it gives more access.
    if p_plan = 'free' then return false; end if;
    if old.plan <> 'free' and old.subscription_status in ('active','trialing')
      and old.current_period_end > now() and old.current_period_end >= p_end then return false; end if;
  end if;
  insert into billing_accounts(user_id,customer_id,subscription_id,plan,subscription_status,current_period_end,last_event_created)
  values(p_user,p_customer,p_membership,p_plan,p_status,p_end,p_updated)
  on conflict(user_id) do update set customer_id=excluded.customer_id, subscription_id=excluded.subscription_id,
    plan=excluded.plan, subscription_status=excluded.subscription_status,
    current_period_end=excluded.current_period_end, last_event_created=excluded.last_event_created, updated_at=now();
  return true;
end $$;
revoke all on function public.billing_apply_membership(text,text,text,text,text,text,text,timestamptz,bigint) from public, anon, authenticated;
grant execute on function public.billing_apply_membership(text,text,text,text,text,text,text,timestamptz,bigint) to service_role;
