import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { Section } from '../components/ui/Section'
import { fetchIsoResponses, submissionDay, type IsoResponse } from '../lib/isoResponses'
import { CSF_CC1_OPTIONS, CSF_CC2_OPTIONS, CSF_CC3_OPTIONS, CSF_SQD_STATEMENTS } from '../types/csfForm'
import { LAB_CRITERIA } from '../lib/labSurvey'
import { ResponsePrintButton } from '../components/feedback/ResponsePrintButton'
import { CsfPaperForm } from '../components/feedback/CsfPaperForm'

const buttonClass = 'rounded-xl border border-line bg-card px-4 py-2 text-sm font-semibold text-ink hover:border-accent'
const dateLabel = (day: string) => day === 'unknown' ? 'Submission date unavailable' : new Date(`${day}T12:00:00+08:00`).toLocaleDateString('en-PH', {
  timeZone: 'Asia/Manila', year: 'numeric', month: 'long', day: 'numeric',
})
const submittedTime = (timestamp: string) => Number.isNaN(Date.parse(timestamp)) ? 'Time unavailable' : new Date(timestamp).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })

export function IsoResponsesPage() {
  const [params, setParams] = useSearchParams()
  const { surveyType } = useParams()
  const survey = surveyType === 'iso17025' ? 'iso17025' : 'iso9001'
  const day = params.get('day') ?? ''
  const [rows, setRows] = useState<IsoResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    setRows([])
    void fetchIsoResponses(survey).then((data) => {
      if (!cancelled) setRows(data)
    }).catch((error: unknown) => {
      if (!cancelled) setError(error instanceof Error ? error.message : 'Could not load responses.')
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [survey, refresh])
  const groups = new Map<string, IsoResponse[]>()
  for (const row of rows) {
    const key = submissionDay(row.submitted_at)
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  const days = [...groups.keys()].sort((a, b) => b.localeCompare(a))
  const selected = groups.get(day) ?? []
  return (
    <div className="space-y-6 pb-12">
      <PageHeader eyebrow="Survey submissions" title={`${survey === 'iso9001' ? 'ISO 9001' : 'ISO 17025'} Responses`}
        description="Browse submitted questionnaires by day. Dates and times use Philippine time (Asia/Manila)."
        action={<button className={buttonClass} disabled={loading} onClick={() => setRefresh((value) => value + 1)}>Refresh responses</button>} />
      <nav aria-label="Response surveys" className="flex flex-wrap gap-2">
        {(['iso9001', 'iso17025'] as const).map((value) => (
          <Link key={value} aria-current={survey === value ? 'page' : undefined} to={`/responses/${value}`}
            className={`${buttonClass} ${survey === value ? 'border-accent bg-accent/10 text-accent' : ''}`}>
            {value === 'iso9001' ? 'ISO 9001' : 'ISO 17025'}
          </Link>
        ))}
      </nav>
      {loading ? <p role="status">Loading responses…</p> : error ? (
        <Section title="Responses unavailable"><p role="alert" className="text-warn">{error}</p><button className={`${buttonClass} mt-4`} onClick={() => setRefresh((value) => value + 1)}>Try again</button></Section>
      ) : day ? (
        <Section title={dateLabel(day)} description={`${selected.length} response${selected.length === 1 ? '' : 's'}`}
          action={<button className={buttonClass} onClick={() => setParams({})}>Back to daily folders</button>}>
          {!selected.length ? <p className="text-muted">No responses for this day.</p> : (
            <ul className="space-y-3">{selected.map((row) => <li key={row.id} className="rounded-xl border border-line bg-card p-4">
              <details><summary className="cursor-pointer space-y-1">
                <span className="font-semibold">{row.response.name || 'Anonymous'}</span>
                <span className="ml-3 text-sm text-muted">{submittedTime(row.submitted_at)}</span>
                <span className="mt-1 block text-sm text-muted">{row.survey === 'iso9001' ? row.response.officeUnit || 'Office not recorded' : row.response.companyName || row.response.laboratory}</span>
              </summary>
                <div className="mt-4">
                  <ResponsePrintButton title="Print CSF">
                    {row.survey === 'iso9001' ? (
                      <CsfPaperForm form={{ id: row.feedback_form_id ?? 'view', slug: 'view', formType: 'csf', trainingTitle: 'Customer Satisfaction Feedback', trainingDate: row.response.responseDate, venue: '', welcomeMessage: '', sectionConfig: {} }} initial={row.response} readOnly />
                    ) : (
                      <article className="p-5">
                        <h1 className="text-xl font-bold">{row.response.surveyTitle || 'Customer Satisfaction Feedback'}</h1>
                        <p>ISO 17025 · {row.response.name || 'Anonymous'} · {submittedTime(row.submitted_at)}</p>
                        <ResponseDetails row={row} />
                      </article>
                    )}
                  </ResponsePrintButton>
                </div>
                <ResponseDetails row={row} /></details>
            </li>)}</ul>
          )}
        </Section>
      ) : (
        <Section title="Daily folders" description={`${rows.length} response${rows.length === 1 ? '' : 's'} across ${days.length} day${days.length === 1 ? '' : 's'}`}>
          {!days.length ? <p className="text-muted">No {survey === 'iso9001' ? 'ISO 9001' : 'ISO 17025'} responses yet.</p> : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{days.map((key) => <button key={key} onClick={() => setParams({ day: key })}
              className="group rounded-2xl border border-line bg-card p-5 text-left transition hover:border-accent hover:shadow-md">
              <svg className="mb-4 h-9 w-9 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" /></svg>
              <span className="block font-semibold text-ink">{dateLabel(key)}</span>
              <span className="mt-2 block text-sm text-muted">{groups.get(key)!.length} response{groups.get(key)!.length === 1 ? '' : 's'}</span>
              <span className="mt-5 block text-sm font-semibold text-accent">Open folder →</span>
            </button>)}</div>
          )}
        </Section>
      )}
    </div>
  )
}

function ResponseDetails({ row }: { row: IsoResponse }) {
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
