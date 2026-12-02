import { supabase } from './supabase'
import type { CsfSubmissionDraft } from '../types/csfForm'
import type { LabSubmissionDraft } from './labSurvey'

type ResponseRow<T> = {
  id: string
  feedback_form_id: string | null
  submitted_at: string
  response: T
}

export type IsoResponse =
  | (ResponseRow<CsfSubmissionDraft> & { survey: 'iso9001' })
  | (ResponseRow<LabSubmissionDraft & { privacy?: { noticeText: string; consentedAt: string } }> & { survey: 'iso17025' })

export async function fetchIsoResponses(survey: IsoResponse['survey']): Promise<IsoResponse[]> {
  const table = survey === 'iso9001' ? 'csf_responses' : 'lab_responses'
  const rows: IsoResponse[] = []
  // Read in pages so the API row limit does not silently hide older submissions.
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from(table)
      .select('id, feedback_form_id, submitted_at, response')
      .order('submitted_at', { ascending: false }).order('id')
      .range(offset, offset + 499)
    if (error) throw new Error(error.message)
    rows.push(...(data ?? []).map((row) => ({ ...row, survey }) as IsoResponse))
    if (!data || data.length < 500) return rows
  }
}

export function submissionDay(timestamp: string): string {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return 'unknown'
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}
