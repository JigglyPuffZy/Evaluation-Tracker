import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { csfPrivacyText, getCsfSurveySettings } from '../src/lib/csfSurvey'
import { createEmptyCsfDraft, CSF_SQD_STATEMENTS } from '../src/types/csfForm'

export function validResponse() {
  return {
    ...createEmptyCsfDraft('2026-12-02'),
    submissionId: randomUUID(),
    privacyConsent: true,
    privacyNoticeText: csfPrivacyText(getCsfSurveySettings({})),
    sex: 'female' as const,
    clientType: 'external' as const,
    clientClassifications: ['Business'],
    officeUnit: 'PSTO Cagayan',
    purposeOfVisit: 'Product testing',
    cc1: 'cc1_a',
    cc2: 'cc2_a',
    cc3: 'cc3_a',
    sqd: Object.fromEntries(
      ['sqd0', ...CSF_SQD_STATEMENTS.map((item) => item.id)].map((key) => [
        key,
        5,
      ]),
    ),
    recommendScore: 10,
  }
}

export async function surveyDatabase() {
  const db = await PGlite.create()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table public.profiles (id uuid primary key, is_active boolean not null);
    create function public.is_active_user() returns boolean language sql stable security definer set search_path = public as
      $$ select exists(select 1 from public.profiles where id = auth.uid() and is_active = true) $$;
    create table public.feedback_forms (
      id uuid primary key default gen_random_uuid(), slug text unique not null,
      training_title text not null default 'Survey test', venue text not null default '',
      training_date date not null default current_date, welcome_message text not null default '',
      is_published boolean not null default true
    );
    grant select on public.feedback_forms to authenticated;
  `)
  for (const file of [
    'feedback-forms-csf.sql',
    'csf-rev7.sql',
    'csf-iso-survey.sql',
    'csf-iso17025.sql',
  ]) {
    await db.exec(
      await readFile(new URL(`../supabase/${file}`, import.meta.url), 'utf8'),
    )
  }
  await db.exec(
    `insert into public.feedback_forms (slug, form_type) values ('survey-test', 'csf');`,
  )
  return db
}

export async function save(db: PGlite, payload: unknown, slug = 'survey-test') {
  const result = await db.query<{
    result: { id: string; submitted_at: string }
  }>('select public.submit_public_csf($1, $2::jsonb) as result', [
    slug,
    JSON.stringify(payload),
  ])
  return result.rows[0].result
}
