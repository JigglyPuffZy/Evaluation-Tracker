import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import type { PublicFeedbackForm } from '../../types/feedbackForm'
import { SurveyBackdrop } from './SurveyBackdrop'
import {
  LABORATORIES,
  LAB_SERVICES,
  LAB_BUSINESSES,
  LAB_MARKETS,
  LAB_CRITERIA,
  LAB_STEPS,
  LAB_CONSENT,
  LAB_SATISFACTION_LABELS,
  changeLabBusiness,
  createEmptyLabDraft,
  getLabSurveySettings,
  labPrivacyText,
  validateLabStep,
  validateLabSubmission,
  type LabRatings,
  type LabSubmissionDraft,
} from '../../lib/labSurvey'
import {
  CsfSubmissionRejected,
  fetchPublicFeedbackForm,
  submitPublicLabForm,
} from '../../lib/feedbackFormDb'
import { BrandLogo } from '../ui/BrandLogo'

export function PublicLabWizard({ form }: { form: PublicFeedbackForm }) {
  const [settings, setSettings] = useState(() =>
    getLabSurveySettings(form.sectionConfig),
  )
  const [draft, setDraft] = useState(createEmptyLabDraft)
  const [step, setStep] = useState(0)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const saving = useRef(false)
  const attempted = useRef<LabSubmissionDraft | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const alert = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    title.current?.focus()
  }, [step, done])
  useEffect(() => {
    if (error) alert.current?.focus()
  }, [error])

  function patch(partial: Partial<LabSubmissionDraft>, clearError = true) {
    setDraft((current) => ({ ...current, ...partial }))
    if (clearError) setError('')
  }
  function move(next: number) {
    if (saving.current || attempted.current) return
    if (next > step) {
      const message = validateLabStep(draft, step)
      if (message) {
        setError(message)
        return
      }
    }
    setError('')
    setStep(next)
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving.current || done) return
    if (step < 3) {
      move(step + 1)
      return
    }
    const invalid = validateLabSubmission(draft)
    if (invalid) {
      setStep(invalid.step)
      setError(invalid.message)
      return
    }
    saving.current = true
    setSubmitting(true)
    setError('')
    attempted.current ??= {
      ...structuredClone(draft),
      privacyNoticeText: labPrivacyText(settings),
      surveyTitle: settings.title,
      surveyVersion: settings.version,
      importanceLabels: [...settings.importanceLabels],
    }
    try {
      await submitPublicLabForm(form.slug, attempted.current)
      setDone(true)
    } catch (saveError) {
      if (saveError instanceof CsfSubmissionRejected) {
        attempted.current = null
        setError(
          `${saveError.message} Your answers are preserved; please review and retry.`,
        )
        try {
          const latest = await fetchPublicFeedbackForm(form.slug)
          if (latest) {
            const updated = getLabSurveySettings(latest.sectionConfig)
            if (labPrivacyText(updated) !== labPrivacyText(settings)) {
              patch({ privacyConsent: false }, false)
              setStep(0)
            } else if (
              JSON.stringify(updated.importanceLabels) !==
              JSON.stringify(settings.importanceLabels)
            ) {
              setStep(2)
            }
            setSettings(updated)
          }
        } catch {
          /* Preserve the current form and answers if settings cannot be refreshed. */
        }
      } else {
        setError(
          'We could not confirm your save. Your answers are preserved. Please retry to safely submit the same response.',
        )
      }
    } finally {
      saving.current = false
      setSubmitting(false)
    }
  }
  function restart() {
    attempted.current = null
    setDraft(createEmptyLabDraft())
    setError('')
    setDone(false)
    setStep(0)
  }
  const locked = submitting || attempted.current !== null
  return (
    <div className="public-form-shell csf-survey iso-survey lab-survey">
      <SurveyBackdrop />
      <header className="public-form-header iso-survey-header">
        <BrandLogo size="sm" withBackground />
        <div>
          <p className="public-form-kicker">ISO 17025 · Laboratory services</p>
          <h1 className="public-form-header-title">{settings.title}</h1>
          <p className="public-form-muted">
            {form.trainingTitle} · {settings.version}
          </p>
        </div>
        <span className="iso-header-badge">Laboratory feedback</span>
      </header>
      <div className="iso-survey-content">
      <div
        className="iso-stepper"
        role="progressbar"
        aria-label="Laboratory survey progress"
        aria-valuemin={1}
        aria-valuemax={4}
        aria-valuenow={done ? 4 : step + 1}
        aria-valuetext={
          done ? 'Completed' : `Step ${step + 1} of 4: ${LAB_STEPS[step]}`
        }
      >
        <ol aria-hidden="true">
          {[...LAB_STEPS.map((label) => (label === 'Overall perception & recommendation' ? 'Overall & recommend' : label)), 'Complete'].map((label, index) => {
            const position = done ? 4 : step
            return (
              <li
                key={label}
                className={
                  index < position
                    ? 'is-complete'
                    : index === position
                      ? 'is-current'
                      : ''
                }
              >
                <span className="iso-step-node">
                  {index < position ? '✓' : index + 1}
                </span>
                <span className="iso-step-name">{label}</span>
              </li>
            )
          })}
        </ol>
      </div>
      <div className="iso-step-heading" key={done ? 'done' : step}>
        <div>
          <p className="iso-step-count" aria-live="polite">
            {done ? 'All done' : `Step ${step + 1} of 4`}
          </p>
          <h2 className="public-form-title" tabIndex={-1} ref={title}>
            {done ? 'Thank you!' : LAB_STEPS[step]}
          </h2>
        </div>
        <span className="iso-required-note">
          {done ? 'Response saved successfully' : '* Required fields'}
        </span>
      </div>
      <form className="iso-survey-form" noValidate onSubmit={submit}>
        {done ? (
          <section className="iso-form-card iso-complete" aria-live="polite">
            <div className="iso-complete-icon" aria-hidden="true">
              ✓
            </div>
            <h3>Thank you!</h3>
            <p className="public-form-lead">
              Your feedback has been recorded.
              <br />
              We appreciate you helping us improve our laboratory services.
            </p>
            <button
              type="button"
              className="public-form-btn public-form-btn-secondary"
              onClick={restart}
            >
              Submit another response <span aria-hidden="true">↗</span>
            </button>
          </section>
        ) : (
          <>
            <div className="iso-form-card lab-step-card" key={step}>
            <fieldset className="csf-survey-fields" disabled={locked}>
              {step === 0 ? (
                <>
                  <p className="public-form-muted">
                    Participation is voluntary. Personal and company information
                    may be left blank.
                  </p>
                  <div className="public-form-grid">
                    <Field label="Name (optional)">
                      <input
                        maxLength={120}
                        autoComplete="name"
                        value={draft.name}
                        onChange={(e) => patch({ name: e.target.value })}
                      />
                    </Field>
                    <Field label="Date">
                      <input type="date" readOnly value={draft.responseDate} />
                    </Field>
                    <Field label="Company Name (optional)">
                      <input
                        maxLength={150}
                        autoComplete="organization"
                        value={draft.companyName}
                        onChange={(e) => patch({ companyName: e.target.value })}
                      />
                    </Field>
                    <Field label="Nature of business (optional)">
                      <select
                        value={draft.natureOfBusiness}
                        onChange={(e) =>
                          setDraft((current) =>
                            changeLabBusiness(current, e.target.value),
                          )
                        }
                      >
                        <option value="">Select nature of business</option>
                        {LAB_BUSINESSES.map((item) => (
                          <option key={item}>{item}</option>
                        ))}
                      </select>
                    </Field>
                    {draft.natureOfBusiness === 'Others' ? (
                      <Field label="Please specify *">
                        <input
                          required
                          maxLength={100}
                          value={draft.businessOther}
                          onChange={(e) =>
                            patch({ businessOther: e.target.value })
                          }
                        />
                      </Field>
                    ) : null}
                    <Field label="Market type (optional)">
                      <select
                        value={draft.marketType}
                        onChange={(e) => patch({ marketType: e.target.value })}
                      >
                        <option value="">Select market type</option>
                        {LAB_MARKETS.map((item) => (
                          <option key={item}>{item}</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="csf-survey-notice" id="lab-privacy">
                    <h3>Data privacy notice</h3>
                    <p>{labPrivacyText(settings)}</p>
                    <a
                      className="public-form-link"
                      href="https://privacy.gov.ph/data-subject-rights/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Your data privacy rights — National Privacy Commission
                    </a>
                  </div>
                  <label className="csf-survey-consent">
                    <input
                      type="checkbox"
                      required
                      checked={draft.privacyConsent}
                      onChange={(e) =>
                        patch({ privacyConsent: e.target.checked })
                      }
                      aria-describedby="lab-privacy"
                    />
                    <span>{LAB_CONSENT}</span>
                  </label>
                </>
              ) : null}
              {step === 1 ? (
                <>
                  <Field label="Laboratory *">
                    <select
                      required
                      value={draft.laboratory}
                      onChange={(e) => patch({ laboratory: e.target.value })}
                    >
                      <option value="">Select laboratory</option>
                      {LABORATORIES.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </Field>
                  <fieldset className="csf-survey-question">
                    <legend>Services availed * — select at least one</legend>
                    <div className="csf-survey-options">
                      {LAB_SERVICES.map((service) => (
                        <label
                          key={service}
                          className={
                            draft.services.includes(service)
                              ? 'is-selected'
                              : ''
                          }
                        >
                          <input
                            type="checkbox"
                            checked={draft.services.includes(service)}
                            onChange={(e) =>
                              patch({
                                services: e.target.checked
                                  ? [...draft.services, service]
                                  : draft.services.filter(
                                      (item) => item !== service,
                                    ),
                              })
                            }
                          />
                          <span>{service}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </>
              ) : null}
              {step === 2 ? (
                <>
                  <RatingTable
                    title="Table A — Service satisfaction"
                    prefix="Satisfaction"
                    labels={LAB_SATISFACTION_LABELS}
                    ratings={draft.satisfaction}
                    onChange={(satisfaction) => patch({ satisfaction })}
                  />
                  <p className="public-form-lead">
                    How important are these attributes to you?
                  </p>
                  <RatingTable
                    title="Table B — Importance"
                    prefix="Importance"
                    labels={settings.importanceLabels}
                    ratings={draft.importance}
                    onChange={(importance) => patch({ importance })}
                  />
                </>
              ) : null}
              {step === 3 ? (
                <>
                  <ScoreQuestion
                    legend="Please indicate your overall perception of our testing/calibration services."
                    name="overallPerception"
                    max={5}
                    value={draft.overallPerception}
                    onChange={(overallPerception) =>
                      patch({ overallPerception })
                    }
                    first="Poor"
                    last="Excellent"
                  />
                  <ScoreQuestion
                    legend="How likely is it that you would recommend our services to others?"
                    name="recommendation"
                    max={10}
                    value={draft.recommendScore}
                    onChange={(recommendScore) => patch({ recommendScore })}
                    first="Not likely"
                    last="Extremely likely"
                  />
                  <p className="public-form-muted">
                    1–6 — Detractor · 7–8 — Passive · 9–10 — Promoter
                    {draft.recommendScore
                      ? ` · Your selection: ${draft.recommendScore <= 6 ? 'Detractor' : draft.recommendScore <= 8 ? 'Passive' : 'Promoter'}`
                      : ''}
                  </p>
                  <Field label="Comments / suggestions (optional)">
                    <textarea
                      maxLength={2000}
                      rows={4}
                      placeholder="Please share any suggestions on how we can improve our services."
                      value={draft.comments}
                      onChange={(e) => patch({ comments: e.target.value })}
                    />
                    <small>{draft.comments.length}/2,000</small>
                  </Field>
                </>
              ) : null}
            </fieldset>
            </div>
            {error ? (
              <p
                className="public-form-error iso-form-error"
                role="alert"
                ref={alert}
                tabIndex={-1}
              >
                {error}
              </p>
            ) : null}
            <div className="csf-survey-actions iso-form-actions">
              <button
                type="button"
                className="public-form-btn public-form-btn-secondary"
                disabled={step === 0 || locked}
                onClick={() => move(step - 1)}
              >
                <span aria-hidden="true">←</span> Back
              </button>
              <button
                type="submit"
                className="public-form-btn public-form-btn-primary"
                disabled={submitting}
              >
                {submitting
                  ? 'Submitting…'
                  : step === 3
                    ? attempted.current
                      ? 'Retry submission'
                      : 'Submit response'
                    : 'Next'}
                {!submitting ? <span aria-hidden="true">→</span> : null}
              </button>
            </div>
          </>
        )}
      </form>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="public-form-field public-form-field-block">
      <span>{label}</span>
      {children}
    </label>
  )
}

function RatingTable({
  title,
  prefix,
  labels,
  ratings,
  onChange,
}: {
  title: string
  prefix: string
  labels: string[]
  ratings: LabRatings
  onChange: (ratings: LabRatings) => void
}) {
  return (
    <section className="lab-rating-section">
      <h3 className="type-title-sm">{title}</h3>
      <p className="public-form-muted">
        {labels.map((label, i) => `${i + 1} — ${label}`).join(' · ')}
      </p>
      <table className="lab-rating-table">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr>
            <th scope="col">Criterion</th>
            {[5, 4, 3, 2, 1].map((score) => (
              <th scope="col" key={score}>
                {score}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {LAB_CRITERIA.map((criterion) => (
            <tr key={criterion.id}>
              <th scope="row">{criterion.label}</th>
              {[5, 4, 3, 2, 1].map((score) => (
                <td key={score}>
                  <label
                    className={
                      ratings[criterion.id] === score ? 'is-selected' : ''
                    }
                  >
                    <input
                      required
                      type="radio"
                      name={`${prefix}-${criterion.id}`}
                      aria-label={`${prefix} ${criterion.label} ${score} ${labels[score - 1]}`}
                      checked={ratings[criterion.id] === score}
                      onChange={() =>
                        onChange({ ...ratings, [criterion.id]: score })
                      }
                    />
                  </label>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function ScoreQuestion({
  legend,
  name,
  max,
  value,
  onChange,
  first,
  last,
}: {
  legend: string
  name: string
  max: number
  value: number | null
  onChange: (value: number) => void
  first: string
  last: string
}) {
  return (
    <fieldset className="csf-survey-question">
      <legend>{legend} *</legend>
      <p className="public-form-muted">
        1 — {first} · {max} — {last}
      </p>
      <div
        className={`csf-survey-options csf-survey-inline lab-score-options ${max === 10 ? 'lab-score-ten' : ''}`}
      >
        {Array.from({ length: max }, (_, i) => i + 1).map((score) => (
          <label key={score} className={value === score ? 'is-selected' : ''}>
            <input
              required
              type="radio"
              name={name}
              checked={value === score}
              onChange={() => onChange(score)}
            />
            <span>
              {score}
              <span className="sr-only">
                {score === 1
                  ? ` — ${first}`
                  : score === max
                    ? ` — ${last}`
                    : ''}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
