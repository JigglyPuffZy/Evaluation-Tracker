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

  function patch(partial: Partial<CsfSubmissionDraft>, clearError = true) {
    setDraft((current) => ({ ...current, ...partial }))
    if (clearError) setError('')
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
              patch({ privacyConsent: false }, false)
              setStep(1)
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
    <div className="public-form-shell csf-survey iso-survey">
      <SurveyBackdrop />
      <header className="public-form-header iso-survey-header">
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
        <span className="iso-header-badge">Service feedback</span>
      </header>

      <div className="iso-survey-content">
        <div
          className="iso-stepper"
          role="progressbar"
          aria-label="Survey progress"
          aria-valuemin={1}
          aria-valuemax={6}
          aria-valuenow={step + 1}
          aria-valuetext={`Step ${step + 1} of 6: ${CSF_SURVEY_STEPS[step]}`}
        >
          <ol aria-hidden="true">
            {[
              'Your details',
              'Office & visit',
              'Citizen’s Charter',
              'Service quality',
              'Satisfaction',
              'Complete',
            ].map((label, index) => (
              <li
                key={label}
                className={
                  index < step
                    ? 'is-complete'
                    : index === step
                      ? 'is-current'
                      : ''
                }
              >
                <span className="iso-step-node">
                  {index < step ? '✓' : index + 1}
                </span>
                <span className="iso-step-name">{label}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="iso-step-heading" key={step}>
          <div>
            <p className="iso-step-count" aria-live="polite">
              {step === 5 ? 'All done' : `Step ${step + 1} of 6`}
            </p>
            <h2 ref={title} tabIndex={-1} className="public-form-title">
              {CSF_SURVEY_STEPS[step]}
            </h2>
          </div>
          <span className="iso-required-note">
            {step === 5 ? 'Response saved successfully' : '* Required fields'}
          </span>
        </div>

        <form className="iso-survey-form" onSubmit={submit} noValidate>
          {preview ? (
            <p className="csf-survey-notice">
              Preview — responses will not be saved.
            </p>
          ) : null}
          <fieldset
            className="csf-survey-fields iso-step-fields"
            disabled={locked}
          >
            {step === 0 ? (
              <>
                <SectionCard
                  title="ISO 9001:2015 — Respondent information"
                >
                  <div className="iso-field-grid">
                    <Field label="Name (optional)">
                      <input
                        autoComplete="name"
                        maxLength={120}
                        value={draft.name}
                        placeholder="Your name"
                        onChange={(event) =>
                          patch({ name: event.target.value })
                        }
                      />
                    </Field>
                    <Field label="Date">
                      <input
                        value={formatSurveyDate(draft.responseDate)}
                        readOnly
                        aria-readonly="true"
                        className="iso-readonly"
                      />
                    </Field>
                    <Field label="Age (optional)">
                      <input
                        type="number"
                        min={1}
                        max={120}
                        step={1}
                        inputMode="numeric"
                        placeholder="Your age"
                        value={draft.age}
                        onChange={(event) => patch({ age: event.target.value })}
                      />
                    </Field>
                  </div>
                  <div className="iso-respondent-choices">
                    <Options
                      embedded
                      inline
                      legend="Sex *"
                      name="sex"
                      options={[
                        { id: 'male', label: 'Male' },
                        { id: 'female', label: 'Female' },
                      ]}
                      value={draft.sex}
                      onChange={(sex) =>
                        patch({ sex: sex as CsfSubmissionDraft['sex'] })
                      }
                    />
                    <Options
                      embedded
                      inline
                      legend="Client type *"
                      name="clientType"
                      options={[
                        { id: 'external', label: 'External' },
                        { id: 'internal', label: 'Internal' },
                      ]}
                      value={draft.clientType}
                      onChange={(clientType) =>
                        setDraft((current) =>
                          changeCsfClientType(
                            current,
                            clientType as 'internal' | 'external',
                          ),
                        )
                      }
                    />
                  </div>
                  <Options
                    embedded
                    inline
                    legend="Client classification *"
                    name="classification"
                    disabled={draft.clientType === 'internal'}
                    options={CSF_SURVEY_CLASSIFICATIONS.map((item) => ({
                      id: item,
                      label: item,
                      disabled:
                        item === 'Internal' && draft.clientType !== 'internal',
                    }))}
                    value={draft.clientClassifications[0] ?? ''}
                    onChange={(classification) =>
                      patch({ clientClassifications: [classification] })
                    }
                  />
                  {draft.clientType === 'internal' ? (
                    <p className="iso-field-hint">
                      Internal classification is selected automatically for
                      internal clients.
                    </p>
                  ) : null}
                </SectionCard>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <SectionCard
                  title="Office & visit details"
                  subtitle="Help us understand the service you received."
                >
                  <div className="iso-field-stack">
                    <Field label="Office visited *">
                      <select
                        required
                        value={draft.officeUnit}
                        onChange={(event) =>
                          patch({ officeUnit: event.target.value })
                        }
                      >
                        <option value="">
                          Select the office or unit you visited
                        </option>
                        {CSF_OFFICES.map((office) => (
                          <option key={office}>{office}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Employee who assisted (optional)">
                      <input
                        maxLength={120}
                        value={draft.employeeName}
                        placeholder="Name of the employee who assisted you"
                        onChange={(event) =>
                          patch({ employeeName: event.target.value })
                        }
                      />
                    </Field>
                    <Field label="Purpose of visit *">
                      <textarea
                        required
                        rows={3}
                        maxLength={300}
                        value={draft.purposeOfVisit}
                        placeholder="Briefly describe the purpose of your visit"
                        onChange={(event) =>
                          patch({ purposeOfVisit: event.target.value })
                        }
                      />
                      <small className="iso-field-counter">
                        {draft.purposeOfVisit.length}/300
                      </small>
                    </Field>
                  </div>
                </SectionCard>
                <SectionCard title="Contact details">
                  <details
                    className="iso-contact-details"
                    open={settings.contactEnabled || settings.addressEnabled}
                  >
                    <summary>
                      Contact details <span>optional</span>
                    </summary>
                    <p className="iso-field-hint">
                      {settings.contactEnabled || settings.addressEnabled
                        ? 'Share only the contact information you want to provide.'
                        : 'Contact number and address collection are not enabled for this survey.'}
                    </p>
                    <div className="iso-field-grid">
                      <Field
                        label={`Contact number (${settings.contactEnabled ? 'optional' : 'disabled'})`}
                      >
                        <input
                          type="tel"
                          autoComplete="tel"
                          disabled={!settings.contactEnabled}
                          maxLength={40}
                          value={draft.contactNo}
                          onChange={(event) =>
                            patch({ contactNo: event.target.value })
                          }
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
                          onChange={(event) =>
                            patch({ address: event.target.value })
                          }
                        />
                      </Field>
                    </div>
                  </details>
                </SectionCard>
                <SectionCard
                  title="Data privacy & consent"
                  className="iso-privacy-card"
                >
                  <p id="csf-privacy" className="iso-privacy-text">
                    {csfPrivacyText(settings)}
                  </p>
                  <label className="csf-survey-consent">
                    <input
                      type="checkbox"
                      required
                      checked={draft.privacyConsent === true}
                      onChange={(event) =>
                        patch({ privacyConsent: event.target.checked })
                      }
                      aria-describedby="csf-privacy"
                    />
                    <span>
                      I have read the data privacy notice and consent to the
                      processing of this response. *
                    </span>
                  </label>
                </SectionCard>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <Options
                  legend="CC1 — Awareness *"
                  name="cc1"
                  description="The Citizen’s Charter (CC) details the office’s services, requirements, fees, and processing times."
                  options={CSF_CC1_OPTIONS}
                  value={draft.cc1}
                  onChange={(cc1) =>
                    setDraft((current) => changeCsfCc1(current, cc1))
                  }
                />
                {draft.cc1 === 'cc1_d' ? (
                  <p className="iso-inline-notice">
                    ✓ CC2 and CC3 are automatically set to N/A for this answer.
                  </p>
                ) : null}
                <Options
                  legend="CC2 — Visibility *"
                  name="cc2"
                  description="If you answered 1–3 in CC1, how visible was the office’s Citizen’s Charter?"
                  options={CSF_CC2_OPTIONS}
                  value={draft.cc2}
                  onChange={(cc2) => patch({ cc2 })}
                  disabled={draft.cc1 === 'cc1_d'}
                />
                <Options
                  legend="CC3 — Helpfulness *"
                  name="cc3"
                  description="If you answered 1–3 in CC1, how much did the Citizen’s Charter help with your transaction?"
                  options={CSF_CC3_OPTIONS}
                  value={draft.cc3}
                  onChange={(cc3) => patch({ cc3 })}
                  disabled={draft.cc1 === 'cc1_d'}
                />
              </>
            ) : null}

            {step === 3 ? (
              <SectionCard
                title="Service quality dimensions"
                subtitle="Choose one rating for each statement about your transaction."
                aside={`${CSF_SQD_STATEMENTS.filter(({ id }) => typeof draft.sqd[id] === 'number').length} of 8 rated`}
              >
                <div className="iso-rating-legend">
                  {CSF_SQD_SCALE.map((option) => (
                    <span key={option.value}>
                      <b>{option.value}</b>
                      {option.label}
                    </span>
                  ))}
                </div>
                <table className="iso-sqd-table">
                  <caption className="sr-only">
                    Service quality — SQD1 to SQD8
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Statement</th>
                      {CSF_SQD_SCALE.map((option) => (
                        <th scope="col" key={option.value} title={option.label}>
                          {option.value}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {CSF_SQD_STATEMENTS.map((statement) => (
                      <tr
                        key={statement.id}
                        aria-label={`${statement.id.toUpperCase()}: ${statement.label}`}
                      >
                        <th scope="row">
                          <b className="iso-statement-key">
                            {statement.id.toUpperCase()}.
                          </b>{' '}
                          {statement.label}
                        </th>
                        {CSF_SQD_SCALE.map((option) => (
                          <td key={option.value}>
                            <label
                              className={`iso-rating-choice ${draft.sqd[statement.id] === option.value ? 'is-selected' : ''}`}
                            >
                              <input
                                required
                                type="radio"
                                name={statement.id}
                                value={option.value}
                                aria-label={`${statement.id.toUpperCase()} ${option.value} ${option.label}`}
                                checked={
                                  draft.sqd[statement.id] === option.value
                                }
                                onChange={() =>
                                  patch({
                                    sqd: {
                                      ...draft.sqd,
                                      [statement.id]: option.value,
                                    },
                                  })
                                }
                              />
                              <span
                                className="iso-mobile-score"
                                aria-hidden="true"
                              >
                                {option.value}
                              </span>
                            </label>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="iso-field-hint iso-low-rating-note">
                  If you rate any statement 1, 2 or 3, you can explain your
                  experience in the next step.
                </p>
              </SectionCard>
            ) : null}

            {step === 4 ? (
              <>
                <Options
                  title="Overall satisfaction"
                  legend="Overall satisfaction * (1 = Poor, 5 = Excellent)"
                  description="Thinking about your complete experience, how satisfied are you?"
                  name="overall"
                  scale="overall"
                  options={[1, 2, 3, 4, 5].map((value) => ({
                    id: String(value),
                    label: `${value}${value === 1 ? ' — Poor' : value === 5 ? ' — Excellent' : ''}`,
                  }))}
                  value={String(draft.sqd.sqd0 ?? '')}
                  onChange={(value) =>
                    patch({ sqd: { ...draft.sqd, sqd0: Number(value) } })
                  }
                />
                <Options
                  title="Recommendation"
                  legend="How likely would you recommend our services to others? *"
                  description="How likely would you recommend our services to others?"
                  name="recommend"
                  scale="recommend"
                  options={Array.from({ length: 10 }, (_, i) => ({
                    id: String(i + 1),
                    label: String(i + 1),
                  }))}
                  value={String(draft.recommendScore ?? '')}
                  onChange={(value) => patch({ recommendScore: Number(value) })}
                >
                  <p className="iso-recommend-categories">
                    <span data-tone="detractor">
                      <i />
                      1–6 = Detractor
                    </span>
                    <span data-tone="passive">
                      <i />
                      7–8 = Passive
                    </span>
                    <span data-tone="promoter">
                      <i />
                      9–10 = Promoter
                    </span>
                    {group ? (
                      <strong aria-live="polite">
                        Your selection: {group}
                      </strong>
                    ) : null}
                  </p>
                </Options>
                <SectionCard title="Comments & suggestions" aside="Optional">
                  {hasLowCsfRating(draft) ? (
                    <Field label="You rated one or more statements 1–3. Please explain so we can improve (optional).">
                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={draft.lowRatingReason ?? ''}
                        placeholder="Tell us what we could have done better"
                        onChange={(event) =>
                          patch({ lowRatingReason: event.target.value })
                        }
                      />
                    </Field>
                  ) : null}
                  <Field label="Comments / suggestions (optional)">
                    <textarea
                      rows={4}
                      maxLength={2000}
                      value={draft.comments}
                      placeholder="Share any suggestions on how we can improve our services"
                      onChange={(event) =>
                        patch({ comments: event.target.value })
                      }
                    />
                    <small className="iso-field-counter">
                      {draft.comments.length}/2,000
                    </small>
                  </Field>
                </SectionCard>
              </>
            ) : null}
          </fieldset>

          {error ? (
            <p
              ref={alert}
              tabIndex={-1}
              className="public-form-error iso-form-error"
              role="alert"
            >
              {error}
            </p>
          ) : null}
          {step === 5 ? (
            <section className="iso-form-card iso-complete" aria-live="polite">
              <div className="iso-complete-icon" aria-hidden="true">
                ✓
              </div>
              <h3>Thank you!</h3>
              <p className="public-form-lead">
                Your feedback has been recorded.
                <br />
                We appreciate you helping us improve our services.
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
                  ? 'Saving…'
                  : step === 4
                    ? attempted.current
                      ? 'Retry submission'
                      : 'Submit response'
                    : 'Next'}
                {!submitting ? <span aria-hidden="true">→</span> : null}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  )
}

function formatSurveyDate(value: string): string {
  const date = new Date(`${value}T12:00:00+08:00`)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-PH', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'Asia/Manila',
      })
}

function SectionCard({
  title,
  subtitle,
  aside,
  className = '',
  children,
}: {
  title: string
  subtitle?: string
  aside?: string
  className?: string
  children: ReactNode
}) {
  return (
    <section className={`iso-form-card ${className}`}>
      <div className="iso-card-heading">
        <h3>{title}</h3>
        <span className="iso-card-rule" />
        {aside ? <span className="iso-card-aside">{aside}</span> : null}
      </div>
      {subtitle ? <p className="iso-card-description">{subtitle}</p> : null}
      {children}
    </section>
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
  title,
  legend,
  name,
  options,
  value,
  onChange,
  disabled,
  inline,
  embedded,
  description,
  scale,
  children,
}: {
  title?: string
  legend: string
  name: string
  options: readonly { id: string; label: string; disabled?: boolean }[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  inline?: boolean
  embedded?: boolean
  description?: string
  scale?: 'overall' | 'recommend'
  children?: ReactNode
}) {
  return (
    <div
      className={
        embedded ? 'iso-embedded-options' : 'iso-form-card iso-question-card'
      }
    >
      {!embedded ? (
        <div className="iso-card-heading">
          <span className="iso-card-title">{title ?? legend}</span>
          <span className="iso-card-rule" />
        </div>
      ) : null}
      <fieldset disabled={disabled} className="iso-choice-group">
        <legend className={!embedded ? 'sr-only' : undefined}>{legend}</legend>
        {description ? (
          <p className="iso-card-description">{description}</p>
        ) : null}
        <div
          className={
            scale
              ? `iso-score-options iso-score-${scale}`
              : inline
                ? 'iso-choice-options iso-choice-inline'
                : 'iso-choice-options'
          }
        >
          {options.map((option) => (
            <label
              key={option.id}
              className={`${value === option.id ? 'is-selected' : ''} ${option.disabled ? 'is-disabled' : ''}`}
            >
              <input
                required
                type="radio"
                name={name}
                value={option.id}
                disabled={option.disabled}
                className={scale ? 'iso-score-input' : ''}
                checked={value === option.id}
                onChange={() => onChange(option.id)}
              />
              {scale ? (
                <>
                  <span aria-hidden="true">
                    {scale === 'recommend'
                      ? option.id.padStart(2, '0')
                      : option.id}
                  </span>
                  <span className="sr-only">{option.label}</span>
                </>
              ) : (
                <span>{option.label}</span>
              )}
            </label>
          ))}
        </div>
        {scale ? (
          <div className="iso-scale-endpoints">
            <span>{scale === 'overall' ? '1 — Poor' : '01 — Not likely'}</span>
            <span>
              {scale === 'overall' ? '5 — Excellent' : '10 — Extremely likely'}
            </span>
          </div>
        ) : null}
        {children}
      </fieldset>
    </div>
  )
}
