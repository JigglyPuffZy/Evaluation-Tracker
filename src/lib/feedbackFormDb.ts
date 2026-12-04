import { computeCsfFormStats } from './computeCsfFormStats'
import type { CsfSurveySettings } from './csfSurvey'
import type { LabSubmissionDraft, LabSurveySettings } from './labSurvey'
import type {
  CreateFeedbackFormInput,
  DashboardCsfFormSummary,
  FeedbackFormRecord,
  PublicFeedbackForm,
} from '../types/feedbackForm'
import type {
  CsfSectionConfig,
  CsfSubmissionDraft,
  FeedbackFormType,
} from '../types/csfForm'
import {
  RATING_FIELD_KEYS,
  type EvaluationRow,
  type RatingFieldKey,
} from '../types/evaluation'
import { generateFormSlug } from './generateFormSlug'
import { normalizeTrainingTitleForGrouping } from './normalizeTrainingTitle'
import { supabase } from './supabase'

type DbFeedbackForm = {
  id: string
  slug: string
  form_type?: string
  training_title: string
  venue: string
  training_date: string
  welcome_message: string
  section_config?: CsfSectionConfig | null
  is_published: boolean
  show_on_dashboard?: boolean
  created_at: string
}

function parseFormType(value: string | undefined): FeedbackFormType {
  return value === 'csf' ? 'csf' : 'training_evaluation'
}

function mapForm(row: DbFeedbackForm, responseCount = 0): FeedbackFormRecord {
  return {
    id: row.id,
    slug: row.slug,
    formType: parseFormType(row.form_type),
    trainingTitle: row.training_title,
    venue: row.venue,
    trainingDate: row.training_date,
    welcomeMessage: row.welcome_message,
    sectionConfig: row.section_config ?? {},
    isPublished: row.is_published,
    showOnDashboard: row.show_on_dashboard ?? false,
    createdAt: row.created_at,
    responseCount,
  }
}

async function countResponses(form: DbFeedbackForm): Promise<number> {
  const table =
    parseFormType(form.form_type) === 'csf' ? 'csf_responses' : 'evaluations'
  const { count, error } = await supabase
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq('feedback_form_id', form.id)

  if (error) {
    return 0
  }
  return count ?? 0
}

export async function fetchFeedbackForms(): Promise<FeedbackFormRecord[]> {
  const { data, error } = await supabase
    .from('feedback_forms')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(error.message)
  }

  const forms = (data as DbFeedbackForm[]) ?? []
  const counts = await Promise.all(forms.map((form) => countResponses(form)))
  const labCounts = await Promise.all(
    forms.map((form) =>
      parseFormType(form.form_type) === 'csf'
        ? countLabResponses(form.id).catch(() => undefined)
        : Promise.resolve(0),
    ),
  )
  return forms.map((form, index) => ({
    ...mapForm(form, counts[index]),
    labResponseCount: labCounts[index],
  }))
}

export async function countLabResponses(formId: string): Promise<number> {
  const { count, error } = await supabase
    .from('lab_responses')
    .select('id', { count: 'exact', head: true })
    .eq('feedback_form_id', formId)
  if (error || count === null)
    throw new Error(
      'Could not verify laboratory responses. Apply the ISO 17025 migration and retry.',
    )
  return count
}

export async function createFeedbackForm(
  input: CreateFeedbackFormInput,
  userId: string | undefined,
): Promise<FeedbackFormRecord> {
  const slug = generateFormSlug(input.trainingTitle)

  const { data, error } = await supabase
    .from('feedback_forms')
    .insert({
      slug,
      form_type: input.formType,
      training_title: input.trainingTitle.trim(),
      venue: input.venue.trim(),
      training_date: input.trainingDate,
      welcome_message: input.welcomeMessage.trim(),
      section_config: input.sectionConfig,
      created_by: userId ?? null,
    })
    .select('*')
    .single()

  if (error) {
    throw new Error(error.message)
  }

  return mapForm(data as DbFeedbackForm, 0)
}

export async function setFeedbackFormPublished(
  formId: string,
  isPublished: boolean,
): Promise<void> {
  const { error } = await supabase
    .from('feedback_forms')
    .update({ is_published: isPublished })
    .eq('id', formId)

  if (error) {
    throw new Error(error.message)
  }
}

export async function updateCsfSurveySettings(
  form: FeedbackFormRecord,
  settings: CsfSurveySettings,
): Promise<void> {
  const { data, error } = await supabase
    .from('feedback_forms')
    .update({ section_config: { ...form.sectionConfig, csfSurvey: settings } })
    .eq('id', form.id)
    .eq('form_type', 'csf')
    .select('id')
  if (error) throw new Error(error.message)
  if (!data?.length)
    throw new Error('Settings were not saved. Check your staff permissions.')
}

export async function updateLabSurveySettings(
  form: FeedbackFormRecord,
  settings: LabSurveySettings,
): Promise<void> {
  const { data, error } = await supabase
    .from('feedback_forms')
    .update({ section_config: { ...form.sectionConfig, labSurvey: settings } })
    .eq('id', form.id)
    .eq('form_type', 'csf')
    .select('id')
  if (error) throw new Error(error.message)
  if (!data?.length)
    throw new Error('Settings were not saved. Check your staff permissions.')
}

