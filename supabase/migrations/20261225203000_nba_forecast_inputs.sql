-- Inputs of nba-props@2.0.0 and nba-games@1.0.0, and a permanent record of the
-- sportsbooks' game lines. Nothing existing is removed: to undo, drop the function
-- and the table, and restore nba_recent_player_games from 20261225000340.

-- Every complete player-game between two days, one CSV line each. A single text
-- value, because the API caps row sets at 1,000. Same columns the training reads:
-- player,date,team,opponent,home,minutes,pts,reb,ast,fg3m,fga,fg3a,fta,oreb,tov,stl,blk
create or replace function public.nba_model_rows(p_since date, p_before date)
returns text
language sql
stable
set search_path = public
as $$
  select string_agg(concat_ws(',', g.player_id, g.game_date, g.team, g.opponent, g.is_home::int, g.minutes,
    g.pts, g.reb, g.ast, g.fg3m, g.fga, g.fg3a, g.fta, g.oreb, g.tov, g.stl, g.blk), E'\n' order by g.game_date, g.player_id)
  from public.nba_complete_player_games g
  where g.minutes > 0 and g.game_date >= p_since and g.game_date < p_before;
$$;
revoke all on function public.nba_model_rows(date, date) from public, anon, authenticated;
grant execute on function public.nba_model_rows(date, date) to service_role;

-- Same function, with game id, turnovers, steals and blocks at the end of each game.
create or replace function public.nba_recent_player_games(p_teams text[], p_limit integer default 20)
returns table (player_id integer, player_name text, team text, games jsonb)
language sql
stable
set search_path = public
as $$
  with latest as (
    select distinct on (g.player_id) g.player_id, g.player_name, g.team
    from public.nba_complete_player_games g
    order by g.player_id, g.game_date desc
  ), ranked as (
    select g.*, row_number() over (partition by g.player_id order by g.game_date desc) as rn
    from public.nba_complete_player_games g
    join latest l on l.player_id = g.player_id
    where l.team = any(p_teams)
  )
  select l.player_id, l.player_name, l.team,
    jsonb_agg(jsonb_build_array(r.game_date, r.opponent, r.is_home, r.minutes, r.pts, r.reb, r.ast, r.fg3m, r.season, r.team, r.game_id, r.tov, r.stl, r.blk) order by r.game_date desc) as games
  from latest l
  join ranked r on r.player_id = l.player_id and r.rn <= least(greatest(p_limit, 1), 82)
  group by l.player_id, l.player_name, l.team;
$$;

-- Moneyline, spread and total of every game exactly as they were bought, kept so
-- the games model can be compared with the market. Append-only, before tip-off.
create table if not exists public.nba_game_lines (
  event_id text not null check (length(event_id) between 1 and 64),
  fetched_at timestamptz not null,
  commence_time timestamptz not null,
  home text not null,
  visitor text not null,
  books jsonb not null check (jsonb_typeof(books) = 'array' and jsonb_array_length(books) > 0),
  source text not null default 'The Odds API',
  primary key (event_id, fetched_at),
  check (fetched_at < commence_time)
);
create index if not exists nba_game_lines_commence on public.nba_game_lines (commence_time desc);
alter table public.nba_game_lines enable row level security;
revoke all on public.nba_game_lines from anon, authenticated, service_role;
grant select, insert on public.nba_game_lines to service_role;
