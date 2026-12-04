-- Apply after feedback-forms-csf.sql, csf-iso-survey.sql and csf-iso17025.sql.
-- Public, aggregate-only statistics for the welcome page. Returns counts and averages only:
-- no names, comments, contact details, offices or individual responses leave the database.
begin;

create or replace function public.get_public_landing_stats()
returns json language sql stable security definer set search_path = '' as $$
  with csf as (
    select submitted_at, response from public.csf_responses
  ),
  everything as (
    select submitted_at from csf
    union all
    select submitted_at from public.lab_responses
  ),
  ratings as (
    select e.val::int as rating
    from csf,
      lateral jsonb_each_text(
        case when jsonb_typeof(csf.response->'sqd') = 'object' then csf.response->'sqd' else '{}'::jsonb end
      ) as e(key, val)
    where e.val ~ '^[1-5]$'
  ),
  days as (
    select d::date as day
    from generate_series(
      (now() at time zone 'Asia/Manila')::date - 13,
      (now() at time zone 'Asia/Manila')::date,
      interval '1 day'
    ) as d
  ),
  daily as (
    select days.day, count(everything.submitted_at) as n
    from days
    left join everything
      on (everything.submitted_at at time zone 'Asia/Manila')::date = days.day
    group by days.day
  )
  select json_build_object(
    'total', (select count(*) from everything),
    'last_30_days', (select count(*) from everything where submitted_at >= now() - interval '30 days'),
    'average_rating', (select round(avg(rating)::numeric, 2) from ratings),
    'satisfied_percent', (
      select round(100.0 * count(*) filter (where rating >= 4) / nullif(count(*), 0), 1) from ratings
    ),
    'distribution', (
      select json_build_object(
        '1', count(*) filter (where rating = 1),
        '2', count(*) filter (where rating = 2),
        '3', count(*) filter (where rating = 3),
        '4', count(*) filter (where rating = 4),
        '5', count(*) filter (where rating = 5)
      ) from ratings
    ),
    'daily', (select json_agg(json_build_object('day', day, 'count', n) order by day) from daily),
    'last_response_at', (select max(submitted_at) from everything)
  )
$$;

revoke all on function public.get_public_landing_stats() from public;
grant execute on function public.get_public_landing_stats() to anon, authenticated;

commit;
