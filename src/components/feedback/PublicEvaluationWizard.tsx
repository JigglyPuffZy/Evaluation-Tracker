import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { PublicFeedbackForm } from '../../types/feedbackForm'
import {
  EVAL_FORM_DOC,
  EVAL_FORM_PARTS,
  PART_VI_SECTION,
  RATING_BANDS,
  RATING_FIELD_KEYS,
  RATING_FIELD_LABELS,
  type EvaluationRow,
  type RatingFieldKey,
} from '../../types/evaluation'
import { createEmptyEvaluationDraft, submitPublicFeedbackForm } from '../../lib/feedbackFormDb'

type PublicEvaluationWizardProps = {
  form: PublicFeedbackForm
  /** Show the form inside the admin page without saving a response. */
  preview?: boolean
  /** Slug of the form to open after a successful submit (the CSF of the same training). */
  nextSlug?: string
  /** Show an already submitted response (staff view): filled in, not editable. */
  initial?: EvaluationRow
  readOnly?: boolean
}

/**
 * Single-page replica of the printed Training Evaluation Form (TOS TRN 08 04).
 * Wording, parts and the 4-point "encircle the number" scale follow the paper form.
 */
export function PublicEvaluationWizard({
  form,
  preview = false,
  nextSlug,
  initial,
  readOnly = false,
}: PublicEvaluationWizardProps) {
  const [draft, setDraft] = useState<EvaluationRow>(
    () =>
      initial ?? {
        ...createEmptyEvaluationDraft(form),
        // Shared with the CSF that follows, so staff can open this person's evaluation and CSF together.
        respondent_token: crypto.randomUUID(),
      },
  )
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  // ?print=1 opens the browser print dialog straight away.
  useEffect(() => {
    if (preview || readOnly || new URLSearchParams(window.location.search).get('print') !== '1') {
      return
    }
    const timer = window.setTimeout(() => window.print(), 600)
    return () => window.clearTimeout(timer)
  }, [preview, readOnly])

  function updateField<K extends keyof EvaluationRow>(key: K, value: EvaluationRow[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!draft.training_date) {
      setError('Please enter the date(s) of the training.')
      return
    }
    const missing = RATING_FIELD_KEYS.filter((key) => draft[key] < 1 || draft[key] > 4)
    if (missing.length > 0) {
      setError(
        `Please rate every statement (1–4). ${missing.length} still unanswered.`,
      )
      return
    }
    if (preview) {
      setError('Preview only. Share the link to collect real responses.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      await submitPublicFeedbackForm(form.slug, draft)
      setDone(true)
      window.scrollTo({ top: 0 })
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Could not submit your evaluation. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <div className="public-form-shell">
        <div className="public-form-card public-form-success">
          <div className="public-form-success-icon" aria-hidden="true">
            ✓
          </div>
          <h1 className="public-form-title">Thank you!</h1>
          <p className="public-form-lead">
            Your feedback for <strong>{form.trainingTitle}</strong> was submitted successfully.
          </p>
          {nextSlug ? (
            <div className="csf-next">
              <p className="public-form-muted">One more short form to go.</p>
              <Link to={`/f/${nextSlug}?r=${draft.respondent_token ?? ''}`} className="public-form-btn public-form-btn-primary csf-next-btn">
                Next: Customer Satisfaction Feedback →
              </Link>
            </div>
          ) : (
            <p className="public-form-muted">You may close this page.</p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="public-form-shell csf-form-shell">
      {preview || readOnly ? null : (
        <div className="csf-noprint csf-toolbar">
          <button
            type="button"
            className="public-form-btn public-form-btn-secondary"
            onClick={() => window.print()}
          >
            Print / Save as PDF
          </button>
        </div>
      )}

      <form
        className={['csf-paper eval-paper', readOnly ? 'csf-readonly' : ''].join(' ')}
        onSubmit={handleSubmit}
        noValidate
      >
        <fieldset disabled={readOnly} className="csf-fieldset">
        <h1 className="csf-paper-title eval-title">{EVAL_FORM_DOC.title}</h1>
        {form.welcomeMessage ? <p className="csf-paper-welcome">{form.welcomeMessage}</p> : null}

        <div className="eval-info">
          <label className="csf-line">
            <b>Name (Optional):</b>
            <input
              value={draft.evaluator_name}
              onChange={(e) => updateField('evaluator_name', e.target.value)}
              autoComplete="name"
            />
          </label>
          <label className="csf-line">
            <b>Contact Number:</b>
            <input
              inputMode="tel"
              value={draft.contact_number}
              onChange={(e) => updateField('contact_number', e.target.value)}
              placeholder="(+63)9"
              autoComplete="tel"
            />
          </label>
          <div className="csf-line eval-wide">
            <b>Training Title:</b>
            <span className="eval-fixed">{form.trainingTitle}</span>
          </div>
          <label className="csf-line eval-wide">
            <b>Speaker:</b>
            <input
              value={draft.speaker ?? ''}
              onChange={(e) => updateField('speaker', e.target.value)}
            />
          </label>
          <label className="csf-line">
            <b>Venue:</b>
            <input value={draft.venue} onChange={(e) => updateField('venue', e.target.value)} />
          </label>
          <label className="csf-line">
            <b>Date(s):</b>
            <input
              type="date"
              required
              value={draft.training_date}
              onChange={(e) => updateField('training_date', e.target.value)}
            />
          </label>
        </div>

        <p className="csf-instr">
          <b>INSTRUCTIONS:</b> {EVAL_FORM_DOC.instructions}
        </p>

        <div className="eval-legend" role="note">
          {RATING_BANDS.map((band) => {
            const [first, second] = band.label.split(' / ')
            return (
              <div key={band.score} className="eval-legend-cell">
                <b>{band.score}</b>
                <span>{first}</span>
                <span>{second}</span>
              </div>
            )
          })}
        </div>

        <p className="csf-instr">{EVAL_FORM_DOC.openEndedNote}</p>

        {EVAL_FORM_PARTS.map((part) => (
          <section key={part.id} className="eval-part">
            <h2 className="eval-part-title">{part.title}</h2>
            {part.groups.map((group, groupIndex) => (
              <div key={groupIndex} className="eval-group">
                {group.heading ? <h3 className="eval-group-title">{group.heading}</h3> : null}
                <div className="eval-table" role="table">
                  {group.fields.map((key, index) => (
                    <RatingRow
                      key={key}
                      number={index + 1}
                      fieldKey={key}
                      value={draft[key]}
                      onChange={(score) => updateField(key, score as EvaluationRow[typeof key])}
                    />
                  ))}
                </div>
              </div>
            ))}
          </section>
        ))}

        <section className="eval-part">
          <h2 className="eval-part-title">PART VI. QUALITATIVE FEEDBACK</h2>
          <p className="csf-q">{EVAL_FORM_DOC.improveQuestion}</p>
          <textarea
            className="csf-reason"
            rows={4}
            value={draft.areas_for_improvement}
            onChange={(e) => updateField('areas_for_improvement', e.target.value)}
            aria-label={PART_VI_SECTION.fields[0].label}
          />
          <p className="csf-q">{EVAL_FORM_DOC.suggestQuestion}</p>
          <textarea
            className="csf-reason"
            rows={4}
            value={draft.future_suggestions}
            onChange={(e) => updateField('future_suggestions', e.target.value)}
            aria-label={PART_VI_SECTION.fields[1].label}
          />
        </section>

        </fieldset>

        {error ? (
          <p className="public-form-error" role="alert">
            {error}
          </p>
        ) : null}

        {readOnly ? null : (
          <div className="csf-paper-submit">
            <button
              type="submit"
              className="public-form-btn public-form-btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Submitting…' : 'Submit evaluation'}
            </button>
          </div>
        )}
        <p className="eval-footer">{EVAL_FORM_DOC.footer}</p>
      </form>
    </div>
  )
}

function RatingRow({
  number,
  fieldKey,
  value,
  onChange,
}: {
  number: number
  fieldKey: RatingFieldKey
  value: number
  onChange: (score: number) => void
}) {
  const label = RATING_FIELD_LABELS[fieldKey]
  return (
    <div className="eval-row" role="radiogroup" aria-label={label}>
      <div className="eval-row-no">{number}</div>
      <div className="eval-row-text">{label}</div>
      {RATING_BANDS.map((band) => {
        const selected = value === band.score
        return (
          <label key={band.score} className="eval-row-cell">
            <input
              type="radio"
              className="sr-only"
              name={fieldKey}
              checked={selected}
              onChange={() => onChange(band.score)}
              aria-label={`${label}: ${band.score} ${band.label}`}
            />
            <span className={['eval-num', selected ? 'eval-num-on' : ''].join(' ')}>
              {band.score}
            </span>
          </label>
        )
      })}
    </div>
  )
}
