import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { PageHeader } from '../components/ui/PageHeader'
import { Section } from '../components/ui/Section'
import { QrDialog } from '../components/feedback/QrDialog'
import { CsfSurveySettings } from '../components/feedback/CsfSurveySettings'
import { LabSurveySettingsEditor } from '../components/feedback/LabSurveySettingsEditor'
import { combinedLink, TrainingLinksPanel } from '../components/feedback/TrainingLinksPanel'
import { useAuth } from '../context/AuthContext'
import { useEvaluationData } from '../context/EvaluationDataContext'
import { filterRowsByTrainingTitle } from '../lib/buildTrainingSummaries'
import { deleteEvaluationsForTraining } from '../lib/evaluationDb'
import {
  deleteFeedbackForm,
  countLabResponses,
  fetchFeedbackForms,
  setFeedbackFormPublished,
  updateFeedbackFormDetails,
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
  const { rows, refreshFromDatabase } = useEvaluationData()
  const canManage = user ? canImportData(user.role) : false

  const [forms, setForms] = useState<FeedbackFormRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<TrainingGroup | null>(null)
  const [qrGroup, setQrGroup] = useState<TrainingGroup | null>(null)
  const [editing, setEditing] = useState<TrainingGroup | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editVenue, setEditVenue] = useState('')
  const [editDate, setEditDate] = useState('')
  const [editBusy, setEditBusy] = useState(false)
  const [alsoEvaluations, setAlsoEvaluations] = useState(false)
  const [alsoCsf, setAlsoCsf] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const loadForms = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true)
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
      if (showLoading) setLoading(false)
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

  function handleEdit(group: TrainingGroup) {
    setEditTitle(group.title)
    setEditVenue(group.venue)
    setEditDate(group.date)
    setEditing(group)
  }

  async function saveEdit() {
    if (!editing || !editTitle.trim()) {
      return
    }
    setEditBusy(true)
    setError('')
    try {
      await updateFeedbackFormDetails(
        editing.forms.map((form) => form.id),
        { trainingTitle: editTitle.trim(), venue: editVenue.trim(), trainingDate: editDate },
      )
      setEditing(null)
      await loadForms()
      await refreshFromDatabase()
    } catch (editError) {
      setError(editError instanceof Error ? editError.message : 'Could not save changes.')
    } finally {
      setEditBusy(false)
    }
  }

  function handleDelete(group: TrainingGroup) {
    setAlsoEvaluations(false)
    setAlsoCsf(false)
    setDeleting(group)
  }

  async function confirmDelete() {
    if (!deleting) {
      return
    }
    const group = deleting
    const csfCount = group.csf?.responseCount ?? 0
    setDeleteBusy(true)
    setError('')
    try {
      const labCount = group.csf ? await countLabResponses(group.csf.id) : 0
      // 1) The evaluation link always goes away; its answers stay in Trainings unless asked.
      if (group.evaluation) {
        await deleteFeedbackForm(group.evaluation.id)
      }
      if (alsoEvaluations) {
        await deleteEvaluationsForTraining(group.title)
        await refreshFromDatabase()
      }
      // 2) The CSF link always stops working. Its answers are removed only if asked;
      //    otherwise the form is paused so the CSF results stay under Satisfaction.
      if (group.csf) {
        if (alsoCsf || (csfCount === 0 && labCount === 0)) {
          await deleteFeedbackForm(group.csf.id)
        } else {
          await setFeedbackFormPublished(group.csf.id, false)
        }
      }
      setDeleting(null)
      await loadForms()
    } catch (deleteError) {
      await loadForms()
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete.')
    } finally {
      setDeleteBusy(false)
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
                        {evaluations} evaluation{evaluations === 1 ? '' : 's'} · {csfs} ISO 9001
                        {group.csf?.labResponseCount !== undefined ? ` · ${group.csf.labResponseCount} ISO 17025` : ''}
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
                    <Button variant="secondary" size="sm" onClick={() => setQrGroup(group)}>
                      QR code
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
                        ISO 9001 results
                      </Link>
                    ) : null}
                  </div>

                  {group.csf ? <div className="mt-3 flex flex-wrap gap-3 text-sm">
                    <a className="text-accent hover:underline" href={`${buildPublicFormUrl(group.csf.slug)}?survey=iso17025`} target="_blank" rel="noreferrer">Open ISO 17025 laboratory survey</a>
                    <Link className="text-accent hover:underline" to={`/csf/${group.csf.id}/laboratory`}>ISO 17025 results</Link>
                  </div> : null}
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
                      <Button variant="secondary" size="sm" onClick={() => handleEdit(group)}>
                        Edit details
                      </Button>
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
                  {group.csf ? <CsfSurveySettings key={group.csf.id} form={group.csf} onSaved={() => void loadForms(false)} /> : null}
                  {group.csf ? <LabSurveySettingsEditor key={`${group.csf.id}-lab`} form={group.csf} onSaved={() => void loadForms(false)} /> : null}
                </li>
              )
            })}
          </ul>
        )}
      </Section>
      {editing ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit details"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-card p-5 shadow-xl">
            <div>
              <h2 className="text-lg font-semibold text-ink">Edit details</h2>
              <p className="mt-1 text-sm text-muted">
                The link stays the same. Answers already submitted move to the new title.
              </p>
            </div>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-ink">Training title</span>
              <input
                value={editTitle}
                onChange={(event) => setEditTitle(event.target.value)}
                className="h-11 w-full rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-accent"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-ink">Venue</span>
                <input
                  value={editVenue}
                  onChange={(event) => setEditVenue(event.target.value)}
                  className="h-11 w-full rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-accent"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-ink">Date</span>
                <input
                  type="date"
                  value={editDate}
                  onChange={(event) => setEditDate(event.target.value)}
                  className="h-11 w-full rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-accent"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setEditing(null)}
                disabled={editBusy}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => void saveEdit()}
                disabled={editBusy || !editTitle.trim() || !editDate}
              >
                {editBusy ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {qrGroup ? (
        <QrDialog title={qrGroup.title} url={primaryLink(qrGroup)} onClose={() => setQrGroup(null)} />
      ) : null}

      {deleting ? (
        <DeleteDialog
          group={deleting}
          evaluationCount={filterRowsByTrainingTitle(rows, deleting.title).length}
          csfCount={deleting.csf?.responseCount ?? 0}
          alsoEvaluations={alsoEvaluations}
          alsoCsf={alsoCsf}
          busy={deleteBusy}
          onAlsoEvaluations={setAlsoEvaluations}
          onAlsoCsf={setAlsoCsf}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}
    </div>
  )
}

