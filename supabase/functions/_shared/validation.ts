import { AppError } from './errors.ts'

export class ValidationError extends AppError {
  constructor(details: Record<string, string>) {
    super(422, 'validation_failed', 'Please check the fields and try again.', details)
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// Control characters (except tab/newline when multiline is allowed) are rejected.
const CONTROL_SINGLE = /[\u0000-\u001F\u007F]/
const CONTROL_MULTI = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/

export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value)

// Collects every problem, then throws once with a field -> message map.
// Text is stored as plain text. SQL injection is stopped by parameterised
// queries; script injection is stopped by React escaping on output.
export class Validator {
  private errors: Record<string, string> = {}

  text(value: unknown, field: string, opts: { min?: number; max: number; required?: boolean; multiline?: boolean }) {
    const { min = 1, max, required = true, multiline = false } = opts
    if (value === undefined || value === null) {
      if (required) this.errors[field] = 'This field is required.'
      return undefined
    }
    if (typeof value !== 'string') {
      this.errors[field] = 'This field must be text.'
      return undefined
    }
    const text = value.trim()
    if (text.length === 0 && !required) return ''
    if (text.length < min) this.errors[field] = min === 1 ? 'This field is required.' : `Use at least ${min} characters.`
    else if (text.length > max) this.errors[field] = `Use at most ${max} characters.`
    else if ((multiline ? CONTROL_MULTI : CONTROL_SINGLE).test(text)) this.errors[field] = 'Remove special control characters.'
    return text
  }

  oneOf<T extends string>(value: unknown, field: string, allowed: readonly T[], required = true): T | undefined {
    if (value === undefined || value === null) {
      if (required) this.errors[field] = 'This field is required.'
      return undefined
    }
    if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
      this.errors[field] = `Choose one of: ${allowed.join(', ')}.`
      return undefined
    }
    return value as T
  }

  uuid(value: unknown, field: string) {
    if (!isUuid(value)) {
      this.errors[field] = 'Must be a valid id.'
      return undefined
    }
    return value
  }

  boolean(value: unknown, field: string) {
    if (typeof value !== 'boolean') {
      this.errors[field] = 'Must be true or false.'
      return undefined
    }
    return value
  }

  done() {
    if (Object.keys(this.errors).length) throw new ValidationError(this.errors)
  }
}

// Route params are checked before they reach SQL.
export function requireUuid(value: string, label = 'id') {
  if (!isUuid(value)) throw new ValidationError({ [label]: 'Must be a valid id.' })
  return value
}

// Escapes LIKE wildcards so a search for "100%" matches the text, not everything.
export function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, '\\$&')
}
