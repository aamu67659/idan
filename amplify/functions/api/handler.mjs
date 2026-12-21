import { timingSafeEqual } from 'node:crypto'
import { formatEvent, getWebhookSecret, sendTelegramMessage, telegramConfigured } from '../../../server/telegram.mjs'

const NOTIFY_EVENTS = new Set(
  (process.env.NOTIFY_EVENTS || 'form_submit,login_submit,login_success,login_failure')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
)
const MIN_SEND_INTERVAL_MS = Number(process.env.NOTIFY_MIN_INTERVAL_MS || 900)
const MAX_BODY_BYTES = 8 * 1024
const MAX_RATE_BUCKETS = 1000
const MAX_NOTIFICATIONS_PER_MINUTE = 20
const startedAt = Date.now()
const stats = { events: {}, pages: {}, total: 0, sent: 0, dropped: 0, failed: 0, startedAt }
const rateBuckets = new Map()
const dedupe = new Map()
let lastSendAt = 0
let sendChain = Promise.resolve()
let notificationWindowStartedAt = Date.now()
let notificationCount = 0

const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
}

function response(statusCode, body, headers = {}) {
  const isJson = typeof body === 'object' && body !== null
  return {
    statusCode,
    headers: {
      ...SECURITY_HEADERS,
      'content-type': isJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      ...headers,
    },
    body: isJson ? JSON.stringify(body) : String(body ?? ''),
  }
}

function rateLimited(ip, limit = 60, windowMs = 60_000) {
  const now = Date.now()
  const bucket = rateBuckets.get(ip) || { count: 0, resetAt: now + windowMs }
  if (now > bucket.resetAt) {
    bucket.count = 0
    bucket.resetAt = now + windowMs
  }
  bucket.count += 1
  rateBuckets.delete(ip)
  rateBuckets.set(ip, bucket)

  if (rateBuckets.size > MAX_RATE_BUCKETS) {
    for (const [key, value] of rateBuckets) {
      if (now > value.resetAt) rateBuckets.delete(key)
    }
    while (rateBuckets.size > MAX_RATE_BUCKETS) {
      rateBuckets.delete(rateBuckets.keys().next().value)
    }
  }

  return bucket.count > limit
}

function notificationRateLimited() {
  const now = Date.now()
  if (now - notificationWindowStartedAt >= 60_000) {
    notificationWindowStartedAt = now
    notificationCount = 0
  }
  if (notificationCount >= MAX_NOTIFICATIONS_PER_MINUTE) return true
  notificationCount += 1
  return false
}

function isDuplicate(key, ttlMs = 4000) {
  const now = Date.now()
  const seen = dedupe.get(key)
  if (seen && now - seen < ttlMs) return true
  dedupe.set(key, now)
  if (dedupe.size > 500) {
    for (const [duplicateKey, timestamp] of dedupe) {
      if (now - timestamp > ttlMs) dedupe.delete(duplicateKey)
    }
  }
  return false
}

function secureEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false
  const leftBuffer = Buffer.from(left)
  const rightBuffer = Buffer.from(right)
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
}

function sanitizeEvent(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('Invalid event payload'), { status: 400 })
  }

  const event = String(input.event || '').trim()
  const page = String(input.page || 'site').trim()
  if (!/^[a-z0-9_:-]{1,40}$/.test(event)) throw Object.assign(new Error('Invalid event name'), { status: 400 })
  if (!/^[a-z0-9_:-]{1,40}$/.test(page)) throw Object.assign(new Error('Invalid page name'), { status: 400 })

  const meta = {}
  if (input.meta && typeof input.meta === 'object' && !Array.isArray(input.meta)) {
    for (const [key, value] of Object.entries(input.meta).slice(0, 8)) {
      if (!/^[a-zA-Z0-9 _.-]{1,40}$/.test(key)) continue
      if (value === null || value === undefined || typeof value === 'object') continue
      meta[key] = String(value).slice(0, 200)
    }
  }

  return {
    event,
    page,
    label: input.label ? String(input.label).slice(0, 120) : '',
    meta,
    sessionId: input.sessionId ? String(input.sessionId).slice(0, 32).replace(/[^a-zA-Z0-9-]/g, '') : '',
    ts: Number(input.ts) || Date.now(),
  }
}

