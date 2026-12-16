// Security tests against the configured target. Use local accounts and a local stack by default.
// Env: TEST_ADMIN_*, TEST_USER_A_*, TEST_USER_B_* (see api-smoke.mjs). Optional: none needed for the webhook checks.
// Usage: node scripts/security-check.mjs
import {
  Api,
  directPhotoObjectUrl,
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
  URL_BASE,
  verifySignedPhoto,
} from './lib.mjs'

need('TEST_ADMIN_EMAIL', 'TEST_ADMIN_PASSWORD', 'TEST_USER_A_EMAIL', 'TEST_USER_A_PASSWORD', 'TEST_USER_B_EMAIL', 'TEST_USER_B_PASSWORD')
const t = runner('Security checks')
const [adminTok, aTok, bTok] = await Promise.all([login('TEST_ADMIN'), login('TEST_USER_A'), login('TEST_USER_B')])
const items = (tok) => new Api('items-service', tok)
const claims = (tok) => new Api('claims-service', tok)
const accounts = (tok) => new Api('accounts-service', tok)
const cleanup = []
const EXPIRED = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTExMTEtMTExMS0xMTExMTExMTExMTEiLCJleHAiOjF9.c2lnbmF0dXJl'
const FAKE_ID = '00000000-0000-4000-8000-000000000000'

function trackCreatedRecord(api, collection, response, label) {
  if (response.status === 201 || response.data?.id) {
    registerRecordCleanup(cleanup, { label, api, collection, id: response.data?.id })
  }
}

function requireCreatedId(response, label) {
  if (!isUuid(response.data?.id)) throw new Error(`${label} did not return a usable ID`)
  return response.data.id
}

