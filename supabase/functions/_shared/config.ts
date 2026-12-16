import { AppError } from './errors.ts'

// Reads a server-side setting. Works in Deno (Edge Functions) and Node (tests).
export function env(name: string): string {
  const g = globalThis as any
  const value = g.Deno?.env?.get?.(name) ?? g.process?.env?.[name] ?? ''
  if (!value) {
    console.error(`Missing server setting: ${name}`)
    throw new AppError(500, 'not_configured', 'The server is not configured for this action.')
  }
  return value
}

export function envOptional(name: string): string {
  const g = globalThis as any
  return g.Deno?.env?.get?.(name) ?? g.process?.env?.[name] ?? ''
}

export const functionsBase = () => `${env('SUPABASE_URL')}/functions/v1`
