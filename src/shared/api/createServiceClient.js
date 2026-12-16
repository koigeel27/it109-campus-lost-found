import { SUPABASE_ANON_KEY, functionUrl } from '../../lib/env.js'
import { getAccessToken } from '../../lib/supabase.js'
import { ApiClient } from './ApiClient.js'

// One client per backend service (accounts-service, items-service, ...).
export function createServiceClient(service) {
  return new ApiClient({ baseUrl: functionUrl(service), getToken: getAccessToken, apiKey: SUPABASE_ANON_KEY })
}
