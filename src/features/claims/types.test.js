import { describe, expect, it } from 'vitest'
import { Claim, getNotificationText } from './types.js'

describe('Claim model', () => {
  it('knows when it is pending', () => {
    expect(Claim.from({ status: 'pending' }).isPending).toBe(true)
    expect(Claim.from({ status: 'approved' }).isPending).toBe(false)
  })

  describe('claim notification text', () => {
    it.each([
      ['sent', 'The email provider accepted the notification.'],
      ['skipped', 'The owner has email notices turned off.'],
      ['failed', 'The email notification could not be sent.'],
      ['dry_run', 'Dry-run mode is enabled; no email was sent.'],
    ])('describes the %s outcome accurately', (status, text) => {
      expect(getNotificationText(status)).toBe(text)
    })

    it.each([undefined, null, 'unknown', 'toString'])('handles unknown status %s safely', (status) => {
      expect(getNotificationText(status)).toBe('The email notification status could not be confirmed.')
    })
  })
  it('picks a tone and label for status', () => {
    const c = Claim.from({ status: 'rejected' })
    expect(c.statusLabel).toBe('Rejected')
    expect(c.statusTone).toBe('danger')
  })
  it('knows who made it', () => expect(Claim.from({ claimant_id: 'u1' }).isMadeBy({ id: 'u1' })).toBe(true))
})
