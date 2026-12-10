import { test, expect } from '@playwright/test'
import { reportEntries, summarizeReports } from '../src/lib/dashboardReports'
import { submissionDay } from '../src/lib/submissionDay'
import { RATING_FIELD_KEYS, type EvaluationRow } from '../src/types/evaluation'
import type { IsoResponse } from '../src/lib/isoResponses'

test('reports keep scales separate, exclude missing ratings and filter inclusive Manila days', () => {
  const evaluation = {
    training_date: '2026-12-02',
    ...Object.fromEntries(RATING_FIELD_KEYS.map((key) => [key, 4])),
  } as EvaluationRow
  const surveys = [
    { survey: 'iso9001', submitted_at: '2026-12-01T15:59:00Z', response: { sqd: { sqd0: 5 } } },
    { survey: 'iso9001', submitted_at: '2026-12-01T16:00:00Z', response: { sqd: { sqd0: null } } },
    { survey: 'iso17025', submitted_at: '2026-12-02T15:59:00Z', response: { overallPerception: 3 } },
    { survey: 'iso17025', submitted_at: '2026-12-02T16:00:00Z', response: { overallPerception: 0 } },
  ] as IsoResponse[]
  const entries = reportEntries([evaluation], surveys)
  const all = summarizeReports(entries, '', '')
  expect(all.evaluation).toEqual({ count: 1, rated: 1, average: 4, distribution: [0, 0, 0, 1] })
  expect(all.iso9001).toEqual({ count: 2, rated: 1, average: 5, distribution: [0, 0, 0, 0, 1] })
  expect(all.iso17025).toEqual({ count: 2, rated: 1, average: 3, distribution: [0, 0, 1, 0, 0] })
  const day = summarizeReports(entries, '2026-12-02', '2026-12-02')
  expect(day.evaluation.count).toBe(1)
  expect(day.iso9001).toEqual({ count: 1, rated: 0, average: null, distribution: [0, 0, 0, 0, 0] })
  expect(day.iso17025).toEqual({ count: 1, rated: 1, average: 3, distribution: [0, 0, 1, 0, 0] })
  expect(day.daily).toEqual([['2026-12-02', { evaluation: 1, iso9001: 1, iso17025: 1 }]])
  expect(summarizeReports(entries, '2027-01-01', '').daily).toEqual([])
  expect(submissionDay('invalid')).toBe('unknown')
})

test('evaluation rating graph groups fractional averages without mixing survey scales', () => {
  const result = summarizeReports({
    evaluation: [1, 1.99, 2, 2.75, 3, 3.99, 4].map((score) => ({ day: '2026-12-02', score })),
    iso9001: [{ day: '2026-12-02', score: null }],
    iso17025: [{ day: '2026-12-02', score: 5 }],
  }, '', '')
  expect(result.evaluation.distribution).toEqual([2, 2, 2, 1])
  expect(result.evaluation.distribution.reduce((sum, count) => sum + count, 0)).toBe(result.evaluation.rated)
  expect(result.iso9001.distribution).toEqual([0, 0, 0, 0, 0])
  expect(result.iso17025.distribution).toEqual([0, 0, 0, 0, 1])
})
