import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { StaffSignInPanel } from '../components/auth/StaffSignInPanel'
import { LandingSurvey } from '../components/feedback/LandingSurvey'
import '../public-feedback.css'
import { useAuth } from '../context/AuthContext'
import { CsfFace } from '../components/feedback/CsfFace'
import { BrandLogo } from '../components/ui/BrandLogo'
import { fetchLandingStats, type LandingStats } from '../lib/feedbackFormDb'
import '../welcome.css'

const OFFICE_SURVEY = '/welcome?survey=iso9001'
const LAB_SURVEY = '/welcome?survey=iso17025'

type StatsState =
  | { status: 'loading' }
  | { status: 'ready'; stats: LandingStats }
  | { status: 'unavailable' }

const STATS_REFRESH_MS = 60_000

/** Loads aggregate statistics and quietly refreshes them while the page is open. */
function useLandingStats(): StatsState {
  const [state, setState] = useState<StatsState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const stats = await fetchLandingStats()
        if (!cancelled) setState({ status: 'ready', stats })
      } catch {
        // Keep showing earlier numbers if a refresh fails.
        if (!cancelled) {
          setState((prev) =>
            prev.status === 'ready' ? prev : { status: 'unavailable' },
          )
        }
      }
    }
    void load()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, STATS_REFRESH_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  return state
}

