import { useEffect, useState, type FormEvent } from 'react'
import type { PublicFeedbackForm } from '../../types/feedbackForm'
import {
  CSF_CC1_OPTIONS,
  CSF_CC1_QUESTION,
  CSF_CC2_OPTIONS,
  CSF_CC2_QUESTION,
  CSF_CC3_OPTIONS,
  CSF_CC3_QUESTION,
  CSF_CLIENT_CLASSIFICATIONS,
  CSF_FORM_DOC,
  CSF_OVERALL_KEY,
  CSF_OVERALL_SCALE,
  CSF_RECOMMEND_COLORS,
  CSF_SQD_SCALE,
  CSF_SQD_STATEMENTS,
  createEmptyCsfDraft,
  type CsfSubmissionDraft,
} from '../../types/csfForm'
import { submitPublicCsfForm } from '../../lib/feedbackFormDb'
import { BrandLogo } from '../ui/BrandLogo'
import { CsfFace } from './CsfFace'

type PublicCsfWizardProps = {
  form: PublicFeedbackForm
  /** Show the form inside the admin page without saving a response. */
  preview?: boolean
  /** Show an already submitted response (staff view): filled in, not editable. */
  initial?: CsfSubmissionDraft
  readOnly?: boolean
}

function toggleListItem(list: string[], item: string): string[] {
  return list.includes(item)
    ? list.filter((value) => value !== item)
    : [...list, item]
}

/**
 * Single-page replica of DOST RO2 QMS 06-F03 (Customer Satisfaction Feedback, Rev. 7).
 * Layout, wording and field order follow the paper form.
 */
