import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { PageHeader } from '../components/ui/PageHeader'
import { Section } from '../components/ui/Section'
import { combinedLink, TrainingLinksPanel } from '../components/feedback/TrainingLinksPanel'
import { useAuth } from '../context/AuthContext'
import { useEvaluationData } from '../context/EvaluationDataContext'
import {
  deleteFeedbackForm,
  fetchFeedbackForms,
  setFeedbackFormPublished,
} from '../lib/feedbackFormDb'
import { buildPublicFormUrl } from '../lib/generateFormSlug'
import { normalizeTrainingTitle } from '../lib/normalizeTrainingTitle'
import { canImportData } from '../lib/permissions'
import type { FeedbackFormRecord } from '../types/feedbackForm'

type TrainingGroup = {
  key: string
  title: string
  date: string
  venue: string
  evaluation: FeedbackFormRecord | null
  csf: FeedbackFormRecord | null
  forms: FeedbackFormRecord[]
}

/** One card per training: its evaluation form and its CSF form together. */
function groupByTraining(forms: FeedbackFormRecord[]): TrainingGroup[] {
  const groups = new Map<string, TrainingGroup>()
  for (const form of forms) {
    const key = normalizeTrainingTitle(form.trainingTitle)
    let group = groups.get(key)
    if (!group) {
      group = {
        key,
        title: form.trainingTitle,
        date: form.trainingDate,
        venue: form.venue,
        evaluation: null,
        csf: null,
        forms: [],
      }
      groups.set(key, group)
    }
    group.forms.push(form)
    if (form.formType === 'csf') {
      group.csf ??= form
    } else {
      group.evaluation ??= form
    }
  }
  return [...groups.values()]
}

function primaryLink(group: TrainingGroup): string {
  if (group.evaluation && group.csf) {
    return combinedLink(group.evaluation, group.csf)
  }
  const only = group.evaluation ?? group.csf
  return only ? buildPublicFormUrl(only.slug) : ''
}

