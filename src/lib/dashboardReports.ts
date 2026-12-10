import type { EvaluationRow } from '../types/evaluation'
import { RATING_FIELD_KEYS } from '../types/evaluation'
import type { IsoResponse } from './isoResponses'
import { submissionDay } from './submissionDay'

export type ReportKind = 'evaluation' | 'iso9001' | 'iso17025'
export type ReportEntry = { day: string; score: number | null }
export type ReportEntries = Record<ReportKind, ReportEntry[]>

export function reportEntries(evaluations: EvaluationRow[], surveys: IsoResponse[]): ReportEntries {
  const entries: ReportEntries = { evaluation: [], iso9001: [], iso17025: [] }
  for (const row of evaluations) {
    const ratings = RATING_FIELD_KEYS.map((key) => row[key]).filter((value) => Number.isFinite(value) && value >= 1 && value <= 4)
    const value = ratings.length ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length : null
    entries.evaluation.push({
      day: row.submitted_at ? submissionDay(row.submitted_at) : row.training_date?.slice(0, 10) || 'unknown',
      score: value,
    })
  }
  for (const row of surveys) {
    const value = row.survey === 'iso9001' ? row.response.sqd?.sqd0 : row.response.overallPerception
    entries[row.survey].push({
      day: submissionDay(row.submitted_at),
      score: typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 5 ? value : null,
    })
  }
  return entries
}

export function summarizeReports(entries: ReportEntries, start: string, end: string) {
  const daily = new Map<string, Record<ReportKind, number>>()
  const summarize = (kind: ReportKind) => {
    const selected = entries[kind].filter(({ day }) =>
      (!start && !end) || (day !== 'unknown' && (!start || day >= start) && (!end || day <= end)),
    )
    const rated = selected.flatMap(({ score }) => score === null ? [] : [score])
    const scale = kind === 'evaluation' ? 4 : 5
    const distribution = Array.from({ length: scale }, () => 0)
    for (const score of rated) distribution[Math.min(scale - 1, Math.floor(score) - 1)] += 1
    for (const { day } of selected) {
      const counts = daily.get(day) ?? { evaluation: 0, iso9001: 0, iso17025: 0 }
      counts[kind] += 1
      daily.set(day, counts)
    }
    return { count: selected.length, rated: rated.length, average: rated.length ? rated.reduce((sum, score) => sum + score, 0) / rated.length : null, distribution }
  }
  return {
    evaluation: summarize('evaluation'), iso9001: summarize('iso9001'), iso17025: summarize('iso17025'),
    daily: [...daily].filter(([day]) => day !== 'unknown').sort(([a], [b]) => b.localeCompare(a)),
  }
}
