import type { PGlite } from '@electric-sql/pglite'
import {
  createEmptyLabDraft,
  getLabSurveySettings,
  labPrivacyText,
  LAB_CRITERIA,
  type LabRatings,
} from '../src/lib/labSurvey'

export function validLabResponse(config = {}) {
  const settings = getLabSurveySettings(config)
  return {
    ...createEmptyLabDraft(),
    laboratory: 'Microbiological Laboratory',
    services: ['Microbiological Testing'],
    satisfaction: Object.fromEntries(
      LAB_CRITERIA.map(({ id }) => [id, 5]),
    ) as LabRatings,
    importance: Object.fromEntries(
      LAB_CRITERIA.map(({ id }) => [id, 2]),
    ) as LabRatings,
    overallPerception: 5,
    recommendScore: 10,
    privacyConsent: true,
    privacyNoticeText: labPrivacyText(settings),
    surveyTitle: settings.title,
    surveyVersion: settings.version,
    importanceLabels: settings.importanceLabels,
  }
}
export async function saveLab(
  db: PGlite,
  payload: unknown,
  slug = 'survey-test',
) {
  const { rows } = await db.query<{
    result: { id: string; submitted_at: string }
  }>('select public.submit_public_lab_feedback($1,$2::jsonb) as result', [
    slug,
    JSON.stringify(payload),
  ])
  return rows[0].result
}
