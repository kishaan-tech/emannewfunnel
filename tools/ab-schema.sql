-- Storage for the native split tests (assets/js/ab.js).
-- Run once in the Supabase project whose URL and anon key are in SINK.
--
-- The browser can only INSERT rows. It cannot read, update or delete, so the
-- public key in ab.js exposes nothing. Results are read in the SQL editor (or by
-- a dashboard panel using the service role) through the two views below.

create table if not exists public.ab_events (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  experiment  text not null check (char_length(experiment) between 1 and 64),
  variant     text not null check (char_length(variant) between 1 and 16),
  -- which avatar's ad set the visitor came from (?avatar= in the ad link), or 'none'
  segment     text not null default 'none' check (char_length(segment) between 1 and 16),
  event       text not null check (event in ('view', 'play', 'watch_25', 'watch_50', 'watch_75', 'watch_95', 'speed_used', 'form_start', 'booked')),
  visitor_id  text not null check (char_length(visitor_id) between 8 and 64),
  page        text check (char_length(page) <= 64),
  -- booked rows only: the email iClosed puts in its redirect URL
  lead_email  text check (char_length(lead_email) <= 254)
);

create index if not exists ab_events_experiment_idx
  on public.ab_events (experiment, variant, event);

alter table public.ab_events enable row level security;

drop policy if exists "ab_events insert only" on public.ab_events;
create policy "ab_events insert only"
  on public.ab_events for insert
  to anon
  with check (true);

revoke all on public.ab_events from anon, authenticated;
grant insert on public.ab_events to anon;

-- One row per experiment, avatar, variant and entry page. A visitor counts once
-- however many times they load the page. Compare variants within one avatar.
drop view if exists public.ab_results;
create view public.ab_results
with (security_invoker = true) as
with per_visitor as (
  select experiment, segment, variant, visitor_id,
         min(page) filter (where event = 'view')           as page,
         min(created_at) filter (where event = 'view')     as first_seen,
         bool_or(event = 'view')                           as viewed,
         bool_or(event = 'play')                           as played,
         bool_or(event = 'watch_25')                       as w25,
         bool_or(event = 'watch_50')                       as w50,
         bool_or(event = 'watch_75')                       as w75,
         bool_or(event = 'watch_95')                       as w95,
         bool_or(event = 'speed_used')                     as speed_used,
         bool_or(event = 'form_start')                     as form_started,
         bool_or(event = 'booked')                         as booked
  from public.ab_events
  group by 1, 2, 3, 4
)
select
  experiment,
  segment                                            as avatar,
  variant,
  page,
  count(*)                                           as visitors,
  count(*) filter (where played)                     as played,
  count(*) filter (where w25)                        as watched_25,
  count(*) filter (where w50)                        as watched_50,
  count(*) filter (where w75)                        as watched_75,
  count(*) filter (where w95)                        as watched_95,
  count(*) filter (where speed_used)                 as speed_used,
  count(*) filter (where form_started)               as form_started,
  count(*) filter (where booked)                     as booked,
  round(100.0 * count(*) filter (where played) / count(*), 1)       as play_pct,
  round(100.0 * count(*) filter (where form_started) / count(*), 1) as form_start_pct,
  round(100.0 * count(*) filter (where booked) / count(*), 2)       as booked_pct,
  min(first_seen)                                    as first_view,
  max(first_seen)                                    as last_new_visitor
from per_visitor
where viewed
group by 1, 2, 3, 4
order by 1, 2, 3, 4;

-- One row per booked lead: which avatar's ads they came from and which hero they saw.
drop view if exists public.ab_leads;
create view public.ab_leads
with (security_invoker = true) as
select created_at as booked_at, lead_email, experiment, segment as avatar, variant, page, visitor_id
from public.ab_events
where event = 'booked'
order by created_at desc;

revoke all on public.ab_results from anon, authenticated;
revoke all on public.ab_leads from anon, authenticated;
