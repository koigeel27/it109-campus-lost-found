import { envOptional } from './config.ts'
import { AppError } from './errors.ts'

export type EmailSendResult =
  | { status: 'sent'; id: string }
  | { status: 'dry_run'; id: 'dry-run' }

// Third-party integration: Resend (https://resend.com). The API key is a server
// secret and never reaches the browser.
export class EmailClient {
  constructor(
    private fetcher: typeof fetch = fetch,
    private getSetting: (name: string) => string = envOptional,
  ) {}

  async send(input: { to: string; subject: string; text: string }): Promise<EmailSendResult> {
    if (this.getSetting('EMAIL_DRY_RUN') === 'true') return { status: 'dry_run', id: 'dry-run' } as const
    const apiKey = this.getSetting('RESEND_API_KEY')
    if (!apiKey) throw new AppError(503, 'email_not_configured', 'Email is not set up on the server yet.')
    let res: Response
    try {
      res = await this.fetcher('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: this.getSetting('EMAIL_FROM') || 'Campus Lost & Found <onboarding@resend.dev>',
          to: [input.to],
          subject: input.subject,
          text: input.text,
        }),
        signal: AbortSignal.timeout(8000),
      })
    } catch (err) {
      console.error('resend request failed', err)
      throw new AppError(502, 'email_failed', 'The email provider could not be reached.')
    }
    if (!res.ok) {
      console.error('resend rejected the message', res.status, await res.text().catch(() => ''))
      throw new AppError(502, 'email_failed', 'The email provider could not deliver the message.')
    }
    const data = await res.json().catch(() => ({}))
    return { status: 'sent', id: String(data.id ?? '') } as const
  }
}
