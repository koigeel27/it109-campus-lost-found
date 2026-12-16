import { describe, expect, it } from 'vitest'
import { capitalize, escapeSearchTerm, formatDate } from './index.js'

describe('escapeSearchTerm', () => {
  it('escapes wildcard characters', () => expect(escapeSearchTerm('room_%')).toBe('room\\_\\%'))
  it('leaves plain text alone', () => expect(escapeSearchTerm('library')).toBe('library'))
})
describe('formatDate', () => {
  it('does not expose an invalid date', () => expect(formatDate('not-a-date')).toBe('Date unavailable'))
})
describe('capitalize', () => {
  it('capitalizes the first letter', () => expect(capitalize('lost')).toBe('Lost'))
  it('handles empty text', () => expect(capitalize('')).toBe(''))
})
