-- Box scores saved while a game was still being played must not feed props, the
-- model, sealed signals or their settlement (23/12/2026: 18 of the Lakers' 110 points).
-- A game counts only when both teams are stored, each has at least 235 minutes
-- (five players for 48, with rounding) and its points match the final score, when
-- nba_results has it. The rows stay in nba_player_games: a later delivery completes
-- them and the game appears by itself. To undo: point the functions back to the table.
create or replace view public.nba_complete_player_games with (security_invoker = true) as
  with sides as (
    select g.game_id, g.game_date, g.team, g.opponent, sum(g.minutes) as minutes, sum(g.pts) as pts
    from public.nba_player_games g
    group by g.game_id, g.game_date, g.team, g.opponent
  ), incomplete as (
    select s.game_id
    from sides s
    left join public.nba_results h on h.game_date = s.game_date and h.home = s.team and h.visitor = s.opponent
    left join public.nba_results v on v.game_date = s.game_date and v.visitor = s.team and v.home = s.opponent
    group by s.game_id
    having count(*) <> 2 or min(s.minutes) < 235
      or bool_or(s.pts <> coalesce(h.home_pts, v.visitor_pts, s.pts))
  )
  select g.* from public.nba_player_games g where g.game_id not in (select i.game_id from incomplete i);

revoke all on public.nba_complete_player_games from public, anon, authenticated;
grant select on public.nba_complete_player_games to service_role;

-- Same functions as before, reading only complete games. Permissions are kept.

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
    jsonb_agg(jsonb_build_array(r.game_date, r.opponent, r.is_home, r.minutes, r.pts, r.reb, r.ast, r.fg3m, r.season, r.team) order by r.game_date desc) as games
  from latest l
  join ranked r on r.player_id = l.player_id and r.rn <= least(greatest(p_limit, 1), 82)
  group by l.player_id, l.player_name, l.team;
$$;

create or replace function public.nba_model_player_history(p_teams text[], p_before date, p_limit integer default 82)
returns table (player_id integer, games jsonb)
language sql
stable
set search_path = public
as $$
  with latest as (
    select distinct on (g.player_id) g.player_id, g.team, g.season
    from public.nba_complete_player_games g
    where g.game_date < p_before
    order by g.player_id, g.game_date desc
  ), ranked as (
    select g.*, row_number() over (partition by g.player_id order by g.game_date desc) as rn
    from public.nba_complete_player_games g
    join latest l on l.player_id = g.player_id
    where l.team = any(p_teams) and l.season = (select max(season) from latest) and g.game_date < p_before and g.minutes > 0
  )
  select r.player_id,
    jsonb_agg(jsonb_build_array(r.game_date, r.minutes, r.pts, r.reb, r.ast, r.fg3m, r.fga, r.fg3a, r.fta) order by r.game_date desc)
  from ranked r
  where r.rn <= least(greatest(p_limit, 1), 82)
  group by r.player_id;
$$;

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
    from public.nba_complete_player_games g
    where g.game_date < p_before
    group by g.team, g.game_id, g.game_date, g.opponent
  )
  select t.team, jsonb_agg(jsonb_build_array(t.game_date, t.opponent, t.pts, t.reb, t.ast, t.fg3m, t.poss) order by t.game_date desc)
  from totals t
  where t.rn <= least(greatest(p_limit, 1), 82)
  group by t.team;
$$;

create or replace function public.nba_team_allowed(p_season text)
returns table (team text, games integer, pts numeric, reb numeric, ast numeric, fg3m numeric)
language sql
stable
set search_path = public
as $$
  select g.opponent as team,
         count(distinct g.game_id)::integer as games,
         round(sum(g.pts)::numeric / count(distinct g.game_id), 2),
         round(sum(g.reb)::numeric / count(distinct g.game_id), 2),
         round(sum(g.ast)::numeric / count(distinct g.game_id), 2),
         round(sum(g.fg3m)::numeric / count(distinct g.game_id), 2)
  from public.nba_complete_player_games g
  where g.season = p_season
  group by g.opponent;
$$;

create or replace function public.nba_team_allowed_by_position(p_season text)
returns table (team text, pos text, games integer, pts numeric, reb numeric, ast numeric, fg3m numeric)
language sql
stable
set search_path = public
as $$
  with g as (
    select x.opponent, x.game_id, left(p.position, 1) as pos, x.pts, x.reb, x.ast, x.fg3m
    from public.nba_complete_player_games x
    join public.nba_players p on p.player_id = x.player_id
    where x.season = p_season
  ), played as (
    select opponent, count(distinct game_id)::integer as games
    from public.nba_complete_player_games where season = p_season group by opponent
  )
  select g.opponent, g.pos, pl.games,
         round(sum(g.pts)::numeric / pl.games, 2),
         round(sum(g.reb)::numeric / pl.games, 2),
         round(sum(g.ast)::numeric / pl.games, 2),
         round(sum(g.fg3m)::numeric / pl.games, 2)
  from g join played pl on pl.opponent = g.opponent
  group by g.opponent, g.pos, pl.games;
