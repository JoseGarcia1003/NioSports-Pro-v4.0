-- How often each kind of evidence came before a team (or a game) going over a
-- neutral line. Read only; feeds src/lib/nba/team-line-evidence.json.
-- v = share of the sample over the line (or 0/1 for a yes/no fact); hi >= .6, lo <= .4.
with t as (
 select game_id, season, game_date d, home team, visitor opp, true h, home_pts pf, visitor_pts pa from nba_results where counts
 union all select game_id, season, game_date, visitor, home, false, visitor_pts, home_pts from nba_results where counts),
w as (select *, avg(pf) over p spf, avg(pa) over p spa, avg(pf+pa) over p st, count(*) over p n,
  array_agg(pf) over (partition by season,team order by d rows between 20 preceding and 1 preceding) f20,
  array_agg(pf+pa) over (partition by season,team order by d rows between 20 preceding and 1 preceding) t20,
  array_agg(pa) over (partition by season,team order by d rows between 10 preceding and 1 preceding) pa10,
  array_agg(pf) over (partition by season,team,h order by d rows between unbounded preceding and 1 preceding) fv,
  array_agg(pf) over (partition by team,opp order by d rows between 10 preceding and 1 preceding) fh,
  array_agg(pf+pa) over (partition by team,opp order by d rows between 10 preceding and 1 preceding) th,
  d - lag(d) over (partition by team order by d) gap
 from t window p as (partition by season,team order by d rows between unbounded preceding and 1 preceding)),
l as (select a.*, b.t20 ot20, b.pa10 opa10, b.gap ogap, floor((a.spf+b.spa)/2)+0.5 lp, floor((a.st+b.st)/2)+0.5 lt
 from w a join w b on a.game_id=b.game_id and a.team=b.opp where a.n>=15 and b.n>=15),
r as (select l.*,
 (select avg((q>lp)::int) from unnest(f20[greatest(cardinality(f20)-4,1):]) q) a5,
 (select avg((q>lp)::int) from unnest(f20[greatest(cardinality(f20)-9,1):]) q) a10,
 (select avg((q>lp)::int) from unnest(f20) q) a20,
 (select avg((q>lp)::int) from unnest(opa10) q) d10,
 (select avg((q>lp)::int) from unnest(fv) q) av,
 (select case when count(*)>=2 then avg((q>lp)::int) end from unnest(fh) q) ah,
 (select avg((q>lt)::int) from unnest(t20[greatest(cardinality(t20)-9,1):]||ot20[greatest(cardinality(ot20)-9,1):]) q) t10,
 (select avg((q>lt)::int) from unnest(t20||ot20) q) tt20,
 (select case when count(*)>=2 then avg((q>lt)::int) end from unnest(th) q) thh from l),
u as (
 select 'team_l5' k, a5 v, (pf>lp)::int o from r union all select 'team_l10',a10,(pf>lp)::int from r union all select 'team_l20',a20,(pf>lp)::int from r
 union all select 'team_rival',d10,(pf>lp)::int from r union all select 'team_venue',av,(pf>lp)::int from r union all select 'team_h2h',ah,(pf>lp)::int from r
 union all select 'total_l10',t10,(pf+pa>lt)::int from r where h union all select 'total_l20',tt20,(pf+pa>lt)::int from r where h
 union all select 'total_h2h',thh,(pf+pa>lt)::int from r where h union all select 'team_home',h::int,(pf>lp)::int from r
 union all select 'team_tired',(gap=1)::int,(pf>lp)::int from r union all select 'team_rival_tired',(ogap=1)::int,(pf>lp)::int from r)
select k, count(v) n, round(corr(v,o)::numeric,3) r,
 count(*) filter (where v>=0.6) n_hi, round(avg(o) filter (where v>=0.6),3) hi,
 count(*) filter (where v>0.4 and v<0.6) n_mid, round(avg(o) filter (where v>0.4 and v<0.6),3) mid,
 count(*) filter (where v<=0.4) n_lo, round(avg(o) filter (where v<=0.4),3) lo
from u group by 1 order by 1;
