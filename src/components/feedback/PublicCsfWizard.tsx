import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import type { PublicFeedbackForm } from '../../types/feedbackForm'
import {
  CSF_CC1_OPTIONS,
  CSF_CC2_OPTIONS,
  CSF_CC3_OPTIONS,
  CSF_SQD_SCALE,
  CSF_SQD_STATEMENTS,
  createEmptyCsfDraft,
  type CsfSubmissionDraft,
} from '../../types/csfForm'
import {
  CSF_OFFICES,
  CSF_SURVEY_CLASSIFICATIONS,
  CSF_SURVEY_STEPS,
  changeCsfCc1,
  changeCsfClientType,
  csfPrivacyText,
  csfToday,
  getCsfSurveySettings,
  hasLowCsfRating,
  validateCsfStep,
  validateCsfSubmission,
} from '../../lib/csfSurvey'
import {
  CsfSubmissionRejected,
  fetchPublicFeedbackForm,
  submitPublicCsfForm,
} from '../../lib/feedbackFormDb'
import { BrandLogo } from '../ui/BrandLogo'
import { CsfPaperForm } from './CsfPaperForm'

export function PublicCsfWizard(props: {
  form: PublicFeedbackForm
  preview?: boolean
  initial?: CsfSubmissionDraft
  readOnly?: boolean
}) {
  // Retain the paper representation for historical responses and the existing print link.
  if (
    props.readOnly ||
    new URLSearchParams(window.location.search).get('print') === '1'
  ) {
    return (
      <CsfPaperForm {...props} preview={!props.readOnly || props.preview} />
    )
  }
  return <CsfSurvey key={props.form.id} {...props} />
}

function newDraft(): CsfSubmissionDraft {
  const draft = createEmptyCsfDraft(csfToday())
  const token = new URLSearchParams(window.location.search).get('r') ?? ''
  return {
    ...draft,
    submissionId: crypto.randomUUID(),
    respondentToken: /^[0-9a-f-]{16,64}$/i.test(token) ? token : undefined,
  }
}