function formatNumber(value: number, decimals = 0) {
  return value.toLocaleString('en-PH', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="wl-arrow">
      <path
        d="M5 12h14m-6-6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function OfficeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 20V6a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v14M14 10h5a1 1 0 0 1 1 1v9M3 20h18M8 9h2M8 13h2M8 17h2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function LabIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9 3h6M10 3v6l-5.2 9a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9V3M7.5 15h9"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function StepIcon({ kind }: { kind: 'choose' | 'answer' | 'improve' }) {
  const paths = {
    choose: 'M4 7h16M4 12h10M4 17h6',
    answer: 'M5 12.5l4.5 4.5L19 7.5',
    improve: 'M4 18l5-6 4 3 7-9M15 6h5v5',
  } as const
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d={paths[kind]}
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

type WallCard = {
  survey: 'ISO 9001' | 'ISO 17025'
  text: string
  face: number
  label: string
  accent?: boolean
}

const WALL: WallCard[][] = [
  [
    { survey: 'ISO 9001', text: 'The staff were courteous and ready to help.', face: 5, label: 'Strongly agree', accent: true },
    { survey: 'ISO 9001', text: 'I spent a reasonable amount of time on my transaction.', face: 4, label: 'Agree' },
    { survey: 'ISO 17025', text: 'Test results were delivered on the agreed date.', face: 4, label: 'Agree' },
    { survey: 'ISO 9001', text: 'The steps I needed to do were easy and simple.', face: 5, label: 'Strongly agree' },
  ],
  [
    { survey: 'ISO 9001', text: 'I was treated fairly by the office.', face: 5, label: 'Strongly agree' },
    { survey: 'ISO 17025', text: 'The laboratory explained the results clearly.', face: 5, label: 'Strongly agree', accent: true },
    { survey: 'ISO 9001', text: 'The office followed the transaction requirements.', face: 3, label: 'Neutral' },
    { survey: 'ISO 9001', text: 'I got what I needed from the office.', face: 4, label: 'Agree' },
  ],
  [
    { survey: 'ISO 9001', text: 'Information about the service was easy to find.', face: 4, label: 'Agree' },
    { survey: 'ISO 9001', text: 'I paid a reasonable amount of fees.', face: 5, label: 'Strongly agree' },
    { survey: 'ISO 17025', text: 'Samples were handled with care.', face: 5, label: 'Strongly agree' },
    { survey: 'ISO 9001', text: 'I feel the office kept my information secure.', face: 4, label: 'Agree', accent: true },
  ],
]

function WallCardView({ card }: { card: WallCard }) {
  return (
    <div className={`wlh-card ${card.accent ? 'is-accent' : ''}`}>
      <div className="wlh-card-top">
        <span className="wlh-chip">{card.survey}</span>
        <span className="wlh-dots" />
      </div>
      <p>{card.text}</p>
      <div className="wlh-card-foot">
        <span className="wlh-face">
          <CsfFace value={card.face} size={22} />
        </span>
        <span className="wlh-answer">{card.label}</span>
        <span className="wlh-scale">
          {[1, 2, 3, 4, 5].map((dot) => (
            <i key={dot} className={dot <= card.face ? 'is-on' : ''} />
          ))}
        </span>
      </div>
    </div>
  )
}

const HEADLINE = ['Your', 'feedback', 'shapes', 'how', 'we'] as const
/** Rating faces that drift around the hero like reaction emoji. */
const FLOATING_FACES = [
  { face: 5, left: 44, top: 15, size: 58, style: 'solid', delay: 0, dur: 7, mobile: true },
  { face: 4, left: 3, top: 86, size: 46, style: 'glass', delay: -2, dur: 8, mobile: false },
  { face: 5, left: 56, top: 89, size: 64, style: 'blue', delay: -4, dur: 9, mobile: true },
  { face: 3, left: 31, top: 11, size: 38, style: 'glass', delay: -1, dur: 6.5, mobile: false },
  { face: 4, left: 95, top: 16, size: 52, style: 'blue', delay: -3, dur: 8.5, mobile: true },
  { face: 5, left: 91, top: 84, size: 48, style: 'solid', delay: -5, dur: 7.5, mobile: false },
  { face: 4, left: 40, top: 92, size: 36, style: 'glass', delay: -6, dur: 6, mobile: false },
  { face: 5, left: 74, top: 6, size: 40, style: 'glass', delay: -2.5, dur: 7, mobile: false },
] as const

const STARS =Array.from({ length: 30 }, (_, i) => ({
  left: (i * 37 + 7) % 100,
  top: (i * 53 + 11) % 88,
  delay: (i % 9) * 0.55,
  size: i % 4 === 0 ? 3 : 2,
}))

const SURVEY_CHOICES = [
  {
    to: OFFICE_SURVEY,
    tag: 'ISO 9001',
    title: 'Office services',
    body: 'Trainings, technical assistance, programs and front-desk services.',
    scale: 'Faces rating scale',
    icon: 'office',
  },
  {
    to: LAB_SURVEY,
    tag: 'ISO 17025',
    title: 'Laboratory services',
    body: 'Testing and calibration services from the regional laboratory.',
    scale: 'Importance rating scale',
    icon: 'lab',
  },
] as const

/** Modal that lets a client pick which survey to answer. */
function SurveyChooser({ onClose }: { onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.querySelector<HTMLElement>('a, button')?.focus()

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (event.key !== 'Tab' || !panelRef.current) return
      const focusable = panelRef.current.querySelectorAll<HTMLElement>('a, button')
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [onClose])

  return (
    <div className="wlm" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={panelRef}
        className="wlm-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wlm-title"
      >
        <button type="button" className="wlm-close" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <span className="wlm-kicker">Give feedback</span>
        <h2 id="wlm-title">Which service did you use?</h2>
        <p className="wlm-sub">
          Pick the survey that matches your visit. It takes about 3 minutes.
        </p>
        <div className="wlm-options">
          {SURVEY_CHOICES.map((choice, index) => (
            <Link
              key={choice.tag}
              to={choice.to}
              onClick={onClose}
              className="wlm-option"
              style={{ '--d': index } as CSSProperties}
            >
              <span className="wlm-option-icon">
                {choice.icon === 'office' ? <OfficeIcon /> : <LabIcon />}
              </span>
              <span className="wlm-option-text">
                <span className="wlm-option-tag">{choice.tag}</span>
                <strong>{choice.title}</strong>
                <span>{choice.body}</span>
                <small>{choice.scale} · Comments welcome</small>
              </span>
              <span className="wlm-option-go" aria-hidden="true">
                <Arrow />
              </span>
            </Link>
          ))}
        </div>
        <p className="wlm-foot">Your consent is asked before anything is sent.</p>
      </div>
    </div>
  )
}

export function WelcomePage() {
  const [scrolled, setScrolled] = useState(false)
  const [chooserOpen, setChooserOpen] = useState(false)
  const [params, setParams] = useSearchParams()
  const { isAuthenticated } = useAuth()
  const signingIn = params.get('signin') === '1'
  const surveyParam = params.get('survey')
  const surveyType =
    surveyParam === 'iso9001' || surveyParam === 'iso17025' ? surveyParam : null
  const mode = signingIn ? 'signin' : surveyType ? 'survey' : 'home'

  // Each mode change starts at the top of the page.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [mode])

  function openSignIn() {
    setParams({ signin: '1' })
  }
  function closeSignIn() {
    setParams({})
  }
  function giveFeedback() {
    closeSignIn()
    setChooserOpen(true)
  }

  function trackHeroGlow(event: PointerEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--hx', `${event.clientX - box.left}px`)
    event.currentTarget.style.setProperty('--hy', `${event.clientY - box.top}px`)
  }
  const statsState = useLandingStats()

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 12)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  if (signingIn && isAuthenticated) {
    return <Navigate to="/" replace />
  }

  return (
    <div className="wl">
      {chooserOpen && <SurveyChooser onClose={() => setChooserOpen(false)} />}
      <header className={`wl-header ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="wl-header-inner">
          <Link to="/welcome" className="wl-brand" aria-label="DOST RO2 home">
            <BrandLogo size="lg" withBackground />
            <span className="wl-brand-text">
              <strong>DOST RO2</strong>
              <span>Customer Satisfaction Measurement</span>
            </span>
          </Link>
          <nav className="wl-nav" aria-label="Primary">
            {mode === 'survey' ? (
              <div className="wl-switch" role="group" aria-label="Survey type">
                <Link
                  to={OFFICE_SURVEY}
                  aria-current={surveyType === 'iso9001' ? 'page' : undefined}
                >
                  <OfficeIcon />
                  ISO 9001
                </Link>
                <Link
                  to={LAB_SURVEY}
                  aria-current={surveyType === 'iso17025' ? 'page' : undefined}
                >
                  <LabIcon />
                  ISO 17025
                </Link>
              </div>
            ) : null}
            {isAuthenticated ? (
              <Link to="/" className="wl-nav-cta">
                Open dashboard
              </Link>
            ) : signingIn ? (
              <button type="button" className="wl-nav-cta" onClick={giveFeedback}>
                Give feedback
              </button>
            ) : mode === 'survey' ? (
              <Link to="/welcome" className="wl-nav-cta wl-nav-home">
                Home
              </Link>
            ) : (
              <button type="button" className="wl-nav-cta" onClick={openSignIn}>
                Staff sign in
              </button>
            )}
          </nav>
        </div>
      </header>

      <main>
        <section className={`wlh ${mode === 'home' ? '' : `is-away is-${mode}`}`} onPointerMove={trackHeroGlow}>
          <div className="wlh-bg" aria-hidden="true">
            <span className="wlh-glow wlh-glow-a" />
            <span className="wlh-glow wlh-glow-b" />
            <span className="wlh-grid" />
            {STARS.map((star, index) => (
              <span
                key={index}
                className="wlh-star"
                style={{
                  left: `${star.left}%`,
                  top: `${star.top}%`,
                  width: star.size,
                  height: star.size,
                  animationDelay: `${star.delay}s`,
                }}
              />
            ))}
            <span className="wlh-spot" />
          </div>

          <div className="wlh-emojis" aria-hidden="true">
            {FLOATING_FACES.map((item, index) => (
              <span
                key={index}
                className={`wlh-emoji is-${item.style} ${item.mobile ? '' : 'is-desktop'} ${item.left < 10 || item.left > 90 ? 'is-edge' : ''}`}
                style={
                  {
                    left: `${item.left}%`,
                    top: `${item.top}%`,
                    '--s': `${item.size}px`,
                    '--delay': `${item.delay}s`,
                    '--dur': `${item.dur}s`,
                    '--i': index,
                  } as CSSProperties
                }
              >
                <span className="wlh-emoji-in">
                  <CsfFace value={item.face} size={Math.round(item.size * 0.62)} />
                </span>
              </span>
            ))}
          </div>

          <div className="wlh-stack">
          <div className="wlh-inner" inert={mode !== 'home'} aria-hidden={mode !== 'home'}>
            <div className="wlh-copy">
              <span className="wlh-eyebrow">
                <span className="wlh-eyebrow-dot" />
                Department of Science and Technology · Region II
              </span>
              <h1 className="wl-title wlh-title">
                {HEADLINE.map((word, index) => (
                  <span key={word}>
                    <span
                      className="wl-word"
                      style={{ '--d': index } as CSSProperties}
                    >
                      {word}
                    </span>{' '}
                  </span>
                ))}
                <span
                  className="wl-word wlh-gradient"
                  style={{ '--d': HEADLINE.length } as CSSProperties}
                >
                  serve you.
                </span>
              </h1>
              <p className="wlh-lead">
                Tell DOST Regional Office No. II how we did. A short, simple
                survey helps us keep our services fast, fair and of the quality
                you deserve.
              </p>
              <div className="wlh-actions">
                <button
                  type="button"
                  className="wlh-btn wlh-btn-primary"
                  onClick={() => setChooserOpen(true)}
                  aria-haspopup="dialog"
                >
                  Choose a survey
                  <Arrow />
                </button>
              </div>
              <div className="wlh-proof">
                <span className="wlh-proof-faces" aria-hidden="true">
                  {[3, 4, 5].map((value) => (
                    <span key={value}>
                      <CsfFace value={value} size={20} />
                    </span>
                  ))}
                </span>
                <span>
                  {statsState.status === 'ready' && statsState.stats.total > 0 ? (
                    <>
                      <strong>{formatNumber(statsState.stats.total)}</strong>{' '}
                      responses collected so far
                    </>
                  ) : (
                    <>
                      <strong>About 3 minutes</strong> · any device · consent
                      first
                    </>
                  )}
                </span>
              </div>
            </div>

            <div className="wlh-stage" aria-hidden="true">
              <div className="wlh-wall">
                {WALL.map((column, columnIndex) => (
                  <div key={columnIndex} className={`wlh-col wlh-col-${columnIndex}`}>
                    <div className="wlh-track">
                      {[...column, ...column].map((card, cardIndex) => (
                        <WallCardView key={cardIndex} card={card} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="wlh-badge">
                <span className="wlh-badge-icon">
                  <StepIcon kind="answer" />
                </span>
                <span>
                  <strong>Every response counts</strong>
                  <small>Reviewed by DOST RO2 staff</small>
                </span>
              </div>
            </div>
          </div>

          {surveyType ? (
            <div className="wlv" key={surveyType}>
              <LandingSurvey />
            </div>
          ) : null}

          <StaffSignInPanel
            active={signingIn}
            onBack={closeSignIn}
            onGiveFeedback={giveFeedback}
            daily={statsState.status === 'ready' ? statsState.stats.daily : null}
          />
          </div>
        </section>

      </main>
    </div>
  )
}
