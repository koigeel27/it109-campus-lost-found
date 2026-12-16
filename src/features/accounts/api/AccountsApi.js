import { createServiceClient } from '../../../shared/api/createServiceClient.js'
import { Profile } from '../types.js'

export class AccountsApi {
  constructor(client = createServiceClient('accounts-service')) {
    this.client = client
  }

  async me() { return Profile.from(await this.client.get('/me')) }
  async updateMe(fields) { return Profile.from(await this.client.patch('/me', fields)) }
  deleteMe() { return this.client.delete('/me') }
  testEmail() { return this.client.post('/me/test-email', {}) }

  async listProfiles(params = {}) { return Profile.fromList((await this.client.get('/profiles', params)).profiles) }
  async changeRole(id, role) { return Profile.from(await this.client.patch(`/profiles/${id}/role`, { role })) }
  deleteProfile(id) { return this.client.delete(`/profiles/${id}`) }
  async audit() { return (await this.client.get('/audit', { limit: 50 })).entries }
  health() { return this.client.get('/health') }
}

export const accountsApi = new AccountsApi()
