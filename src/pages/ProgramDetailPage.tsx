import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { DonutChart } from '../components/charts/DonutChart'
import { PercentageBar } from '../components/charts/PercentageBar'
import { VerticalBarChart } from '../components/charts/VerticalBarChart'
import { SectionScoreList } from '../components/evaluation/SectionScoreList'
import { Badge } from '../components/ui/Badge'
import { BackLink } from '../components/ui/NavLinks'
import { ScoreRing } from '../components/ui/ScoreRing'
import { Section } from '../components/ui/Section'
import { useEvaluationData } from '../context/EvaluationDataContext'
import { computeEvaluationStats } from '../lib/computeEvaluationStats'
import { buildTrainingSummariesByTitle, filterRowsByTrainingTitle } from '../lib/buildTrainingSummaries'
import { downloadTrainingReportPdf } from '../lib/exportTrainingReport'
import { downloadTrainingExcel } from '../lib/exportTrainingExcel'
import { getRowOverallAverage } from '../lib/evaluationRow'
import { Button } from '../components/ui/Button'
import { PartVIComments } from '../components/evaluation/PartVIComments'
import { TrainingRespondents } from '../components/evaluation/TrainingRespondents'
import { TrainingSatisfaction } from '../components/evaluation/TrainingSatisfaction'
import { fetchCsfResponsesForTraining, type TrainingCsfResponse } from '../lib/feedbackFormDb'
import { PART_VI_SECTION, RATING_SCALE_MAX, type EvaluationRow } from '../types/evaluation'

