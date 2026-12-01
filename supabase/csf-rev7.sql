-- Run in Supabase SQL Editor AFTER feedback-forms.sql and feedback-forms-csf.sql.
-- Supports the QMS 06-F03 Rev 7 Customer Satisfaction form. Safe to re-run.

-- 1) Public submit: validate the payload and stamp the form revision.
create or replace function public.submit_public_csf(form_slug text, payload jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  form_row public.feedback_forms%rowtype;
  new_id uuid;
  low_rated boolean;
begin
  select * into form_row
  from public.feedback_forms
  where slug = form_slug and is_published = true and form_type = 'csf';

  if form_row.id is null then
    raise exception 'CSF form not found or not published';
  end if;

  if jsonb_typeof(payload) <> 'object' or jsonb_typeof(payload -> 'sqd') <> 'object' then
    raise exception 'Invalid CSF response';
  end if;

  if octet_length(payload::text) > 20000 then
    raise exception 'Response is too large';
  end if;

  if coalesce(payload ->> 'clientType', '') not in ('internal', 'external') then
    raise exception 'Client type is required';
  end if;

  if (payload ->> 'recommendScore') is null
     or (payload ->> 'recommendScore') !~ '^[0-9]+$'
     or (payload ->> 'recommendScore')::int not between 1 and 10 then
    raise exception 'Recommend score must be 1 to 10';
  end if;

  if (payload -> 'sqd' ->> 'sqd0') is null
     or (payload -> 'sqd' ->> 'sqd0') !~ '^[0-9]+$'
     or (payload -> 'sqd' ->> 'sqd0')::int not between 1 and 5 then
    raise exception 'Overall satisfaction must be 1 to 5';
  end if;

  select exists (
    select 1
    from jsonb_each_text(payload -> 'sqd') as r(k, v)
    where r.k <> 'sqd0' and r.v ~ '^[0-9]+$' and r.v::int between 1 and 3
  ) into low_rated;

  if low_rated and btrim(coalesce(payload ->> 'comments', '')) = '' then
    raise exception 'A reason is required when any SQD rating is 1, 2 or 3';
  end if;

  insert into public.csf_responses (feedback_form_id, response)
  values (form_row.id, payload || jsonb_build_object('formRevision', 'QMS 06-F03 Rev 7'))
  returning id into new_id;

  return json_build_object('id', new_id);
end;
$$;

grant execute on function public.submit_public_csf(text, jsonb) to anon, authenticated;

-- 2) Flat view for reports / Excel export (respects the caller's RLS).
create or replace view public.csf_responses_flat
with (security_invoker = true) as
select
  r.id,
  r.feedback_form_id,
  f.training_title as form_title,
  r.submitted_at,
  r.response ->> 'responseDate'  as response_date,
  r.response ->> 'name'          as name,
  r.response ->> 'age'           as age,
  r.response ->> 'sex'           as sex,
  r.response ->> 'contactNo'     as contact_no,
  r.response ->> 'address'       as address,
  r.response ->> 'clientType'    as client_type,
  r.response -> 'clientClassifications' as client_classifications,
  r.response ->> 'cc1'           as cc1,
  r.response ->> 'cc2'           as cc2,
  r.response ->> 'cc3'           as cc3,
  r.response ->> 'officeUnit'    as office_unit,
  r.response ->> 'employeeName'  as employee_name,
  r.response ->> 'purposeOfVisit' as purpose_of_visit,
  (r.response -> 'sqd' ->> 'sqd1')::int as sqd1,
  (r.response -> 'sqd' ->> 'sqd2')::int as sqd2,
  (r.response -> 'sqd' ->> 'sqd3')::int as sqd3,
  (r.response -> 'sqd' ->> 'sqd4')::int as sqd4,
  (r.response -> 'sqd' ->> 'sqd5')::int as sqd5,
  (r.response -> 'sqd' ->> 'sqd6')::int as sqd6,
  (r.response -> 'sqd' ->> 'sqd7')::int as sqd7,
  (r.response -> 'sqd' ->> 'sqd8')::int as sqd8,
  (r.response -> 'sqd' ->> 'sqd0')::int as overall_satisfaction,
  r.response ->> 'comments'      as low_rating_reason,
  (r.response ->> 'recommendScore')::int as recommend_score
from public.csf_responses r
join public.feedback_forms f on f.id = r.feedback_form_id;

grant select on public.csf_responses_flat to authenticated;

-- 3) Let staff remove test or duplicate responses.
drop policy if exists csf_responses_delete on public.csf_responses;
create policy csf_responses_delete on public.csf_responses
  for delete to authenticated
  using (public.is_active_user());

grant delete on public.csf_responses to authenticated;
