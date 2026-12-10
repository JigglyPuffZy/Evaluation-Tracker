import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Section } from '../ui/Section'
import { useEvaluationData } from '../../context/EvaluationDataContext'
import { fetchIsoResponses, type IsoResponse } from '../../lib/isoResponses'
import { reportEntries, summarizeReports, type ReportKind } from '../../lib/dashboardReports'
import { submissionDay } from '../../lib/submissionDay'
import './reports-overview.css'
import { ReportGraphs } from './ReportGraphs'

const reports = [
  { kind: 'evaluation', label: 'Training evaluations', scale: 4, description: 'Average across evaluation criteria', href: '/programs', action: 'View training reports', color: '#0057b8', icon: 'M4 17V9m6 8V3m6 14v-6M2 19h16' },
  { kind: 'iso9001', label: 'ISO 9001', scale: 5, description: 'Overall customer satisfaction', href: '/csf', action: 'View satisfaction reports', color: '#0891b2', icon: 'M3 18h14M5 18V3h10v15M8 6h1m2 0h1M8 9h1m2 0h1M8 18v-5h4v5' },
  { kind: 'iso17025', label: 'ISO 17025', scale: 5, description: 'Overall laboratory perception', href: '/responses/iso17025', action: 'View laboratory responses', color: '#7c3aed', icon: 'M7 2h6M8 2v6l-4 8a1 1 0 0 0 1 2h10a1 1 0 0 0 1-2l-4-8V2M6 12h8' },
] as const

const formatDay = (day: string) => new Date(`${day}T12:00:00+08:00`).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' })