export type LabResponse = {
  id: string
  submitted_at: string
  response: LabSubmissionDraft & {
    privacy: { noticeText: string; consentedAt: string }
  }
}

export async function fetchLabResponses(
  formId: string,
): Promise<LabResponse[]> {
  const { data, error } = await supabase
    .from('lab_responses')
    .select('id, submitted_at, response')
    .eq('feedback_form_id', formId)
    .order('submitted_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as LabResponse[]
}

/**
 * Changes the title / venue / date of a training's forms. Evaluations already submitted through
 * these forms are renamed too, so they stay under the same training.
 */
export async function updateFeedbackFormDetails(
  formIds: string[],
  details: { trainingTitle: string; venue: string; trainingDate: string },
): Promise<void> {
  if (formIds.length === 0) {
    return
  }

  const { data, error } = await supabase
    .from('feedback_forms')
    .update({
      training_title: details.trainingTitle,
      venue: details.venue,
      training_date: details.trainingDate,
    })
    .in('id', formIds)
    .select('id')

  if (error) {
    throw new Error(error.message)
  }
  if (!data || data.length === 0) {
    throw new Error(
      'Nothing was changed. You may not have permission to edit forms.',
    )
  }

  const { error: evaluationsError } = await supabase
    .from('evaluations')
    .update({ training_title: details.trainingTitle })
    .in('feedback_form_id', formIds)

  if (evaluationsError) {
    throw new Error(evaluationsError.message)
  }
}

/**
 * Deletes a form and its link. ISO 9001 and laboratory responses cascade; training
 * evaluations already submitted through it are kept and only lose the form reference.
 */
export async function deleteFeedbackForm(formId: string): Promise<void> {
  const { data, error } = await supabase
    .from('feedback_forms')
    .delete()
    .eq('id', formId)
    .select('id')

  if (error) {
    throw new Error(error.message)
  }
  if (!data || data.length === 0) {
    throw new Error(
      'The form was not deleted. You may not have permission to delete forms.',
    )
  }
}

export async function fetchCsfResponsesRaw(formId: string): Promise<unknown[]> {
  const { data, error } = await supabase
    .from('csf_responses')
    .select('response')
    .eq('feedback_form_id', formId)
    .order('submitted_at', { ascending: false })

  if (error) {
    throw new Error(error.message)
  }

  return (data ?? []).map((row) => (row as { response: unknown }).response)
}

export type TrainingCsfResponse = {
  id: string
  formId: string
  submittedAt: string
  response: CsfSubmissionDraft
}

/** All CSF responses whose form title matches this training (same grouping as the dashboard). */
export async function fetchCsfResponsesForTraining(
  trainingTitle: string,
): Promise<TrainingCsfResponse[]> {
  const target = normalizeTrainingTitleForGrouping(trainingTitle)
  const { data: forms, error: formsError } = await supabase
    .from('feedback_forms')
    .select('id, training_title')
    .eq('form_type', 'csf')

  if (formsError) {
    throw new Error(formsError.message)
  }

  const ids = ((forms ?? []) as { id: string; training_title: string }[])
    .filter(
      (form) =>
        normalizeTrainingTitleForGrouping(form.training_title) === target,
    )
    .map((form) => form.id)

  if (ids.length === 0) {
    return []
  }

  const { data, error } = await supabase
    .from('csf_responses')
    .select('id, feedback_form_id, submitted_at, response')
    .in('feedback_form_id', ids)
    .order('submitted_at', { ascending: false })

  if (error) {
    throw new Error(error.message)
  }

  return (
    (data ?? []) as {
      id: string
      feedback_form_id: string
      submitted_at: string
      response: CsfSubmissionDraft
    }[]
  ).map((row) => ({
    id: row.id,
    formId: row.feedback_form_id,
    submittedAt: row.submitted_at,
    response: row.response,
  }))
}

/** Every CSF form with its computed stats — powers the Customer Satisfaction page. */
export async function fetchCsfFormSummaries(): Promise<
  DashboardCsfFormSummary[]
> {
  const { data, error } = await supabase
    .from('feedback_forms')
    .select('*')
    .eq('form_type', 'csf')
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(error.message)
  }

  const forms = (data as DbFeedbackForm[]) ?? []
  const summaries = await Promise.all(
    forms.map(async (form) => {
      const responses = await fetchCsfResponsesRaw(form.id)
      const stats = computeCsfFormStats(responses)
      const responseCount = stats.responseCount
      return { ...mapForm(form, responseCount), stats }
    }),
  )

  return summaries
}

export async function fetchPublicFeedbackForm(
  slug: string,
): Promise<PublicFeedbackForm | null> {
  const { data, error } = await supabase.rpc('get_public_feedback_form', {
    form_slug: slug,
  })

  if (error) {
    throw new Error(error.message)
  }

  return mapPublicFeedbackForm(data)
}

