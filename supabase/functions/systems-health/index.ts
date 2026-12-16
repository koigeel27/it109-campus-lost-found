import { corsHeaders } from '../_shared/http.ts'

const SERVICES = ['accounts-service', 'items-service', 'claims-service']

// Coordinator: one request from the browser, three calls from the server.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })
  const base = `${Deno.env.get('SUPABASE_URL')}/functions/v1/`
  const results = await Promise.all(
    SERVICES.map(async (fn) => {
      const start = Date.now()
      const service = fn.replace('-service', '')
      try {
        const res = await fetch(`${base}${fn}/health`, { signal: AbortSignal.timeout(5000) })
        const body = await res.json()
        return { service, status: res.ok && body.status === 'OK' ? 'OK' : body.status === 'DEGRADED' ? 'DEGRADED' : 'DOWN', ms: Date.now() - start }
      } catch {
        return { service, status: 'DOWN', ms: Date.now() - start }
      }
    }),
  )
  const allOk = results.every((r) => r.status === 'OK')
  return new Response(JSON.stringify({ system: allOk ? 'OK' : 'DEGRADED', services: results }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
