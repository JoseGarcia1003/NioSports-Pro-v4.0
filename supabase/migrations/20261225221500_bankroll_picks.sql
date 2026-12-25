-- Bets saved from a signal, a prop or a game market: what was picked travels with
-- the ticket, so it can be settled from the final result without the member.
-- The ledger stays append-only: a wrong settlement is fixed with a new entry.
alter table public.bankroll_tickets
  add column if not exists pick jsonb check (pick is null or (jsonb_typeof(pick) = 'object' and pg_column_size(pick) < 2048)),
  add column if not exists result jsonb check (result is null or pg_column_size(result) < 1024),
  add column if not exists settled_at timestamptz,
  add column if not exists settled_by text check (settled_by in ('auto','manual'));
create index if not exists tickets_pending_picks on public.bankroll_tickets (created_at) where status = 'pending' and pick is not null;

update public.bankroll_tickets t set settled_at = e.created_at, settled_by = 'manual'
  from public.ledger_entries e where e.ticket_id = t.id and e.kind = 'settle' and t.settled_at is null;

create or replace function public.bankroll_ticket_settled()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.status = 'pending' and new.status <> 'pending' then
    new.settled_at := now(); new.settled_by := 'manual';
  end if;
  return new;
end $$;
drop trigger if exists bankroll_ticket_settled on public.bankroll_tickets;
create trigger bankroll_ticket_settled before update on public.bankroll_tickets
  for each row execute function public.bankroll_ticket_settled();

-- A stake with its pick, in one transaction and with the same idempotency key.
create or replace function public.bankroll_stake_pick(p_user text, p_key text, p_amount bigint, p_odds numeric, p_note text, p_pick jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
begin
  if p_pick is null or jsonb_typeof(p_pick) <> 'object' then raise exception 'Invalid pick'; end if;
  perform bankroll_apply(p_user, p_key, 'stake', p_amount, null, p_odds, null, p_note);
  update bankroll_tickets set pick = p_pick where id = p_user || ':' || p_key and user_id = p_user and pick is null;
  return bankroll_snapshot(p_user);
end $$;

-- Settlement from a final result. False when somebody settled the ticket first.
create or replace function public.bankroll_settle_auto(p_ticket text, p_outcome text, p_result jsonb)
returns boolean language plpgsql security invoker set search_path = public as $$
declare t bankroll_tickets; owner text;
begin
  select user_id into owner from bankroll_tickets where id = p_ticket;
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner, 1));
  select * into t from bankroll_tickets where id = p_ticket;
  if t.status <> 'pending' or t.pick is null then return false; end if;
  perform bankroll_apply(owner, 'auto-' || md5(p_ticket), 'settle', 0, p_ticket, null, p_outcome, t.note);
  update bankroll_tickets set settled_by = 'auto', result = p_result where id = p_ticket;
  return true;
end $$;

-- The member corrects a settled ticket: the difference is a new ledger entry.
create or replace function public.bankroll_correct(p_user text, p_key text, p_ticket text, p_outcome text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare w bankroll_wallets; t bankroll_tickets; previous ledger_entries; fingerprint jsonb; delta bigint;
begin
  if p_user is null or length(p_user) = 0 or p_key is null or length(p_key) < 16 then raise exception 'Invalid identity or key'; end if;
  if p_outcome is null or p_outcome not in ('win','loss','push','void') then raise exception 'Invalid settlement'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user, 1));
  fingerprint := jsonb_build_array('correct', p_ticket, p_outcome);
  select * into previous from ledger_entries where user_id = p_user and request_key = p_key;
  if found then
    if previous.request <> fingerprint then raise exception 'Idempotency key reused'; end if;
    return bankroll_snapshot(p_user);
  end if;
  select * into t from bankroll_tickets where id = p_ticket and user_id = p_user for update;
  if not found or t.status = 'pending' or t.status = p_outcome then raise exception 'Ticket unavailable'; end if;
  select * into w from bankroll_wallets where user_id = p_user for update;
  delta := (case p_outcome when 'win' then round(t.stake_minor * t.odds) when 'loss' then 0 else t.stake_minor end)
         - (case t.status when 'win' then round(t.stake_minor * t.odds) when 'loss' then 0 else t.stake_minor end);
  if w.available_minor + delta < 0 then raise exception 'Insufficient balance'; end if;
  update bankroll_wallets set available_minor = available_minor + delta, profit_minor = profit_minor + delta,
    settled_stake_minor = settled_stake_minor
      + (case when p_outcome in ('win','loss') then t.stake_minor else 0 end)
      - (case when t.status in ('win','loss') then t.stake_minor else 0 end)
    where user_id = p_user;
  update bankroll_tickets set status = p_outcome, settled_by = 'manual', settled_at = now() where id = t.id;
  insert into ledger_entries(user_id, request_key, request, kind, delta_minor, balance_minor, ticket_id, note)
    values (p_user, p_key, fingerprint, 'correct', delta, w.available_minor + delta, t.id, t.note);
  return bankroll_snapshot(p_user);
end $$;

revoke all on function public.bankroll_stake_pick(text,text,bigint,numeric,text,jsonb), public.bankroll_settle_auto(text,text,jsonb),
  public.bankroll_correct(text,text,text,text) from public, anon, authenticated;
grant execute on function public.bankroll_stake_pick(text,text,bigint,numeric,text,jsonb), public.bankroll_settle_auto(text,text,jsonb),
  public.bankroll_correct(text,text,text,text) to service_role;
