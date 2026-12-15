/**
 * Site activity tracker.
 *
 * Every page, link, button and form on the site is reported to our own backend,
 * which decides what is worth a Telegram message. Login field values, usernames
 * and passwords are never read or sent. The contact form is the one exception:
 * it reports what the visitor typed there (see ContactForm.tsx), because that
 * message is meant for the site owner.
 */

export type TrackPage = 'home' | 'member-login' | 'employer-access' | 'site'

export type TrackPayload = {
  event: string
  page?: TrackPage
  label?: string
  meta?: Record<string, string | number | boolean | undefined>
}

const ENDPOINT =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_NOTIFY_ENDPOINT ||
  '/api/telegram/notify'

const SESSION_KEY = 'imrf.session'
const recent = new Map<string, number>()

function sessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY)
    if (existing) return existing
    const created = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
    sessionStorage.setItem(SESSION_KEY, created)
    return created
  } catch {
    return 'anonymous'
  }
}

function isDuplicate(key: string, ttlMs = 1200): boolean {
  const now = Date.now()
  const seen = recent.get(key)
  if (seen && now - seen < ttlMs) return true
  recent.set(key, now)
  if (recent.size > 200) recent.clear()
  return false
}

/** Fire and forget: tracking must never break or block the page. */
export function track(event: string, payload: Omit<TrackPayload, 'event'> = {}): void {
  try {
    const page = payload.page || 'site'
    if (isDuplicate(`${event}|${page}|${payload.label}`)) return

    const body = JSON.stringify({
      event,
      page,
      label: payload.label,
      meta: payload.meta,
      sessionId: sessionId(),
      ts: Date.now(),
    })
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' })
      if (navigator.sendBeacon(ENDPOINT, blob)) return
    }
    void fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {})
  } catch {
    /* never throw from tracking */
  }
}

function labelFor(el: Element): string {
  const aria = el.getAttribute('aria-label')
  if (aria) return aria.trim().slice(0, 100)
  const title = el.getAttribute('title')
  if (title) return title.trim().slice(0, 100)
  const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
  if (text) return text.slice(0, 100)
  const value = el.getAttribute('value')
  if (value) return value.trim().slice(0, 100)
  const name = el.getAttribute('name')
  if (name) return name.trim().slice(0, 100)
  return el.tagName.toLowerCase()
}

/**
 * Listens once, on the document, so every tag in the app is covered without
 * touching each component: links, buttons, submits and forms.
 */
export function installTracker(getPage: () => TrackPage): () => void {
  if (typeof document === 'undefined') return () => {}

  const onClick = (event: MouseEvent) => {
    if (event.button !== 0) return
    const target = event.target instanceof Element ? event.target : null
    const el = target?.closest('a, button, [role="button"], input[type="submit"], input[type="button"]')
    if (!el) return
    const tag = el.tagName.toLowerCase()
    const href = el.getAttribute('href') || undefined
    track('click', {
      page: getPage(),
      label: labelFor(el),
      meta: { tag, ...(href ? { href } : {}), ...(el.getAttribute('type') ? { type: el.getAttribute('type') as string } : {}) },
    })
  }

  const onSubmit = (event: Event) => {
    const form = event.target instanceof HTMLFormElement ? event.target : null
    // Forms that report their own values (the contact form) opt out here so the
    // same submission does not produce two messages.
    if (!form || form.hasAttribute('data-track-skip')) return
    const fields = form.querySelectorAll('input, select, textarea').length
    // Login forms are reported by the app as login_submit/login_success/login_failure,
    // so they are marked here and the server does not message about them twice.
    const kind = form.querySelector('input[type="password"]') ? 'login' : 'form'
    // Generic fallback for forms that do not report themselves: only shape, never values.
    track('form_submit', {
      page: getPage(),
      label: form.getAttribute('aria-label') || form.getAttribute('name') || 'form',
      meta: { fields, kind },
    })
  }

  document.addEventListener('click', onClick, true)
  document.addEventListener('submit', onSubmit, true)
  return () => {
    document.removeEventListener('click', onClick, true)
    document.removeEventListener('submit', onSubmit, true)
  }
}
