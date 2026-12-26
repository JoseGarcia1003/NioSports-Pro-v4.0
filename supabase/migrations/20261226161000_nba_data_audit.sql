-- Daily check of the stored data: every game of the season is compared with the
-- final result of the other provider and with itself. Read by the daily run and
-- shown in the owner's health panel.
alter table public.ingest_runs drop constraint ingest_runs_kind_check;
alter table public.ingest_runs add constraint ingest_runs_kind_check
  check (kind in ('schedule', 'results', 'boxscores', 'odds', 'injuries', 'lineups', 'anchors', 'audit'));

create or replace function public.nba_data_audit(p_season text)
returns jsonb
language sql
stable
set search_path = public
as $$
  with g as (
    select * from public.nba_player_games where season = p_season and season_type = 'Regular Season'
  ), sides as (
    select game_id, game_date, team, opponent, bool_or(is_home) as home, bool_and(is_home) as all_home from g group by 1, 2, 3, 4
  ), games as (
    select game_id, game_date, min(least(team, opponent)) as a, max(greatest(team, opponent)) as b from sides group by 1, 2
  ), finals as (
    select * from public.nba_results where season = p_season
  ), played as (
    select team, count(*) as n from sides group by team
  ), issues as (
    -- A final without box score. Days after the last delivery are only late, and a
    -- team with its 82 games stored is already in the play-in.
    select 'missing_box' as name, r.game_date, r.visitor || '-' || r.home as label
    from finals r
    where r.counts and r.game_date <= (select max(game_date) from g)
      and not exists (select 1 from sides s where s.game_date = r.game_date and s.team in (r.home, r.visitor))
      and not exists (select 1 from played p where p.team in (r.home, r.visitor) and p.n >= 82)
    union all
    -- One team only, few minutes, or points other than the final score.
    select 'incomplete_box', x.game_date, x.a || '-' || x.b from games x
    where not exists (select 1 from public.nba_complete_player_games c where c.game_id = x.game_id)
    union all
    select 'no_result', x.game_date, x.a || '-' || x.b from games x
    where x.game_date <= (select max(game_date) from finals)
      and not exists (select 1 from finals r where r.game_date = x.game_date and x.a in (r.home, r.visitor) and x.b in (r.home, r.visitor))
    union all
    select 'home_side', s.game_date, s.team from sides s
    join finals r on r.game_date = s.game_date and s.team in (r.home, r.visitor) and s.opponent in (r.home, r.visitor)
    where s.home <> (s.team = r.home) or s.home <> s.all_home
    union all
    select 'box_math', game_date, player_name from g
    where pts <> 2 * fgm + fg3m + ftm or reb <> oreb + dreb or fgm > fga or fg3m > fg3a or fg3m > fgm or ftm > fta
    union all
    select 'duplicate', game_date, min(player_name) from g group by player_id, game_date having count(*) > 1
  )
  select jsonb_build_object(
    'games', (select count(*) from games),
    'through', (select max(game_date) from games),
    'issues', coalesce((select jsonb_agg(jsonb_build_object('check', name, 'n', n, 'sample', sample) order by name) from (
      select name, count(*) as n, (array_agg(game_date || ' ' || label order by game_date desc, label))[1:5] as sample from issues group by name) i), '[]'::jsonb)
  );
$$;
revoke all on function public.nba_data_audit(text) from public, anon, authenticated;
grant execute on function public.nba_data_audit(text) to service_role;

-- Neutral-court games were delivered with both teams as visitors. The result says
-- which one is the home team (new deliveries are already corrected on arrival).
update public.nba_player_games g set is_home = true
from public.nba_results r
where r.game_date = g.game_date and r.home = g.team and r.visitor = g.opponent and not g.is_home;

-- Same summary as before, plus the details of each run.
create or replace function public.ops_health()
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'stats', (select jsonb_build_object('lastGame', max(game_date), 'lastIngest', max(ingested_at), 'rows', count(*)) from public.nba_player_games),
    'positions', (select count(*) from public.nba_players),
    'signals', (select jsonb_build_object('editions', count(*), 'lastDay', max(day)) from public.nba_signal_editions),
    'seals', (select jsonb_build_object('count', count(*), 'last', max(sealed_at),
                'anchored', (select count(distinct seal_hash) from public.prediction_seal_anchors)) from public.prediction_seals),
    'runs', (select coalesce(jsonb_agg(r order by r.sport, r.kind), '[]'::jsonb) from (
                select distinct on (sport, kind) sport, kind, provider, status, finished_at, records_valid, records_rejected, data_as_of, error_code, details
                from public.ingest_runs order by sport, kind, finished_at desc) r),
    'failedRuns24h', (select count(*) from public.ingest_runs where status = 'failed' and finished_at > now() - interval '24 hours'),
    'cache', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'updatedAt', updated_at,
                'fetchedAt', payload->>'fetchedAt', 'quotaRemaining', payload->'quotaRemaining',
                'creditsPerGame', payload->'creditsPerGame', 'upstreamStatus', payload->'upstreamStatus', 'market', payload->>'market')), '[]'::jsonb)
              from public.provider_cache where key not like '%:lock'),
    'vitals', (select coalesce(jsonb_agg(v), '[]'::jsonb) from (
                select metric, device, count(*) as n,
                       round((percentile_cont(0.75) within group (order by value))::numeric, 3) as p75
                from public.web_vitals where created_at > now() - interval '7 days'
                group by metric, device order by metric, device) v),
    'errors24h', (select count(*) from public.app_errors where created_at > now() - interval '24 hours'),
    'topErrors', (select coalesce(jsonb_agg(e), '[]'::jsonb) from (
                select source, route, message, count(*) as n, max(created_at) as last
                from public.app_errors where created_at > now() - interval '7 days'
                group by source, route, message order by count(*) desc limit 5) e)
  );
$$;
revoke all on function public.ops_health() from public, anon, authenticated;
grant execute on function public.ops_health() to service_role;