function requestBody(event) {
  if (!event.body) return {}
  const body = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64')
    : Buffer.from(event.body, 'utf8')
  if (body.length > MAX_BODY_BYTES) throw Object.assign(new Error('Payload too large'), { status: 413 })
  try {
    return JSON.parse(body.toString('utf8'))
  } catch {
    throw Object.assign(new Error('Invalid JSON'), { status: 400 })
  }
}

async function handleNotify(event, headers, ip) {
  if (rateLimited(ip, 300)) return response(429, { ok: false, error: 'Too many requests' })

  if (headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return response(415, { ok: false, error: 'Content-Type must be application/json' })
  }

  let trackedEvent
  try {
    trackedEvent = sanitizeEvent(requestBody(event))
  } catch (error) {
    return response(error.status || 400, { ok: false, error: error.message })
  }

  stats.total += 1
  stats.events[trackedEvent.event] = (stats.events[trackedEvent.event] || 0) + 1
  stats.pages[trackedEvent.page] = (stats.pages[trackedEvent.page] || 0) + 1

  const coveredByLoginEvents =
    trackedEvent.event === 'form_submit' &&
    trackedEvent.meta?.kind === 'login' &&
    ['login_submit', 'login_success', 'login_failure'].some((name) => NOTIFY_EVENTS.has(name))
  const shouldNotify = NOTIFY_EVENTS.has(trackedEvent.event) && !coveredByLoginEvents

  if (!shouldNotify) {
    return response(202, {
      ok: true,
      notified: false,
      reason: coveredByLoginEvents ? 'covered by login events' : 'event not in NOTIFY_EVENTS',
    })
  }

  if (!telegramConfigured()) {
    stats.dropped += 1
    return response(202, { ok: true, notified: false, reason: 'Telegram not configured' })
  }

  const duplicateKey = `${trackedEvent.event}|${trackedEvent.page}|${trackedEvent.label}`
  if (isDuplicate(duplicateKey)) {
    stats.dropped += 1
    return response(202, { ok: true, notified: false, reason: 'duplicate' })
  }

  if (notificationRateLimited()) {
    stats.dropped += 1
    return response(429, { ok: false, error: 'Notification limit reached' })
  }

  const text = formatEvent(trackedEvent)
  const job = sendChain.then(async () => {
    const wait = Math.max(0, lastSendAt + MIN_SEND_INTERVAL_MS - Date.now())
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait))
    lastSendAt = Date.now()
    await sendTelegramMessage(text)
  })
  sendChain = job.catch(() => {})

  try {
    await job
    stats.sent += 1
    return response(200, { ok: true, notified: true })
  } catch (error) {
    stats.failed += 1
    console.error('[telegram] send failed:', error.message)
    return response(502, { ok: false, error: 'Telegram send failed' })
  }
}

