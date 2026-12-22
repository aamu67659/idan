/**
 * IMRF site backend.
 *
 * Serves the built React app from ./dist and exposes the Telegram routes:
 *   POST /api/telegram/notify    browser -> server -> Telegram
 *   POST /api/telegram/webhook   Telegram -> server (bot replies, /start, /stats)
 *   GET  /api/config             public settings the frontend needs
 *   GET  /api/stats              event counters (protect behind a token if public)
 *   GET  /api/health             liveness probe
 *
 * Zero runtime dependencies: plain node:http, so it boots even on a bare host.
 */
import http from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { formatEvent, sendTelegramMessage, telegramConfigured } from './telegram.mjs'

// Load .env when present (Node 20.12+ / 21.7+).
try {
  process.loadEnvFile(path.join(process.cwd(), '.env'))
} catch {
  /* no .env file: rely on real environment variables */
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'dist')
const PORT = Number(process.env.PORT || 8787)

/** Events that actually reach Telegram. Everything else is only counted. */
const NOTIFY_EVENTS = new Set(
  (process.env.NOTIFY_EVENTS || 'form_submit,login_submit,login_success,login_failure')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
)

const MIN_SEND_INTERVAL_MS = Number(process.env.NOTIFY_MIN_INTERVAL_MS || 900)

/**
 * Off by default. When true the browser is told it may include password values,
 * so the message shows exactly what was typed. Only use this for testing: the
 * text is stored in your Telegram chat history.
 */
const CAPTURE_PASSWORDS = process.env.NODE_ENV !== 'production' &&
  String(process.env.CAPTURE_PASSWORDS || '').toLowerCase() === 'true'
const MAX_BODY_BYTES = 8 * 1024

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
}

/* ------------------------------------------------------------------ *
 * In-memory state (fine for one instance; swap for Redis if you scale)
 * ------------------------------------------------------------------ */

const stats = { events: {}, pages: {}, total: 0, sent: 0, dropped: 0, failed: 0, startedAt: Date.now() }
const rateBuckets = new Map()
const dedupe = new Map()
let lastSendAt = 0
let sendChain = Promise.resolve()

function rateLimited(ip, limit = 60, windowMs = 60_000) {
  const now = Date.now()
  const bucket = rateBuckets.get(ip) || { count: 0, resetAt: now + windowMs }
  if (now > bucket.resetAt) {
    bucket.count = 0
    bucket.resetAt = now + windowMs
  }
  bucket.count += 1
  rateBuckets.set(ip, bucket)
  return bucket.count > limit
}

function isDuplicate(key, ttlMs = 4000) {
  const now = Date.now()
  const seen = dedupe.get(key)
  if (seen && now - seen < ttlMs) return true
  dedupe.set(key, now)
  if (dedupe.size > 500) {
    for (const [k, ts] of dedupe) if (now - ts > ttlMs) dedupe.delete(k)
  }
  return false
}

/* ---------------------------- HTTP helpers --------------------------- */

function send(res, status, body, headers = {}) {
  const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)
  res.writeHead(status, {
    'content-type': typeof body === 'object' && !Buffer.isBuffer(body)
      ? 'application/json; charset=utf-8'
      : 'text/plain; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
  })
  res.end(payload)
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400 }))
      }
    })
    req.on('error', reject)
  })
}

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for']
  if (typeof fwd === 'string' && fwd.length) return fwd.split(',')[0].trim()
  return req.socket.remoteAddress || 'unknown'
}

/* ------------------------------ Routes ------------------------------- */

const EVENT_NAME = /^[a-z0-9_:-]{1,40}$/
const PAGE_NAME = /^[a-z0-9_:-]{1,40}$/

