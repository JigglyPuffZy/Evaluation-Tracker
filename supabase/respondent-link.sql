-- Run in Supabase SQL Editor AFTER evaluation-speaker.sql.
-- Links one person's training evaluation to their CSF (same training) so staff can open both.
-- Safe to re-run.

alter table public.evaluations
  add column if not exists respondent_token text;

create index if not exists evaluations_respondent_token_idx
  on public.evaluations (respondent_token)
  where respondent_token is not null;

create or replace function public.submit_public_feedback(form_slug text, payload jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  form_row public.feedback_forms%rowtype;
  batch_id uuid;
  new_id uuid;
begin
  select * into form_row
  from public.feedback_forms
  where slug = form_slug and is_published = true;

  if form_row.id is null then
    raise exception 'Form not found or not published';
  end if;

  insert into public.import_batches (source, file_name, row_count, notes)
  values ('manual', form_slug, 1, 'Online evaluation form submission')
  returning id into batch_id;

  insert into public.evaluations (
    feedback_form_id,
    import_batch_id,
    submitted_at,
    evaluator_name,
    contact_number,
    speaker,
    respondent_token,
    training_title,
    venue,
    training_date,
    relevance_content_job,
    relevance_topics_needs,
    materials_organization,
    examples_practical,
    knowledge_expertise,
    responded_queries,
    evidence_based,
    theory_practical,
    presentation_clear,
    visual_aids,
    pacing_timing,
    encouraged_participation,
    confidence_feedback,
    courtesy_professionalism,
    rapport_participants,
    gained_knowledge,
    apply_learning,
    competence_improved,
    inspired_learning,
    venue_conducive,
    av_equipment,
    schedule_pacing,
    meals_refreshments,
    support_staff,
    overall_satisfaction,
    recommend_likelihood,
    areas_for_improvement,
    future_suggestions
  ) values (
    form_row.id,
    batch_id,
    timezone('utc', now()),
    coalesce(payload ->> 'evaluator_name', ''),
    coalesce(payload ->> 'contact_number', ''),
    left(coalesce(payload ->> 'speaker', ''), 200),
    nullif(left(coalesce(payload ->> 'respondent_token', ''), 64), ''),
    form_row.training_title,
    coalesce(nullif(payload ->> 'venue', ''), form_row.venue, ''),
    coalesce((payload ->> 'training_date')::date, form_row.training_date),
    (payload ->> 'relevance_content_job')::smallint,
    (payload ->> 'relevance_topics_needs')::smallint,
    (payload ->> 'materials_organization')::smallint,
    (payload ->> 'examples_practical')::smallint,
    (payload ->> 'knowledge_expertise')::smallint,
    (payload ->> 'responded_queries')::smallint,
    (payload ->> 'evidence_based')::smallint,
    (payload ->> 'theory_practical')::smallint,
    (payload ->> 'presentation_clear')::smallint,
    (payload ->> 'visual_aids')::smallint,
    (payload ->> 'pacing_timing')::smallint,
    (payload ->> 'encouraged_participation')::smallint,
    (payload ->> 'confidence_feedback')::smallint,
    (payload ->> 'courtesy_professionalism')::smallint,
    (payload ->> 'rapport_participants')::smallint,
    (payload ->> 'gained_knowledge')::smallint,
    (payload ->> 'apply_learning')::smallint,
    (payload ->> 'competence_improved')::smallint,
    (payload ->> 'inspired_learning')::smallint,
    (payload ->> 'venue_conducive')::smallint,
    (payload ->> 'av_equipment')::smallint,
    (payload ->> 'schedule_pacing')::smallint,
    nullif(payload ->> 'meals_refreshments', '')::smallint,
    (payload ->> 'support_staff')::smallint,
    (payload ->> 'overall_satisfaction')::smallint,
    (payload ->> 'recommend_likelihood')::smallint,
    coalesce(payload ->> 'areas_for_improvement', ''),
    coalesce(payload ->> 'future_suggestions', '')
  )
  returning id into new_id;

  return json_build_object('id', new_id);
end;
$$;

grant execute on function public.submit_public_feedback(text, jsonb) to anon, authenticated;