$$;

create or replace function public.nba_team_recent_games(p_teams text[], p_limit integer default 20)
returns table (team text, games jsonb)
language sql
stable
set search_path = public
as $$
  with t as (
    select game_id, team, opponent, is_home, game_date, season, sum(pts)::integer as pf
    from public.nba_complete_player_games
    where team = any(p_teams)
    group by game_id, team, opponent, is_home, game_date, season
  ), o as (
    select game_id, team, sum(pts)::integer as pa
    from public.nba_complete_player_games
    where opponent = any(p_teams)
    group by game_id, team
  ), r as (
    select t.*, o.pa, row_number() over (partition by t.team order by t.game_date desc, t.game_id desc) as n
    from t join o on o.game_id = t.game_id and o.team = t.opponent
  )
  select team, jsonb_agg(jsonb_build_array(game_date, opponent, is_home, pf, pa, season) order by game_date desc, game_id desc)
  from r where n <= least(greatest(p_limit, 1), 82)
  group by team;
$$;

create or replace function public.nba_player_season(p_season text, p_season_type text default 'Regular Season')
returns table (player_id integer, player_name text, team text, gp integer, w integer, l integer,
  min numeric, pts integer, fgm integer, fga integer, fg3m integer, fg3a integer, ftm integer, fta integer,
  oreb integer, dreb integer, reb integer, ast integer, tov integer, stl integer, blk integer, pf integer, plus_minus integer)
language sql
stable
set search_path = public
as $$
  select g.player_id,
         (array_agg(g.player_name order by g.game_date desc))[1],
         (array_agg(g.team order by g.game_date desc))[1],
         count(*)::integer,
         count(*) filter (where g.won)::integer,
         count(*) filter (where g.won = false)::integer,
         sum(g.minutes), sum(g.pts)::integer, sum(g.fgm)::integer, sum(g.fga)::integer, sum(g.fg3m)::integer, sum(g.fg3a)::integer,
         sum(g.ftm)::integer, sum(g.fta)::integer, sum(g.oreb)::integer, sum(g.dreb)::integer, sum(g.reb)::integer, sum(g.ast)::integer,
         sum(g.tov)::integer, sum(g.stl)::integer, sum(g.blk)::integer, sum(g.pf)::integer, coalesce(sum(g.plus_minus), 0)::integer
  from public.nba_complete_player_games g
  where g.season = p_season and g.season_type = p_season_type
  group by g.player_id;
$$;

create or replace function public.nba_team_season_games(p_season text, p_season_type text default 'Regular Season')
returns table (team text, game_id text, game_date date, is_home boolean, opponent text, pts integer, opp_pts integer,
  fgm integer, fga integer, fg3m integer, fg3a integer, ftm integer, fta integer, oreb integer, dreb integer, reb integer,
  ast integer, tov integer, stl integer, blk integer, pf integer)
language sql
stable
set search_path = public
as $$
  with t as (
    select g.team, g.game_id, g.game_date, g.is_home, g.opponent,
           sum(g.pts)::integer pts, sum(g.fgm)::integer fgm, sum(g.fga)::integer fga, sum(g.fg3m)::integer fg3m, sum(g.fg3a)::integer fg3a,
           sum(g.ftm)::integer ftm, sum(g.fta)::integer fta, sum(g.oreb)::integer oreb, sum(g.dreb)::integer dreb, sum(g.reb)::integer reb,
           sum(g.ast)::integer ast, sum(g.tov)::integer tov, sum(g.stl)::integer stl, sum(g.blk)::integer blk, sum(g.pf)::integer pf
    from public.nba_complete_player_games g
    where g.season = p_season and g.season_type = p_season_type
    group by g.team, g.game_id, g.game_date, g.is_home, g.opponent
  )
  select t.team, t.game_id, t.game_date, t.is_home, t.opponent, t.pts, o.pts,
         t.fgm, t.fga, t.fg3m, t.fg3a, t.ftm, t.fta, t.oreb, t.dreb, t.reb, t.ast, t.tov, t.stl, t.blk, t.pf
  from t join t o on o.game_id = t.game_id and o.team = t.opponent
  order by t.team, t.game_date desc;
$$;

create or replace function public.nba_teams_played(p_days date[])
returns table (team text, game_date date)
language sql
stable
set search_path = public
as $$
  select distinct team, game_date from public.nba_complete_player_games where game_date = any(p_days);
$$;
