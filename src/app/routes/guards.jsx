import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../features/auth/index.js'
import { Spinner } from '../../shared/ui/Feedback.jsx'

// Logged-out users go to the login page.
export function RequireAuth() {
  const { user, loading } = useAuth()
  if (loading) return <Spinner />
  return user ? <Outlet /> : <Navigate to="/login" replace />
}

// The screen is hidden for members. The services enforce the real rule on every call.
export function RequireAdmin() {
  const { isAdmin } = useAuth()
  return isAdmin ? <Outlet /> : <Navigate to="/dashboard" replace />
}
