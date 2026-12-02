-- Apply after the ISO 9001 and ISO 17025 migrations.
-- Creates one dedicated public landing survey; existing forms and responses are not rewritten.
begin;

create unique index if not exists feedback_forms_landing_survey_idx
  on public.feedback_forms (form_type)
  where form_type = 'csf' and section_config->'landingSurvey' = 'true'::jsonb;

insert into public.feedback_forms
  (slug, form_type, training_title, venue, training_date, welcome_message, is_published, section_config)
select 'general-csm-' || gen_random_uuid()::text, 'csf', 'General Customer Satisfaction', '',
  current_date, 'Your feedback helps DOST RO2 improve our services.', true,
  '{"landingSurvey":true}'::jsonb
where not exists (
  select 1 from public.feedback_forms
  where form_type = 'csf' and section_config->'landingSurvey' = 'true'::jsonb
)
on conflict do nothing;

create or replace function public.get_public_landing_form()
returns json language sql stable security definer set search_path = '' as $$
  select public.get_public_feedback_form(f.slug)
  from public.feedback_forms f
  where f.form_type = 'csf' and f.is_published = true
    and f.section_config->'landingSurvey' = 'true'::jsonb
$$;
revoke all on function public.get_public_landing_form() from public;
grant execute on function public.get_public_landing_form() to anon, authenticated;
commit;
