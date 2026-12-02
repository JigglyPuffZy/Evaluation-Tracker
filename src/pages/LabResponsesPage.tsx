import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { Section } from '../components/ui/Section'
import {
  fetchFeedbackForms,
  fetchLabResponses,
  type LabResponse,
} from '../lib/feedbackFormDb'
import { LAB_CRITERIA } from '../lib/labSurvey'

export function LabResponsesPage() {
  const { formId } = useParams<{ formId: string }>()
  const [responses, setResponses] = useState<LabResponse[]>([])
  const [title, setTitle] = useState('Laboratory survey')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const average = (values: (number | null)[]) => {
    const numbers = values.filter(
      (value): value is number => typeof value === 'number',
    )
    return numbers.length
      ? (
          numbers.reduce((sum, value) => sum + value, 0) / numbers.length
        ).toFixed(2)
      : '—'
  }
  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      try {
        const forms = await fetchFeedbackForms()
        const form = forms.find(
          (item) => item.id === formId && item.formType === 'csf',
        )
        if (!form) throw new Error('Laboratory survey form not found.')
        const rows = await fetchLabResponses(form.id)
        if (!cancelled) {
          setTitle(form.trainingTitle)
          setResponses(rows)
        }
      } catch (error) {
        if (!cancelled)
          setError(
            error instanceof Error
              ? error.message
              : 'Could not load laboratory responses.',
          )
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [formId])
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        eyebrow="ISO 17025 laboratory responses"
        description="Laboratory responses are stored separately from ISO 9001 feedback."
        action={
          <Link to="/forms" className="text-sm text-accent">
            Back to Forms
          </Link>
        }
      />
      {loading ? (
        <p>Loading laboratory responses…</p>
      ) : error ? (
        <p role="alert" className="text-warn">
          {error}
        </p>
      ) : (
        <Section
          title={`${responses.length} laboratory response${responses.length === 1 ? '' : 's'}`}
        >
          {responses.length ? (
            <div className="mb-6 overflow-x-auto">
              <h2 className="font-semibold">Aggregate ratings</h2>
              <table className="mt-3 w-full text-left text-sm">
                <caption className="sr-only">
                  Average laboratory ratings, scale 1–5
                </caption>
                <thead>
                  <tr>
                    <th>Criterion</th>
                    <th>Average satisfaction</th>
                    <th>Average importance</th>
                  </tr>
                </thead>
                <tbody>
                  {LAB_CRITERIA.map(({ id, label }) => (
                    <tr key={id}>
                      <th className="py-2">{label}</th>
                      <td>
                        {average(
                          responses.map((row) => row.response.satisfaction[id]),
                        )}
                        /5
                      </td>
                      <td>
                        {average(
                          responses.map((row) => row.response.importance[id]),
                        )}
                        /5
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {!responses.length ? (
            <p className="text-muted">No ISO 17025 responses yet.</p>
          ) : (
            <ul className="space-y-4">
              {responses.map(({ id, response, submitted_at }) => (
                <li key={id} className="rounded-xl border border-line p-4">
                  <details>
                    <summary className="cursor-pointer font-semibold">
                      {response.name || 'Anonymous'} · {response.laboratory} ·{' '}
                      {new Date(submitted_at).toLocaleString()}
                    </summary>
                    <div className="mt-3 space-y-3 text-sm">
                      <p>
                        {response.surveyTitle} · {response.surveyVersion}
                      </p>
                      <p>
                        Company: {response.companyName || 'Not provided'} ·
                        Business: {response.natureOfBusiness || 'Not provided'}
                        {response.businessOther
                          ? ` — ${response.businessOther}`
                          : ''}{' '}
                        · Market: {response.marketType || 'Not provided'}
                      </p>
                      <p>Services: {response.services.join(', ')}</p>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead>
                            <tr>
                              <th>Criterion</th>
                              <th>Satisfaction</th>
                              <th>Importance</th>
                            </tr>
                          </thead>
                          <tbody>
                            {LAB_CRITERIA.map(({ id, label }) => (
                              <tr key={id}>
                                <th className="py-2">{label}</th>
                                <td>{response.satisfaction[id]}/5</td>
                                <td>
                                  {response.importance[id]}/5 —{' '}
                                  {
                                    response.importanceLabels?.[
                                      Number(response.importance[id]) - 1
                                    ]
                                  }
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p>
                        Overall perception: {response.overallPerception}/5 ·
                        Recommendation: {response.recommendScore}/10
                      </p>
                      <p className="whitespace-pre-wrap">
                        Comments: {response.comments || 'None'}
                      </p>
                      <p>
                        Consent recorded:{' '}
                        {new Date(
                          response.privacy.consentedAt,
                        ).toLocaleString()}
                      </p>
                      <p className="text-muted">
                        {response.privacy.noticeText}
                      </p>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
    </div>
  )
}
