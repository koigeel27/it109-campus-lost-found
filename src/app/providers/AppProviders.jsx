import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from '../../features/auth/index.js'
import { ToastProvider } from '../../shared/ui/Toast.jsx'

export function AppProviders({ children }) {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>{children}</ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
