import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { BrandLogo } from '../ui/BrandLogo'

type DailyCount = { day: string; count: number }

const WORKSPACE_FEATURES = [
  { label: 'Live graphs', path: 'M4 18V6m0 12h16M8 18v-6m4 6V9m4 9v-4' },
  { label: 'PDF reports', path: 'M8 4h6l4 4v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm6 0v4h4M9 13h6M9 17h4' },
  { label: 'Smart import', path: 'M12 16V4m0 0 4 4m-4-4-4 4M4 17v1a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1' },
  { label: 'Role-based access', path: 'M12 3 4 7v5c0 4.4 3.4 8.5 8 10 4.6-1.5 8-5.6 8-10V7l-8-4Z' },
] as const

function Spinner() {
  return (
    <svg className="wls-spinner" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

/**
 * Staff sign-in shown inside the landing page. It replaces the hero copy
 * in place, so the background and floating faces carry over.
 */
export function StaffSignInPanel({
  active,
  onBack,
  onGiveFeedback,
  daily,
}: {
  active: boolean
  onBack: () => void
  onGiveFeedback: () => void
  daily: DailyCount[] | null
}) {
  const navigate = useNavigate()
  const { login, resetPassword } = useAuth()
  const emailRef = useRef<HTMLInputElement>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isResetting, setIsResetting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [shake, setShake] = useState(false)

  useEffect(() => {
    if (!active) return
    const timer = window.setTimeout(() => emailRef.current?.focus(), 450)
    return () => window.clearTimeout(timer)
  }, [active])

  function fail(message: string) {
    setError(message)
    setShake(true)
  }

  async function handleForgotPassword() {
    setError('')
    setNotice('')
    if (!email.trim()) {
      fail('Enter your email first, then choose Forgot password.')
      emailRef.current?.focus()
      return
    }
    setIsResetting(true)
    try {
      await resetPassword(email.trim())
      setNotice('Password reset link sent. Check your inbox and spam folder.')
    } catch (caught) {
      fail(caught instanceof Error ? caught.message : 'Could not send the reset email.')
    } finally {
      setIsResetting(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!email.trim() || !password.trim()) {
      fail('Enter your email and password to continue.')
      return
    }
    setIsSubmitting(true)
    try {
      await login(email.trim(), password)
      navigate('/', { replace: true })
    } catch (caught) {
      fail(caught instanceof Error ? caught.message : 'Sign in failed.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const week = daily && daily.length > 0 ? daily.slice(-7) : null
  const weekTotal = week ? week.reduce((sum, item) => sum + item.count, 0) : 0
  const weekMax = week ? Math.max(1, ...week.map((item) => item.count)) : 1

  return (
    <div className="wls" inert={!active} aria-hidden={!active}>
      <div className={`wls-card ${shake ? 'is-shaking' : ''}`} onAnimationEnd={() => setShake(false)}>
        <aside className="wls-side">
          <span className="wls-side-glow" aria-hidden="true" />
          <div className="wls-side-brand">
            <span className="wls-side-logo">
              <BrandLogo size="lg" withBackground />
            </span>
            <span>
              <strong>DOST RO2</strong>
              <small>Staff workspace</small>
            </span>
          </div>

          <div className="wls-side-copy">
            <h2>
              Welcome <span>back.</span>
            </h2>
            <p>
              See every response, live graphs and reports for DOST Region II
              services in one place.
            </p>
          </div>

          {week && weekTotal > 0 ? (
            <div className="wls-chart" aria-label={`${weekTotal} responses in the last 7 days`}>
              <div className="wls-chart-head">
                <span>Last 7 days</span>
                <strong>{weekTotal.toLocaleString()} responses</strong>
              </div>
              <div className="wls-bars" aria-hidden="true">
                {week.map((item, index) => (
                  <span
                    key={item.day}
                    style={
                      {
                        '--h': `${Math.max(6, (item.count / weekMax) * 100)}%`,
                        '--i': index,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
            </div>
          ) : null}

          <ul className="wls-features">
            {WORKSPACE_FEATURES.map((feature, index) => (
              <li key={feature.label} style={{ '--i': index } as CSSProperties}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={feature.path} />
                </svg>
                {feature.label}
              </li>
            ))}
          </ul>
        </aside>

        <form className="wls-form" onSubmit={handleSubmit} noValidate>
          <button type="button" className="wls-back" onClick={onBack}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M12.5 4.5 7 10l5.5 5.5" />
            </svg>
            Back to home
          </button>

          <span className="wls-kicker">Staff sign in</span>
          <h1 className="wls-title">Sign in to your dashboard</h1>
          <p className="wls-sub">Use the account given to you by DOST RO2.</p>

          <label className="wls-field">
            <span>Email</span>
            <span className="wls-input">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-9Z" />
                <path d="m5 8 7 5 7-5" />
              </svg>
              <input
                ref={emailRef}
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                placeholder="you@dost.gov.ph"
              />
            </span>
          </label>

          <label className="wls-field">
            <span>Password</span>
            <span className="wls-input">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              </svg>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="Enter your password"
              />
              <button
                type="button"
                className="wls-eye"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M2.5 12C4.3 8.3 7.8 6 12 6s7.7 2.3 9.5 6c-1.8 3.7-5.3 6-9.5 6s-7.7-2.3-9.5-6Z" />
                  <circle cx="12" cy="12" r="2.6" />
                  {showPassword ? null : <path d="M4 4l16 16" />}
                </svg>
              </button>
            </span>
          </label>

          <div className="wls-row">
            <button
              type="button"
              className="wls-link"
              onClick={() => void handleForgotPassword()}
              disabled={isResetting}
            >
              {isResetting ? 'Sending…' : 'Forgot password?'}
            </button>
          </div>

          <div aria-live="polite">
            {notice ? <p className="wls-notice">{notice}</p> : null}
            {error ? <p className="wls-error">{error}</p> : null}
          </div>

          <button type="submit" className="wls-submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Spinner />
                Signing in…
              </>
            ) : (
              <>
                Enter dashboard
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 10h11M10.5 5 15.5 10l-5 5" />
                </svg>
              </>
            )}
          </button>

          <p className="wls-foot">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M12 3 4 7v5c0 4.4 3.4 8.5 8 10 4.6-1.5 8-5.6 8-10V7l-8-4Z" />
            </svg>
            Authorized DOST RO2 personnel only
          </p>
          <p className="wls-alt">
            Not staff?{' '}
            <button type="button" onClick={onGiveFeedback}>
              Give feedback instead
            </button>
          </p>
        </form>
      </div>
    </div>
  )
}
