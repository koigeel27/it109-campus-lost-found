export const ROLES = { member: 'member', admin: 'admin' }

// Admin status is stored in app_metadata, which users cannot edit themselves.
export const roleOf = (user) => (user?.app_metadata?.role === ROLES.admin ? ROLES.admin : ROLES.member)

export const MIN_PASSWORD_LENGTH = 12

export function passwordProblems(password) {
  const problems = []
  if (!password || password.length < MIN_PASSWORD_LENGTH) problems.push(`Use at least ${MIN_PASSWORD_LENGTH} characters`)
  if (!/[a-z]/.test(password)) problems.push('Add a lowercase letter')
  if (!/[A-Z]/.test(password)) problems.push('Add an uppercase letter')
  if (!/[0-9]/.test(password)) problems.push('Add a number')
  if (!/[^A-Za-z0-9]/.test(password)) problems.push('Add a symbol')
  return problems
}

export function passwordStrength(password) {
  const passed = [
    password.length >= MIN_PASSWORD_LENGTH,
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length
  if (!password) return { label: '', tone: 'neutral', passed: 0 }
  if (passed <= 2) return { label: 'Weak', tone: 'danger', passed }
  if (passed <= 4) return { label: 'Moderate', tone: 'warn', passed }
  return { label: 'Strong', tone: 'ok', passed }
}
