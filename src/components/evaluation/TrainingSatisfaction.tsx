import { useMemo } from 'react'
import {
  Icons,
  KpiCard,
  MeterBar,
  formatScore,
  toneFor,
  toneSoft,
  toneText,
} from '../feedback/csfUi'
import { computeCsfFormStats } from '../../lib/computeCsfFormStats'
import type { TrainingCsfResponse } from '../../lib/feedbackFormDb'
import { CSF_SQD_STATEMENTS } from '../../types/csfForm'

/** Customer satisfaction (CSF) scores for one training, shown next to its evaluation results. */
export function TrainingSatisfaction({ csfs }: { csfs: TrainingCsfResponse[] }) {
  const stats = useMemo(() => computeCsfFormStats(csfs.map((item) => item.response)), [csfs])

  if (stats.responseCount === 0) {
    return (
      <p className="text-sm text-muted">
        No CSF responses for this training yet. They appear here once participants answer the CSF
        from the link.
      </p>
    )
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="CSF responses"
          value={String(stats.responseCount)}
          caption="Completed CSF forms"
          icon={Icons.users}
        />
        <KpiCard
          label="Service quality (SQD)"
          value={formatScore(stats.avgSqd)}
          unit="/ 5"
          ratio={stats.avgSqd != null ? stats.avgSqd / 5 : null}
          tone={toneFor(stats.avgSqd)}
          caption="Average of SQD1–SQD8"
          icon={Icons.star}
        />
        <KpiCard
          label="Overall satisfaction"
          value={formatScore(stats.avgOverall)}
          unit="/ 5"
          ratio={stats.avgOverall != null ? stats.avgOverall / 5 : null}
          tone={toneFor(stats.avgOverall)}
          caption="Average overall rating"
          icon={Icons.smile}
        />
        <KpiCard
          label="Likely to recommend"
          value={formatScore(stats.avgNps, 1)}
          unit="/ 10"
          ratio={stats.avgNps != null ? stats.avgNps / 10 : null}
          tone={toneFor(stats.avgNps, 10)}
          caption="Average recommendation score"
          icon={Icons.thumb}
        />
      </div>

      <ul className="divide-y divide-line/60 rounded-xl bg-surface/40 px-4">
        {CSF_SQD_STATEMENTS.map((statement) => {
          const avg = stats.sqdByStatement[statement.id]
          const tone = toneFor(avg)
          return (
            <li
              key={statement.id}
              className="grid gap-x-4 gap-y-2 py-3 sm:grid-cols-[3.5rem_minmax(0,1fr)_5rem] sm:items-center"
            >
              <span
                className={[
                  'inline-flex h-7 w-fit items-center justify-center rounded-md px-2 text-[11px] font-bold tracking-wide',
                  toneSoft(tone),
                ].join(' ')}
              >
                {statement.id.toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="text-sm leading-snug text-ink">{statement.label}</p>
                <MeterBar ratio={avg != null ? avg / 5 : null} tone={tone} className="mt-2" />
              </div>
              <p className={['text-sm font-bold tabular-nums sm:text-right', toneText(tone)].join(' ')}>
                {avg != null ? avg.toFixed(2) : 'No data'}
                {avg != null ? <span className="ml-0.5 text-xs font-medium text-muted">/5</span> : null}
              </p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
