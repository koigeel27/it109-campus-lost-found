import { ApiClient } from '../../../shared/api/ApiClient.js'
import { createServiceClient } from '../../../shared/api/createServiceClient.js'
import { SUPABASE_ANON_KEY, functionUrl } from '../../../lib/env.js'

export class IntegrationsApi {
  constructor() {
    this.rpc = createServiceClient('rpc-daily-summary')
    // The webhook is called with no user token and no signature on purpose, to show it says 401.
    this.webhook = new ApiClient({ baseUrl: functionUrl('webhook-claim-created'), apiKey: SUPABASE_ANON_KEY })
  }

  dailySummary() { return this.rpc.get('') }

  async webhookWithoutSignature() {
    try {
      await this.webhook.send('POST', '', { body: { event: 'claim.created' } })
      return { status: 200 }
    } catch (err) {
      return { status: err.status }
    }
  }
}

export const integrationsApi = new IntegrationsApi()
