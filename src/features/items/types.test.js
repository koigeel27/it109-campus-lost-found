import { describe, expect, it } from 'vitest'
import { Item } from './types.js'

const item = (over = {}) => Item.from({ id: '1', owner_id: 'owner', title: 'Bottle', type: 'lost', status: 'pending', created_at: '2026-01-02T00:00:00Z', ...over })

describe('Item model', () => {
  it('labels type and status', () => {
    expect(item().typeLabel).toBe('Lost')
    expect(item({ status: 'verified' }).statusLabel).toBe('Verified')
  })
  it('lets the owner edit only while pending', () => {
    expect(item().canBeEditedBy({ id: 'owner' })).toBe(true)
    expect(item({ status: 'verified' }).canBeEditedBy({ id: 'owner' })).toBe(false)
    expect(item().canBeEditedBy({ id: 'other' })).toBe(false)
  })
  it('lets an admin edit at any status', () => expect(item({ status: 'claimed' }).canBeEditedBy({ id: 'a' }, true)).toBe(true))
  it('allows claims only on verified items that are not yours', () => {
    expect(item({ status: 'verified' }).canBeClaimedBy({ id: 'other' })).toBe(true)
    expect(item({ status: 'verified' }).canBeClaimedBy({ id: 'owner' })).toBe(false)
    expect(item().canBeClaimedBy({ id: 'other' })).toBe(false)
  })
  it('builds alt text from the title', () => expect(item().photoAlt).toBe('Photo of Bottle'))
})
