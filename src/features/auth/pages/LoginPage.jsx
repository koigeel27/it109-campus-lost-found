import { Navigate } from 'react-router-dom'
import { isConfigured } from '../../../lib/env.js'
import { useAuth } from '../context/AuthContext.jsx'
import { LoginForm } from '../components/LoginForm.jsx'

export function LoginPage() {
  const { user } = useAuth()
  if (user) return <Navigate to="/dashboard" replace />
  return (
    <main className="card">
      <h1>Campus Lost &amp; Found</h1>
      {!isConfigured && <p className="message">Setup needed: copy .env.example to .env and add your Supabase values.</p>}
      <LoginForm />
    </main>
  )
}
