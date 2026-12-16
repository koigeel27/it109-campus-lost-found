import { Navigate, Route, Routes } from 'react-router-dom'
import { AdminPage } from '../../features/admin/index.js'
import { AuditPanel } from '../../features/admin/components/AuditPanel.jsx'
import { ClaimReview } from '../../features/admin/components/ClaimReview.jsx'
import { ItemReview } from '../../features/admin/components/ItemReview.jsx'
import { UserManager } from '../../features/admin/components/UserManager.jsx'
import { ProfilePage } from '../../features/accounts/index.js'
import { LoginPage, ResetPasswordPage } from '../../features/auth/index.js'
import { ClaimsPage } from '../../features/claims/index.js'
import { IntegrationsPage } from '../../features/integrations/index.js'
import { ItemDetailPage, ItemsPage } from '../../features/items/index.js'
import { StatusPage } from '../../features/status/index.js'
import { AppShell } from '../layout/AppShell.jsx'
import { RequireAdmin, RequireAuth } from './guards.jsx'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<ItemsPage />} />
          <Route path="/items/:id" element={<ItemDetailPage />} />
          <Route path="/claims" element={<ClaimsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<AdminPage />}>
              <Route index element={<Navigate to="items" replace />} />
              <Route path="items" element={<ItemReview />} />
              <Route path="claims" element={<ClaimReview />} />
              <Route path="users" element={<UserManager />} />
              <Route path="audit" element={<AuditPanel />} />
              <Route path="integrations" element={<IntegrationsPage />} />
              <Route path="status" element={<StatusPage />} />
            </Route>
            <Route path="/integrations" element={<Navigate to="/admin/integrations" replace />} />
            <Route path="/status" element={<Navigate to="/admin/status" replace />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
