-- Apply AFTER feedback-forms.sql, feedback-forms-csf.sql and csf-rev7.sql.
-- Adds validation and retry protection for new submissions. Existing responses are not rewritten.
begin;

alter table public.csf_responses add column if not exists submission_id uuid;
create unique index if not exists csf_responses_submission_id_idx
  on public.csf_responses (feedback_form_id, submission_id);

alter table public.csf_responses enable row level security;
revoke all on public.csf_responses from anon, public;
revoke insert, update on public.csf_responses from authenticated;
grant select on public.csf_responses to authenticated;
drop policy if exists csf_responses_authenticated on public.csf_responses;
create policy csf_responses_authenticated on public.csf_responses
  for select to authenticated using (public.is_active_user());
-- A restrictive guard also covers any other SELECT policy installed on this table.
drop policy if exists csf_responses_active_reader on public.csf_responses;
create policy csf_responses_active_reader on public.csf_responses as restrictive
  for select to authenticated using (public.is_active_user());

-- Existing reporting views must use the caller's permissions and RLS.
do $$ begin
  if to_regclass('public.csf_responses_flat') is not null then
    execute 'alter view public.csf_responses_flat set (security_invoker = true)';
    execute 'revoke all on public.csf_responses_flat from anon, public';
  end if;
end $$;

create or replace function public.submit_public_csf(form_slug text, payload jsonb)
returns json language plpgsql security definer set search_path = '' as $$
declare
  form_row public.feedback_forms%rowtype;
  request_id uuid;
  saved_id uuid;
  saved_at timestamptz;
  stamp timestamptz := now();
  config jsonb;
  notice jsonb;
  answer jsonb;
  ratings jsonb := '{}'::jsonb;
  key text;
  maximum integer;
  agency text;
  dpo text;
  retention text;
  privacy_text text;
  expected_notice text;
  contact_enabled boolean;
  address_enabled boolean;
