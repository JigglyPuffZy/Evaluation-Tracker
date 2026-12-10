import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { Section } from '../components/ui/Section'
import { fetchIsoResponses, submissionDay, type IsoResponse } from '../lib/isoResponses'
import { ResponseDetails } from '../components/feedback/IsoResponseDetails'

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
