-- Final NBA results with points per period (source: balldontlie free tier).
-- Unlike player box scores they arrive without the owner's PC, so standings,
-- team points, halves and quarters stay current on their own. Server-only.
create table if not exists public.nba_results (
  game_id bigint primary key check (game_id > 0),
  season text not null check (season ~ '^[0-9]{4}-[0-9]{2}$'),
  game_date date not null,
  tipoff timestamptz,
  home text not null check (home ~ '^[A-Z]{3}$'),
  visitor text not null check (visitor ~ '^[A-Z]{3}$'),
  home_pts smallint not null check (home_pts between 1 and 250),
  visitor_pts smallint not null check (visitor_pts between 1 and 250),
  -- [Q1, Q2, Q3, Q4] per team; null when the provider's periods do not add up.
  home_periods smallint[] check (cardinality(home_periods) = 4),
  visitor_periods smallint[] check (cardinality(visitor_periods) = 4),
  overtime boolean not null default false,
  -- False for playoffs and the NBA Cup final, which do not count in the standings.
  counts boolean not null,
  source text not null default 'balldontlie',
  updated_at timestamptz not null default now(),
  check (home <> visitor and home_pts <> visitor_pts),
  check ((home_periods is null) = (visitor_periods is null))
);
create index if not exists nba_results_season_date on public.nba_results (season, game_date desc);
alter table public.nba_results enable row level security;
revoke all on public.nba_results from anon, authenticated;
grant select, insert, update on public.nba_results to service_role;