begin
  select * into form_row from public.feedback_forms
    where slug = form_slug and is_published = true and form_type = 'csf';
  if form_row.id is null then raise exception 'CSF form not found or not published'; end if;
  if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text) > 64000 then
    raise exception 'Invalid or oversized CSF response';
  end if;
  if jsonb_typeof(payload->'submissionId') is distinct from 'string'
     or coalesce(payload->>'submissionId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'A valid submission ID is required';
  end if;
  request_id := (payload->>'submissionId')::uuid;
  -- Retries acknowledge only this unpredictable submission ID, never return response data.
  select id, submitted_at into saved_id, saved_at from public.csf_responses
    where feedback_form_id = form_row.id and submission_id = request_id;
  if saved_id is not null then
    return json_build_object('id', saved_id, 'submitted_at', saved_at);
  end if;

  config := coalesce(form_row.section_config->'csfSurvey', '{}'::jsonb);
  contact_enabled := config->'contactEnabled' = 'true'::jsonb;
  address_enabled := config->'addressEnabled' = 'true'::jsonb;
  agency := coalesce(nullif(btrim(config->>'agencyName'), ''), 'DOST Regional Office No. 02');
  dpo := coalesce(nullif(btrim(config->>'dpoEmail'), ''), '');
  retention := coalesce(nullif(btrim(config->>'retentionPeriod'), ''), 'the agency’s approved records retention period');
  privacy_text := coalesce(nullif(btrim(config->>'privacyNotice'), ''), 'We collect your answers to measure satisfaction and improve our services. Authorized staff may review your response. Optional personal details may be left blank.');
  expected_notice := agency || ': ' || privacy_text || ' We retain responses for ' || retention || '.' ||
    case when dpo <> '' then ' For privacy questions, contact the DPO at ' || dpo || '.' else '' end;

  foreach key in array array['name','age','sex','contactNo','address','responseDate','clientType','officeUnit','employeeName','purposeOfVisit','comments','cc1','cc2','cc3'] loop
    if jsonb_typeof(payload->key) is distinct from 'string' then raise exception 'Invalid field: %', key; end if;
  end loop;
  foreach key in array array['name','employeeName','purposeOfVisit','contactNo','address','comments','lowRatingReason'] loop
    maximum := case key when 'name' then 120 when 'employeeName' then 120 when 'purposeOfVisit' then 300 when 'contactNo' then 40 when 'address' then 500 else 2000 end;
    if (payload ? key and jsonb_typeof(payload->key) is distinct from 'string') or char_length(coalesce(payload->>key, '')) > maximum then
      raise exception 'Invalid or overlong field: %', key;
    end if;
  end loop;
  if payload->>'age' <> '' and (payload->>'age' !~ '^[0-9]{1,3}$') then raise exception 'Age must be a whole number from 1 to 120'; end if;
  if payload->>'age' <> '' then
    if (payload->>'age')::int not between 1 and 120 then raise exception 'Age must be a whole number from 1 to 120'; end if;
  end if;
  if payload->>'responseDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Invalid response date'; end if;
  perform (payload->>'responseDate')::date;
  if payload->>'sex' not in ('male', 'female') then raise exception 'Sex is required'; end if;
  if payload->>'clientType' not in ('internal', 'external') then raise exception 'Client type is required'; end if;
  if jsonb_typeof(payload->'clientClassifications') is distinct from 'array' then raise exception 'Invalid classification'; end if;
  if jsonb_array_length(payload->'clientClassifications') <> 1
     or coalesce(payload->'clientClassifications'->>0, '') not in ('General Citizen','Business','Government','Student','Internal') then
    raise exception 'Select one client classification';
  end if;
  if (payload->>'clientType' = 'internal') <> (payload->'clientClassifications'->>0 = 'Internal') then
    raise exception 'Classification must match the client type';
  end if;
  if (not coalesce(contact_enabled, false) and payload->>'contactNo' <> '')
     or (not coalesce(address_enabled, false) and payload->>'address' <> '') then
    raise exception 'Contact or address collection is disabled';
  end if;
  if payload->'privacyConsent' is distinct from 'true'::jsonb then raise exception 'Privacy consent is required'; end if;
  if payload->>'privacyNoticeText' is distinct from expected_notice then
    raise exception 'The privacy notice has changed. Reload the survey and consent to the current notice.';
  end if;
  if payload->>'officeUnit' not in (
    'PSTO Batanes','PSTO Cagayan','PSTO Isabela','PSTO Nueva Vizcaya','PSTO Quirino',
    'Management Information Services (MIS)','CVHRDC','Accounting Unit','Budget Unit','Cashier Unit',
    'Purchasing Unit','Human Resource','Scholarship Unit','CEST RPMO','SETUP RPMO'
  ) then raise exception 'Select a valid office'; end if;
  if btrim(payload->>'purposeOfVisit') = '' then raise exception 'Purpose of visit is required'; end if;
  if payload->>'cc1' not in ('cc1_a','cc1_b','cc1_c','cc1_d') then raise exception 'CC1 is required'; end if;
  if payload->>'cc2' not in ('cc2_a','cc2_b','cc2_c','cc2_d','cc2_na') or payload->>'cc3' not in ('cc3_a','cc3_b','cc3_c','cc3_na') then
    raise exception 'CC2 and CC3 are required';
  end if;
  if payload->>'cc1' = 'cc1_d' and (payload->>'cc2' <> 'cc2_na' or payload->>'cc3' <> 'cc3_na') then
    raise exception 'CC2 and CC3 must be N/A for CC1 option 4';
  end if;
  if jsonb_typeof(payload->'sqd') is distinct from 'object' then raise exception 'Service ratings are required'; end if;
  foreach key in array array['sqd0','sqd1','sqd2','sqd3','sqd4','sqd5','sqd6','sqd7','sqd8'] loop
    if jsonb_typeof(payload->'sqd'->key) is distinct from 'number' or coalesce(payload->'sqd'->>key, '') !~ '^[1-5]$' then
      raise exception 'Rating % must be a whole number from 1 to 5', key;
    end if;
    ratings := ratings || jsonb_build_object(key, payload->'sqd'->key);
  end loop;
  if jsonb_typeof(payload->'recommendScore') is distinct from 'number' or coalesce(payload->>'recommendScore', '') !~ '^([1-9]|10)$' then
    raise exception 'Recommendation must be a whole number from 1 to 10';
  end if;
  if payload ? 'respondentToken' and (jsonb_typeof(payload->'respondentToken') is distinct from 'string' or coalesce(payload->>'respondentToken', '') !~* '^[0-9a-f-]{16,64}$') then
    raise exception 'Invalid respondent token';
  end if;

  notice := jsonb_build_object('agencyName', agency, 'dpoEmail', dpo, 'retentionPeriod', retention,
    'privacyNotice', privacy_text, 'noticeText', expected_notice, 'consentedAt', stamp);
  -- Store known answers only. Date, consent receipt, revision and timestamp are server controlled.
  answer := jsonb_build_object(
    'name', payload->>'name', 'age', payload->>'age', 'sex', payload->>'sex',
    'contactNo', payload->>'contactNo', 'address', payload->>'address',
    'responseDate', to_char(stamp at time zone 'Asia/Manila', 'YYYY-MM-DD'),
    'clientType', payload->>'clientType', 'clientClassifications', payload->'clientClassifications',
    'classificationOther', '', 'officeUnit', payload->>'officeUnit', 'employeeName', payload->>'employeeName',
    'purposeOfVisit', payload->>'purposeOfVisit', 'cc1', payload->>'cc1', 'cc2', payload->>'cc2', 'cc3', payload->>'cc3',
    'sqd', ratings, 'recommendScore', payload->'recommendScore', 'comments', payload->>'comments',
    'lowRatingReason', coalesce(payload->>'lowRatingReason', ''), 'respondentToken', payload->>'respondentToken',
    'privacyConsent', true, 'privacy', notice, 'submissionId', request_id, 'formRevision', 'ISO 9001:2015 CSF v1'
  );
  insert into public.csf_responses (feedback_form_id, submission_id, submitted_at, response)
    values (form_row.id, request_id, stamp, answer)
    on conflict (feedback_form_id, submission_id) do nothing
    returning id, submitted_at into saved_id, saved_at;
  if saved_id is null then
    select id, submitted_at into saved_id, saved_at from public.csf_responses
      where feedback_form_id = form_row.id and submission_id = request_id;
  end if;
  return json_build_object('id', saved_id, 'submitted_at', saved_at);
end $$;
revoke all on function public.submit_public_csf(text, jsonb) from public;
grant execute on function public.submit_public_csf(text, jsonb) to anon, authenticated;
commit;
