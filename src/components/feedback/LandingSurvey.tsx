import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchLandingFeedbackForm } from '../../lib/feedbackFormDb'
import type { PublicFeedbackForm } from '../../types/feedbackForm'
import { PublicCsfWizard } from './PublicCsfWizard'
import { PublicLabWizard } from './PublicLabWizard'

export function LandingSurvey() {
  const [params] = useSearchParams()
  const [form, setForm] = useState<PublicFeedbackForm | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setFailed(false)
    void fetchLandingFeedbackForm()
      .then((result) => {
        if (cancelled) return
        setForm(result?.formType === 'csf' ? result : null)
        setFailed(!result || result.formType !== 'csf')
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  if (loading || failed || !form) {
    return (
      <main className="public-form-shell landing-survey-status">
        <div className="public-form-card">
          {loading ? (
            <p role="status" className="public-form-muted">
              Loading survey…
            </p>
          ) : (
            <>
              <h1 className="public-form-title">
                Survey temporarily unavailable
              </h1>
              <p className="public-form-lead" role="alert">
                We couldn’t load the questionnaire. Please try again shortly.
              </p>
              <button
                type="button"
                className="public-form-btn public-form-btn-primary"
                onClick={() => setAttempt((current) => current + 1)}
              >
                Try again
              </button>
            </>
          )}
        </div>
      </main>
    )
  }

  return params.get('survey') === 'iso17025' ? (
    <PublicLabWizard key={`${form.id}-lab`} form={form} />
  ) : (
    <PublicCsfWizard key={form.id} form={form} />
  )
}
