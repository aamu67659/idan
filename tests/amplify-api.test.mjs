import assert from 'node:assert/strict'
import test from 'node:test'
import { handler } from '../amplify/functions/api/handler.mjs'

function request(path, method = 'GET', extra = {}) {
  return {
    rawPath: path,
    headers: {},
    requestContext: { http: { method, sourceIp: '127.0.0.1' } },
    ...extra,
  }
}

test('health route returns Lambda status', async () => {
  const result = await handler(request('/api/health'))
  assert.equal(result.statusCode, 200)
  assert.equal(JSON.parse(result.body).ok, true)
})

test('config route exposes public settings', async () => {
  const result = await handler(request('/api/config'))
  const body = JSON.parse(result.body)
  assert.equal(result.statusCode, 200)
  assert.equal(body.siteName, 'IMRF Site')
  assert.ok(Array.isArray(body.notifyEvents))
})

test('notify route rejects non-JSON content types', async () => {
  const result = await handler(request('/api/telegram/notify', 'POST'))
  assert.equal(result.statusCode, 415)
})

test('unknown API paths return 404', async () => {
  const result = await handler(request('/api/missing'))
  assert.equal(result.statusCode, 404)
})
