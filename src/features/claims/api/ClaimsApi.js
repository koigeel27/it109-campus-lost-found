import { createServiceClient } from '../../../shared/api/createServiceClient.js'
import { Claim } from '../types.js'

export class ClaimsApi {
  constructor(client = createServiceClient('claims-service')) {
    this.client = client
  }

  async create(itemId, message) {
    const data = await this.client.post('/claims', { item_id: itemId, message })
    return { claim: Claim.from(data), notification: data.notification }
  }
  async list(params = {}) {
    const data = await this.client.get('/claims', params)
    return { claims: Claim.fromList(data.claims), total: data.page.total }
  }
  async updateMessage(id, message) { return Claim.from(await this.client.patch(`/claims/${id}`, { message })) }
  async decide(id, status) { return Claim.from(await this.client.patch(`/claims/${id}/decision`, { status })) }
  remove(id) { return this.client.delete(`/claims/${id}`) }
  webhookTest() { return this.client.post('/claims/webhook-test', {}) }
  async audit() { return (await this.client.get('/audit', { limit: 50 })).entries }
  health() { return this.client.get('/health') }
}

export const claimsApi = new ClaimsApi()
