import { createServiceClient } from '../../../shared/api/createServiceClient.js'
import { Item } from '../types.js'

export class ItemsApi {
  constructor(client = createServiceClient('items-service')) {
    this.client = client
    this.rpc = createServiceClient('rpc-daily-summary')
  }

  async list(params = {}) {
    const data = await this.client.get('/items', params)
    return { items: Item.fromList(data.items), total: data.page.total }
  }
  async get(id) { return Item.from(await this.client.get(`/items/${id}`)) }
  async create(fields) { return Item.from(await this.client.post('/items', fields)) }
  async update(id, fields) { return Item.from(await this.client.patch(`/items/${id}`, fields)) }
  remove(id) { return this.client.delete(`/items/${id}`) }
  async setStatus(id, status) { return Item.from(await this.client.patch(`/items/${id}/status`, { status })) }

  async uploadPhoto(id, file) {
    const formData = new FormData()
    formData.append('photo', file)
    return Item.from(await this.client.put(`/items/${id}/photo`, { formData }))
  }
  async removePhoto(id) { return Item.from(await this.client.delete(`/items/${id}/photo`)) }
  async audit() { return (await this.client.get('/audit', { limit: 50 })).entries }
  summary() { return this.rpc.get('') } // dashboard numbers from the Postgres function
  health() { return this.client.get('/health') }
}

export const itemsApi = new ItemsApi()
