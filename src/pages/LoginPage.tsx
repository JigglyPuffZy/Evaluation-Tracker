import { Navigate, useSearchParams } from 'react-router-dom'

/**
 * Old `/login` links. The survey and staff sign-in both live on the landing
 * page now, so this only forwards visitors to the right view there.
 */
export function LoginPage() {
  const [params] = useSearchParams()

  if (params.get('view') === 'survey') {
    const survey = params.get('survey') === 'iso17025' ? 'iso17025' : 'iso9001'
    return <Navigate to={`/welcome?survey=${survey}`} replace />
  }

  return <Navigate to="/welcome?signin=1" replace />
}