export async function fetchLandingFeedbackForm(): Promise<PublicFeedbackForm | null> {
  const { data, error } = await supabase.rpc('get_public_landing_form')
  if (error) throw new Error(error.message)
  return mapPublicFeedbackForm(data)
}

export type LandingStats = {
  total: number
  last30Days: number
  averageRating: number | null
  satisfiedPercent: number | null
  distribution: [number, number, number, number, number]
  daily: { day: string; count: number }[]
  lastResponseAt: string | null
}

/** Aggregate-only public statistics for the welcome page. */
export async function fetchLandingStats(): Promise<LandingStats> {
  const { data, error } = await supabase.rpc('get_public_landing_stats')
  if (error) throw new Error(error.message)
  if (!data || typeof data !== 'object') {
    throw new Error('Landing statistics are unavailable.')
  }
  const record = data as Record<string, unknown>
  const num = (value: unknown) => {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : 0
  }
  const optional = (value: unknown) =>
    value === null || value === undefined ? null : num(value)
  const distribution = (record.distribution ?? {}) as Record<string, unknown>
  const daily = Array.isArray(record.daily) ? record.daily : []
  return {
    total: num(record.total),
    last30Days: num(record.last_30_days),
    averageRating: optional(record.average_rating),
    satisfiedPercent: optional(record.satisfied_percent),
    distribution: [
      num(distribution['1']),
      num(distribution['2']),
      num(distribution['3']),
      num(distribution['4']),
      num(distribution['5']),
    ],
    daily: daily.map((row) => {
      const item = row as Record<string, unknown>
      return { day: String(item.day ?? ''), count: num(item.count) }
    }),
    lastResponseAt:
      typeof record.last_response_at === 'string'
        ? record.last_response_at
        : null,
  }
}

function mapPublicFeedbackForm(data: unknown): PublicFeedbackForm | null {
  if (!data || typeof data !== 'object') {
    return null
  }

  const record = data as Record<string, unknown>
  return {
    id: String(record.id),
    slug: String(record.slug),
    formType: parseFormType(String(record.form_type ?? 'training_evaluation')),
    trainingTitle: String(record.training_title),
    venue: String(record.venue ?? ''),
    trainingDate: String(record.training_date),
    welcomeMessage: String(record.welcome_message ?? ''),
    sectionConfig: (record.section_config as CsfSectionConfig) ?? {},
  }
}

export function buildSubmissionPayload(
  row: EvaluationRow,
): Record<string, string | number> {
  const payload: Record<string, string | number> = {
    evaluator_name: row.evaluator_name,
    contact_number: row.contact_number,
    speaker: row.speaker ?? '',
    respondent_token: row.respondent_token ?? '',
    venue: row.venue,
    training_date: row.training_date,
    areas_for_improvement: row.areas_for_improvement,
    future_suggestions: row.future_suggestions,
  }

  for (const key of RATING_FIELD_KEYS) {
    payload[key] = row[key]
  }

  return payload
}

export async function submitPublicFeedbackForm(
  slug: string,
  row: EvaluationRow,
): Promise<string> {
  const { data, error } = await supabase.rpc('submit_public_feedback', {
    form_slug: slug,
    payload: buildSubmissionPayload(row),
  })

  if (error) {
    throw new Error(error.message)
  }

  const result = data as { id?: string } | null
  return result?.id ?? ''
}

export class CsfSubmissionRejected extends Error {}

export async function submitPublicLabForm(
  slug: string,
  draft: LabSubmissionDraft,
): Promise<string> {
  const { data, error } = await supabase.rpc('submit_public_lab_feedback', {
    form_slug: slug,
    payload: draft,
  })
  if (error) {
    if (error.code === 'P0001' || error.code?.startsWith('22'))
      throw new CsfSubmissionRejected(error.message)
    throw new Error(error.message)
  }
  const result = data as { id?: string } | null
  if (!result?.id)
    throw new Error(
      'The server did not confirm the saved response. Please retry.',
    )
  return result.id
}

export async function submitPublicCsfForm(
  slug: string,
  draft: CsfSubmissionDraft,
): Promise<string> {
  const { data, error } = await supabase.rpc('submit_public_csf', {
    form_slug: slug,
    payload: draft,
  })

  if (error) {
    if (error.code === 'P0001' || error.code?.startsWith('22'))
      throw new CsfSubmissionRejected(error.message)
    throw new Error(error.message)
  }

  const result = data as { id?: string } | null
  if (!result?.id)
    throw new Error(
      'The server did not confirm the saved response. Please retry.',
    )
  return result.id
}

export function createEmptyEvaluationDraft(
  form: PublicFeedbackForm,
): EvaluationRow {
  const ratings = Object.fromEntries(
    RATING_FIELD_KEYS.map((key) => [key, 0]),
  ) as Record<RatingFieldKey, number>

  return {
    id: '',
    evaluator_name: '',
    contact_number: '',
    speaker: '',
    respondent_token: '',
    training_title: form.trainingTitle,
    venue: form.venue,
    training_date: form.trainingDate,
    areas_for_improvement: '',
    future_suggestions: '',
    ...ratings,
  }
}