function computeDateStats(rows: EvaluationRow[]) {
  if (rows.length === 0) {
    return []
  }

  const dates = [...new Set(rows.map((row) => row.training_date))]

  return dates
    .map((date) => {
      const dateRows = rows.filter((row) => row.training_date === date)
      const averages = dateRows.map((row) => getRowOverallAverage(row))
      const average = averages.reduce((sum, value) => sum + value, 0) / averages.length
      const positiveCount = averages.filter((value) => value >= 3).length

      return {
        date,
        venue: dateRows[0]?.venue ?? '',
        responses: dateRows.length,
        average: Math.round(average * 10) / 10,
        percentOfScale: Math.round((average / RATING_SCALE_MAX) * 100),
        positivePercent: Math.round((positiveCount / dateRows.length) * 100),
        sharePercent: Math.round((dateRows.length / rows.length) * 100),
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}

function CalendarIcon() {
  return (
    <svg className="h-3.5 w-3.5 text-accent" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="3" y="4.5" width="14" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3 8.5h14M7 2.5v3M13 2.5v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function PinIcon() {
  return (
    <svg className="h-3.5 w-3.5 text-accent" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M10 17s5-4.5 5-9a5 5 0 1 0-10 0c0 4.5 5 9 5 9Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="10" cy="8" r="1.75" fill="currentColor" />
    </svg>
  )
}

function UsersIcon() {
  return (
    <svg className="h-3.5 w-3.5 text-accent" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="7.5" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M2.5 16.5c0-2.5 2.2-4 5-4s5 1.5 5 4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="14" cy="7.5" r="2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M17.5 16.5c0-2-1.5-3.2-3.5-3.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

const BENCHMARK_SCORE = 3.5

export function ProgramDetailPage() {
  const { programId } = useParams<{ programId: string }>()
  const { rows, sourceLabel } = useEvaluationData()
  const [reportError, setReportError] = useState('')
  const [exportingReport, setExportingReport] = useState(false)
  const [csfs, setCsfs] = useState<TrainingCsfResponse[]>([])
  const [csfError, setCsfError] = useState('')

  let trainingTitle = ''
  if (programId) {
    try {
      trainingTitle = decodeURIComponent(programId)
    } catch {
      trainingTitle = programId
    }
  }

  useEffect(() => {
    if (!trainingTitle) {
      return
    }
    let cancelled = false
    setCsfError('')
    void fetchCsfResponsesForTraining(trainingTitle)
      .then((result) => {
        if (!cancelled) {
          setCsfs(result)
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setCsfs([])
          setCsfError(error instanceof Error ? error.message : 'Could not load CSF responses.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [trainingTitle])

  const trainingRows = useMemo(
    () => filterRowsByTrainingTitle(rows, trainingTitle),
    [rows, trainingTitle],
  )

  const stats = useMemo(() => computeEvaluationStats(trainingRows), [trainingRows])
  const dateStats = useMemo(() => computeDateStats(trainingRows), [trainingRows])
  const trainingSummary = useMemo(
    () => buildTrainingSummariesByTitle(trainingRows)[0],
    [trainingRows],
  )

  const primaryDate = dateStats[0]
  const meetsBenchmark = stats.overallAverage >= BENCHMARK_SCORE

  async function handleExportReport() {
    if (!trainingSummary || exportingReport) {
      return
    }

    setReportError('')
    setExportingReport(true)
    try {
      await downloadTrainingReportPdf({
        training: trainingSummary,
        stats,
        rows: trainingRows,
      })
    } catch (error) {
      setReportError(error instanceof Error ? error.message : 'Could not download report.')
    } finally {
      setExportingReport(false)
    }
  }

  function handleExportExcel() {
    setReportError('')
    try {
      downloadTrainingExcel({ trainingTitle, rows: trainingRows, csfs })
    } catch (error) {
      setReportError(error instanceof Error ? error.message : 'Could not export Excel.')
    }
  }

  if (!trainingTitle) {
    return <Navigate to="/" replace />
  }

  const donutSlices = stats.ratingDistribution.map((item, index) => ({
    label: String(item.score),
    percent: item.percent,
    color: ['#0057b8', '#003d82', '#1a3a6b', '#5a6f8c'][index],
  }))

  return (
    <div className="space-y-6">
      <BackLink />

      {stats.totalResponses === 0 ? (
        <>
          <Section
            title={trainingTitle}
            description="No evaluation responses yet. Share this training's link from Forms; answers appear here automatically."
          >
            <Link
              to="/forms"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-accent px-4 text-sm font-medium text-white transition hover:bg-accent-deep"
            >
              Go to Forms
            </Link>
            {csfs.length > 0 ? (
              <Button variant="secondary" size="sm" className="ml-2" onClick={handleExportExcel}>
                Export Excel (CSF)
              </Button>
            ) : null}
          </Section>
          <Section
            title="Customer satisfaction (CSF)"
            description="CSF scores from the same training link."
          >
            <TrainingSatisfaction csfs={csfs} />
          </Section>
          {csfs.length > 0 ? (
            <Section title="Respondents" description="Open a person to see their CSF.">
              <TrainingRespondents
              trainingTitle={trainingTitle}
              rows={trainingRows}
              csfs={csfs}
              csfError={csfError}
            />
            </Section>
          ) : null}
        </>
      ) : (
        <>
          <section className="training-hero page-header animate-rise overflow-hidden rounded-2xl">
            <div className="p-5 sm:p-6 md:p-8">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex min-w-0 flex-1 gap-4">
                  <div className="heading-accent hidden shrink-0 sm:block" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-accent">
                      Training results
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Badge tone="accent">{sourceLabel}</Badge>
                      <Badge tone="neutral">4-point scale</Badge>
                      <Badge tone={meetsBenchmark ? 'good' : 'warn'}>
                        Benchmark {BENCHMARK_SCORE.toFixed(1)} — {meetsBenchmark ? 'Met' : 'Below'}
                      </Badge>
                    </div>

                    <h1 className="mt-4 text-2xl font-semibold leading-tight tracking-tight text-ink md:text-3xl">
                      {trainingTitle}
                    </h1>

                    <p className="mt-2.5 text-sm leading-relaxed text-muted">
                      DOST Training Evaluation results for this training only.
                      {trainingSummary && trainingSummary.titleVariantCount > 1
                        ? ` Combined ${trainingSummary.titleVariantCount} title variants from the form into one program view.`
                        : ''}
                    </p>

                  <div className="mt-5 flex flex-wrap gap-2">
                    {dateStats.length > 1 ? (
                      <span className="meta-pill">
                        <CalendarIcon />
                        {dateStats.length} sessions
                      </span>
                    ) : primaryDate ? (
                      <span className="meta-pill">
                        <CalendarIcon />
                        {primaryDate.date}
                      </span>
                    ) : null}
                    {trainingSummary && trainingSummary.venues.length > 1 ? (
                      <span
                        className="meta-pill"
                        title={trainingSummary.venues.join(' · ')}
                      >
                        <PinIcon />
                        {trainingSummary.venues.length} venues
                      </span>
                    ) : primaryDate?.venue ? (
                      <span className="meta-pill">
                        <PinIcon />
                        {primaryDate.venue}
                      </span>
                    ) : null}
                    <span className="meta-pill">
                      <UsersIcon />
                      {stats.totalResponses} evaluation{stats.totalResponses === 1 ? '' : 's'}
                    </span>
                    {trainingSummary && trainingSummary.titleVariantCount > 1 ? (
                      <span className="meta-pill">{trainingSummary.titleVariantCount} title variants</span>
                    ) : null}
                  </div>
                  {trainingSummary && trainingSummary.venues.length > 1 ? (
                    <ul className="mt-3 space-y-1">
                      {trainingSummary.venues.map((venue) => (
                        <li key={venue} className="text-xs text-muted">
                          · {venue}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  </div>
                </div>

                <div className="flex flex-col items-center gap-3 lg:items-end">
                  <ScoreRing
                    average={stats.overallAverage}
                    percent={stats.overallPercent}
                    max={RATING_SCALE_MAX}
                    size={128}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleExportReport}
                    disabled={exportingReport}
                  >
                    {exportingReport ? 'Preparing PDF…' : 'Export report (PDF)'}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={handleExportExcel}>
                    Export Excel (evaluation + CSF)
                  </Button>
                </div>
              </div>

              {reportError ? (
                <p className="mt-4 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
                  {reportError}
                </p>
              ) : null}

              <div className="mt-6 border-t border-line/60 pt-6">
                <div className="rounded-xl bg-surface/50 px-4 py-3 sm:max-w-xs">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted">
                    Agree / Excellent
                  </p>
                  <p className="mt-1 text-2xl font-semibold text-good">{stats.positivePercent}%</p>
                  <p className="text-xs text-muted">Scores 3–4</p>
                </div>
              </div>
            </div>
          </section>

          <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
            <Section
              title="Rating distribution"
              description="How evaluators scored this training on the 4-point scale."
            >
              <div className="rounded-xl bg-surface/40 p-4 md:p-5">
                <DonutChart
                  slices={donutSlices}
                  centerLabel="Agree+"
                  centerValue={`${stats.positivePercent}%`}
                />
              </div>
              <div className="mt-5 rounded-xl bg-surface/40 p-4">
                <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-muted">
                  Score breakdown
                </p>
                <VerticalBarChart
                  items={stats.ratingDistribution.map((item) => ({
                    label: String(item.score),
                    value: item.percent,
                    display: `${item.percent}%`,
                  }))}
                />
              </div>
            </Section>

            <Section
              title="Parts I–V"
              description="Radar view of Parts I–V, with each score listed below. Comments are in Part VI."
            >
              <SectionScoreList sections={stats.sections} max={RATING_SCALE_MAX} />
            </Section>
          </div>

          {dateStats.length > 1 ? (
            <Section
              title="Training dates"
              description="This training has multiple session dates in the uploaded data."
            >
              <div className="space-y-4">
                {dateStats.map((item) => (
                  <div key={item.date} className="card-surface rounded-xl p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-ink">{item.date}</p>
                        <p className="text-xs text-muted">
                          {item.responses} evaluations · avg {item.average.toFixed(1)} · agree/excellent{' '}
                          {item.positivePercent}%
                        </p>
                        {item.venue ? <p className="text-xs text-muted">Venue: {item.venue}</p> : null}
                      </div>
                      <Badge tone="accent">{item.sharePercent}% of responses</Badge>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <PercentageBar label="Share within training" percent={item.sharePercent} tone="ink" />
                      <PercentageBar
                        label={`Score vs ${RATING_SCALE_MAX}.0 scale`}
                        percent={item.percentOfScale}
                        detail={`${item.average.toFixed(1)} avg`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Section>
          ) : null}

          <Section
            title="Customer satisfaction (CSF)"
            description="CSF scores from the same training link, shown next to the evaluation results."
          >
            <TrainingSatisfaction csfs={csfs} />
          </Section>

          <Section
            title="Respondents"
            description="Who evaluated this training. Open a person to see their evaluation and their CSF."
          >
            <TrainingRespondents
              trainingTitle={trainingTitle}
              rows={trainingRows}
              csfs={csfs}
              csfError={csfError}
            />
          </Section>

          <Section
            title={PART_VI_SECTION.title}
            description="Open-ended comments — not included in Parts I–V scores."
          >
            <PartVIComments rows={trainingRows} />
          </Section>
        </>
      )}
    </div>
  )
}
