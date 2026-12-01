import * as XLSX from 'xlsx'
import { computeCsfFormStats } from './computeCsfFormStats'
import { getRowOverallAverage } from './evaluationRow'
import type { TrainingCsfResponse } from './feedbackFormDb'
import {
  CSF_CC1_OPTIONS,
  CSF_CC2_OPTIONS,
  CSF_CC3_OPTIONS,
  CSF_OVERALL_KEY,
  CSF_SQD_STATEMENTS,
} from '../types/csfForm'
import {
  RATING_FIELD_KEYS,
  RATING_FIELD_LABELS,
  type EvaluationRow,
} from '../types/evaluation'

function safeFileName(value: string): string {
  return value.replace(/[^\w-]+/g, '-').replace(/-+/g, '-').slice(0, 60) || 'training'
}

function label(options: readonly { id: string; label: string }[], id: string): string {
  return options.find((option) => option.id === id)?.label ?? id ?? ''
}

function round(value: number | null, digits = 2): number | '' {
  return value == null ? '' : Math.round(value * 10 ** digits) / 10 ** digits
}

/** One Excel file per training: Summary, Evaluations and CSF sheets. */
export function downloadTrainingExcel(options: {
  trainingTitle: string
  rows: EvaluationRow[]
  csfs: TrainingCsfResponse[]
}): void {
  const { trainingTitle, rows, csfs } = options
  const csfStats = computeCsfFormStats(csfs.map((item) => item.response))

  const evalAverage =
    rows.length > 0
      ? rows.reduce((sum, row) => sum + getRowOverallAverage(row), 0) / rows.length
      : null

  const summary = [
    ['Training', trainingTitle],
    ['Exported', new Date().toLocaleString()],
    [],
    ['Training evaluation'],
    ['Responses', rows.length],
    ['Average (1-4)', round(evalAverage)],
    [],
    ['Customer satisfaction (CSF)'],
    ['Responses', csfStats.responseCount],
    ['Service quality SQD1-8 (1-5)', round(csfStats.avgSqd)],
    ['Overall satisfaction (1-5)', round(csfStats.avgOverall)],
    ['Likely to recommend (1-10)', round(csfStats.avgNps, 1)],
  ]

  const evaluationRows = rows.map((row) => {
    const out: Record<string, string | number> = {
      Name: row.evaluator_name,
      Contact: row.contact_number,
      Speaker: row.speaker ?? '',
      Venue: row.venue,
      Date: row.training_date,
      Submitted: row.submitted_at ?? '',
    }
    for (const key of RATING_FIELD_KEYS) {
      out[RATING_FIELD_LABELS[key]] = row[key]
    }
    out['Overall average'] = getRowOverallAverage(row)
    out['Areas for improvement'] = row.areas_for_improvement
    out['Future suggestions'] = row.future_suggestions
    return out
  })

  const csfRows = csfs.map(({ response: r, submittedAt }) => {
    const out: Record<string, string | number> = {
      Submitted: submittedAt,
      Date: r.responseDate ?? '',
      Name: r.name ?? '',
      Age: r.age ?? '',
      Sex: r.sex ?? '',
      Contact: r.contactNo ?? '',
      Address: r.address ?? '',
      'Client type': r.clientType ?? '',
      'Client classification': [...(r.clientClassifications ?? []), r.classificationOther]
        .filter(Boolean)
        .join(', '),
      CC1: label(CSF_CC1_OPTIONS, r.cc1),
      CC2: label(CSF_CC2_OPTIONS, r.cc2),
      CC3: label(CSF_CC3_OPTIONS, r.cc3),
      'Office / unit': r.officeUnit ?? '',
      Employee: r.employeeName ?? '',
      Purpose: r.purposeOfVisit ?? '',
    }
    for (const statement of CSF_SQD_STATEMENTS) {
      const value = r.sqd?.[statement.id]
      out[statement.id.toUpperCase()] = typeof value === 'number' ? value : ''
    }
    const overall = r.sqd?.[CSF_OVERALL_KEY]
    out['Overall satisfaction'] = typeof overall === 'number' ? overall : ''
    out['Likely to recommend'] = r.recommendScore ?? ''
    out['Reason / comments'] = r.comments ?? ''
    return out
  })

  const workbook = XLSX.utils.book_new()
  const summarySheet = XLSX.utils.aoa_to_sheet(summary)
  summarySheet['!cols'] = [{ wch: 32 }, { wch: 50 }]
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary')
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(evaluationRows.length > 0 ? evaluationRows : [{ Note: 'No evaluations yet' }]),
    'Evaluations',
  )
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(csfRows.length > 0 ? csfRows : [{ Note: 'No CSF responses yet' }]),
    'CSF',
  )

  XLSX.writeFile(workbook, `${safeFileName(trainingTitle)}-results.xlsx`)
}
