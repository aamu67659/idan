/**
 * Registers (or removes) the Telegram webhook for this bot.
 *
 *   PUBLIC_URL=https://your-site.com npm run bot:webhook
 *   npm run bot:webhook:delete
 *
 * Needs TELEGRAM_BOT_TOKEN and PUBLIC_URL in the environment (.env is read too).
 */
import path from 'node:path'
import { getWebhookSecret } from '../server/telegram.mjs'

try {
  process.loadEnvFile(path.join(process.cwd(), '.env'))
} catch {
  /* rely on real env vars */
}

const API_BASE = process.env.TELEGRAM_API_BASE || 'https://api.telegram.org'
const token = process.env.TELEGRAM_BOT_TOKEN
const del = process.argv.includes('--delete')

if (!token) {
  console.error('TELEGRAM_BOT_TOKEN is missing. Put it in .env or export it.')
  process.exit(1)
}

async function call(method, body) {
  const res = await fetch(`${API_BASE}/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || json.ok === false) {
    console.error(`${method} failed:`, json.description || res.status)
    process.exit(1)
  }
  return json.result
}

if (del) {
  await call('deleteWebhook', { drop_pending_updates: false })
  console.log('Webhook removed. The bot will no longer receive updates.')
  process.exit(0)
}

const publicUrl = process.env.PUBLIC_URL
if (!publicUrl) {
  console.error('PUBLIC_URL is missing, e.g. PUBLIC_URL=https://your-site.com npm run bot:webhook')
  process.exit(1)
}

const url = `${publicUrl.replace(/\/$/, '')}/api/telegram/webhook`
const result = await call('setWebhook', {
  url,
  secret_token: getWebhookSecret(),
  allowed_updates: ['message'],
  drop_pending_updates: true,
})

console.log(`Webhook set to ${url}`)
console.log(result?.description || 'ok')

const me = await call('getMe', {})
console.log(`Bot: @${me.username} (id ${me.id})`)
