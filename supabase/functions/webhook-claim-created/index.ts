import { AuthService } from '../_shared/auth.ts'
import { env } from '../_shared/config.ts'
import { getDatabase } from '../_shared/db.ts'
import { EmailClient } from '../_shared/email.ts'
import { AppError } from '../_shared/errors.ts'
import { json, Router } from '../_shared/http.ts'
import { ServiceClient } from '../_shared/serviceClient.ts'
import { verifySignature } from '../_shared/signing.ts'
import { Validator } from '../_shared/validation.ts'
import { WebhookDeliveryRepository } from './deliveries.ts'
import { WebhookProcessor } from './processor.ts'

const email = new EmailClient()
const services = new ServiceClient()
const router = new Router('webhook-claim-created')

// Incoming webhook from claims-service. The signature covers the timestamp and
// the body, so a missing, forged, tampered or replayed (older than 5 minutes)
// request is rejected with 401 before anything else happens.
router.post('/', async ({ req }) => {
  const raw = await req.text()
  if (new TextEncoder().encode(raw).byteLength > 64 * 1024) throw new AppError(413, 'too_large', 'That request is too large.')
  await verifySignature(env('WEBHOOK_SECRET'), req.headers.get('x-webhook-signature'), raw)

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new AppError(400, 'bad_json', 'The request body is not valid JSON.')
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new AppError(422, 'validation_failed', 'The request body must be a JSON object.')
  }
  const body = parsed as Record<string, unknown>
  const v = new Validator()
  const event = v.oneOf(body.event, 'event', ['claim.created', 'integration.test'] as const)
  const claimId = v.uuid(body.claim_id, 'claim_id')
  v.uuid(body.item_id, 'item_id')
  const ownerId = v.uuid(body.owner_id, 'owner_id')
  const title = v.text(body.item_title, 'item_title', { max: 100 })
  v.done()

  const processor = new WebhookProcessor({
    deliveries: new WebhookDeliveryRepository(await getDatabase()),
    services,
    email,
  })
  return json(await processor.deliver({
    event: event!,
    claim_id: claimId!,
    item_id: String(body.item_id),
    item_title: title!,
    owner_id: ownerId!,
  }))
})

Deno.serve((req) => router.handle(req))
