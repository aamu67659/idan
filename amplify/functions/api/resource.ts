import { defineFunction, secret } from '@aws-amplify/backend'

export const api = defineFunction({
  name: 'imrf-api',
  entry: './handler.mjs',
  timeoutSeconds: 25,
  memoryMB: 256,
  environment: {
    TELEGRAM_BOT_TOKEN: secret('TELEGRAM_BOT_TOKEN'),
    TELEGRAM_CHAT_ID: secret('TELEGRAM_CHAT_ID'),
    STATS_TOKEN: secret('STATS_TOKEN'),
    NOTIFY_EVENTS: process.env.NOTIFY_EVENTS || 'form_submit,login_submit,login_success,login_failure',
    NOTIFY_TIMEZONE: process.env.NOTIFY_TIMEZONE || 'America/Chicago',
    NOTIFY_MIN_INTERVAL_MS: process.env.NOTIFY_MIN_INTERVAL_MS || '900',
    SITE_NAME: process.env.SITE_NAME || 'IMRF Site',
  },
})