function CsfSurvey({
  form,
  preview = false,
  initial,
}: {
  form: PublicFeedbackForm
  preview?: boolean
  initial?: CsfSubmissionDraft
}) {
  const [settings, setSettings] = useState(() =>
    getCsfSurveySettings(form.sectionConfig),
  )
  const [draft, setDraft] = useState<CsfSubmissionDraft>(() => {
    const empty = newDraft()
    return initial
      ? { ...empty, ...initial, sqd: { ...empty.sqd, ...initial.sqd } }
      : empty
  })
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const saving = useRef(false)
  const title = useRef<HTMLHeadingElement>(null)
  const alert = useRef<HTMLParagraphElement>(null)
  // Keep the exact request for an ambiguous network failure: retries use the same ID and answers.
  const attempted = useRef<CsfSubmissionDraft | null>(null)

  useEffect(() => {
    title.current?.focus()
  }, [step])
  useEffect(() => {
    if (error) alert.current?.focus()
  }, [error])

  function patch(partial: Partial<CsfSubmissionDraft>) {
    setDraft((current) => ({ ...current, ...partial }))
  }

  function responseForSave(): CsfSubmissionDraft {
    return {
      ...draft,
      contactNo: settings.contactEnabled ? draft.contactNo : '',
      address: settings.addressEnabled ? draft.address : '',
      privacyNoticeText: csfPrivacyText(settings),
    }
  }

  function move(next: number) {
    if (saving.current) return
    if (next > step) {
      const message = validateCsfStep(responseForSave(), step, settings)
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
    if (saving.current || step === 5) return
    if (step < 4) {
      move(step + 1)
      return
    }
    const response = responseForSave()
    const invalid = validateCsfSubmission(response, settings)
    if (invalid) {
      setStep(invalid.step)
      setError(invalid.message)
      return
    }
    if (preview) {
      setError('Preview only. No response has been saved.')
      return
    }
    saving.current = true
    setSubmitting(true)
    setError('')
    attempted.current ??= {
      ...structuredClone(response),
    }
    try {
      await submitPublicCsfForm(form.slug, attempted.current)
      setStep(5)
    } catch (saveError) {
      if (saveError instanceof CsfSubmissionRejected) {
        attempted.current = null
        setError(
          `${saveError.message} Your answers are preserved; review them and retry.`,
        )
        // A changed notice needs fresh consent, without discarding the respondent's answers.
        try {
          const latest = await fetchPublicFeedbackForm(form.slug)
          if (latest) {
            const updated = getCsfSurveySettings(latest.sectionConfig)
            if (csfPrivacyText(updated) !== csfPrivacyText(settings)) {
              patch({ privacyConsent: false })
              setStep(0)
            }
            setSettings(updated)
          }
        } catch {
          /* Keep the existing form and answers when refreshing settings fails. */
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
    setDraft(newDraft())
    setError('')
    setStep(0)
  }

  const locked = submitting || attempted.current !== null
  const selectedScore = draft.recommendScore
  const group =
    selectedScore === null
      ? ''
      : selectedScore <= 6
        ? 'Detractor'
        : selectedScore <= 8
          ? 'Passive'
          : 'Promoter'

  return (
    <div className="public-form-shell csf-survey">
      <header className="public-form-header">
        <BrandLogo size="sm" withBackground />
        <div>
          <p className="public-form-kicker">
            ISO 9001:2015 · Customer feedback
          </p>
          <h1 className="public-form-header-title">
            Customer Satisfaction Feedback
          </h1>
          <p className="public-form-muted">{form.trainingTitle}</p>
        </div>
      </header>
      <div
        className="public-form-progress"
        role="progressbar"
        aria-label="Survey progress"
        aria-valuemin={1}
        aria-valuemax={6}
        aria-valuenow={step + 1}
        aria-valuetext={`Step ${step + 1} of 6: ${CSF_SURVEY_STEPS[step]}`}
      >
        <div
          className="public-form-progress-fill"
          style={{ width: `${((step + 1) / 6) * 100}%` }}
        />
      </div>
      <p className="public-form-step-label" aria-live="polite">
        Step {step + 1} of 6 · {CSF_SURVEY_STEPS[step]}
      </p>
      <form className="public-form-card" onSubmit={submit} noValidate>
        <h2 ref={title} tabIndex={-1} className="public-form-title">
          {CSF_SURVEY_STEPS[step]}
        </h2>
        {step === 0 && form.welcomeMessage ? (
          <p className="public-form-lead">{form.welcomeMessage}</p>
        ) : null}
        {preview ? (
          <p className="csf-survey-notice">
            Preview — responses will not be saved.
          </p>
        ) : null}
        <fieldset className="csf-survey-fields" disabled={locked}>
          {step === 0 ? (
            <>
              <p className="public-form-muted">
                Fields marked * are required. Personal details marked optional
                may be left blank.
              </p>
              <div className="public-form-grid">
                <Field label="Name (optional)">
                  <input
                    autoComplete="name"
                    maxLength={120}
                    value={draft.name}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </Field>
                <Field label="Date">
                  <input
                    type="date"
                    value={draft.responseDate}
                    readOnly
                    aria-readonly="true"
                  />
                </Field>
                <Field label="Age (optional)">
                  <input
                    type="number"
                    min={1}
                    max={120}
                    step={1}
                    inputMode="numeric"
                    value={draft.age}
                    onChange={(e) => patch({ age: e.target.value })}
                  />
                </Field>
                <Field label="Sex *">
                  <select
                    required
                    value={draft.sex}
                    onChange={(e) =>
                      patch({
                        sex: e.target.value as CsfSubmissionDraft['sex'],
                      })
                    }
                  >
                    <option value="">Select sex</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </Field>
                <Field label="Client type *">
                  <select
                    required
                    value={draft.clientType}
                    onChange={(e) => {
                      if (e.target.value)
                        setDraft((current) =>
                          changeCsfClientType(
                            current,
                            e.target.value as 'internal' | 'external',
                          ),
                        )
                    }}
                  >
                    <option value="">Select client type</option>
                    <option value="external">External</option>
                    <option value="internal">Internal</option>
                  </select>
                </Field>
                <Field label="Client classification *">
                  <select
                    required
                    disabled={draft.clientType === 'internal'}
                    value={draft.clientClassifications[0] ?? ''}
                    onChange={(e) =>
                      patch({
                        clientClassifications: e.target.value
                          ? [e.target.value]
                          : [],
                      })
                    }
                  >
                    <option value="">Select classification</option>
                    {CSF_SURVEY_CLASSIFICATIONS.filter(
                      (item) =>
                        draft.clientType === 'internal' || item !== 'Internal',
                    ).map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </Field>
                <Field
                  label={`Contact number (${settings.contactEnabled ? 'optional' : 'disabled'})`}
                >
                  <input
                    type="tel"
                    autoComplete="tel"
                    disabled={!settings.contactEnabled}
                    maxLength={40}
                    value={draft.contactNo}
                    onChange={(e) => patch({ contactNo: e.target.value })}
                  />
                </Field>
                <Field
                  label={`Address (${settings.addressEnabled ? 'optional' : 'disabled'})`}
                >
                  <input
                    autoComplete="street-address"
                    disabled={!settings.addressEnabled}
                    maxLength={500}
                    value={draft.address}
                    onChange={(e) => patch({ address: e.target.value })}
                  />
                </Field>
              </div>
              <div className="csf-survey-notice" id="csf-privacy">
                <h3>Data privacy notice</h3>
                <p>{csfPrivacyText(settings)}</p>
              </div>
              <label className="csf-survey-consent">
                <input
                  type="checkbox"
                  required
                  checked={draft.privacyConsent === true}
                  onChange={(e) => patch({ privacyConsent: e.target.checked })}
                  aria-describedby="csf-privacy"
                />
                <span>
                  I have read the data privacy notice and consent to the
                  processing of this response. *
                </span>
              </label>
            </>
          ) : null}
          {step === 1 ? (
            <div className="public-form-grid">
              <Field label="Office visited *">
                <select
                  required
                  value={draft.officeUnit}
                  onChange={(e) => patch({ officeUnit: e.target.value })}
                >
                  <option value="">Select office</option>
                  {CSF_OFFICES.map((office) => (
                    <option key={office}>{office}</option>
                  ))}
                </select>
              </Field>
              <Field label="Employee who assisted (optional)">
                <input
                  maxLength={120}
                  value={draft.employeeName}
                  onChange={(e) => patch({ employeeName: e.target.value })}
                />
              </Field>
              <Field label="Purpose of visit *">
                <textarea
                  required
                  rows={3}
                  maxLength={300}
                  value={draft.purposeOfVisit}
                  onChange={(e) => patch({ purposeOfVisit: e.target.value })}
                />
                <small>{draft.purposeOfVisit.length}/300</small>
              </Field>
            </div>
          ) : null}
          {step === 2 ? (
            <>
              <p className="public-form-lead">
                The Citizen’s Charter (CC) details the office’s services,
                requirements, fees, and processing times.
              </p>
              <Options
                legend="CC1 — Awareness *"
                name="cc1"
                options={CSF_CC1_OPTIONS}
                value={draft.cc1}
                onChange={(cc1) =>
                  setDraft((current) => changeCsfCc1(current, cc1))
                }
              />
              {draft.cc1 === 'cc1_d' ? (
                <p className="csf-survey-notice">
                  CC2 and CC3 are automatically set to N/A for this answer.
                </p>
              ) : null}
              <Options
                legend="CC2 — Visibility *"
                name="cc2"
                options={CSF_CC2_OPTIONS}
                value={draft.cc2}
                onChange={(cc2) => patch({ cc2 })}
                disabled={draft.cc1 === 'cc1_d'}
              />
              <Options
                legend="CC3 — Helpfulness *"
                name="cc3"
                options={CSF_CC3_OPTIONS}
                value={draft.cc3}
                onChange={(cc3) => patch({ cc3 })}
                disabled={draft.cc1 === 'cc1_d'}
              />
            </>
          ) : null}
          {step === 3 ? (
            <>
              <p className="public-form-lead">
                Rate all eight statements. If you choose 1–3, we’ll ask you to
                explain your experience in the next step.
              </p>
              <p className="public-form-muted">
                {CSF_SQD_SCALE.map(
                  (item) => `${item.value} — ${item.label}`,
                ).join(' · ')}
              </p>
              {CSF_SQD_STATEMENTS.map((statement) => (
                <fieldset className="csf-survey-question" key={statement.id}>
                  <legend>
                    {statement.id.toUpperCase()}: {statement.label} *
                  </legend>
                  <div className="csf-survey-scale">
                    {CSF_SQD_SCALE.map((option) => (
                      <label
                        key={option.value}
                        className={
                          draft.sqd[statement.id] === option.value
                            ? 'is-selected'
                            : ''
                        }
                      >
                        <input
                          required
                          type="radio"
                          name={statement.id}
                          value={option.value}
                          checked={draft.sqd[statement.id] === option.value}
                          onChange={() =>
                            patch({
                              sqd: {
                                ...draft.sqd,
                                [statement.id]: option.value,
                              },
                            })
                          }
                        />
                        <b>{option.value}</b>
                        <span>{option.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </>
          ) : null}
          {step === 4 ? (
            <>
              {hasLowCsfRating(draft) ? (
                <Field label="You rated one or more statements 1–3. Please explain so we can improve (optional).">
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={draft.lowRatingReason ?? ''}
                    onChange={(e) => patch({ lowRatingReason: e.target.value })}
                  />
                </Field>
              ) : null}
              <Options
                legend="Overall satisfaction * (1 = Poor, 5 = Excellent)"
                name="overall"
                options={[1, 2, 3, 4, 5].map((value) => ({
                  id: String(value),
                  label: `${value}${value === 1 ? ' — Poor' : value === 5 ? ' — Excellent' : ''}`,
                }))}
                value={String(draft.sqd.sqd0 ?? '')}
                onChange={(value) =>
                  patch({ sqd: { ...draft.sqd, sqd0: Number(value) } })
                }
                inline
              />
              <Options
                legend="How likely would you recommend our services to others? *"
                name="recommend"
                options={Array.from({ length: 10 }, (_, i) => ({
                  id: String(i + 1),
                  label: String(i + 1),
                }))}
                value={String(draft.recommendScore ?? '')}
                onChange={(value) => patch({ recommendScore: Number(value) })}
                inline
              />
              <p className="public-form-muted">
                1–6 = Detractor · 7–8 = Passive · 9–10 = Promoter
                {group ? ` · Your selection: ${group}` : ''}
              </p>
              <Field label="Comments / suggestions (optional)">
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={draft.comments}
                  onChange={(e) => patch({ comments: e.target.value })}
                />
                <small>{draft.comments.length}/2,000</small>
              </Field>
            </>
          ) : null}
        </fieldset>
        {error ? (
          <p
            ref={alert}
            tabIndex={-1}
            className="public-form-error"
            role="alert"
          >
            {error}
          </p>
        ) : null}
        {step === 5 ? (
          <div className="public-form-success">
            <div className="public-form-success-icon" aria-hidden="true">
              ✓
            </div>
            <p className="public-form-lead">
              Thank you! Your feedback has been recorded.
              <br />
              We appreciate you helping us improve our services.
            </p>
            <button
              type="button"
              className="public-form-btn public-form-btn-primary"
              onClick={restart}
            >
              Submit another response
            </button>
          </div>
        ) : (
          <div className="csf-survey-actions">
            <button
              type="button"
              className="public-form-btn public-form-btn-secondary"
              disabled={step === 0 || locked}
              onClick={() => move(step - 1)}
            >
              Back
            </button>
            <button
              type="submit"
              className="public-form-btn public-form-btn-primary"
              disabled={submitting}
            >
              {submitting
                ? 'Saving…'
                : step === 4
                  ? attempted.current
                    ? 'Retry submission'
                    : 'Submit response'
                  : 'Next'}
            </button>
          </div>
        )}
      </form>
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

function Options({
  legend,
  name,
  options,
  value,
  onChange,
  disabled,
  inline,
}: {
  legend: string
  name: string
  options: readonly { id: string; label: string }[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  inline?: boolean
}) {
  return (
    <fieldset disabled={disabled} className="csf-survey-question">
      <legend>{legend}</legend>
      <div
        className={
          inline ? 'csf-survey-options csf-survey-inline' : 'csf-survey-options'
        }
      >
        {options.map((option) => (
          <label
            key={option.id}
            className={value === option.id ? 'is-selected' : ''}
          >
            <input
              required
              type="radio"
              name={name}
              value={option.id}
              checked={value === option.id}
              onChange={() => onChange(option.id)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
