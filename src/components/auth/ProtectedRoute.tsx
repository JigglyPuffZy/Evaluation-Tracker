import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

function AuthLoadingScreen() {
  return (
    <div className="app-atmosphere flex min-h-svh items-center justify-center">
      <p className="text-sm font-medium text-muted">Loading…</p>
    </div>
  )
}

export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return <AuthLoadingScreen />
  }

  if (!isAuthenticated) {
    // Visitors on the bare root see the public landing page; deep links
    // into the admin area still go straight to the staff sign-in.
    const target = location.pathname === '/' ? '/welcome' : '/login'
    return <Navigate to={target} replace />
  }

  return <Outlet />
}

export function GuestRoute() {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return <AuthLoadingScreen />
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
