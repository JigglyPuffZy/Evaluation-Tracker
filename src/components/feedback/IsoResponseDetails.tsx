import type { IsoResponse } from '../../lib/isoResponses'
import { CSF_CC1_OPTIONS, CSF_CC2_OPTIONS, CSF_CC3_OPTIONS, CSF_SQD_STATEMENTS } from '../../types/csfForm'
import { LAB_CRITERIA } from '../../lib/labSurvey'

const submittedTime = (timestamp: string) => Number.isNaN(Date.parse(timestamp)) ? 'Time unavailable' : new Date(timestamp).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })

export function ResponseDetails({ row }: { row: IsoResponse }) {
  const response = row.response
  const fields: [string, unknown][] = row.survey === 'iso9001' ? [
    ['Age', row.response.age], ['Sex', row.response.sex], ['Client type', row.response.clientType],
    ['Classification', row.response.clientClassifications?.join(', ')], ['Contact number', row.response.contactNo], ['Address', row.response.address],
    ['Office', row.response.officeUnit], ['Employee', row.response.employeeName], ['Purpose of visit', row.response.purposeOfVisit],
    ['CC1', CSF_CC1_OPTIONS.find((item) => item.id === row.response.cc1)?.label],
    ['CC2', CSF_CC2_OPTIONS.find((item) => item.id === row.response.cc2)?.label],
    ['CC3', CSF_CC3_OPTIONS.find((item) => item.id === row.response.cc3)?.label],
    ...CSF_SQD_STATEMENTS.map(({ id, label }): [string, unknown] => [label, row.response.sqd?.[id] === 'na' ? 'N/A' : row.response.sqd?.[id] != null ? `${row.response.sqd[id]}/5` : 'Not recorded']),
    ['Overall satisfaction', row.response.sqd?.sqd0 != null ? `${row.response.sqd.sqd0}/5` : 'Not recorded'],
    ['Reason for low ratings', row.response.lowRatingReason],
  ] : [
    ['Company', row.response.companyName], ['Nature of business', row.response.natureOfBusiness], ['Other business', row.response.businessOther],
    ['Market', row.response.marketType], ['Laboratory', row.response.laboratory], ['Services', row.response.services?.join(', ')],
    ['Survey title / version', `${row.response.surveyTitle} / ${row.response.surveyVersion}`],
    ...LAB_CRITERIA.flatMap(({ id, label }): [string, unknown][] => [
      [`${label} — satisfaction`, `${row.response.satisfaction[id]}/5`],
      [`${label} — importance`, `${row.response.importance[id]}/5${row.response.importanceLabels?.[Number(row.response.importance[id]) - 1] ? ` — ${row.response.importanceLabels[Number(row.response.importance[id]) - 1]}` : ''}`],
    ]),
    ['Overall perception', `${row.response.overallPerception}/5`],
  ]
  fields.push(['Recommendation', response.recommendScore != null ? `${response.recommendScore}/10` : 'Not recorded'], ['Comments', response.comments],
    ['Consent recorded', response.privacy?.consentedAt ? submittedTime(response.privacy.consentedAt) : 'Not recorded'], ['Privacy notice', response.privacy?.noticeText])
  return <dl className="mt-5 grid gap-4 border-t border-line pt-4 text-sm sm:grid-cols-2">{fields.map(([label, value]) => <div key={label} className="min-w-0">
    <dt className="font-semibold text-ink">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-muted">{String(value ?? '').trim() || 'Not provided'}</dd>
  </div>)}</dl>
}