function DeleteDialog({
  group,
  evaluationCount,
  csfCount,
  alsoEvaluations,
  alsoCsf,
  busy,
  onAlsoEvaluations,
  onAlsoCsf,
  onCancel,
  onConfirm,
}: {
  group: TrainingGroup
  evaluationCount: number
  csfCount: number
  alsoEvaluations: boolean
  alsoCsf: boolean
  busy: boolean
  onAlsoEvaluations: (value: boolean) => void
  onAlsoCsf: (value: boolean) => void
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Delete link"
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-card p-5 shadow-xl">
        <div>
          <h2 className="text-lg font-semibold text-ink">Delete this link?</h2>
          <p className="mt-1 text-sm text-muted">
            <strong className="text-ink">{group.title}</strong> — the link will stop working for
            both the Training Evaluation and the CSF.
          </p>
        </div>

        <div className="space-y-3 rounded-xl bg-surface/60 p-3 text-sm">
          <p className="font-medium text-ink">Also delete the results?</p>
          {evaluationCount > 0 ? (
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                className="mt-1"
                checked={alsoEvaluations}
                onChange={(event) => onAlsoEvaluations(event.target.checked)}
              />
              <span>
                Also remove this training from <b>Trainings</b> ({evaluationCount} evaluation
                {evaluationCount === 1 ? '' : 's'} will be deleted)
              </span>
            </label>
          ) : (
            <p className="text-muted">No evaluations yet, so it is simply removed from Trainings.</p>
          )}
          {group.csf ? (
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                className="mt-1"
                checked={alsoCsf}
                onChange={(event) => onAlsoCsf(event.target.checked)}
              />
              <span>
                Also delete <b>ISO 9001 and ISO 17025 responses</b> ({csfCount} office response
                {csfCount === 1 ? '' : 's'} and {group.csf.labResponseCount ?? 'any'} laboratory responses)
              </span>
            </label>
          ) : (
            <p className="text-muted">No CSF responses yet, so it is simply removed from CSF.</p>
          )}
          {evaluationCount > 0 || group.csf ? (
            <p className="text-xs text-muted">
              Leave a box unticked to keep those results. The link still stops working.
            </p>
          ) : null}
        </div>

        <p className="text-xs text-warn">Deleted results cannot be recovered.</p>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={onConfirm}
            disabled={busy}
            className="bg-warn text-white hover:opacity-90"
          >
            {busy ? 'Deleting…' : 'Delete'}
          </Button>
        </div>
      </div>
    </div>
  )
}
