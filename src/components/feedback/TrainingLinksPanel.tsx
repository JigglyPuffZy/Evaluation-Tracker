import { useState, type FormEvent } from 'react'
import { Button } from '../ui/Button'
import { QrDialog } from './QrDialog'
import { createFeedbackForm } from '../../lib/feedbackFormDb'
import { buildPublicFormUrl } from '../../lib/generateFormSlug'
import { normalizeTrainingTitle } from '../../lib/normalizeTrainingTitle'
import type { FeedbackFormRecord } from '../../types/feedbackForm'
import type { FeedbackFormType } from '../../types/csfForm'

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

function sameTraining(a: string, b: string): boolean {
  return normalizeTrainingTitle(a) === normalizeTrainingTitle(b)
}

/** The one link to send: Evaluation first, then a Next button to the CSF. */
export function combinedLink(evaluation: FeedbackFormRecord, csf: FeedbackFormRecord): string {
  return `${buildPublicFormUrl(evaluation.slug)}?then=${csf.slug}`
}

/**
 * Type a training title -> one link. The link opens the Training Evaluation, then a Next
 * button opens the CSF. Both are saved under that title automatically.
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
  const [link, setLink] = useState<{
    title: string
    url: string
    evaluation: FeedbackFormRecord
    csf: FeedbackFormRecord
  } | null>(null)
  const [copied, setCopied] = useState(false)
  const [showQr, setShowQr] = useState(false)

  async function handleGenerate(event: FormEvent) {
    event.preventDefault()
    const trainingTitle = title.trim()
    if (!canManage || !trainingTitle) {
      return
    }
    setBusy(true)
    setError('')
    setCopied(false)
    try {
      const created: FeedbackFormRecord[] = []

      async function ensure(type: FeedbackFormType): Promise<FeedbackFormRecord> {
        const existing = forms.find(
          (form) => form.formType === type && sameTraining(form.trainingTitle, trainingTitle),
        )
        if (existing) {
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
      setLink({ title: trainingTitle, url: combinedLink(evaluation, csf), evaluation, csf })
      setTitle('')
    } catch (generateError) {
      setError(
        generateError instanceof Error ? generateError.message : 'Could not generate the link.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (!link) {
      return
    }
    try {
      await navigator.clipboard.writeText(link.url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this link:', link.url)
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleGenerate} className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Training title, e.g. RSTW 2026 — Smart Agriculture"
            aria-label="Training title"
            className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
          />
          <Button type="submit" disabled={!canManage || busy || !title.trim()}>
            {busy ? 'Generating…' : 'Generate link'}
          </Button>
        </div>
        <details className="text-sm text-muted">
          <summary className="cursor-pointer select-none">Venue and date (optional)</summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <input
              value={venue}
              onChange={(event) => setVenue(event.target.value)}
              aria-label="Venue"
              className="h-10 rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-accent"
            />
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              aria-label="Training date"
              className="h-10 rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-accent"
            />
          </div>
        </details>
        {error ? (
          <p className="text-sm text-warn" role="alert">
            {error}
          </p>
        ) : null}
      </form>

      {link ? (
        <div className="space-y-2 rounded-xl border border-accent/30 bg-accent-soft/40 p-4">
          <p className="text-sm font-semibold text-ink">Link ready: {link.title}</p>
          <p className="break-all font-mono text-xs text-accent-deep">{link.url}</p>
          <p className="text-xs text-muted">
            Opens the Training Evaluation first, then a Next button opens the CSF.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button type="button" size="sm" onClick={() => void copy()}>
              {copied ? 'Copied!' : 'Copy link'}
            </Button>
            <a
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center rounded-lg border border-line bg-card px-3 text-xs font-semibold text-ink transition hover:border-accent/40"
            >
              Open form
            </a>
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowQr(true)}>
              QR code
            </Button>
          </div>

          <div className="mt-3 space-y-2 border-t border-line/60 pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Included in this link
            </p>
            <FormLine label="1 · Training Evaluation" form={link.evaluation} />
            <FormLine label="2 · Customer Satisfaction (CSF)" form={link.csf} />
          </div>
        </div>
      ) : null}
      {showQr && link ? (
        <QrDialog title={link.title} url={link.url} onClose={() => setShowQr(false)} />
      ) : null}
    </div>
  )
}

function FormLine({ label, form }: { label: string; form: FeedbackFormRecord }) {
  const [copied, setCopied] = useState(false)
  const url = buildPublicFormUrl(form.slug)

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this link:', url)
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-card/80 px-3 py-2">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{label}</p>
        <p className="break-all font-mono text-[11px] text-muted">{url}</p>
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => void copy()}>
          {copied ? 'Copied!' : 'Copy'}
        </Button>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-9 items-center rounded-lg border border-line bg-card px-3 text-xs font-semibold text-ink transition hover:border-accent/40"
        >
          Open
        </a>
      </div>
    </div>
  )
}