export function FeedbackFormsPage() {
  const { user } = useAuth()
  const { refreshFromDatabase } = useEvaluationData()
  const canManage = user ? canImportData(user.role) : false

  const [forms, setForms] = useState<FeedbackFormRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const loadForms = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setForms(await fetchFeedbackForms())
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Could not load forms. Run supabase/feedback-forms.sql in Supabase first.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadForms()
  }, [loadForms])

  const groups = useMemo(() => groupByTraining(forms), [forms])

  async function handleCopy(group: TrainingGroup) {
    const url = primaryLink(group)
    try {
      await navigator.clipboard.writeText(url)
      setCopiedKey(group.key)
      window.setTimeout(() => setCopiedKey(null), 2000)
    } catch {
      window.prompt('Copy this link:', url)
    }
  }

  function handleSend(group: TrainingGroup) {
    const url = primaryLink(group)
    const subject = `Feedback form: ${group.title}`
    if (navigator.share) {
      navigator
        .share({ title: subject, text: `Please answer: ${group.title}`, url })
        .catch(() => undefined)
      return
    }
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
      `Please answer this form:\n${url}\n\nThank you!`,
    )}`
  }

  async function handleTogglePublish(group: TrainingGroup) {
    const publish = !group.forms.every((form) => form.isPublished)
    setError('')
    try {
      await Promise.all(group.forms.map((form) => setFeedbackFormPublished(form.id, publish)))
      setForms((current) =>
        current.map((form) =>
          group.forms.some((item) => item.id === form.id) ? { ...form, isPublished: publish } : form,
        ),
      )
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : 'Could not update the link.')
    }
  }

  async function handleDelete(group: TrainingGroup) {
    const csfCount = group.csf?.responseCount ?? 0
    const ok = window.confirm(
      `Delete the link for "${group.title}"?\n\nThe link will stop working. ${csfCount} CSF response${
        csfCount === 1 ? '' : 's'
      } will be deleted too. Evaluations already submitted stay in the dashboard.\n\nThis cannot be undone.`,
    )
    if (!ok) {
      return
    }
    setError('')
    try {
      await Promise.all(group.forms.map((form) => deleteFeedbackForm(form.id)))
      setForms((current) =>
        current.filter((form) => !group.forms.some((item) => item.id === form.id)),
      )
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete.')
      void loadForms()
    }
  }

  async function handleRefreshData() {
    await refreshFromDatabase()
    await loadForms()
  }

  if (!canManage) {
    return (
      <Section title="Forms" description="You need staff access to create links.">
        <Link to="/" className="text-sm font-medium text-accent hover:underline">
          Back to dashboard
        </Link>
      </Section>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Forms"
        title="Forms"
        description="Type a training title and get one link. It opens the Training Evaluation, then the CSF."
      />

      {error ? (
        <p
          className="rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <Section title="New link">
        <TrainingLinksPanel
          forms={forms}
          canManage={canManage}
          userId={user?.id}
          onFormsCreated={(created) => setForms((current) => [...created, ...current])}
        />
      </Section>

      <Section
        title="Your links"
        action={
          <Button variant="secondary" size="sm" onClick={() => void handleRefreshData()}>
            Refresh
          </Button>
        }
      >
        {loading ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : groups.length === 0 ? (
          <p className="text-sm text-muted">No links yet. Create one above.</p>
        ) : (
          <ul className="space-y-3">
            {groups.map((group) => {
              const live = group.forms.every((form) => form.isPublished)
              const evaluations = group.evaluation?.responseCount ?? 0
              const csfs = group.csf?.responseCount ?? 0
              return (
                <li key={group.key} className="rounded-xl border border-line/70 bg-surface/40 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{group.title}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {group.date}
                        {group.venue ? ` · ${group.venue}` : ''}
                      </p>
                      <p className="mt-1 text-sm text-ink">
                        {evaluations} evaluation{evaluations === 1 ? '' : 's'} · {csfs} CSF
                      </p>
                    </div>
                    <span
                      className={[
                        'rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                        live ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn',
                      ].join(' ')}
                    >
                      {live ? 'Live' : 'Paused'}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => void handleCopy(group)}>
                      {copiedKey === group.key ? 'Copied!' : 'Copy link'}
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => handleSend(group)}>
                      Send
                    </Button>
                    <a
                      href={primaryLink(group)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center rounded-lg border border-line bg-card px-3 text-xs font-semibold text-ink transition hover:border-accent/40"
                    >
                      Open
                    </a>
                    {group.evaluation ? (
                      <Link
                        to={`/programs/${encodeURIComponent(group.title)}`}
                        className="inline-flex h-9 items-center rounded-lg bg-accent-soft px-3 text-xs font-semibold text-accent-deep transition hover:bg-accent hover:text-white"
                      >
                        Results
                      </Link>
                    ) : null}
                    {group.csf ? (
                      <Link
                        to={`/csf/${group.csf.id}`}
                        className="inline-flex h-9 items-center rounded-lg bg-accent-soft px-3 text-xs font-semibold text-accent-deep transition hover:bg-accent hover:text-white"
                      >
                        CSF results
                      </Link>
                    ) : null}
                  </div>

                  <details className="mt-3 text-xs text-muted">
                    <summary className="cursor-pointer select-none">More</summary>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {group.evaluation ? (
                        <a
                          href={`${buildPublicFormUrl(group.evaluation.slug)}?print=1`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-8 items-center rounded-lg border border-line bg-card px-3 font-semibold text-ink"
                        >
                          Print evaluation
                        </a>
                      ) : null}
                      {group.csf ? (
                        <a
                          href={`${buildPublicFormUrl(group.csf.slug)}?print=1`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-8 items-center rounded-lg border border-line bg-card px-3 font-semibold text-ink"
                        >
                          Print CSF
                        </a>
                      ) : null}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleTogglePublish(group)}
                      >
                        {live ? 'Pause link' : 'Resume link'}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleDelete(group)}
                        className="border-warn/40 text-warn hover:bg-warn-soft"
                      >
                        Delete
                      </Button>
                    </div>
                  </details>
                </li>
              )
            })}
          </ul>
        )}
      </Section>
    </div>
  )
}
