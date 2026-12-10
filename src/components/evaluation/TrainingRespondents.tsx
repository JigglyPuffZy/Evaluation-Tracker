import { useMemo, useState } from 'react'
import type { TrainingCsfResponse } from '../../lib/feedbackFormDb'
import { getRowOverallAverage } from '../../lib/evaluationRow'
import { PublicCsfWizard } from '../feedback/PublicCsfWizard'
import { PublicEvaluationWizard } from '../feedback/PublicEvaluationWizard'
import { ResponsePrintButton } from '../feedback/ResponsePrintButton'
import type { PublicFeedbackForm } from '../../types/feedbackForm'
import type { EvaluationRow } from '../../types/evaluation'

type Respondent = {
  key: string
  name: string
  when: string
  evaluation: EvaluationRow | null
  csf: TrainingCsfResponse | null
}

function normalizeName(value: string | undefined): string {
  return (value ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
}

function digits(value: string | undefined): string {
  return (value ?? '').replace(/\D/g, '')
}

/** Pairs each evaluation with the CSF of the same person: by shared token, else by name + contact. */
function buildRespondents(rows: EvaluationRow[], csfs: TrainingCsfResponse[]): Respondent[] {
  const used = new Set<string>()
  const byToken = new Map<string, TrainingCsfResponse>()
  for (const csf of csfs) {
    const token = csf.response.respondentToken
    if (token) {
      byToken.set(token, csf)
    }
  }

  const respondents: Respondent[] = rows.map((row, index) => {
    let match: TrainingCsfResponse | null = null

    if (row.respondent_token) {
      match = byToken.get(row.respondent_token) ?? null
    }
    if (!match) {
      const name = normalizeName(row.evaluator_name)
      if (name) {
        match =
          csfs.find((csf) => {
            if (used.has(csf.id) || csf.response.respondentToken) {
              return false
            }
            if (normalizeName(csf.response.name) !== name) {
              return false
            }
            const a = digits(row.contact_number)
            const b = digits(csf.response.contactNo)
            return !a || !b || a === b
          }) ?? null
      }
    }
    if (match) {
      used.add(match.id)
    }

    return {
      key: row.id || `row-${index}`,
      name: row.evaluator_name.trim(),
      when: row.submitted_at || row.training_date,
      evaluation: row,
      csf: match,
    }
  })

  for (const csf of csfs) {
    if (!used.has(csf.id)) {
      respondents.push({
        key: `csf-${csf.id}`,
        name: (csf.response.name ?? '').trim(),
        when: csf.submittedAt,
        evaluation: null,
        csf,
      })
    }
  }

  return respondents.sort((a, b) => b.when.localeCompare(a.when))
}

function formatWhen(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }
  return value.length > 10
    ? date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : date.toLocaleDateString(undefined, { dateStyle: 'medium' })
}

type TrainingRespondentsProps = {
  trainingTitle: string
  rows: EvaluationRow[]
  csfs: TrainingCsfResponse[]
  csfError: string
}

export function TrainingRespondents({
  trainingTitle,
  rows,
  csfs,
  csfError,
}: TrainingRespondentsProps) {
  const [openKey, setOpenKey] = useState<string | null>(null)

  const respondents = useMemo(() => buildRespondents(rows, csfs), [rows, csfs])
  const withBoth = respondents.filter((item) => item.evaluation && item.csf).length

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {respondents.length} respondent{respondents.length === 1 ? '' : 's'} · {withBoth} answered
        both the evaluation and the CSF.
      </p>
      {csfError ? (
        <p className="text-xs text-warn" role="alert">
          CSF responses could not be loaded: {csfError}
        </p>
      ) : null}

      <ul className="space-y-2">
        {respondents.map((item) => {
          const open = openKey === item.key
          return (
            <li key={item.key} className="rounded-xl border border-line/70 bg-surface/40">
              <button
                type="button"
                onClick={() => setOpenKey(open ? null : item.key)}
                className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left"
                aria-expanded={open}
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-ink">
                    {item.name || 'Anonymous'}
                  </span>
                  <span className="block text-xs text-muted">{formatWhen(item.when)}</span>
                </span>
                <span className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  {item.evaluation ? (
                    <span className="rounded-full bg-accent-soft px-2.5 py-1 text-accent-deep">
                      Evaluation · {getRowOverallAverage(item.evaluation).toFixed(1)}/4
                    </span>
                  ) : (
                    <span className="rounded-full bg-warn-soft px-2.5 py-1 text-warn">
                      No evaluation
                    </span>
                  )}
                  {item.csf ? (
                    <span className="rounded-full bg-good-soft px-2.5 py-1 text-good">CSF ✓</span>
                  ) : (
                    <span className="rounded-full bg-surface px-2.5 py-1 text-muted">No CSF</span>
                  )}
                  <span aria-hidden="true">{open ? '▲' : '▼'}</span>
                </span>
              </button>

              {open ? (
                <div className="respondent-pair border-t border-line/60 p-3 sm:p-4">
                  <div className="respondent-col">
                    <p className="respondent-col-title">Training evaluation</p>
                    {item.evaluation ? (
                      <div className="mb-3">
                        <ResponsePrintButton title="Print evaluation">
                          <PublicEvaluationWizard form={asForm('training_evaluation', trainingTitle, item.evaluation)} initial={item.evaluation} readOnly />
                        </ResponsePrintButton>
                      </div>
                    ) : null}
                    {item.evaluation ? (
                      <div className="respondent-form">
                        <PublicEvaluationWizard
                          form={asForm('training_evaluation', trainingTitle, item.evaluation)}
                          initial={item.evaluation}
                          readOnly
                        />
                      </div>
                    ) : (
                      <p className="text-sm text-muted">This person did not answer the evaluation.</p>
                    )}
                  </div>
                  <div className="respondent-col">
                    <p className="respondent-col-title">Customer satisfaction (CSF)</p>
                    {item.csf ? (
                      <div className="mb-3">
                        <ResponsePrintButton title="Print CSF">
                          <PublicCsfWizard form={asForm('csf', trainingTitle, item.evaluation, item.csf.response.responseDate)} initial={item.csf.response} readOnly />
                        </ResponsePrintButton>
                      </div>
                    ) : null}
                    {item.csf ? (
                      <div className="respondent-form">
                        <PublicCsfWizard
                          form={asForm(
                            'csf',
                            trainingTitle,
                            item.evaluation,
                            item.csf.response.responseDate,
                          )}
                          initial={item.csf.response}
                          readOnly
                        />
                      </div>
                    ) : (
                      <p className="text-sm text-muted">This person did not answer the CSF.</p>
                    )}
                  </div>
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function asForm(
  formType: 'training_evaluation' | 'csf',
  trainingTitle: string,
  row: EvaluationRow | null,
  date?: string,
): PublicFeedbackForm {
  return {
    id: 'view',
    slug: 'view',
    formType,
    trainingTitle,
    venue: row?.venue ?? '',
    trainingDate: row?.training_date ?? date ?? '',
    welcomeMessage: '',
    sectionConfig: {},
  }
}
