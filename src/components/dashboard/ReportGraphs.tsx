import { useState } from 'react'
import type { ReportKind, summarizeReports } from '../../lib/dashboardReports'

type Props = {
  summary: ReturnType<typeof summarizeReports>
  reports: readonly { kind: ReportKind; label: string; color: string; scale: number }[]
  loading: boolean
  unavailable: Partial<Record<ReportKind, string>>
}
const formatDay = (day: string, short = false) => new Date(`${day}T12:00:00+08:00`).toLocaleDateString('en-PH', {
  timeZone: 'Asia/Manila', month: 'short', day: 'numeric', ...(short ? {} : { year: 'numeric' }),
})

export function ReportGraphs({ summary, reports, loading, unavailable }: Props) {
  const [selectedDay, setSelectedDay] = useState('')
  const [survey, setSurvey] = useState<ReportKind>('iso9001')
  const days = summary.daily.slice(0, 14).reverse()
  const active = days.find(([day]) => day === selectedDay) ?? days.at(-1)
  const totalFor = (counts: Record<ReportKind, number>) => counts.evaluation + counts.iso9001 + counts.iso17025
  const maximum = Math.max(1, ...days.map(([, counts]) => totalFor(counts)))
  const report = reports.find((item) => item.kind === survey)!
  const ratings = summary[survey]
  const ratingMaximum = Math.max(1, ...ratings.distribution)
  return <div className="report-graphs">
    <section aria-label="Response activity graph" className="report-graph-card">
      <div className="report-graph-heading"><div><span className="report-eyebrow">Response trends</span><h3>Submission activity</h3><p>Most recent 14 reporting days. Select a bar for details.</p></div><span className="report-graph-badge">Daily totals</span></div>
      <ul className="report-legend" aria-label="Activity graph legend">{reports.map((item) => <li key={item.kind}><span style={{ background: item.color }} />{item.kind === 'evaluation' ? 'Evaluations' : item.label}</li>)}</ul>
      {loading ? <p role="status" className="report-graph-empty">Loading activity graph…</p> : !days.length ? <div className="report-graph-empty"><p>No activity to chart yet.</p><span>Choose a wider reporting period to see submissions.</span></div> : <>
        <div className="report-trend-chart">
          <div className="report-trend-axis" aria-hidden="true"><span>{maximum}</span>{maximum > 1 ? <span>{Math.floor(maximum / 2)}</span> : <span /> }<span>0</span></div>
          <div className="report-trend-columns" role="group" aria-label="Daily submission bars">
            {days.map(([day, counts]) => {
              const total = totalFor(counts)
              return <button key={day} type="button" aria-pressed={active?.[0] === day} aria-label={`${formatDay(day)}: ${total} submissions; ${counts.evaluation} evaluations, ${counts.iso9001} ISO 9001, ${counts.iso17025} ISO 17025`} onClick={() => setSelectedDay(day)} onFocus={() => setSelectedDay(day)} onMouseEnter={() => setSelectedDay(day)}>
                <span className="report-trend-bar-area"><span className="report-trend-stack" style={{ height: `${total / maximum * 100}%` }}>
                  <span className="report-trend-total">{total}</span>
                  {reports.map((item) => <span key={item.kind} style={{ height: `${counts[item.kind] / total * 100}%`, background: item.color }} />)}
                </span></span>
                <span className="report-trend-date">{formatDay(day, true)}</span>
              </button>
            })}
          </div>
        </div>
        {active ? <div className="report-trend-detail" aria-live="polite"><strong>{formatDay(active[0])}</strong><div>{reports.map((item) => <span key={item.kind}><i style={{ background: item.color }} />{item.kind === 'evaluation' ? 'Evaluations' : item.label}<b>{active[1][item.kind]}</b></span>)}</div></div> : null}
      </>}
    </section>
    <section aria-label="Rating distribution graph" className="report-graph-card">
      <div className="report-graph-heading"><div><span className="report-eyebrow">Rating insights</span><h3>How respondents rated us</h3><p>Distribution of ratings in the selected period.</p></div></div>
      <div className="report-presets report-chart-tabs" role="group" aria-label="Rating graph survey">
        {reports.map((item) => <button key={item.kind} type="button" aria-pressed={survey === item.kind} onClick={() => setSurvey(item.kind)}>{item.kind === 'evaluation' ? 'Evaluation' : item.label}</button>)}
      </div>
      {loading ? <p role="status" className="report-graph-empty">Loading rating graph…</p> : unavailable[survey] ? <p className="report-graph-empty">This report could not be loaded. Use Refresh reports to retry.</p> : !ratings.rated ? <div className="report-graph-empty"><p>No ratings to chart for {report.label}.</p><span>Missing and N/A ratings are excluded.</span></div> : <>
        <div className="report-distribution" role="img" aria-label={`${report.label} rating distribution: ${ratings.distribution.map((count, index) => `${index + 1}${survey === 'evaluation' && index < 3 ? ` to below ${index + 2}` : ''}: ${count} responses`).join('; ')}`}>
          {ratings.distribution.map((_, index) => report.scale - index).map((score) => {
            const count = ratings.distribution[score - 1]
            return <div className="report-distribution-row" key={score} aria-hidden="true">
              <span className="report-distribution-score">{survey === 'evaluation' && score < 4 ? `${score} to <${score + 1}` : `${score} / ${report.scale}`}</span>
              <div className="report-distribution-track"><span style={{ width: `${count / ratingMaximum * 100}%`, background: report.color }} /></div>
              <span className="report-distribution-count">{count}<small>{Math.round(count / ratings.rated * 100)}%</small></span>
            </div>
          })}
        </div>
        <div className="report-distribution-footer"><span><b>{ratings.rated.toLocaleString()}</b> rated responses</span><span>Average <b>{ratings.average?.toFixed(2)} / {report.scale}</b></span></div>
        <p className="report-chart-note">{survey === 'evaluation' ? 'Each response is grouped by its average score across evaluation criteria.' : 'Uses the overall satisfaction or laboratory perception rating.'} Missing and N/A ratings are excluded.</p>
      </>}
    </section>
  </div>
}
