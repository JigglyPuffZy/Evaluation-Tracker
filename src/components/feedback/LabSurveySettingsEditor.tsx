import { useState, type FormEvent } from 'react'
import {
  getLabSurveySettings,
  validImportanceLabel,
  type LabSurveySettings,
} from '../../lib/labSurvey'
import { updateLabSurveySettings } from '../../lib/feedbackFormDb'
import type { FeedbackFormRecord } from '../../types/feedbackForm'
import { Button } from '../ui/Button'

const TEXT_SETTINGS = [
  { key: 'title', label: 'Survey title', max: 150 },
  { key: 'version', label: 'Survey version', max: 80 },
  { key: 'agencyName', label: 'Agency name', max: 200 },
  { key: 'purpose', label: 'Collection purpose', max: 1000 },
  { key: 'dpoEmail', label: 'DPO email (optional)', max: 254 },
  { key: 'retentionPeriod', label: 'Retention period', max: 200 },
] as const

export function LabSurveySettingsEditor({
  form,
  onSaved,
}: {
  form: FeedbackFormRecord
  onSaved: () => void
}) {
  const [settings, setSettings] = useState<LabSurveySettings>(() =>
    getLabSurveySettings(form.sectionConfig),
  )
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (
      TEXT_SETTINGS.some(
        ({ key }) => key !== 'dpoEmail' && !settings[key].trim(),
      ) ||
      settings.importanceLabels.some((label) => !validImportanceLabel(label))
    ) {
      setMessage(
        'Complete the settings and use importance labels of up to 80 characters, without satisfaction terms such as Excellent or Poor.',
      )
      return
    }
    setBusy(true)
    setMessage('')
    try {
      await updateLabSurveySettings(form, settings)
      setMessage('ISO 17025 settings saved.')
      onSaved()
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not save settings. Please retry.',
      )
    } finally {
      setBusy(false)
    }
  }
  const inputClass =
    'w-full rounded-lg border border-line bg-card p-2 text-sm text-ink'
  return (
    <details className="mt-3 rounded-xl border border-line p-3 text-sm">
      <summary className="cursor-pointer font-semibold text-ink">
        ISO 17025 title, privacy and importance scale
      </summary>
      <form className="mt-3 space-y-3" onSubmit={save}>
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          {TEXT_SETTINGS.map(({ key, label, max }) => (
            <label key={key}>
              {label}
              <input
                className={inputClass}
                type={key === 'dpoEmail' ? 'email' : 'text'}
                maxLength={max}
                required={key !== 'dpoEmail'}
                value={settings[key]}
                onChange={(e) =>
                  setSettings({ ...settings, [key]: e.target.value })
                }
              />
            </label>
          ))}
          <p className="text-muted sm:col-span-2">
            Importance labels describe importance, independently of service
            satisfaction.
          </p>
          {settings.importanceLabels.map((label, index) => (
            <label key={index}>
              Importance {index + 1}
              <input
                className={inputClass}
                required
                maxLength={80}
                value={label}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    importanceLabels: settings.importanceLabels.map(
                      (current, i) => (i === index ? e.target.value : current),
                    ),
                  })
                }
              />
            </label>
          ))}
        </fieldset>
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? 'Saving…' : 'Save ISO 17025 settings'}
        </Button>
        {message ? <p role="status">{message}</p> : null}
      </form>
    </details>
  )
}