export function CsfPaperForm({
  form,
  preview = false,
  initial,
  readOnly = false,
}: PublicCsfWizardProps) {
  const [draft, setDraft] = useState<CsfSubmissionDraft>(() => {
    const empty = createEmptyCsfDraft(form.trainingDate)
    if (initial) {
      return { ...empty, ...initial, sqd: { ...empty.sqd, ...initial.sqd } }
    }
    // ?r=<token> comes from the evaluation that was just submitted (combined link).
    const token = new URLSearchParams(window.location.search).get('r') ?? ''
    return /^[0-9a-f-]{16,64}$/i.test(token)
      ? { ...empty, respondentToken: token }
      : empty
  })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  // ?print=1 opens the browser print dialog straight away (used by the "Print form" button).
  useEffect(() => {
    if (
      readOnly ||
      new URLSearchParams(window.location.search).get('print') !== '1'
    ) {
      return
    }
    const timer = window.setTimeout(() => window.print(), 600)
    return () => window.clearTimeout(timer)
  }, [readOnly])

  function patch(partial: Partial<CsfSubmissionDraft>) {
    setDraft((current) => ({ ...current, ...partial }))
  }

  function setCc1(value: string) {
    // Paper rule: option 4 means "Answer N/A on CC2 and CC3".
    if (value === 'cc1_d') {
      patch({ cc1: value, cc2: 'cc2_na', cc3: 'cc3_na' })
    } else {
      patch({ cc1: value })
    }
  }

  function validate(): string {
    if (!draft.responseDate) return 'Please enter the date.'
    if (!draft.clientType)
      return 'Please select Client Type (Internal or External).'
    if (!draft.cc1) return 'Please answer CC1.'
    if (!draft.cc2) return 'Please answer CC2.'
    if (!draft.cc3) return 'Please answer CC3.'
    if (CSF_SQD_STATEMENTS.some((item) => draft.sqd[item.id] == null)) {
      return 'Please rate every SQD statement (SQD1–SQD8).'
    }
    const lowRated = CSF_SQD_STATEMENTS.some((item) => {
      const value = draft.sqd[item.id]
      return typeof value === 'number' && value <= 3
    })
    if (lowRated && !draft.comments.trim()) {
      return 'You rated 1, 2 or 3 on an SQD statement. Please tell us the reason.'
    }
    if (draft.sqd[CSF_OVERALL_KEY] == null)
      return 'Please select your Overall Satisfaction (1–5).'
    if (draft.recommendScore == null) {
      return 'Please select how likely you are to recommend us (01–10).'
    }
    return ''
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const message = validate()
    if (message) {
      setError(message)
      return
    }
    if (preview) {
      setError('Preview only. Share the link to collect real responses.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      await submitPublicCsfForm(form.slug, draft)
      setDone(true)
      window.scrollTo({ top: 0 })
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Could not submit form.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <div className="public-form-shell csf-form-shell">
        <div className="public-form-card csf-form-card public-form-success">
          <div className="public-form-success-icon" aria-hidden="true">
            ✓
          </div>
          <h1 className="csf-form-hero-title">{CSF_FORM_DOC.thanks}</h1>
          <p className="public-form-lead">
            Your customer satisfaction feedback has been received. This helps
            DOST RO2 serve you better.
          </p>
        </div>
      </div>
    )
  }

  const ratingOf = (id: string) => draft.sqd[id]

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
        className={['csf-paper', readOnly ? 'csf-readonly' : ''].join(' ')}
        onSubmit={handleSubmit}
        noValidate
      >
        <fieldset disabled={readOnly} className="csf-fieldset">
          <header className="csf-paper-head">
            <div className="csf-paper-office">
              <BrandLogo
                size="sm"
                withBackground
                className="h-10 w-10 shrink-0"
              />
              <div>
                <p>{CSF_FORM_DOC.office}</p>
                <p>{CSF_FORM_DOC.region}</p>
                <p>{CSF_FORM_DOC.city}</p>
              </div>
            </div>
            <div className="csf-paper-docid">
              <p>{CSF_FORM_DOC.code}</p>
              <p>{CSF_FORM_DOC.revision}</p>
              <p>{CSF_FORM_DOC.revisionDate}</p>
            </div>
          </header>

          <h1 className="csf-paper-title">{CSF_FORM_DOC.title}</h1>
          <p className="csf-paper-intro">{CSF_FORM_DOC.intro}</p>
          {form.welcomeMessage ? (
            <p className="csf-paper-welcome">{form.welcomeMessage}</p>
          ) : null}

          <section className="csf-paper-block csf-info">
            <div className="csf-info-left">
              <label className="csf-line">
                <b>Name</b>
                <input
                  value={draft.name}
                  onChange={(e) => patch({ name: e.target.value })}
                  placeholder="(optional)"
                />
              </label>
              <label className="csf-line">
                <b>Age</b>
                <input
                  inputMode="numeric"
                  value={draft.age}
                  onChange={(e) => patch({ age: e.target.value })}
                />
              </label>
              <label className="csf-line">
                <b>Contact No.</b>
                <input
                  inputMode="tel"
                  value={draft.contactNo}
                  onChange={(e) => patch({ contactNo: e.target.value })}
                  placeholder="09"
                />
              </label>
              <div className="csf-line">
                <b>Sex</b>
                <span className="csf-inline-options">
                  <Check
                    type="radio"
                    name="sex"
                    checked={draft.sex === 'male'}
                    onChange={() => patch({ sex: 'male' })}
                    label="Male"
                  />
                  <Check
                    type="radio"
                    name="sex"
                    checked={draft.sex === 'female'}
                    onChange={() => patch({ sex: 'female' })}
                    label="Female"
                  />
                </span>
              </div>
              <label className="csf-line">
                <b>Address</b>
                <input
                  value={draft.address}
                  onChange={(e) => patch({ address: e.target.value })}
                />
              </label>
            </div>

            <div className="csf-info-mid">
              <label className="csf-line">
                <b>Date:</b>
                <input
                  type="date"
                  required
                  value={draft.responseDate}
                  onChange={(e) => patch({ responseDate: e.target.value })}
                />
              </label>
              <p className="csf-sub">
                <b>Client Classification:</b>
              </p>
              <div className="csf-class-grid">
                {[
                  ...CSF_CLIENT_CLASSIFICATIONS,
                  ...(draft.clientClassifications.includes('Internal')
                    ? ['Internal']
                    : []),
                ].map((item) => (
                  <Check
                    key={item}
                    type="checkbox"
                    checked={draft.clientClassifications.includes(item)}
                    onChange={() =>
                      patch({
                        clientClassifications: toggleListItem(
                          draft.clientClassifications,
                          item,
                        ),
                      })
                    }
                    label={item === 'Others' ? 'Others:' : item}
                  />
                ))}
              </div>
              {draft.clientClassifications.includes('Others') ? (
                <input
                  className="csf-others-input"
                  aria-label="Others (specify)"
                  value={draft.classificationOther}
                  onChange={(e) =>
                    patch({ classificationOther: e.target.value })
                  }
                />
              ) : null}
            </div>

            <div className="csf-info-right">
              <p className="csf-sub">
                <b>Client Type:</b>
              </p>
              <Check
                type="radio"
                name="clientType"
                checked={draft.clientType === 'internal'}
                onChange={() => patch({ clientType: 'internal' })}
                label="Internal"
              />
              <Check
                type="radio"
                name="clientType"
                checked={draft.clientType === 'external'}
                onChange={() => patch({ clientType: 'external' })}
                label="External"
              />
            </div>
          </section>

          <section className="csf-paper-block">
            <p className="csf-instr">
              <b>INSTRUCTIONS:</b> {CSF_FORM_DOC.ccInstructions}
            </p>

            <p className="csf-q">CC1: {CSF_CC1_QUESTION}</p>
            <div className="csf-opts csf-opts-col">
              {CSF_CC1_OPTIONS.map((o) => (
                <Check
                  key={o.id}
                  type="radio"
                  name="cc1"
                  checked={draft.cc1 === o.id}
                  onChange={() => setCc1(o.id)}
                  label={o.label}
                />
              ))}
            </div>

            <p className="csf-q">CC2: {CSF_CC2_QUESTION}</p>
            <div className="csf-opts csf-opts-grid3">
              {CSF_CC2_OPTIONS.map((o) => (
                <Check
                  key={o.id}
                  type="radio"
                  name="cc2"
                  checked={draft.cc2 === o.id}
                  onChange={() => patch({ cc2: o.id })}
                  label={o.label}
                />
              ))}
            </div>

            <p className="csf-q">CC3: {CSF_CC3_QUESTION}</p>
            <div className="csf-opts csf-opts-grid2">
              {CSF_CC3_OPTIONS.map((o) => (
                <Check
                  key={o.id}
                  type="radio"
                  name="cc3"
                  checked={draft.cc3 === o.id}
                  onChange={() => patch({ cc3: o.id })}
                  label={o.label}
                />
              ))}
            </div>
          </section>

          <section className="csf-paper-block">
            <div className="csf-provider">
              <label className="csf-line">
                <b>DOST 02 Office/Unit Provider:</b>
                <input
                  value={draft.officeUnit}
                  onChange={(e) => patch({ officeUnit: e.target.value })}
                />
              </label>
              <label className="csf-line">
                <b>DOST 02 Employee Name:</b>
                <input
                  value={draft.employeeName}
                  onChange={(e) => patch({ employeeName: e.target.value })}
                />
              </label>
            </div>
            <label className="csf-line csf-purpose">
              <b>Purpose of your visit:</b>
              <input
                value={draft.purposeOfVisit}
                onChange={(e) => patch({ purposeOfVisit: e.target.value })}
              />
            </label>
          </section>

          <section className="csf-paper-block">
            <p className="csf-instr">
              <b>INSTRUCTIONS:</b> {CSF_FORM_DOC.sqdInstructions}
            </p>
            <p className="csf-legend">{CSF_FORM_DOC.sqdLegend}</p>

            <div
              className="csf-table"
              role="table"
              aria-label="Service quality dimensions"
            >
              <div className="csf-table-head" role="row">
                <div className="csf-table-title" role="columnheader">
                  STATEMENT/S
                </div>
                {CSF_SQD_SCALE.map((s) => (
                  <div
                    key={s.value}
                    className="csf-table-col"
                    role="columnheader"
                    title={s.label}
                  >
                    <CsfFace value={s.value} size={28} />
                    <b>{s.value}</b>
                  </div>
                ))}
              </div>
              {CSF_SQD_STATEMENTS.map((statement) => (
                <div
                  key={statement.id}
                  className="csf-table-row"
                  role="radiogroup"
                  aria-label={statement.label}
                >
                  <div className="csf-table-text" role="cell">
                    <b>{statement.id.toUpperCase()}.</b> {statement.label}
                  </div>
                  {CSF_SQD_SCALE.map((s) => (
                    <label
                      key={s.value}
                      className={[
                        'csf-table-cell',
                        ratingOf(statement.id) === s.value
                          ? 'csf-table-cell-on'
                          : '',
                      ].join(' ')}
                    >
                      <input
                        type="radio"
                        className="sr-only"
                        name={statement.id}
                        aria-label={`${statement.id.toUpperCase()} ${s.value} ${s.label}`}
                        checked={ratingOf(statement.id) === s.value}
                        onChange={() =>
                          patch({
                            sqd: { ...draft.sqd, [statement.id]: s.value },
                          })
                        }
                      />
                      <span aria-hidden="true">
                        {ratingOf(statement.id) === s.value ? '✓' : ''}
                      </span>
                    </label>
                  ))}
                </div>
              ))}
            </div>

            <p className="csf-q csf-reason-q">
              <b>{CSF_FORM_DOC.lowRatingPrompt}</b>
            </p>
            <textarea
              className="csf-reason"
              rows={4}
              value={
                readOnly && draft.lowRatingReason
                  ? `${draft.lowRatingReason}\n\nComments / suggestions: ${draft.comments}`
                  : draft.comments
              }
              onChange={(e) => patch({ comments: e.target.value })}
              aria-label="Reason for a rating of 1, 2 or 3"
            />
          </section>

          <section className="csf-paper-block">
            <p className="csf-overall-head">
              <b>{CSF_FORM_DOC.title}</b>
            </p>
            <p className="csf-q">
              <b>{CSF_FORM_DOC.overallPrompt}</b>
            </p>
            <div
              className="csf-overall"
              role="radiogroup"
              aria-label="Overall satisfaction"
            >
              {CSF_OVERALL_SCALE.map((s) => {
                const selected = draft.sqd[CSF_OVERALL_KEY] === s.value
                return (
                  <label
                    key={s.value}
                    className={[
                      'csf-overall-cell',
                      selected ? 'csf-overall-cell-on' : '',
                    ].join(' ')}
                    style={{ color: s.color }}
                  >
                    <input
                      type="radio"
                      className="sr-only"
                      name="overall"
                      checked={selected}
                      onChange={() =>
                        patch({
                          sqd: { ...draft.sqd, [CSF_OVERALL_KEY]: s.value },
                        })
                      }
                    />
                    <b>{s.value}</b>
                    <span>{s.label}</span>
                  </label>
                )
              })}
            </div>

            <p className="csf-q">
              <b>{CSF_FORM_DOC.recommendPrompt}</b>
            </p>
            <div
              className="csf-recommend"
              role="radiogroup"
              aria-label="Likelihood to recommend"
            >
              {Array.from({ length: 10 }, (_, index) => {
                const score = index + 1
                const selected = draft.recommendScore === score
                return (
                  <label
                    key={score}
                    className={[
                      'csf-recommend-cell',
                      selected ? 'csf-recommend-cell-on' : '',
                    ].join(' ')}
                    style={{ color: CSF_RECOMMEND_COLORS[index] }}
                  >
                    <input
                      type="radio"
                      className="sr-only"
                      name="recommend"
                      checked={selected}
                      onChange={() => patch({ recommendScore: score })}
                    />
                    {String(score).padStart(2, '0')}
                  </label>
                )
              })}
            </div>
          </section>

          {readOnly && draft.privacyConsent ? (
            <section className="csf-paper-block">
              <p className="csf-q">
                <b>Privacy consent recorded</b>
                {draft.privacy?.consentedAt
                  ? ` · ${new Date(draft.privacy.consentedAt).toLocaleString()}`
                  : ''}
              </p>
              <p>{draft.privacy?.noticeText}</p>
            </section>
          ) : null}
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
              {submitting ? 'Submitting…' : 'Submit feedback'}
            </button>
          </div>
        )}
        <p className="csf-paper-thanks">{CSF_FORM_DOC.thanks}</p>
      </form>
    </div>
  )
}

function Check({
  type,
  name,
  checked,
  onChange,
  label,
}: {
  type: 'radio' | 'checkbox'
  name?: string
  checked: boolean
  onChange: () => void
  label: string
}) {
  return (
    <label className="csf-check">
      <input type={type} name={name} checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  )
}
