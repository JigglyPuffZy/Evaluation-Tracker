-- Apply after feedback-forms.sql, feedback-forms-csf.sql, csf-rev7.sql and csf-iso-survey.sql.
-- Laboratory responses are separate from ISO 9001 responses. No existing answers are changed.
begin;
create table if not exists public.lab_responses (
  id uuid primary key default gen_random_uuid(),
  feedback_form_id uuid not null references public.feedback_forms(id) on delete cascade,
  survey_type text not null default 'iso17025' check (survey_type = 'iso17025'),
  submission_id uuid not null,
  submitted_at timestamptz not null default now(),
  response jsonb not null,
  unique (feedback_form_id, submission_id)
);
create index if not exists lab_responses_form_idx on public.lab_responses(feedback_form_id);
alter table public.lab_responses enable row level security;
revoke all on public.lab_responses from public, anon, authenticated;
grant select on public.lab_responses to authenticated;
drop policy if exists lab_responses_read on public.lab_responses;
create policy lab_responses_read on public.lab_responses for select to authenticated using (public.is_active_user());
drop policy if exists lab_responses_active_reader on public.lab_responses;
create policy lab_responses_active_reader on public.lab_responses as restrictive for select to authenticated using (public.is_active_user());

-- Normalize configuration in the same way as the client; malformed labels fall back to importance terms.
create or replace function public.lab_survey_settings(config jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  defaults jsonb := jsonb_build_object(
    'title', 'Customer Satisfaction Feedback', 'version', 'ISO 17025 laboratory survey v1',
    'agencyName', 'DOST Regional Office No. 02',
    'purpose', 'We collect survey information to measure satisfaction and improve our laboratory testing and calibration services.',
    'dpoEmail', '', 'retentionPeriod', 'the agency’s approved records retention period',
    'importanceLabels', jsonb_build_array('Not important','Slightly important','Moderately important','Very important','Extremely important')
  );
  raw jsonb := coalesce(config->'labSurvey', '{}'::jsonb);
  result jsonb := '{}'::jsonb;
  labels jsonb := '[]'::jsonb;
  key text;
  value text;
  maximum integer;
  i integer;
begin
  foreach key in array array['title','version','agencyName','purpose','dpoEmail','retentionPeriod'] loop
    maximum := case key when 'title' then 150 when 'version' then 80 when 'purpose' then 1000 when 'dpoEmail' then 254 else 200 end;
    value := btrim(raw->>key);
    if jsonb_typeof(raw->key) is distinct from 'string' or coalesce(value, '') = '' or char_length(value) > maximum then value := defaults->>key; end if;
    result := result || jsonb_build_object(key, value);
  end loop;
  for i in 0..4 loop
    value := btrim(raw->'importanceLabels'->>i);
    if jsonb_typeof(raw->'importanceLabels') is distinct from 'array'
      or jsonb_typeof(raw->'importanceLabels'->i) is distinct from 'string'
      or coalesce(value, '') = '' or char_length(value) > 80
      or value ~* '(^|[^A-Za-z0-9_])(excellent|poor|satisfactory|fair)($|[^A-Za-z0-9_])' then
      value := defaults->'importanceLabels'->>i;
    end if;
    labels := labels || jsonb_build_array(value);
  end loop;
  return result || jsonb_build_object('importanceLabels', labels);
end $$;
revoke all on function public.lab_survey_settings(jsonb) from public, anon, authenticated;

create or replace function public.lab_privacy_text(settings jsonb)
returns text language sql immutable set search_path = '' as $$
  select (settings->>'agencyName') || ': ' || (settings->>'purpose') ||
    ' Only authorized agency staff may access individual responses. Results are reported in aggregate. Participation is voluntary and personal information is optional. Under RA 10173, you may exercise your rights to be informed, access and correct your data, object to processing or withdraw consent, request erasure or blocking where applicable, and complain to the National Privacy Commission. We retain responses for ' ||
    (settings->>'retentionPeriod') || '.' ||
    case when settings->>'dpoEmail' <> '' then ' Contact the DPO at ' || (settings->>'dpoEmail') || ' to ask questions or exercise your rights.'
    else ' Contact the agency’s DPO to ask questions or exercise your rights.' end
$$;
revoke all on function public.lab_privacy_text(jsonb) from public, anon, authenticated;

create or replace function public.submit_public_lab_feedback(form_slug text, payload jsonb)
returns json language plpgsql security definer set search_path = '' as $$
declare
  form_row public.feedback_forms%rowtype;
  request_id uuid;
  saved_id uuid;
  saved_at timestamptz;
  stamp timestamptz := now();
  settings jsonb;
  notice text;
  key text;
  group_key text;
  value text;
  maximum integer;
  scores jsonb;
  answers jsonb := '{}'::jsonb;
begin
  select * into form_row from public.feedback_forms where slug = form_slug and is_published and form_type = 'csf';
  if form_row.id is null then raise exception 'Laboratory form not found or not published'; end if;
  if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text) > 64000 then raise exception 'Invalid or oversized laboratory response'; end if;
  if payload->>'surveyType' is distinct from 'iso17025' then raise exception 'Invalid survey type'; end if;
  if jsonb_typeof(payload->'submissionId') is distinct from 'string' or coalesce(payload->>'submissionId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'A valid submission ID is required'; end if;
  request_id := (payload->>'submissionId')::uuid;
  select id, submitted_at into saved_id, saved_at from public.lab_responses where feedback_form_id = form_row.id and submission_id = request_id;
  if saved_id is not null then return json_build_object('id', saved_id, 'submitted_at', saved_at); end if;

  settings := public.lab_survey_settings(form_row.section_config);
  notice := public.lab_privacy_text(settings);
  if payload->'privacyConsent' is distinct from 'true'::jsonb then raise exception 'Privacy consent is required'; end if;
  if payload->>'privacyNoticeText' is distinct from notice then raise exception 'The privacy notice has changed. Please review the current notice and consent again.'; end if;
  if payload->>'surveyTitle' is distinct from settings->>'title' or payload->>'surveyVersion' is distinct from settings->>'version'
    or payload->'importanceLabels' is distinct from settings->'importanceLabels' then raise exception 'Survey settings have changed. Please review the updated survey and retry.'; end if;
  foreach key in array array['name','responseDate','companyName','natureOfBusiness','businessOther','marketType','laboratory','comments'] loop
    if jsonb_typeof(payload->key) is distinct from 'string' then raise exception 'Invalid field: %', key; end if;
    maximum := case key when 'name' then 120 when 'companyName' then 150 when 'businessOther' then 100 when 'comments' then 2000 else 100 end;
    if char_length(payload->>key) > maximum then raise exception 'Field % exceeds % characters', key, maximum; end if;
    answers := answers || jsonb_build_object(key, payload->key);
  end loop;
  if payload->>'responseDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Invalid response date'; end if;
  perform (payload->>'responseDate')::date;
  if payload->>'natureOfBusiness' not in ('','Food / Beverage','Agriculture','Academe','Government','Not Applicable','Others') then raise exception 'Invalid nature of business'; end if;
  if (payload->>'natureOfBusiness' = 'Others' and btrim(payload->>'businessOther') = '')
    or (payload->>'natureOfBusiness' <> 'Others' and payload->>'businessOther' <> '') then raise exception 'Please specify other business only when Others is selected'; end if;
  if payload->>'marketType' not in ('','Local','Export','Not Applicable') then raise exception 'Invalid market type'; end if;
  if payload->>'laboratory' not in ('Microbiological Laboratory','Metrology Laboratory','Chemical Laboratory') then raise exception 'Select a valid laboratory'; end if;
  if jsonb_typeof(payload->'services') is distinct from 'array' then raise exception 'Select at least one service'; end if;
  if jsonb_array_length(payload->'services') not between 1 and 3 then raise exception 'Select at least one service'; end if;
  for value in select jsonb_array_elements_text(payload->'services') loop
    if value is null or value not in ('Microbiological Testing','Physio-chemical Testing','Calibration Services') then raise exception 'Invalid service'; end if;
  end loop;
  if (select count(distinct item) from jsonb_array_elements_text(payload->'services') as t(item)) <> jsonb_array_length(payload->'services') then raise exception 'Duplicate services are not allowed'; end if;
  foreach group_key in array array['satisfaction','importance'] loop
    if jsonb_typeof(payload->group_key) is distinct from 'object' then raise exception 'Complete both rating tables'; end if;
    scores := '{}'::jsonb;
    foreach key in array array['quality','deliveryTime','cost','staffAttitude'] loop
      if jsonb_typeof(payload->group_key->key) is distinct from 'number' or coalesce(payload->group_key->>key,'') !~ '^[1-5]$' then raise exception '% rating for % must be a whole number from 1 to 5', group_key, key; end if;
      scores := scores || jsonb_build_object(key, payload->group_key->key);
    end loop;
    answers := answers || jsonb_build_object(group_key, scores);
  end loop;
  if jsonb_typeof(payload->'overallPerception') is distinct from 'number' or coalesce(payload->>'overallPerception','') !~ '^[1-5]$' then raise exception 'Overall perception must be a whole number from 1 to 5'; end if;
  if jsonb_typeof(payload->'recommendScore') is distinct from 'number' or coalesce(payload->>'recommendScore','') !~ '^([1-9]|10)$' then raise exception 'Recommendation must be a whole number from 1 to 10'; end if;
  answers := answers || jsonb_build_object(
    'surveyType','iso17025','submissionId',request_id, 'surveyTitle',settings->>'title','surveyVersion',settings->>'version',
    'importanceLabels',settings->'importanceLabels', 'responseDate',to_char(stamp at time zone 'Asia/Manila','YYYY-MM-DD'),
    'services',payload->'services','overallPerception',payload->'overallPerception','recommendScore',payload->'recommendScore',
    'privacyConsent',true,'privacy',jsonb_build_object('noticeText',notice,'consentedAt',stamp,'agencyName',settings->>'agencyName','purpose',settings->>'purpose','dpoEmail',settings->>'dpoEmail','retentionPeriod',settings->>'retentionPeriod')
  );
  insert into public.lab_responses(feedback_form_id, submission_id, response, submitted_at)
    values(form_row.id, request_id, answers, stamp) on conflict (feedback_form_id, submission_id) do nothing returning id, submitted_at into saved_id, saved_at;
  if saved_id is null then select id, submitted_at into saved_id, saved_at from public.lab_responses where feedback_form_id = form_row.id and submission_id = request_id; end if;
  return json_build_object('id',saved_id,'submitted_at',saved_at);
end $$;
revoke all on function public.submit_public_lab_feedback(text,jsonb) from public;
grant execute on function public.submit_public_lab_feedback(text,jsonb) to anon, authenticated;
commit;