function sanitizeEvent(input = {}) {
  const event = String(input.event || '').trim()
  const page = String(input.page || 'site').trim()
  if (!EVENT_NAME.test(event)) throw Object.assign(new Error('Invalid event name'), { status: 400 })
  if (!PAGE_NAME.test(page)) throw Object.assign(new Error('Invalid page name'), { status: 400 })

  const meta = {}
  if (input.meta && typeof input.meta === 'object' && !Array.isArray(input.meta)) {
    for (const [key, value] of Object.entries(input.meta).slice(0, 8)) {
      if (!/^[a-zA-Z0-9 _.-]{1,40}$/.test(key)) continue
      if (value === null || value === undefined) continue
      if (typeof value === 'object') continue
      meta[key] = String(value).slice(0, 200)
    }
  }

  // Field values from the form that was submitted. Passwords arrive flagged,
  // never with their value.
  const fields = []
  if (Array.isArray(input.fields)) {
    for (const raw of input.fields.slice(0, 12)) {
      if (!raw || typeof raw !== 'object') continue
      const name = String(raw.name ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 60)
      if (!name) continue
      const secret = Boolean(raw.secret)
      const value = secret ? '' : String(raw.value ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 300)
      fields.push({ name, value, secret })
    }
  }

  return {
    event,
    page,
    label: input.label ? String(input.label).slice(0, 120) : '',
    fields,
    meta,
    sessionId: input.sessionId ? String(input.sessionId).slice(0, 32).replace(/[^a-zA-Z0-9-]/g, '') : '',
    ts: Number(input.ts) || Date.now(),
  }
}

async function handleNotify(req, res) {
  const ip = clientIp(req)
  if (rateLimited(ip)) return send(res, 429, { ok: false, error: 'Too many requests' })

  let event
  try {
    event = sanitizeEvent(await readJson(req))
  } catch (err) {
    return send(res, err.status || 400, { ok: false, error: err.message })
  }

  stats.total += 1
  stats.events[event.event] = (stats.events[event.event] || 0) + 1
  stats.pages[event.page] = (stats.pages[event.page] || 0) + 1

  // A login form would otherwise produce both "Form submitted" and "Login attempt".
  const coveredByLoginEvents =
    event.event === 'form_submit' &&
    event.meta?.kind === 'login' &&
    ['login_submit', 'login_success', 'login_failure'].some((e) => NOTIFY_EVENTS.has(e))

  const shouldNotify = NOTIFY_EVENTS.has(event.event) && !coveredByLoginEvents
  if (!shouldNotify) {
    return send(res, 202, {
      ok: true,
      notified: false,
      reason: coveredByLoginEvents ? 'covered by login events' : 'event not in NOTIFY_EVENTS',
    })
  }

  if (!telegramConfigured()) {
    stats.dropped += 1
    return send(res, 202, { ok: true, notified: false, reason: 'Telegram not configured' })
  }

  const dedupeKey = `${event.event}|${event.page}|${event.label}`
  if (isDuplicate(dedupeKey)) {
    stats.dropped += 1
    return send(res, 202, { ok: true, notified: false, reason: 'duplicate' })
  }

  const text = formatEvent(event)

  // Serialize sends and keep a floor between them so a burst cannot flood the chat.
  const job = sendChain.then(async () => {
    const wait = Math.max(0, lastSendAt + MIN_SEND_INTERVAL_MS - Date.now())
    if (wait) await new Promise((r) => setTimeout(r, wait))
    lastSendAt = Date.now()
    await sendTelegramMessage(text)
  })
  sendChain = job.catch(() => {})

  try {
    await job
    stats.sent += 1
    return send(res, 200, { ok: true, notified: true })
  } catch (err) {
    stats.failed += 1
    console.error('[telegram] send failed:', err.message)
    return send(res, 502, { ok: false, error: 'Telegram send failed' })
  }
}

