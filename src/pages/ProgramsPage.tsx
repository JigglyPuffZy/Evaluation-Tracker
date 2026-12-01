import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { TrainingCard } from '../components/evaluation/TrainingCard'
import { Badge } from '../components/ui/Badge'
import { PageHeader } from '../components/ui/PageHeader'
import { Section } from '../components/ui/Section'
import {
  compareTitles,
  matchesSearch,
  SearchSortBar,
  type SortOrder,
} from '../components/ui/SearchSortBar'
import { useEvaluationData } from '../context/EvaluationDataContext'
import { buildTrainingSummariesByTitle, type TrainingSummary } from '../lib/buildTrainingSummaries'
import { fetchFeedbackForms } from '../lib/feedbackFormDb'
import { normalizeTrainingTitleForGrouping } from '../lib/normalizeTrainingTitle'
import type { FeedbackFormRecord } from '../types/feedbackForm'

export function ProgramsPage() {
  const { rows, sourceLabel, hasUploads } = useEvaluationData()

  const [search, setSearch] = useState('')
  const [order, setOrder] = useState<SortOrder>('az')

  const [forms, setForms] = useState<FeedbackFormRecord[]>([])

  useEffect(() => {
    let cancelled = false
    void fetchFeedbackForms()
      .then((result) => {
        if (!cancelled) {
          setForms(result)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  // A generated link shows up here right away, even before anyone has responded.
  const allTrainings = useMemo(() => {
    const summaries = buildTrainingSummariesByTitle(rows)
    const known = new Set(
      summaries.map((item) => normalizeTrainingTitleForGrouping(item.trainingTitle)),
    )
    for (const form of forms) {
      const key = normalizeTrainingTitleForGrouping(form.trainingTitle)
      if (known.has(key)) {
        continue
      }
      known.add(key)
      const placeholder: TrainingSummary = {
        trainingTitle: form.trainingTitle,
        trainingDate: form.trainingDate,
        dates: form.trainingDate ? [form.trainingDate] : [],
        venue: form.venue,
        venues: form.venue ? [form.venue] : [],
        evaluators: [],
        responses: 0,
        average: 0,
        percentOfScale: 0,
        titleVariantCount: 1,
        rawTitles: [form.trainingTitle],
      }
      summaries.push(placeholder)
    }
    return summaries
  }, [rows, forms])
  const trainings = useMemo(
    () =>
      allTrainings
        .filter((training) => matchesSearch(training.trainingTitle, search))
        .sort((a, b) => compareTitles(a.trainingTitle, b.trainingTitle, order)),
    [allTrainings, search, order],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Catalog"
        title="Trainings"
        description="Browse uploaded trainings and open each one for graphs, Parts I–V scores, and Part VI comments."
      />

      {!hasUploads && allTrainings.length === 0 ? (
        <Section
          title="No uploaded trainings yet"
          description="Import evaluation data first. Training titles will appear here from your Excel file."
        >
          <Link
            to={{ pathname: '/', hash: 'import' }}
            className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-accent px-4 text-sm font-medium text-white transition hover:bg-accent-deep sm:w-auto"
          >
            Import on dashboard
          </Link>
        </Section>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{sourceLabel}</Badge>
            <span className="text-sm text-muted">
              {search.trim()
                ? `${trainings.length} of ${allTrainings.length} trainings`
                : `${allTrainings.length} trainings loaded`}
            </span>
          </div>

          <Section
            title="Uploaded trainings"
            description="Tap a training to view its full evaluation results."
          >
            <div className="mb-4">
              <SearchSortBar
                search={search}
                onSearchChange={setSearch}
                order={order}
                onOrderChange={setOrder}
                placeholder="Search trainings…"
              />
            </div>
            {trainings.length === 0 ? (
              <p className="text-sm text-muted">No trainings match “{search.trim()}”.</p>
            ) : (
              <div className="grid auto-rows-fr gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {trainings.map((training) => (
                  <TrainingCard
                    key={training.trainingTitle}
                    training={training}
                    linkTitle
                    showEvaluators={false}
                  />
                ))}
              </div>
            )}
          </Section>
        </>
      )}
    </div>
  )
}
