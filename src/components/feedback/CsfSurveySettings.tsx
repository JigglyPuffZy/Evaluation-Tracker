import { useState, type FormEvent } from 'react'
import { getCsfSurveySettings } from '../../lib/csfSurvey'
import { updateCsfSurveySettings } from '../../lib/feedbackFormDb'
import type { FeedbackFormRecord } from '../../types/feedbackForm'
import { Button } from '../ui/Button'

export function CsfSurveySettings({
  form,
  onSaved,
}: {
  form: FeedbackFormRecord
  onSaved: () => void
}) {
  const [settings, setSettings] = useState(() =>
    getCsfSurveySettings(form.sectionConfig),
  )
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      await updateCsfSurveySettings(form, settings)
      setMessage('CSF survey settings saved.')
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
        CSF privacy and optional fields
      </summary>
      <form className="mt-3 space-y-3" onSubmit={save}>
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          <label>
            Agency name
            <input
              className={inputClass}
              required
              maxLength={200}
              value={settings.agencyName}
              onChange={(e) =>
                setSettings({ ...settings, agencyName: e.target.value })
              }
            />
          </label>
          <label>
            DPO email (optional)
            <input
              className={inputClass}
              type="email"
              maxLength={254}
              value={settings.dpoEmail}
              onChange={(e) =>
                setSettings({ ...settings, dpoEmail: e.target.value })
              }
            />
          </label>
          <label>
            Retention period
            <input
              className={inputClass}
              required
              maxLength={200}
              value={settings.retentionPeriod}
              onChange={(e) =>
                setSettings({ ...settings, retentionPeriod: e.target.value })
              }
            />
          </label>
          <label>
            Data privacy notice
            <textarea
              className={inputClass}
              required
              rows={3}
              maxLength={4000}
              value={settings.privacyNotice}
              onChange={(e) =>
                setSettings({ ...settings, privacyNotice: e.target.value })
              }
            />
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={settings.contactEnabled}
              onChange={(e) =>
                setSettings({ ...settings, contactEnabled: e.target.checked })
              }
            />
            Enable optional contact number
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={settings.addressEnabled}
              onChange={(e) =>
                setSettings({ ...settings, addressEnabled: e.target.checked })
              }
            />
            Enable optional address
          </label>
        </fieldset>
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? 'Saving…' : 'Save CSF settings'}
        </Button>
        {message ? <p role="status">{message}</p> : null}
      </form>
    </details>
  )
}
