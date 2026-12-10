import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { FeedbackFormRecord } from '../../types/feedbackForm'
import type { EvaluationRow } from '../../types/evaluation'
import { fetchCsfResponsesForTraining, fetchLabResponses, type TrainingCsfResponse, type LabResponse } from '../../lib/feedbackFormDb'
import { PrintPreview } from './PrintPreview'
import { PublicEvaluationWizard } from './PublicEvaluationWizard'
import { CsfPaperForm } from './CsfPaperForm'
import { ResponseDetails } from './IsoResponseDetails'

type Props = { title: string; forms: FeedbackFormRecord[]; evaluations: EvaluationRow[] }

export function FormPrintButton(props: Props) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="inline-flex h-9 items-center gap-2 rounded-lg border border-accent/30 bg-card px-3 text-xs font-semibold text-accent hover:bg-accent/5" onClick={() => setOpen(true)}>
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 7V3h10v4M5 14H3V7h14v7h-2M5 11h10v6H5z" strokeLinejoin="round" /></svg>
      Print
    </button>
    {open ? createPortal(<FormPrintDialog {...props} onClose={() => setOpen(false)} />, document.body) : null}
  </>
}

function FormPrintDialog({ title, forms, evaluations, onClose }: Props & { onClose: () => void }) {
  const [type, setType] = useState<'evaluation' | 'csf' | ''>('')
  const [selected, setSelected] = useState('blank')
  const [csfs, setCsfs] = useState<TrainingCsfResponse[]>([])
  const [labs, setLabs] = useState<LabResponse[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [retry, setRetry] = useState(0)
  const evaluationForm = forms.find((form) => form.formType === 'training_evaluation')
  const csfForm = forms.find((form) => form.formType === 'csf')
  useEffect(() => {
    if (type !== 'csf') return
    let cancelled = false
    setLoading(true)
    setError('')
    void Promise.all([
      fetchCsfResponsesForTraining(title),
      Promise.all(forms.filter((form) => form.formType === 'csf').map((form) => fetchLabResponses(form.id))),
    ]).then(([office, laboratory]) => {
      if (!cancelled) { setCsfs(office); setLabs(laboratory.flat()) }
    }).catch((error: unknown) => {
      if (!cancelled) setError(error instanceof Error ? error.message : 'Could not load responses.')
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [type, title, forms, retry])
  const evaluation = evaluations.find((row, index) => `evaluation-${row.id || index}` === selected)
  const csf = csfs.find((row) => `csf-${row.id}` === selected)
  const lab = labs.find((row) => `lab-${row.id}` === selected)
  const form = type === 'evaluation' ? evaluationForm : csfForm
  const canPrint = Boolean(type && form && (selected === 'blank' || (type === 'evaluation' ? evaluation : !loading && !error && (csf || lab))))
  return <PrintPreview title="Print forms" onClose={onClose} canPrint={canPrint}>
    <div className="csf-noprint mb-5 rounded-xl border border-line bg-surface p-4 text-ink">
      <p className="font-semibold">{title}</p>
      <fieldset className="mt-4">
        <legend className="mb-2 text-sm font-medium">Which form would you like to print?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            { value: 'evaluation', label: 'Evaluation Form', available: Boolean(evaluationForm), detail: 'Training evaluation questionnaire' },
            { value: 'csf', label: 'CSF', available: Boolean(csfForm), detail: 'Customer Satisfaction Feedback' },
          ] as const).map((item) => <label key={item.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 ${type === item.value ? 'border-accent bg-accent/5' : 'border-line bg-card'} ${!item.available ? 'opacity-50' : ''}`}>
            <input type="radio" name="print-form-type" value={item.value} disabled={!item.available} checked={type === item.value} onChange={() => { setType(item.value); setSelected('blank') }} />
            <span><span className="block text-sm font-semibold">{item.label}</span><span className="mt-1 block text-xs text-muted">{item.available ? item.detail : 'No form available for this link'}</span></span>
          </label>)}
        </div>
      </fieldset>
      {type ? <label className="mt-4 block text-sm font-medium">
        Copy to print
        <select aria-label="Copy to print" className="mt-2 block w-full rounded-lg border border-line bg-card p-3 text-ink" value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="blank">Blank {type === 'evaluation' ? 'evaluation form' : 'CSF (ISO 9001)'}</option>
          {type === 'evaluation' ? evaluations.map((row, index) => <option key={row.id || index} value={`evaluation-${row.id || index}`}>{row.evaluator_name || 'Anonymous'} · {row.submitted_at || row.training_date}</option>) : <>
            {csfs.map((row) => <option key={row.id} value={`csf-${row.id}`}>ISO 9001 · {row.response.name || 'Anonymous'} · {new Date(row.submittedAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}</option>)}
            {labs.map((row) => <option key={row.id} value={`lab-${row.id}`}>ISO 17025 · {row.response.name || 'Anonymous'} · {new Date(row.submitted_at).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}</option>)}
          </>}
        </select>
      </label> : null}
      {loading ? <p role="status" className="mt-3 text-sm text-muted">Loading completed responses…</p> : null}
      {error ? <div className="mt-3 text-sm"><p role="alert" className="text-warn">Completed responses could not be loaded: {error}</p><button type="button" className="mt-2 text-accent underline" onClick={() => setRetry((value) => value + 1)}>Retry loading responses</button></div> : null}
    </div>
    {canPrint && form ? <div key={`${type}-${selected}`}>
      {type === 'evaluation' ? <PublicEvaluationWizard form={form} initial={evaluation} readOnly /> : lab ? <article className="p-5">
        <h1 className="text-xl font-bold">{lab.response.surveyTitle || 'Customer Satisfaction Feedback'}</h1>
        <p>ISO 17025 · {lab.response.name || 'Anonymous'} · {new Date(lab.submitted_at).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}</p>
        <ResponseDetails row={{ ...lab, survey: 'iso17025', feedback_form_id: form.id }} />
      </article> : <CsfPaperForm form={form} initial={csf?.response} readOnly />}
    </div> : <p className="csf-noprint py-10 text-center text-sm text-muted">Select Evaluation Form or CSF to see the print preview.</p>}
  </PrintPreview>
}
