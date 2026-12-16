// Happy-path run against the configured Supabase target. Use local accounts and a local stack by default.
// Env: TEST_ADMIN_EMAIL/PASSWORD (an admin), TEST_USER_A_EMAIL/PASSWORD, TEST_USER_B_EMAIL/PASSWORD
// Usage: node scripts/api-smoke.mjs
import {
  Api,
  assertStatus,
  isUuid,
  ITEM,
  login,
  need,
  photoForm,
  PNG,
  registerPhotoCleanup,
  registerRecordCleanup,
  runner,
  runCleanup,
  verifySignedPhoto,
} from './lib.mjs'

need('TEST_ADMIN_EMAIL', 'TEST_ADMIN_PASSWORD', 'TEST_USER_A_EMAIL', 'TEST_USER_A_PASSWORD', 'TEST_USER_B_EMAIL', 'TEST_USER_B_PASSWORD')
const t = runner('API smoke test')
const [adminTok, aTok, bTok] = await Promise.all([login('TEST_ADMIN'), login('TEST_USER_A'), login('TEST_USER_B')])
const items = (tok) => new Api('items-service', tok)
const claims = (tok) => new Api('claims-service', tok)
const accounts = (tok) => new Api('accounts-service', tok)
const cleanup = []

try {
  for (const svc of ['accounts-service', 'items-service', 'claims-service']) {
    const r = await new Api(svc).call('GET', '/health')
    t.check(`${svc} health`, r.status === 200 && r.data.status === 'OK', `${r.status} ${r.data?.status}`)
  }
  const sys = await new Api('systems-health', adminTok).call('GET', '')
  t.check('systems-health coordinator', sys.status === 200 && sys.data.system === 'OK', sys.data?.system)

  // Items: create, read, update, photo
  let r = await items(aTok).call('POST', '/items', { body: ITEM('Smoke item 1') })
  t.check('A creates an item (201)', r.status === 201 && r.data?.status === 'pending' && isUuid(r.data?.id), r.status)
  if (r.status === 201 || r.data?.id) {
    registerRecordCleanup(cleanup, { label: 'Smoke item 1', api: items(adminTok), collection: 'items', id: r.data?.id })
  }
  if (r.status !== 201 || !isUuid(r.data?.id)) throw new Error('Smoke item creation did not return a usable ID')
  const item = r.data
  r = await items(aTok).call('GET', `/items/${item.id}`)
  t.check('A reads own pending item (200)', r.status === 200, r.status)
  r = await items(bTok).call('GET', `/items/${item.id}`)
  t.check("B cannot see A's pending item (404)", r.status === 404, r.status)
  r = await items(aTok).call('PATCH', `/items/${item.id}`, { body: { ...ITEM('Smoke item 1 edited') } })
  t.check('A edits own pending item (200)', r.status === 200 && r.data.title.endsWith('edited'), r.status)
  r = await items(aTok).call('PUT', `/items/${item.id}/photo`, { form: photoForm(PNG) })
  const photoUrl = r.data?.photo_url
  if (r.status === 200 || photoUrl) {
    registerPhotoCleanup(cleanup, {
      label: 'Smoke item 1 photo',
      api: items(adminTok),
      itemId: item.id,
      photoUrl,
    })
  }
  const hasPhotoUrl = typeof photoUrl === 'string' && /^https?:\/\//.test(photoUrl)
  t.check('A uploads a valid PNG (200, signed URL)', r.status === 200 && hasPhotoUrl && !('photo_path' in r.data), r.status)
  if (hasPhotoUrl) {
    try {
      const status = await verifySignedPhoto(photoUrl, true)
      t.check('Uploaded photo is readable through its local signed URL', status === 200, status)
    } catch {
      t.check('Uploaded photo is readable through its local signed URL', false, 'storage verification failed')
    }
  }

  // Admin verifies, B claims
  r = await items(adminTok).call('PATCH', `/items/${item.id}/status`, { body: { status: 'verified' } })
  t.check('Admin verifies the item (200)', r.status === 200 && r.data.status === 'verified', r.status)
  r = await items(bTok).call('GET', `/items/${item.id}`)
  t.check('B now sees the verified item (200)', r.status === 200, r.status)
  r = await claims(bTok).call('POST', '/claims', { body: { item_id: item.id, message: 'It has my initials on the lid.' } })
  t.check('B files a claim (201)', r.status === 201 && r.data?.status === 'pending' && isUuid(r.data?.id), `${r.status} notification=${r.data?.notification?.status}`)
  if (r.status === 201 || r.data?.id) {
    registerRecordCleanup(cleanup, { label: 'Smoke claim 1', api: claims(adminTok), collection: 'claims', id: r.data?.id })
  }
  if (r.status !== 201 || !isUuid(r.data?.id)) throw new Error('Smoke claim creation did not return a usable ID')
  const claim = r.data
  const notificationStatus = claim.notification?.status
  const notificationOutcomes = {
    sent: { ok: true, detail: 'provider accepted; this is not delivery confirmation' },
    skipped: { ok: true, detail: 'notification preference disabled; no email sent' },
    dry_run: { ok: true, detail: 'dry-run simulation; no email sent' },
    failed: { ok: false, detail: 'delivery failed' },
  }
  const notificationOutcome = notificationOutcomes[notificationStatus]
  t.check(
    'Claim notification outcome',
    notificationOutcome?.ok === true,
    `${notificationStatus ?? '<missing or unexpected>'}: ${notificationOutcome?.detail ?? 'unexpected notification status'}`,
  )
  r = await claims(bTok).call('POST', '/claims', { body: { item_id: item.id, message: 'again' } })
  t.check('B cannot file a second pending claim (409)', r.status === 409, r.status)
  r = await claims(aTok).call('POST', '/claims', { body: { item_id: item.id, message: 'mine' } })
  t.check('A cannot claim own item (409)', r.status === 409, r.status)
  r = await claims(aTok).call('GET', '/claims?scope=received')
  t.check('A sees the claim on their item (200)', r.status === 200 && r.data.claims.some((c) => c.id === claim.id), r.status)
  r = await claims(bTok).call('PATCH', `/claims/${claim.id}`, { body: { message: 'Edited: initials on the lid.' } })
  t.check('B edits own pending claim (200)', r.status === 200, r.status)

  // Admin approves, marks returned
  r = await claims(adminTok).call('PATCH', `/claims/${claim.id}/decision`, { body: { status: 'approved' } })
  t.check('Admin approves the claim (200)', r.status === 200 && r.data.status === 'approved', r.status)
  r = await items(adminTok).call('GET', `/items/${item.id}`)
  t.check('Item became claimed (200)', r.status === 200 && r.data.status === 'claimed', r.data?.status)
  r = await items(adminTok).call('PATCH', `/items/${item.id}/status`, { body: { status: 'returned' } })
  t.check('Admin marks the item returned (200)', r.status === 200 && r.data.status === 'returned', r.status)

  // Audit, RPC, email preference
  for (const [svc, make] of [['items', items], ['claims', claims], ['accounts', accounts]]) {
    r = await make(adminTok).call('GET', '/audit')
    t.check(`Admin reads ${svc} audit log (200)`, r.status === 200 && Array.isArray(r.data.entries), r.status)
  }
  r = await new Api('rpc-daily-summary', aTok).call('GET', '')
  t.check('RPC daily summary (200)', r.status === 200 && typeof r.data.summary?.total === 'number', r.status)

  r = await accounts(aTok).call('PATCH', '/me', { body: { notify_claim_email: 'yes' } })
  t.check('Preference rejects a non-boolean (422)', r.status === 422, r.status)
  const preference = await accounts(aTok).call('GET', '/me')
  const originalPreference = preference.data?.notify_claim_email
  t.check('Read original claim-email preference (200)', preference.status === 200 && typeof originalPreference === 'boolean', preference.status)
  if (preference.status !== 200 || typeof originalPreference !== 'boolean') {
    throw new Error('Could not safely read the original notification preference')
  }
  cleanup.push({
    label: 'Restore user A notification preference',
    run: async () => {
      const restored = await accounts(aTok).call('PATCH', '/me', { body: { notify_claim_email: originalPreference } })
      assertStatus(restored, 200)
      if (restored.data?.notify_claim_email !== originalPreference) {
        throw new Error('Notification preference was not restored')
      }
    },
  })
  r = await accounts(aTok).call('PATCH', '/me', { body: { notify_claim_email: false } })
  t.check('A turns the claim email off (200)', r.status === 200 && r.data.notify_claim_email === false, r.status)
  if (r.status !== 200 || r.data?.notify_claim_email !== false) throw new Error('Could not disable the notification preference')
  const secondResponse = await items(aTok).call('POST', '/items', { body: ITEM('Smoke item 2') })
  t.check('A creates the preference-test item (201)', secondResponse.status === 201 && isUuid(secondResponse.data?.id), secondResponse.status)
  if (secondResponse.status === 201 || secondResponse.data?.id) {
    registerRecordCleanup(cleanup, { label: 'Smoke item 2', api: items(adminTok), collection: 'items', id: secondResponse.data?.id })
  }
  if (secondResponse.status !== 201 || !isUuid(secondResponse.data?.id)) {
    throw new Error('Preference-test item creation did not return a usable ID')
  }
  const second = secondResponse.data
  r = await items(adminTok).call('PATCH', `/items/${second.id}/status`, { body: { status: 'verified' } })
  t.check('Admin verifies the preference-test item (200)', r.status === 200 && r.data?.status === 'verified', r.status)
  if (r.status !== 200) throw new Error('Could not verify the preference-test item')
  r = await claims(bTok).call('POST', '/claims', { body: { item_id: second.id, message: 'Preference test.' } })
  if (r.status === 201 || r.data?.id) {
    registerRecordCleanup(cleanup, { label: 'Smoke claim 2', api: claims(adminTok), collection: 'claims', id: r.data?.id })
  }
  t.check('With the preference off the webhook skips the email', r.status === 201 && r.data.notification?.status === 'skipped', r.data?.notification?.status)
} catch (err) {
  t.check('Script finished without an exception', false, err.message)
} finally {
  const failures = await runCleanup(cleanup)
  t.check('All cleanup actions completed', failures === 0, `${failures} failed`)
}
t.finish()
