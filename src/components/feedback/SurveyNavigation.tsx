import { Link, useSearchParams } from 'react-router-dom'
import { BrandLogo } from '../ui/BrandLogo'

export function SurveyNavigation({ landing = false }: { landing?: boolean }) {
  const [params] = useSearchParams()
  const laboratory = params.get('survey') === 'iso17025'
  const admin = landing && params.get('view') !== 'survey'

  function surveyLink(type: 'iso9001' | 'iso17025') {
    const next = new URLSearchParams(params)
    next.delete('print')
    next.set('survey', type)
    if (landing) next.set('view', 'survey')
    return `${landing ? '/login' : ''}?${next.toString()}`
  }

  return (
    <>
      <header className="survey-navigation">
        <div className="survey-navigation-inner">
          <Link
            to="/welcome"
            className="survey-navigation-brand"
            aria-label="DOST RO2 home"
          >
            <BrandLogo size="sm" withBackground />
            <div>
              <span className="survey-navigation-agency">DOST RO2</span>
              <span className="survey-navigation-name">
                Customer Satisfaction Measurement
              </span>
            </div>
          </Link>
          <div className="survey-navigation-controls">
            <nav
              aria-label="Survey type"
              className="survey-navigation-standards"
            >
              <Link
                to={surveyLink('iso9001')}
                aria-label="ISO 9001 · Office services"
                aria-current={!laboratory ? 'page' : undefined}
                className="survey-navigation-standard"
              >
                <NavigationIcon kind="office" />
                <span>ISO 9001</span>
              </Link>
              <Link
                to={surveyLink('iso17025')}
                aria-label="ISO 17025 · Laboratory services"
                aria-current={laboratory ? 'page' : undefined}
                className="survey-navigation-standard"
              >
                <NavigationIcon kind="laboratory" />
                <span>ISO 17025</span>
              </Link>
            </nav>
            <nav aria-label="Workspace" className="survey-navigation-workspace">
              <Link
                to={surveyLink(laboratory ? 'iso17025' : 'iso9001')}
                aria-current={!admin ? 'page' : undefined}
              >
                <NavigationIcon kind="survey" />
                <span>Survey</span>
              </Link>
              <Link
                to={
                  landing
                    ? `/login?survey=${laboratory ? 'iso17025' : 'iso9001'}`
                    : '/forms'
                }
                aria-current={admin ? 'page' : undefined}
              >
                <NavigationIcon kind="admin" />
                <span>Admin</span>
              </Link>
            </nav>
          </div>
        </div>
      </header>
      {!landing ? (
        <p className="survey-navigation-note">
          {laboratory ? 'Laboratory services' : 'Office services'}
          <span aria-hidden="true"> · </span>
          Switching surveys starts a new form. Responses are saved separately.
        </p>
      ) : null}
    </>
  )
}

function NavigationIcon({
  kind,
}: {
  kind: 'office' | 'laboratory' | 'survey' | 'admin'
}) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === 'office' ? (
        <>
          <path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M2 21h20M9 21v-4h6v4" />
          <path d="M8 7h1m6 0h1M8 11h1m6 0h1" />
        </>
      ) : null}
      {kind === 'laboratory' ? (
        <>
          <path d="M9 3h6m-5 0v7L4.5 19a1.3 1.3 0 0 0 1.1 2h12.8a1.3 1.3 0 0 0 1.1-2L14 10V3M8 14h8" />
          <path d="M10 17h.01M14 18h.01" />
        </>
      ) : null}
      {kind === 'survey' ? (
        <>
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <path d="M9 4V2h6v2M9 10l1.5 1.5L15 8M9 16h6" />
        </>
      ) : null}
      {kind === 'admin' ? (
        <>
          <path d="m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6l8-4Z" />
          <path d="m9 12 2 2 4-4" />
        </>
      ) : null}
    </svg>
  )
}
