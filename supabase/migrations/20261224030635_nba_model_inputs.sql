-- Inputs of the nba-props model (src/lib/models/nba-props-model.js). Both
-- functions only return games before p_before, the day being predicted.

-- Compact, newest-first history of every player whose latest game was with p_teams:
-- [date, minutes, pts, reb, ast, fg3m, fga, fg3a, fta].
create or replace function public.nba_model_player_history(p_teams text[], p_before date, p_limit integer default 82)
returns table (player_id integer, games jsonb)
language sql
stable
set search_path = public
as $$
  with latest as (
    select distinct on (g.player_id) g.player_id, g.team, g.season
    from public.nba_player_games g
    where g.game_date < p_before
    order by g.player_id, g.game_date desc
  ), ranked as (
    select g.*, row_number() over (partition by g.player_id order by g.game_date desc) as rn
    from public.nba_player_games g
    join latest l on l.player_id = g.player_id
    where l.team = any(p_teams) and l.season = (select max(season) from latest) and g.game_date < p_before and g.minutes > 0
  )
  select r.player_id,
    jsonb_agg(jsonb_build_array(r.game_date, r.minutes, r.pts, r.reb, r.ast, r.fg3m, r.fga, r.fg3a, r.fta) order by r.game_date desc)
  from ranked r
  where r.rn <= least(greatest(p_limit, 1), 82)
  group by r.player_id;
$$;
revoke all on function public.nba_model_player_history(text[], date, integer) from public, anon, authenticated;
grant execute on function public.nba_model_player_history(text[], date, integer) to service_role;

-- Totals of recent games per team, one row per team: [date, opponent, pts, reb, ast, fg3m, possessions].
create or replace function public.nba_model_team_games(p_before date, p_limit integer default 60)
returns table (team text, games jsonb)
language sql
stable
set search_path = public
as $$
  with totals as (
    select g.team, g.game_date, g.opponent, sum(g.pts) as pts, sum(g.reb) as reb, sum(g.ast) as ast, sum(g.fg3m) as fg3m,
      sum(g.fga) + 0.44 * sum(g.fta) - sum(g.oreb) + sum(g.tov) as poss,
      row_number() over (partition by g.team order by g.game_date desc) as rn
    from public.nba_player_games g
    where g.game_date < p_before
    group by g.team, g.game_id, g.game_date, g.opponent
  )
  select t.team, jsonb_agg(jsonb_build_array(t.game_date, t.opponent, t.pts, t.reb, t.ast, t.fg3m, t.poss) order by t.game_date desc)
  from totals t
  where t.rn <= least(greatest(p_limit, 1), 82)
  group by t.team;
$$;
revoke all on function public.nba_model_team_games(date, integer) from public, anon, authenticated;
grant execute on function public.nba_model_team_games(date, integer) to service_role;

-- Sportsbook player lines exactly as they were bought, kept so the model can be
-- compared with the market later. provider_cache only holds the latest copy.
create table if not exists public.nba_player_lines (
  event_id text not null check (length(event_id) between 1 and 64),
  market text not null check (market in ('player_points')),
  player_key text not null check (length(player_key) between 1 and 80),
  fetched_at timestamptz not null,
  player_name text not null,
  commence_time timestamptz not null,
  consensus numeric not null check (consensus > 0 and consensus < 100),
  books jsonb not null check (jsonb_typeof(books) = 'array' and jsonb_array_length(books) > 0),
  source text not null default 'The Odds API',
  primary key (event_id, market, player_key, fetched_at),
  check (fetched_at < commence_time)
);
create index if not exists nba_player_lines_commence on public.nba_player_lines (commence_time desc);
alter table public.nba_player_lines enable row level security;
revoke all on public.nba_player_lines from anon, authenticated;
-- Append-only: a market record that could be edited afterwards would prove nothing.
revoke all on public.nba_player_lines from service_role;
grant select, insert on public.nba_player_lines to service_role;

-- Rescue the lines still in the cache, which the next purchase would overwrite.
insert into public.nba_player_lines (event_id, market, player_key, fetched_at, player_name, commence_time, consensus, books)
select p.value->>'eventId', 'player_points', p.key, (e.value->>'fetchedAt')::timestamptz, p.value->>'name', (e.value->>'commenceTime')::timestamptz, (p.value->>'consensus')::numeric, p.value->'books'
from public.provider_cache c
cross join lateral jsonb_each(c.payload->'players') p
join lateral jsonb_each(c.payload->'events') e on e.key = p.value->>'eventId'
where c.key = 'niosports:odds:nba:player-points:v1' and jsonb_typeof(c.payload->'events') = 'object'
  and (e.value->>'fetchedAt')::timestamptz < (e.value->>'commenceTime')::timestamptz and (p.value->>'consensus') is not null
on conflict do nothing;