async function handleWebhook(event, headers, ip) {
  if (rateLimited(`webhook:${ip}`, 120)) return response(429, { ok: false })
  if (!getWebhookSecret() || !secureEqual(getWebhookSecret(), headers['x-telegram-bot-api-secret-token'])) {
    return response(401, { ok: false })
  }
  if (headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return response(415, { ok: false })
  }

  let update
  try {
    update = requestBody(event)
  } catch {
    return response(400, { ok: false })
  }

  const message = update?.message
  const text = (message?.text || '').trim()
  const chatId = message?.chat?.id
  if (!chatId || !text.startsWith('/')) return response(200, { ok: true })

  const command = text.split(/\s+/)[0].split('@')[0]
  const uptimeMin = Math.round((Date.now() - stats.startedAt) / 60000)

  try {
    if (command === '/start' || command === '/help') {
      await sendTelegramMessage(
        [
          '🤖 <b>IMRF site bot</b>',
          '',
          'This bot reports activity from your site.',
          '',
          '<b>Commands</b>',
          '/stats — activity counters',
          '/health — is the bot wired up',
          '/events — which events notify you',
        ].join('\n'),
        { chatId },
      )
    } else if (command === '/stats') {
      const top = Object.entries(stats.events)
        .sort((left, right) => right[1] - left[1])
        .slice(0, 10)
        .map(([name, count]) => `• ${name}: ${count}`)
        .join('\n') || '• no events yet'
      await sendTelegramMessage(
        [
          '📊 <b>Site activity</b>',
          `Total events: ${stats.total}`,
          `Sent to Telegram: ${stats.sent}`,
          `Skipped: ${stats.dropped}`,
          `Failed: ${stats.failed}`,
          `Uptime: ${uptimeMin} min`,
          '',
          '<b>By event</b>',
          top,
        ].join('\n'),
        { chatId },
      )
    } else if (command === '/health') {
      await sendTelegramMessage(
        `🟢 Online. Telegram configured: ${telegramConfigured() ? 'yes' : 'no'}. Uptime: ${uptimeMin} min.`,
        { chatId },
      )
    } else if (command === '/events') {
      await sendTelegramMessage(
        `🔔 Notifying on:\n${[...NOTIFY_EVENTS].map((name) => `• ${name}`).join('\n')}`,
        { chatId },
      )
    } else {
      await sendTelegramMessage('Unknown command. Try /help.', { chatId })
    }
  } catch (error) {
    console.error('[telegram] webhook reply failed:', error.message)
  }

  return response(200, { ok: true })
}

export async function handler(event) {
  const path = event.rawPath || event.requestContext?.http?.path || '/'
  const method = event.requestContext?.http?.method || event.httpMethod || 'GET'
  const headers = Object.fromEntries(
    Object.entries(event.headers || {}).map(([name, value]) => [name.toLowerCase(), value]),
  )
  const ip = event.requestContext?.http?.sourceIp || 'unknown'

  if (method === 'OPTIONS') {
    return response(204, '', { allow: 'GET, HEAD, POST, OPTIONS' })
  }

  try {
    if (path === '/api/health' && method === 'GET') {
      return response(200, {
        ok: true,
        telegramConfigured: telegramConfigured(),
        uptimeSec: Math.round((Date.now() - stats.startedAt) / 1000),
      })
    }

    if (path === '/api/config' && method === 'GET') {
      return response(200, {
        ok: true,
        siteName: process.env.SITE_NAME || 'IMRF Site',
        telegramConfigured: telegramConfigured(),
        notifyEvents: [...NOTIFY_EVENTS],
      })
    }

    if (path === '/api/stats' && method === 'GET') {
      const token = process.env.STATS_TOKEN
      if (!token) return response(404, { ok: false })
      if (!secureEqual(headers.authorization, `Bearer ${token}`)) return response(401, { ok: false })
      return response(200, {
        ok: true,
        ...stats,
        notifyEvents: [...NOTIFY_EVENTS],
        uptimeSec: Math.round((Date.now() - stats.startedAt) / 1000),
      })
    }

    if (path === '/api/telegram/notify' && method === 'POST') {
      return await handleNotify(event, headers, ip)
    }

    if (path === '/api/telegram/webhook' && method === 'POST') {
      return await handleWebhook(event, headers, ip)
    }

    if (path.startsWith('/api/')) return response(404, { ok: false, error: 'Unknown route' })
    return response(404, { ok: false, error: 'Unknown route' })
  } catch (error) {
    console.error('[api] unhandled:', error)
    return response(500, { ok: false, error: 'Internal error' })
  }
}
