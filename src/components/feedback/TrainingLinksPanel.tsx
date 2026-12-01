import { useState, type FormEvent } from 'react'
import { Button } from '../ui/Button'
import { createFeedbackForm } from '../../lib/feedbackFormDb'
import { buildPublicFormUrl } from '../../lib/generateFormSlug'
import { normalizeTrainingTitle } from '../../lib/normalizeTrainingTitle'
import type { FeedbackFormRecord } from '../../types/feedbackForm'
import type { FeedbackFormType } from '../../types/csfForm'
import { PublicCsfWizard } from './PublicCsfWizard'
import { PublicEvaluationWizard } from './PublicEvaluationWizard'

const TRAINING_WELCOME =
  'Thank you for attending this DOST RO2 training. Your honest feedback helps us improve future programs.'
const CSF_WELCOME =
  'This survey measures your satisfaction with our service. Your personal information will be kept confidential and used only to improve DOST RO2 services.'

type TrainingLinksPanelProps = {
  forms: FeedbackFormRecord[]
  canManage: boolean
  userId: string | undefined
  onFormsCreated: (created: FeedbackFormRecord[]) => void
}

type LinkPair = {
  title: string
  evaluation: FeedbackFormRecord
  csf: FeedbackFormRecord
  reused: Record<FeedbackFormType, boolean>
}

function sameTraining(a: string, b: string): boolean {
  return normalizeTrainingTitle(a) === normalizeTrainingTitle(b)
}

/**
 * One training title -> one evaluation link + one CSF link.
 * Every response from those links is stored under that exact title, so the
 * evaluation and CSF results of a training always stay together.
 */
export function TrainingLinksPanel({
  forms,
  canManage,
  userId,
  onFormsCreated,
}: TrainingLinksPanelProps) {
  const [title, setTitle] = useState('')
  const [venue, setVenue] = useState('DOST RO2, Tuguegarao City')
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pair, setPair] = useState<LinkPair | null>(null)

  async function handleGenerate(event: FormEvent) {
    event.preventDefault()
    const trainingTitle = title.trim()
    if (!canManage || !trainingTitle) {
      return
    }
    setBusy(true)
    setError('')
    try {
      const created: FeedbackFormRecord[] = []
      const reused: Record<FeedbackFormType, boolean> = {
        csf: false,
        training_evaluation: false,
      }

      async function ensure(type: FeedbackFormType): Promise<FeedbackFormRecord> {
        const existing = forms.find(
          (form) => form.formType === type && sameTraining(form.trainingTitle, trainingTitle),
        )
        if (existing) {
          reused[type] = true
          return existing
        }
        const record = await createFeedbackForm(
          {
            formType: type,
            trainingTitle,
            venue: venue.trim(),
            trainingDate: date,
            welcomeMessage: type === 'csf' ? CSF_WELCOME : TRAINING_WELCOME,
            sectionConfig: {},
          },
          userId,
        )
        created.push(record)
        return record
      }

      const evaluation = await ensure('training_evaluation')
      const csf = await ensure('csf')
      if (created.length > 0) {
        onFormsCreated(created)
      }
      setPair({ title: trainingTitle, evaluation, csf, reused })
    } catch (generateError) {
      setError(
        generateError instanceof Error ? generateError.message : 'Could not generate the links.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleGenerate} className="space-y-3">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-ink">Training title</span>
          <input
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. RSTW 2026 — Smart Agriculture"
            className="h-11 w-full rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-ink">Venue</span>
            <input
              value={venue}
              onChange={(event) => setVenue(event.target.value)}
              className="h-11 w-full rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-ink">Training date</span>
            <input
              required
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="h-11 w-full rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
            />
          </label>
        </div>
        <Button type="submit" disabled={!canManage || busy || !title.trim()}>
          {busy ? 'Generating…' : 'Generate links'}
        </Button>
        {error ? (
          <p className="text-sm text-warn" role="alert">
            {error}
          </p>
        ) : null}
      </form>

      {pair ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            Both links below belong to <strong className="text-ink">{pair.title}</strong>. Every
            response is saved under this training automatically.
          </p>
          <LinkRow
            label="Combined link · Evaluation then CSF (send this one)"
            form={pair.evaluation}
            reused={pair.reused.training_evaluation && pair.reused.csf}
            query={`then=${pair.csf.slug}`}
            note="After the evaluation is submitted, a Next button opens the CSF so both are answered."
          />
          <LinkRow
            label="Training evaluation only"
            form={pair.evaluation}
            reused={pair.reused.training_evaluation}
          />
          <LinkRow label="Customer satisfaction (CSF) only" form={pair.csf} reused={pair.reused.csf} />
        </div>
      ) : null}
    </div>
  )
}

function LinkRow({
  label,
  form,
  reused,
  query,
  note,
}: {
  label: string
  form: FeedbackFormRecord
  reused: boolean
  /** Extra query string, e.g. `then=<csf-slug>` for the combined link. */
  query?: string
  note?: string
}) {
  const [copied, setCopied] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const url = query ? `${buildPublicFormUrl(form.slug)}?${query}` : buildPublicFormUrl(form.slug)

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this link:', url)
    }
  }

  async function send() {
    const subject = `Feedback form: ${form.trainingTitle}`
    if (navigator.share) {
      try {
        await navigator.share({ title: subject, text: `Please answer: ${form.trainingTitle}`, url })
        return
      } catch {
        // cancelled or unsupported: fall through to e-mail
      }
    }
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
      `Please answer this form:\n${url}\n\nThank you!`,
    )}`
  }

  return (
    <div className="space-y-3 rounded-xl border border-line/70 bg-surface/40 p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-accent">
            {label}
            {reused ? ' · existing link reused' : ''}
          </p>
          <p className="mt-1 break-all font-mono text-xs text-accent-deep">{url}</p>
          {note ? <p className="mt-1 text-xs text-muted">{note}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => void copy()}>
            {copied ? 'Copied!' : 'Copy link'}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => void send()}>
            Send link
          </Button>
          <a
            href={`${buildPublicFormUrl(form.slug)}?print=1`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center rounded-lg border border-line bg-card px-3 text-xs font-semibold text-ink transition hover:border-accent/40"
          >
            Print form
          </a>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowForm((current) => !current)}
          >
            {showForm ? 'Hide form' : 'Show form'}
          </Button>
        </div>
      </div>
      {showForm ? (
        form.formType === 'csf' ? (
          <PublicCsfWizard form={form} preview />
        ) : (
          <PublicEvaluationWizard form={form} preview />
        )
      ) : null}
    </div>
  )
}
