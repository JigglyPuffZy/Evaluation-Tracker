import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { fetchPublicFeedbackForm } from '../../lib/feedbackFormDb'
import { BrandLogo } from '../ui/BrandLogo'

const FORM_CODE = /^[a-z0-9][a-z0-9-]{0,80}$/

export function SurveyEntry() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const laboratory = params.get('survey') === 'iso17025'
  const [link, setLink] = useState('')
  const [error, setError] = useState('')
  const [opening, setOpening] = useState(false)

  async function openSurvey(event: FormEvent) {
    event.preventDefault()
    if (opening) return
    setError('')
    const value = link.trim()
    let slug = value
    let next = ''
    if (!FORM_CODE.test(slug)) {
      try {
        const url = new URL(value, window.location.origin)
        slug =
          url.pathname.match(/^\/f\/([a-z0-9][a-z0-9-]{0,80})\/?$/)?.[1] ?? ''
        next = url.searchParams.get('then') ?? ''
      } catch {
        slug = ''
      }
    }
    if (!FORM_CODE.test(slug)) {
      setError('Enter the survey link or form code provided by DOST RO2.')
      return
    }
    setOpening(true)
    try {
      let form = await fetchPublicFeedbackForm(slug)
      if (form?.formType === 'training_evaluation' && FORM_CODE.test(next)) {
        slug = next
        form = await fetchPublicFeedbackForm(slug)
      }
      if (!form || form.formType !== 'csf') {
        setError(
          'This customer satisfaction survey is unavailable. Check the link with the office that provided it.',
        )
        return
      }
      navigate(`/f/${slug}?survey=${laboratory ? 'iso17025' : 'iso9001'}`)
    } catch {
      setError(
        'We could not open the survey. Your link is preserved; please try again.',
      )
    } finally {
      setOpening(false)
    }
  }

  return (
    <main className="public-form-shell survey-entry">
      <div className="public-form-card">
        <div className="survey-entry-heading">
          <BrandLogo size="md" withBackground />
          <span className="public-form-kicker">
            {laboratory
              ? 'ISO 17025 · Laboratory services'
              : 'ISO 9001 · Office services'}
          </span>
        </div>
        <h1 className="public-form-title">Share your experience.</h1>
        <p className="public-form-lead">
          Your feedback helps DOST RO2 improve{' '}
          {laboratory ? 'laboratory testing and calibration' : 'office'}{' '}
          services.
        </p>
        <form onSubmit={openSurvey} className="public-form-grid" noValidate>
          <label className="public-form-field survey-entry-field">
            <span>Survey link or form code</span>
            <input
              value={link}
              onChange={(event) => {
                setLink(event.target.value)
                setError('')
              }}
              placeholder="Paste the link provided by DOST RO2"
              autoComplete="off"
              required
              disabled={opening}
            />
          </label>
          {error ? (
            <p role="alert" className="public-form-error survey-entry-field">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            className="public-form-btn public-form-btn-primary survey-entry-field"
            disabled={opening}
          >
            {opening ? 'Opening survey…' : 'Open survey'}
            <span aria-hidden="true"> →</span>
          </button>
        </form>
        <p className="public-form-muted">
          Choose ISO 9001 for office services or ISO 17025 for laboratory
          services. No staff account is needed to answer a published survey.
        </p>
      </div>
    </main>
  )
}
