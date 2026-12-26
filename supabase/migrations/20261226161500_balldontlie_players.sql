-- Player statistics and injuries from balldontlie (ALL-STAR plan). Nothing existing
-- is changed: to undo, drop the two tables, the sequence and the two functions.

-- Its player ids are not the NBA's. Every stored game uses the NBA id, so each
-- provider player is linked once to the player we already know; one we have never
-- seen gets an id of ours, above any real one.
create sequence if not exists public.nba_own_player_ids as integer start 1900000000 minvalue 1900000000;
create table if not exists public.nba_player_links (
  bdl_id bigint primary key check (bdl_id > 0),
  player_id integer not null check (player_id > 0),
  player_name text not null check (length(player_name) between 1 and 80),
  method text not null check (method in ('name', 'similar', 'new')),
  created_at timestamptz not null default now()
);
alter table public.nba_player_links enable row level security;
revoke all on public.nba_player_links from public, anon, authenticated, service_role;
grant select, insert on public.nba_player_links to service_role;
revoke all on sequence public.nba_own_player_ids from public, anon, authenticated;
grant usage on sequence public.nba_own_player_ids to service_role;

-- p_players: [{ bdl_id, player_id | null, player_name, method }]. The first link of a player stays.
create or replace function public.nba_link_players(p_players jsonb)
returns table (bdl_id bigint, player_id integer)
language plpgsql
set search_path = public
as $$
#variable_conflict use_column
begin
  insert into nba_player_links (bdl_id, player_id, player_name, method)
  select x.bdl_id, coalesce(x.player_id, nextval('nba_own_player_ids')::integer), x.player_name, x.method
  from jsonb_to_recordset(p_players) as x(bdl_id bigint, player_id integer, player_name text, method text)
  where not exists (select 1 from nba_player_links l where l.bdl_id = x.bdl_id)
  on conflict (bdl_id) do nothing;
  return query select l.bdl_id, l.player_id from nba_player_links l
    where l.bdl_id in (select (e->>'bdl_id')::bigint from jsonb_array_elements(p_players) e);
end $$;
revoke all on function public.nba_link_players(jsonb) from public, anon, authenticated;
grant execute on function public.nba_link_players(jsonb) to service_role;

-- What is stored of the games of some days, one row per team.
create or replace function public.nba_box_status(p_days date[])
returns table (game_date date, team text, opponent text, game_id text, source text, complete boolean, ingested_at timestamptz)
language sql
stable
set search_path = public
as $$
  select g.game_date, g.team, g.opponent, g.game_id,
         case when bool_or(g.source = 'balldontlie') then 'balldontlie' else min(g.source) end,
         exists (select 1 from public.nba_complete_player_games c where c.game_id = g.game_id and c.game_date = any(p_days)),
         max(g.ingested_at)
  from public.nba_player_games g
  where g.game_date = any(p_days)
  group by g.game_date, g.team, g.opponent, g.game_id;
$$;
revoke all on function public.nba_box_status(date[]) from public, anon, authenticated;
grant execute on function public.nba_box_status(date[]) to service_role;

-- What the injury report said each day and since when: the record a model needs
-- to learn from absences known before the game. One row per player, day and status.
create table if not exists public.nba_injury_reports (
  day date not null,
  bdl_id bigint not null check (bdl_id > 0),
  status text not null check (length(status) between 1 and 40),
  player_id integer check (player_id > 0),
  player_name text not null check (length(player_name) between 1 and 80),
  team text check (team ~ '^[A-Z]{3}$'),
  return_date text check (length(return_date) <= 40),
  description text check (length(description) <= 2000),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (day, bdl_id, status)
);
create index if not exists nba_injury_reports_player on public.nba_injury_reports (player_id, day desc);
alter table public.nba_injury_reports enable row level security;
revoke all on public.nba_injury_reports from public, anon, authenticated, service_role;
grant select, insert, update on public.nba_injury_reports to service_role;
