import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const authMock = vi.hoisted(() => ({
  signIn: vi.fn(),
  signUp: vi.fn(),
  requestPasswordReset: vi.fn(),
}))

vi.mock('../api/AuthApi.js', () => ({ authApi: authMock }))

import { LoginForm } from './LoginForm.jsx'

describe('LoginForm', () => {
  afterEach(cleanup)
  beforeEach(() => {
    authMock.signIn.mockReset()
    authMock.signUp.mockReset()
    authMock.requestPasswordReset.mockReset()
  })

  it('shows a friendly message without exposing the raw login error', async () => {
    authMock.signIn.mockRejectedValue(new Error('Invalid login credentials from provider'))
    render(<LoginForm />)
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'member@example.com' } })
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    await waitFor(() => expect(screen.getByText(/Could not log you in/)).toBeInTheDocument())
    expect(screen.queryByText(/Invalid login credentials/)).not.toBeInTheDocument()
  })

  it('rejects weak signup passwords and password confirmation mismatches', async () => {
    render(<LoginForm />)
    fireEvent.click(screen.getByRole('button', { name: 'No account yet? Sign up' }))
    fireEvent.change(screen.getByLabelText(/^Full name/), { target: { value: 'Test Member' } })
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'member@example.com' } })
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'weakpassword' } })
    fireEvent.change(screen.getByLabelText(/^Confirm password/), { target: { value: 'differentpassword' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))
    expect(screen.getByText(/Password is not strong enough/)).toBeInTheDocument()
    expect(authMock.signUp).not.toHaveBeenCalled()
  })

  it('shows and hides the password', () => {
    render(<LoginForm />)
    const password = screen.getByLabelText(/^Password/)
    expect(password).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
  })

  it('requests a recovery email through Supabase Auth', async () => {
    authMock.requestPasswordReset.mockResolvedValue(undefined)
    render(<LoginForm />)
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'member@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    await waitFor(() => expect(authMock.requestPasswordReset).toHaveBeenCalledWith('member@example.com'))
  })

  it('accepts a valid 12-character mixed-password signup', async () => {
    authMock.signUp.mockResolvedValue(true)
    render(<LoginForm />)
    fireEvent.click(screen.getByRole('button', { name: 'No account yet? Sign up' }))
    fireEvent.change(screen.getByLabelText(/^Full name/), { target: { value: 'Test Member' } })
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'member@example.com' } })
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'Strong!Pass12' } })
    fireEvent.change(screen.getByLabelText(/^Confirm password/), { target: { value: 'Strong!Pass12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))
    await waitFor(() => expect(authMock.signUp).toHaveBeenCalledWith('member@example.com', 'Strong!Pass12', 'Test Member'))
  })
})
