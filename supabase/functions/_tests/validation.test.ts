import { test } from 'node:test'
import assert from 'node:assert/strict'
import { escapeLike, isUuid, ValidationError, Validator } from '../_shared/validation.ts'

const run = (fn: (v: Validator) => void) => {
  const v = new Validator()
  fn(v)
  try { v.done(); return {} } catch (e) { return (e as ValidationError).details ?? {} }
}

test('valid text is trimmed and accepted', () => {
  const v = new Validator()
  assert.equal(v.text('  Blue bottle ', 'title', { max: 100 }), 'Blue bottle')
  assert.doesNotThrow(() => v.done())
})
test('missing required text is rejected', () => {
  assert.ok(run((v) => v.text(undefined, 'title', { max: 10 })).title)
})
test('text over the limit is rejected', () => {
  assert.ok(run((v) => v.text('x'.repeat(101), 'title', { max: 100 })).title)
})
test('non-string text is rejected', () => {
  assert.ok(run((v) => v.text(123, 'title', { max: 10 })).title)
})
test('control characters are rejected', () => {
  assert.ok(run((v) => v.text('bad\u0000text', 'title', { max: 50 })).title)
  assert.ok(run((v) => v.text('line\nbreak', 'title', { max: 50 })).title)
})
test('newlines are allowed in multiline fields', () => {
  assert.deepEqual(run((v) => v.text('a\nb', 'description', { max: 50, multiline: true })), {})
})
test("SQL-looking input is plain text, never executed", () => {
  const v = new Validator()
  assert.equal(v.text("' OR 1=1 --", 'title', { max: 100 }), "' OR 1=1 --")
  assert.doesNotThrow(() => v.done())
})
test('script input is stored as text (React escapes it on output)', () => {
  const v = new Validator()
  assert.equal(v.text('<script>alert(1)</script>', 'title', { max: 100 }), '<script>alert(1)</script>')
})
test('oneOf rejects values outside the list', () => {
  assert.ok(run((v) => v.oneOf('stolen', 'type', ['lost', 'found'] as const)).type)
  assert.deepEqual(run((v) => v.oneOf('lost', 'type', ['lost', 'found'] as const)), {})
})
test('boolean accepts only real booleans', () => {
  assert.ok(run((v) => v.boolean('true', 'notify_claim_email')).notify_claim_email)
  assert.deepEqual(run((v) => v.boolean(false, 'notify_claim_email')), {})
})
test('uuid check', () => {
  assert.equal(isUuid('11111111-1111-4111-8111-111111111111'), true)
  assert.equal(isUuid("1' OR '1'='1"), false)
})
test('LIKE wildcards are escaped', () => {
  assert.equal(escapeLike('100%_\\'), '100\\%\\_\\\\')
})
test('all problems are reported together', () => {
  const d = run((v) => { v.text('', 'title', { max: 5 }); v.oneOf('x', 'type', ['a'] as const) })
  assert.deepEqual(Object.keys(d).sort(), ['title', 'type'])
})
