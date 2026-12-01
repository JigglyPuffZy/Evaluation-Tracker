import { useEffect, useMemo, useState } from 'react'
import { fetchCsfResponsesForTraining, type TrainingCsfResponse } from '../../lib/feedbackFormDb'
import { getRowOverallAverage } from '../../lib/evaluationRow'
import {
  CSF_CC1_OPTIONS,
  CSF_CC2_OPTIONS,
  CSF_CC3_OPTIONS,
  CSF_OVERALL_KEY,
  CSF_SQD_STATEMENTS,
  type CsfSubmissionDraft,
} from '../../types/csfForm'
import {
  EVAL_FORM_PARTS,
  PART_VI_SECTION,
  RATING_FIELD_LABELS,
  type EvaluationRow,
} from '../../types/evaluation'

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

function optionLabel(options: readonly { id: string; label: string }[], id: string): string {
  return options.find((option) => option.id === id)?.label ?? (id || '—')
}

type TrainingRespondentsProps = {
  trainingTitle: string
  rows: EvaluationRow[]
}

export function TrainingRespondents({ trainingTitle, rows }: TrainingRespondentsProps) {
  const [csfs, setCsfs] = useState<TrainingCsfResponse[]>([])
  const [csfError, setCsfError] = useState('')
  const [openKey, setOpenKey] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setCsfError('')
    void fetchCsfResponsesForTraining(trainingTitle)
      .then((result) => {
        if (!cancelled) {
          setCsfs(result)
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setCsfs([])
          setCsfError(error instanceof Error ? error.message : 'Could not load CSF responses.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [trainingTitle])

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
                <div className="grid gap-4 border-t border-line/60 p-4 lg:grid-cols-2">
                  <EvaluationAnswers row={item.evaluation} />
                  <CsfAnswers csf={item.csf} />
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function EvaluationAnswers({ row }: { row: EvaluationRow | null }) {
  if (!row) {
    return <p className="text-sm text-muted">This person did not answer the training evaluation.</p>
  }
  return (
    <div className="min-w-0 space-y-3">
      <h4 className="text-xs font-bold uppercase tracking-wide text-accent">Training evaluation</h4>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted">Contact</dt>
        <dd className="text-ink">{row.contact_number || '—'}</dd>
        {row.speaker ? (
          <>
            <dt className="text-muted">Speaker</dt>
            <dd className="text-ink">{row.speaker}</dd>
          </>
        ) : null}
        <dt className="text-muted">Venue</dt>
        <dd className="text-ink">{row.venue || '—'}</dd>
      </dl>
      {EVAL_FORM_PARTS.map((part) => (
        <div key={part.id}>
          <p className="text-xs font-semibold text-ink">{part.title}</p>
          <ul className="mt-1 space-y-0.5">
            {part.groups.flatMap((group) => group.fields).map((key) => (
              <li key={key} className="flex items-start justify-between gap-3 text-xs">
                <span className="text-muted">{RATING_FIELD_LABELS[key]}</span>
                <span className="shrink-0 font-bold text-ink">{row[key]}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {PART_VI_SECTION.fields.map((field) => {
        const text = String(row[field.key as keyof EvaluationRow] ?? '').trim()
        return (
          <div key={field.key}>
            <p className="text-xs font-semibold text-ink">{field.label}</p>
            <p className="text-xs text-muted">{text || '—'}</p>
          </div>
        )
      })}
    </div>
  )
}

function CsfAnswers({ csf }: { csf: TrainingCsfResponse | null }) {
  if (!csf) {
    return <p className="text-sm text-muted">This person did not answer the CSF.</p>
  }
  const r: CsfSubmissionDraft = csf.response
  const overall = r.sqd?.[CSF_OVERALL_KEY]
  return (
    <div className="min-w-0 space-y-3">
      <h4 className="text-xs font-bold uppercase tracking-wide text-accent">
        Customer satisfaction (CSF)
      </h4>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted">Contact</dt>
        <dd className="text-ink">{r.contactNo || '—'}</dd>
        <dt className="text-muted">Age / Sex</dt>
        <dd className="text-ink">
          {r.age || '—'} / {r.sex || '—'}
        </dd>
        <dt className="text-muted">Client type</dt>
        <dd className="text-ink">
          {r.clientType || '—'}
          {r.clientClassifications?.length ? ` · ${r.clientClassifications.join(', ')}` : ''}
        </dd>
        <dt className="text-muted">Office / staff</dt>
        <dd className="text-ink">
          {[r.officeUnit, r.employeeName].filter(Boolean).join(' · ') || '—'}
        </dd>
        <dt className="text-muted">Purpose</dt>
        <dd className="text-ink">{r.purposeOfVisit || '—'}</dd>
      </dl>
      <div className="space-y-1 text-xs">
        <p>
          <span className="font-semibold text-ink">CC1: </span>
          <span className="text-muted">{optionLabel(CSF_CC1_OPTIONS, r.cc1)}</span>
        </p>
        <p>
          <span className="font-semibold text-ink">CC2: </span>
          <span className="text-muted">{optionLabel(CSF_CC2_OPTIONS, r.cc2)}</span>
        </p>
        <p>
          <span className="font-semibold text-ink">CC3: </span>
          <span className="text-muted">{optionLabel(CSF_CC3_OPTIONS, r.cc3)}</span>
        </p>
      </div>
      <ul className="space-y-0.5">
        {CSF_SQD_STATEMENTS.map((statement) => (
          <li key={statement.id} className="flex items-start justify-between gap-3 text-xs">
            <span className="text-muted">
              <b>{statement.id.toUpperCase()}</b> {statement.label}
            </span>
            <span className="shrink-0 font-bold text-ink">{String(r.sqd?.[statement.id] ?? '—')}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs">
        <span className="font-semibold text-ink">Overall satisfaction: </span>
        <span className="text-muted">{overall != null ? `${overall} / 5` : '—'}</span>
        <span className="font-semibold text-ink"> · Likely to recommend: </span>
        <span className="text-muted">{r.recommendScore ?? '—'} / 10</span>
      </p>
      {r.comments?.trim() ? (
        <div>
          <p className="text-xs font-semibold text-ink">Reason for low rating / comments</p>
          <p className="text-xs text-muted">{r.comments}</p>
        </div>
      ) : null}
    </div>
  )
}