try {
  // 1. Authentication
  for (const [name, api, path] of [['items', items, '/items'], ['claims', claims, '/claims'], ['accounts', accounts, '/me']]) {
    t.check(`${name}: no token -> 401`, (await api().call('GET', path)).status === 401)
    t.check(`${name}: garbage token -> 401`, (await api('not-a-token').call('GET', path)).status === 401)
    t.check(`${name}: expired token -> 401`, (await api(EXPIRED).call('GET', path)).status === 401)
  }
  t.check('items: POST with no token -> 401', (await items().call('POST', '/items', { body: ITEM() })).status === 401)

  // 2. Authorization
  for (const [name, make] of [['items', items], ['claims', claims], ['accounts', accounts]]) {
    t.check(`${name}: member GET /audit -> 403`, (await make(aTok).call('GET', '/audit')).status === 403)
    t.check(`${name}: no token GET /audit -> 401`, (await make().call('GET', '/audit')).status === 401)
  }
  t.check('member cannot list users -> 403', (await accounts(aTok).call('GET', '/profiles')).status === 403)
  t.check('member cannot change a role -> 403', (await accounts(aTok).call('PATCH', `/profiles/${FAKE_ID}/role`, { body: { role: 'admin' } })).status === 403)
  t.check('member cannot decide a claim -> 403', (await claims(aTok).call('PATCH', `/claims/${FAKE_ID}/decision`, { body: { status: 'approved' } })).status === 403)
  t.check('member cannot list all claims -> 403', (await claims(aTok).call('GET', '/claims?scope=all')).status === 403)
  t.check('internal route without service token -> 401', (await items().call('GET', `/internal/items/${FAKE_ID}`)).status === 401)
  t.check('internal route with a user token -> 401', (await items(aTok).call('GET', `/internal/items/${FAKE_ID}`)).status === 401)

  // 3. Cross-user access (IDOR)
  let r = await items(aTok).call('POST', '/items', { body: ITEM('Security test item') })
  trackCreatedRecord(items(adminTok), 'items', r, 'Security base item')
  t.check('A creates the security-test item (201)', r.status === 201 && isUuid(r.data?.id), r.status)
  requireCreatedId(r, 'Security-test item')
  const item = r.data
  t.check("B opens A's pending item -> 404", (await items(bTok).call('GET', `/items/${item.id}`)).status === 404)
  t.check("B edits A's item -> 404", (await items(bTok).call('PATCH', `/items/${item.id}`, { body: ITEM('hacked') })).status === 404)
  t.check("B deletes A's item -> 404", (await items(bTok).call('DELETE', `/items/${item.id}`)).status === 404)
  t.check('member verifies an item -> 403', (await items(aTok).call('PATCH', `/items/${item.id}/status`, { body: { status: 'verified' } })).status === 403)
  await items(adminTok).call('PATCH', `/items/${item.id}/status`, { body: { status: 'verified' } })
  t.check("B edits A's verified item -> 403", (await items(bTok).call('PATCH', `/items/${item.id}`, { body: ITEM('hacked') })).status === 403)
  t.check("B uploads a photo to A's item -> 403", (await items(bTok).call('PUT', `/items/${item.id}/photo`, { form: photoForm(PNG) })).status === 403)
  const ownerTest = await items(aTok).call('POST', '/items', { body: { ...ITEM('owner test'), owner_id: FAKE_ID } })
  trackCreatedRecord(items(adminTok), 'items', ownerTest, 'Owner-override test item')
  t.check(
    'A cannot set an owner_id for someone else',
    ownerTest.status === 201 && isUuid(ownerTest.data?.id) && ownerTest.data?.owner_id !== FAKE_ID,
    ownerTest.status,
  )
  if (ownerTest.status === 201) requireCreatedId(ownerTest, 'Owner-override test item')
  r = await claims(bTok).call('POST', '/claims', { body: { item_id: item.id, message: 'security test' } })
  trackCreatedRecord(claims(adminTok), 'claims', r, 'Security claim')
  t.check('B creates the security-test claim (201)', r.status === 201 && isUuid(r.data?.id), r.status)
  if (r.status !== 201) throw new Error('Security-test claim creation failed')
  requireCreatedId(r, 'Security-test claim')
  const claim = r.data
  t.check("unknown claim id -> 404", (await claims(adminTok).call('GET', `/claims/${FAKE_ID}`)).status === 404)
  t.check("A (item owner) can read the claim on their item -> 200", (await claims(aTok).call('GET', `/claims/${claim.id}`)).status === 200)
  t.check("A cannot cancel B's claim -> 403", (await claims(aTok).call('DELETE', `/claims/${claim.id}`)).status === 403)

  // 4. Input validation and injection
  const sqli = "' OR 1=1 --"
  const xss = '<script>alert(1)</script>'
  r = await items(aTok).call('POST', '/items', { body: ITEM(sqli) })
  trackCreatedRecord(items(adminTok), 'items', r, 'SQL-looking title item')
  t.check("SQL-looking title is stored as plain text", r.status === 201 && isUuid(r.data?.id) && r.data?.title === sqli, r.status)
  r = await items(aTok).call('POST', '/items', { body: ITEM(xss) })
  trackCreatedRecord(items(adminTok), 'items', r, 'Script-title item')
  t.check('script title is stored as text (React escapes it)', r.status === 201 && isUuid(r.data?.id) && r.data?.title === xss, r.status)
  r = await items(aTok).call('GET', `/items?q=${encodeURIComponent(sqli)}`)
  t.check("search for ' OR 1=1 -- returns 200 and no extra rows", r.status === 200 && r.data.items.every((i) => i.title.includes("OR 1=1")), r.status)
  t.check('search with % and _ does not crash', (await items(aTok).call('GET', '/items?q=%25_%5C')).status === 200)
  t.check('empty title -> 422', (await items(aTok).call('POST', '/items', { body: { ...ITEM(), title: '' } })).status === 422)
  t.check('title over 100 chars -> 422', (await items(aTok).call('POST', '/items', { body: { ...ITEM('x'.repeat(101)) } })).status === 422)
  t.check('unknown type -> 422', (await items(aTok).call('POST', '/items', { body: { ...ITEM(), type: 'stolen' } })).status === 422)
  t.check('control character in title -> 422', (await items(aTok).call('POST', '/items', { body: { ...ITEM('bad\u0000title') } })).status === 422)
  t.check('malformed JSON -> 400', (await items(aTok).call('POST', '/items', { body: '{oops' })).status === 400)
  t.check('JSON array body -> 422', (await items(aTok).call('POST', '/items', { body: '[1,2]' })).status === 422)
  t.check('oversized JSON -> 413', (await items(aTok).call('POST', '/items', { body: JSON.stringify({ ...ITEM(), description: 'x'.repeat(70000) }) })).status === 413)
  t.check('invalid id in the path -> 422', (await items(aTok).call('GET', "/items/1'%20OR%20'1'='1")).status === 422)
  t.check('invalid claim item_id -> 422', (await claims(bTok).call('POST', '/claims', { body: { item_id: 'nope', message: 'x' } })).status === 422)

  // 5. File upload
  const ownResponse = await items(aTok).call('POST', '/items', { body: ITEM('Upload test') })
  trackCreatedRecord(items(adminTok), 'items', ownResponse, 'Photo-upload test item')
  t.check('A creates the photo-upload test item (201)', ownResponse.status === 201 && isUuid(ownResponse.data?.id), ownResponse.status)
  const ownId = requireCreatedId(ownResponse, 'Photo-upload test item')
  const own = ownResponse.data
  t.check('3 MB file -> 422', (await items(aTok).call('PUT', `/items/${own.id}/photo`, { form: photoForm(Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)])) })).status === 422)
  t.check('.exe renamed to .png -> 422', (await items(aTok).call('PUT', `/items/${own.id}/photo`, { form: photoForm(Buffer.from('MZ\x90\x00\x03\x00\x00\x00fake exe'), 'virus.png', 'image/png') })).status === 422)
  t.check('SVG -> 422', (await items(aTok).call('PUT', `/items/${own.id}/photo`, { form: photoForm(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'a.svg', 'image/svg+xml') })).status === 422)
  r = await items(aTok).call('PUT', `/items/${own.id}/photo`, { form: photoForm(PNG) })
  const ownPhotoUrl = r.data?.photo_url
  if (r.status === 200 || ownPhotoUrl) {
    registerPhotoCleanup(cleanup, {
      label: 'Photo-upload test object',
      api: items(adminTok),
      itemId: ownId,
      photoUrl: ownPhotoUrl,
    })
  }
  t.check('valid PNG -> 200 with a signed URL', r.status === 200 && typeof ownPhotoUrl === 'string')
  if (typeof ownPhotoUrl === 'string') {
    try {
      const signedStatus = await verifySignedPhoto(ownPhotoUrl, true)
      t.check('signed URL retrieves the uploaded object', signedStatus === 200, signedStatus)
    } catch {
      t.check('signed URL retrieves the uploaded object', false, 'storage verification failed')
    }
    try {
      const direct = await fetch(directPhotoObjectUrl(ownPhotoUrl), { redirect: 'manual' })
      const directStatus = direct.status
      await direct.body?.cancel()
      t.check('private bucket: direct URL for the uploaded object is refused', directStatus >= 400, directStatus)
    } catch {
      t.check('private bucket: direct URL for the uploaded object is refused', false, 'local storage verification failed')
    }
  } else {
    t.check('signed URL retrieves the uploaded object', false, 'signed URL unavailable')
    t.check('private bucket: direct URL for the uploaded object is refused', false, 'signed URL unavailable')
  }

  // 6. Webhook
  const hook = new Api('webhook-claim-created')
  const payload = JSON.stringify({ event: 'claim.created', claim_id: FAKE_ID, item_id: FAKE_ID, owner_id: FAKE_ID, item_title: 'x' })
  t.check('webhook: no signature -> 401', (await hook.call('POST', '', { body: payload })).status === 401)
  t.check('webhook: wrong signature -> 401', (await hook.call('POST', '', { body: payload, headers: { 'x-webhook-signature': `t=${Math.floor(Date.now() / 1000)},v1=${'0'.repeat(64)}` } })).status === 401)
  t.check('webhook: old timestamp -> 401', (await hook.call('POST', '', { body: payload, headers: { 'x-webhook-signature': `t=1,v1=${'0'.repeat(64)}` } })).status === 401)
  t.check('webhook: GET -> 405', (await hook.call('GET', '')).status === 405)

  // 7. Misc
  const pre = await fetch(`${URL_BASE}/functions/v1/items-service/items`, {
    method: 'OPTIONS',
    headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'GET' },
    redirect: 'manual',
  })
  t.check('CORS preflight -> 200 or 204', [200, 204].includes(pre.status), pre.status)
  const nf = await items(aTok).call('GET', '/nothing-here')
  t.check('unknown route -> 404 with no stack trace', nf.status === 404 && !JSON.stringify(nf.data).match(/at .*\.ts|select |stack/i))
} catch (err) {
  t.check('Script finished without an exception', false, err.message)
} finally {
  const failures = await runCleanup(cleanup)
  t.check('All cleanup actions completed', failures === 0, `${failures} failed`)
}
t.finish()
