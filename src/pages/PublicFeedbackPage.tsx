import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PublicCsfWizard } from '../components/feedback/PublicCsfWizard'
import { PublicLabWizard } from '../components/feedback/PublicLabWizard'
import { PublicEvaluationWizard } from '../components/feedback/PublicEvaluationWizard'
import { SurveyNavigation } from '../components/feedback/SurveyNavigation'
import { fetchPublicFeedbackForm } from '../lib/feedbackFormDb'
import type { PublicFeedbackForm } from '../types/feedbackForm'
import '../public-feedback.css'

export function PublicFeedbackPage() {
  const { slug } = useParams<{ slug: string }>()
  const [searchParams] = useSearchParams()
  // ?then=<slug> chains a second form (e.g. Evaluation -> CSF) after this one is submitted.
  const rawNext = searchParams.get('then') ?? ''
  const nextSlug =
    /^[a-z0-9][a-z0-9-]{0,80}$/.test(rawNext) && rawNext !== slug
      ? rawNext
      : undefined
  const [form, setForm] = useState<PublicFeedbackForm | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!slug) {
      setLoading(false)
      setError('Invalid form link.')
      return
    }

    let cancelled = false
    setLoading(true)
    setError('')

    void fetchPublicFeedbackForm(slug)
      .then((result) => {
        if (cancelled) {
          return
        }
        if (!result) {
          setError(
            'This form is unavailable. It may have been unpublished or removed.',
          )
          setForm(null)
          return
        }
        setForm(result)
      })
      .catch((fetchError) => {
        if (!cancelled) {
          setError(
            fetchError instanceof Error
              ? fetchError.message
              : 'Could not load this evaluation form.',
          )
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [slug])

  if (loading) {
    return (
      <div className="public-form-shell">
        <div className="public-form-card">
          <p className="public-form-muted">Loading evaluation form…</p>
        </div>
      </div>
    )
  }

  if (error || !form) {
    return (
      <div className="public-form-shell">
        <div className="public-form-card">
          <h1 className="public-form-title">Form not found</h1>
          <p className="public-form-lead">
            {error || 'This link is not valid.'}
          </p>
          <Link to="/login" className="public-form-link">
            Staff login
          </Link>
        </div>
      </div>
    )
  }

  if (form.formType === 'csf') {
    if (
      searchParams.get('print') === '1' &&
      searchParams.get('survey') !== 'iso17025'
    )
      return <PublicCsfWizard key={form.id} form={form} />
    const laboratory = searchParams.get('survey') === 'iso17025'
    return (
      <>
        <SurveyNavigation />
        {laboratory ? (
          <PublicLabWizard key={`${form.id}-lab`} form={form} />
        ) : (
          <PublicCsfWizard key={form.id} form={form} />
        )}
      </>
    )
  }

  return (
    <PublicEvaluationWizard key={form.id} form={form} nextSlug={nextSlug} />
  )
}