export function ReportsOverview() {
  const { rows, isLoading, loadError, refreshFromDatabase } = useEvaluationData()
  const [surveys, setSurveys] = useState<IsoResponse[]>([])
  const [errors, setErrors] = useState<Partial<Record<ReportKind, string>>>({})
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    void Promise.allSettled([fetchIsoResponses('iso9001'), fetchIsoResponses('iso17025')]).then((results) => {
      if (cancelled) return
      const next: IsoResponse[] = []
      const failures: Partial<Record<ReportKind, string>> = {}
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') next.push(...result.value)
        else failures[index === 0 ? 'iso9001' : 'iso17025'] = result.reason instanceof Error ? result.reason.message : 'Could not load this report.'
      })
      setSurveys(next)
      setErrors(failures)
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [revision])
  const entries = useMemo(() => reportEntries(rows, surveys), [rows, surveys])
  const summary = useMemo(() => summarizeReports(entries, start, end), [entries, start, end])
  const invalidRange = Boolean(start && end && start > end)
  const daily = summary.daily.slice(0, 14)
  const maximum = Math.max(1, ...daily.map(([, counts]) => counts.evaluation + counts.iso9001 + counts.iso17025))
  const busy = loading || isLoading
  const partial = Boolean(loadError || Object.keys(errors).length)
  const total = summary.evaluation.count + summary.iso9001.count + summary.iso17025.count
  const today = submissionDay(new Date().toISOString())
  const rangeStart = (days: number) => {
    const date = new Date(`${today}T00:00:00Z`)
    date.setUTCDate(date.getUTCDate() - days + 1)
    return date.toISOString().slice(0, 10)
  }
  const setPeriod = (days: number | null) => {
    setStart(days ? rangeStart(days) : '')
    setEnd(days ? today : '')
  }
  const period = !start && !end ? 'All time' : `${start ? formatDay(start) : 'First response'} – ${end ? formatDay(end) : 'Latest response'}`
  return (
    <Section id="reports" className="reports-overview" title="Reports overview" description="Track evaluations, service satisfaction, and laboratory feedback."
      action={<button type="button" disabled={busy} className="report-refresh" onClick={() => { setRevision((value) => value + 1); void refreshFromDatabase() }}>
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M16 6a7 7 0 1 0 1 7M16 2v5h-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        Refresh reports
      </button>}>
      <div className="report-filters">
        <div className="report-filter-top">
          <div><span className="report-eyebrow">Reporting period</span><p className="report-period">{period}</p></div>
          <div className="report-presets" role="group" aria-label="Reporting period shortcuts">
            {[{ label: 'All time', days: null }, { label: 'Last 7 days', days: 7 }, { label: 'Last 30 days', days: 30 }].map(({ label, days }) => (
              <button type="button" key={label} aria-pressed={days ? start === rangeStart(days) && end === today : !start && !end} onClick={() => setPeriod(days)}>{label}</button>
            ))}
          </div>
        </div>
        <div className="report-date-fields">
          <label>From date<input type="date" value={start} onChange={(event) => setStart(event.target.value)} /></label>
          <span className="report-date-arrow" aria-hidden="true">→</span>
          <label>To date<input type="date" value={end} onChange={(event) => setEnd(event.target.value)} /></label>
          <p>Philippine time · Older evaluations use their training date when no submission timestamp is available.</p>
        </div>
      </div>
      {invalidRange ? <p role="alert" className="report-notice">From date must be on or before To date.</p> : <>
        <div className="report-summary-banner">
          <div className="report-summary-main"><span className="report-eyebrow">Combined responses</span><strong>{busy ? '—' : total.toLocaleString()}</strong><span>{partial && !busy ? 'From available reports' : 'Across evaluations and both ISO surveys'}</span></div>
          <div className="report-summary-meta"><span>{busy ? 'Loading results…' : `${summary.daily.length} reporting day${summary.daily.length === 1 ? '' : 's'}`}</span><p>Each survey is scored on its own scale.</p></div>
        </div>
        <div className="report-card-grid">
          {reports.map((report) => {
            const cardBusy = report.kind === 'evaluation' ? isLoading : loading
            const error = report.kind === 'evaluation' ? loadError : errors[report.kind]
            const values = summary[report.kind]
            return <article key={report.kind} aria-label={`${report.label} report`} className="report-card" style={{ '--report-color': report.color } as CSSProperties}>
              <div className="report-card-heading">
                <span className="report-card-icon"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d={report.icon} strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                <div><h3>{report.label}</h3><p>{report.description}</p></div>
              </div>
              {cardBusy ? <p role="status" className="report-card-message">Loading report…</p> : error ? <p role="alert" className="report-card-message text-warn">Report unavailable: {error}</p> : <>
                <dl className="report-card-metrics">
                  <div><dt>Responses</dt><dd>{values.count.toLocaleString()}</dd></div>
                  <div><dt>Average rating</dt><dd>{values.average === null ? '—' : values.average.toFixed(2)}<span>/ {report.scale}</span></dd></div>
                </dl>
                <div className="report-rating-track" aria-hidden="true"><span style={{ width: `${values.average === null ? 0 : values.average / report.scale * 100}%` }} /></div>
                <p className="report-rating-caption">{values.count === 0 ? 'No responses in this period.' : `${values.rated} rated response${values.rated === 1 ? '' : 's'} included in the average.`}</p>
              </>}
              <Link to={report.href} className="report-card-link">{report.action}<span aria-hidden="true">↗</span></Link>
            </article>
          })}
        </div>
        {partial && !busy ? <p className="report-notice">Graphs show only reports that loaded successfully. Use Refresh reports to retry missing data.</p> : null}
        <ReportGraphs summary={summary} reports={reports} loading={busy} unavailable={{ ...errors, ...(loadError ? { evaluation: loadError } : {}) }} />
        <div className="report-daily">
          <div className="report-daily-heading"><div><h3>Daily submissions</h3><p>Most recent 14 days with responses in this period.</p></div>
            <ul className="report-legend" aria-label="Survey colors">{reports.map((report) => <li key={report.kind}><span style={{ background: report.color }} />{report.kind === 'evaluation' ? 'Evaluations' : report.label}</li>)}</ul>
          </div>
          {busy ? <p role="status" className="report-card-message">Loading daily reports…</p> : <>
            {partial ? <p className="report-notice">Daily counts include only reports that loaded successfully. Use Refresh reports to retry.</p> : null}
            {!daily.length ? <div className="report-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 19h16M7 15v-4m5 4V5m5 10V8" strokeLinecap="round" /></svg><h4>No submissions in this period</h4><p>Try a wider date range or select All time.</p></div> : <>
              <div className="report-daily-table">
                <table>
                  <caption className="sr-only">Daily response counts by survey, Philippine time</caption>
                  <thead><tr><th scope="col">Date</th>{reports.map((report) => <th key={report.kind} scope="col">{report.kind === 'evaluation' ? 'Evaluations' : report.label}</th>)}<th scope="col">Total activity</th></tr></thead>
                  <tbody>{daily.map(([day, counts]) => {
                    const count = counts.evaluation + counts.iso9001 + counts.iso17025
                    return <tr key={day}><th scope="row">{formatDay(day)}</th>{reports.map((report) => <td key={report.kind}>{counts[report.kind]}</td>)}<td><div className="report-activity"><strong>{count}</strong><div className="report-activity-track" aria-hidden="true">{reports.map((report) => <span key={report.kind} style={{ width: `${counts[report.kind] / maximum * 100}%`, background: report.color }} />)}</div></div></td></tr>
                  })}</tbody>
                </table>
              </div>
              <ul className="report-daily-mobile">{daily.map(([day, counts]) => <li key={day}>
                <div className="report-mobile-date"><h4>{formatDay(day)}</h4><span>{counts.evaluation + counts.iso9001 + counts.iso17025} total</span></div>
                <dl>{reports.map((report) => <div key={report.kind}><dt>{report.kind === 'evaluation' ? 'Evaluations' : report.label}</dt><dd>{counts[report.kind]}</dd></div>)}</dl>
                <div className="report-activity-track" aria-hidden="true">{reports.map((report) => <span key={report.kind} style={{ width: `${counts[report.kind] / maximum * 100}%`, background: report.color }} />)}</div>
              </li>)}</ul>
            </>}
          </>}
        </div>
      </>}
    </Section>
  )
}
