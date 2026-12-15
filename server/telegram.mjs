/**
 * Telegram Bot API helpers.
 *
 * The bot token never leaves the server. The browser only ever talks to our own
 * /api/telegram/* routes, which is why the token can live in host env vars.
 */

import { createHash } from 'node:crypto'

const apiBase = () => process.env.TELEGRAM_API_BASE || 'https://api.telegram.org'

export const telegramConfigured = () =>
  Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)

export function getWebhookSecret() {
  if (process.env.TELEGRAM_WEBHOOK_SECRET) return process.env.TELEGRAM_WEBHOOK_SECRET

  const token = process.env.TELEGRAM_BOT_TOKEN
  return token ? createHash('sha256').update(`imrf-telegram-webhook:${token}`).digest('hex') : ''
}

/** Telegram accepts a limited subset of HTML; escape everything we inject. */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/** Calls sendMessage. Throws with a readable message on failure. */
export async function sendTelegramMessage(text, { chatId, disablePreview = true } = {}) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const target = chatId || process.env.TELEGRAM_CHAT_ID
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not set')
  if (!target) throw new Error('TELEGRAM_CHAT_ID is not set')

  const url = `${apiBase()}/bot${token}/sendMessage`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10_000)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: target,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: disablePreview,
      }),
      signal: controller.signal,
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok || body.ok === false) {
      throw new Error(body.description || `Telegram responded ${res.status}`)
    }
    return body.result
  } finally {
    clearTimeout(timer)
  }
}

const PAGE_LABELS = {
  home: 'Home',
  'member-login': 'Member Access login',
  'employer-access': 'Employer Access login',
  site: 'Site',
}

const EVENT_LABELS = {
  page_view: 'Page view',
  form_submit: 'Form submitted',
  login_submit: 'Login attempt',
  login_success: 'Login succeeded',
  login_failure: 'Login failed',
  click: 'Click',
  search_open: 'Search opened',
  slideshow_toggle: 'Slideshow toggled',
}

function formatTime(date) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: process.env.NOTIFY_TIMEZONE || 'America/Chicago',
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date)
}

const ICONS = {
  page_view: '👁',
  form_submit: '📝',
  login_submit: '🔐',
  login_success: '✅',
  login_failure: '⚠️',
  click: '👆',
  search_open: '🔎',
  slideshow_toggle: '🎞',
}

/** Builds the Telegram message for one tracked event. */
export function formatEvent(event) {
  // The contact form reports its values as a form_submit marked kind=contact.
  const isContact = event.event === 'form_submit' && event.meta?.kind === 'contact'
  const icon = isContact ? '✉️' : ICONS[event.event] || '🔔'
  const title = isContact ? 'Contact message' : EVENT_LABELS[event.event] || event.event
  const page = PAGE_LABELS[event.page] || event.page || 'Unknown page'

  const lines = [
    `${icon} <b>${escapeHtml(title)}</b>`,
    `<b>Page:</b> ${escapeHtml(page)}`,
  ]

  if (event.label) lines.push(`<b>Element:</b> ${escapeHtml(event.label)}`)
  if (event.meta && typeof event.meta === 'object') {
    for (const [key, value] of Object.entries(event.meta)) {
      if (key === 'kind') continue // internal marker, not for the message
      if (value === undefined || value === null || value === '') continue
      if (typeof value === 'object') continue
      lines.push(`<b>${escapeHtml(key)}:</b> ${escapeHtml(String(value).slice(0, 200))}`)
    }
  }

  lines.push(`<b>Time:</b> ${escapeHtml(formatTime(new Date(event.ts || Date.now())))}`)
  if (event.sessionId) lines.push(`<b>Session:</b> <code>${escapeHtml(event.sessionId)}</code>`)
  return lines.join('\n')
}
