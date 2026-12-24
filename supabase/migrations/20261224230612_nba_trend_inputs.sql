-- Inputs of the NBA trends page: compact history of the players of two teams and
-- every team game of the same seasons, both newest first. Server-only.

-- Players whose latest game this season was with p_teams, with all their games
-- since p_from_season: [game_id, date, team, opponent, home, minutes, pts, reb, ast, fg3m, season].
create or replace function public.nba_trend_players(p_teams text[], p_from_season text)
returns table (player_id integer, player_name text, team text, games jsonb)
language sql
stable
set search_path = public
as $$
  with latest as (
    select distinct on (g.player_id) g.player_id, g.player_name, g.team, g.season
    from public.nba_player_games g
    order by g.player_id, g.game_date desc
  )
  select l.player_id, l.player_name, l.team,
    jsonb_agg(jsonb_build_array(g.game_id, g.game_date, g.team, g.opponent, g.is_home, g.minutes, g.pts, g.reb, g.ast, g.fg3m, g.season) order by g.game_date desc)
  from latest l
  join public.nba_player_games g on g.player_id = l.player_id
  where l.team = any(p_teams) and l.season = (select max(season) from latest)
    and g.season >= p_from_season and g.season_type = 'Regular Season' and g.minutes > 0
  group by l.player_id, l.player_name, l.team;
$$;
revoke all on function public.nba_trend_players(text[], text) from public, anon, authenticated;
grant execute on function public.nba_trend_players(text[], text) to service_role;

-- One row per team: [game_id, date, opponent, home, points, player minutes, season].
-- The minutes tell a complete box score (240 or more) from one sent mid-game.
create or replace function public.nba_trend_teams(p_from_season text)
returns table (team text, games jsonb)
language sql
stable
set search_path = public
as $$
  with t as (
    select g.team, g.game_id, g.game_date, g.opponent, g.is_home, g.season, sum(g.pts) as pts, sum(g.minutes) as minutes
    from public.nba_player_games g
    where g.season >= p_from_season and g.season_type = 'Regular Season'
    group by g.team, g.game_id, g.game_date, g.opponent, g.is_home, g.season
  )
  select t.team, jsonb_agg(jsonb_build_array(t.game_id, t.game_date, t.opponent, t.is_home, t.pts, t.minutes, t.season) order by t.game_date desc)
  from t group by t.team;
$$;
revoke all on function public.nba_trend_teams(text) from public, anon, authenticated;
grant execute on function public.nba_trend_teams(text) to service_role;