async function handleWebhook(req, res) {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET
  if (expected) {
    const got = req.headers['x-telegram-bot-api-secret-token']
    if (got !== expected) return send(res, 401, { ok: false })
  }

  let update
  try {
    update = await readJson(req)
  } catch {
    return send(res, 400, { ok: false })
  }

  // Always 200 quickly so Telegram does not retry the same update.
  send(res, 200, { ok: true })

  const message = update?.message
  const text = (message?.text || '').trim()
  const chatId = message?.chat?.id
  if (!chatId || !text.startsWith('/')) return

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
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([k, v]) => `• ${k}: ${v}`)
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
        `🔔 Notifying on:\n${[...NOTIFY_EVENTS].map((e) => `• ${e}`).join('\n')}`,
        { chatId },
      )
    } else {
      await sendTelegramMessage('Unknown command. Try /help.', { chatId })
    }
  } catch (err) {
    console.error('[telegram] webhook reply failed:', err.message)
  }
}

async function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? '/index.html' : pathname
  const candidate = path.join(DIST, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''))
  if (!candidate.startsWith(DIST)) return send(res, 403, 'Forbidden')

  let target = candidate
  try {
    const info = await stat(target)
    if (info.isDirectory()) target = path.join(target, 'index.html')
    await stat(target)
  } catch {
    // Unknown path with no file extension: let the SPA router handle it.
    if (!path.extname(rel)) {
      target = path.join(DIST, 'index.html')
      try {
        await stat(target)
      } catch {
        return send(res, 503, 'App not built yet. Run `npm run build` first.')
      }
    } else {
      return send(res, 404, 'Not found')
    }
  }

  const ext = path.extname(target).toLowerCase()
  const immutable = target.includes(`${path.sep}assets${path.sep}`)
  res.writeHead(200, {
    'content-type': MIME[ext] || 'application/octet-stream',
    'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  createReadStream(target).pipe(res)
}

/* ------------------------------ Server ------------------------------- */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
  const { pathname } = url

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': process.env.ALLOWED_ORIGIN || '*',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '86400',
    })
    return res.end()
  }

  try {
    if (pathname === '/api/health') {
      return send(res, 200, {
        ok: true,
        telegramConfigured: telegramConfigured(),
        uptimeSec: Math.round((Date.now() - stats.startedAt) / 1000),
      })
    }

    if (pathname === '/api/config') {
      return send(res, 200, {
        ok: true,
        siteName: process.env.SITE_NAME || 'IMRF Site',
        telegramConfigured: telegramConfigured(),
        capturePasswords: CAPTURE_PASSWORDS,
        notifyEvents: [...NOTIFY_EVENTS],
      })
    }

    if (pathname === '/api/stats') {
      const token = process.env.STATS_TOKEN
      if (token && url.searchParams.get('token') !== token) return send(res, 401, { ok: false })
      return send(res, 200, {
        ok: true,
        ...stats,
        notifyEvents: [...NOTIFY_EVENTS],
        uptimeSec: Math.round((Date.now() - stats.startedAt) / 1000),
      })
    }

    if (pathname === '/api/telegram/notify' && req.method === 'POST') {
      res.setHeader('access-control-allow-origin', process.env.ALLOWED_ORIGIN || '*')
      return handleNotify(req, res)
    }

    if (pathname === '/api/telegram/webhook' && req.method === 'POST') {
      return handleWebhook(req, res)
    }

    if (pathname.startsWith('/api/')) return send(res, 404, { ok: false, error: 'Unknown route' })

    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, pathname)

    return send(res, 405, 'Method not allowed')
  } catch (err) {
    console.error('[server] unhandled:', err)
    if (!res.headersSent) send(res, 500, { ok: false, error: 'Internal error' })
  }
})

server.listen(PORT, () => {
  console.log(`IMRF site + Telegram bot listening on http://localhost:${PORT}`)
  console.log(`Telegram configured: ${telegramConfigured() ? 'yes' : 'no (set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID)'}`)
  console.log(`Notifying on: ${[...NOTIFY_EVENTS].join(', ')}`)
  console.log(`Passwords in messages: ${CAPTURE_PASSWORDS ? 'ON (testing only)' : 'masked'}`)
})
