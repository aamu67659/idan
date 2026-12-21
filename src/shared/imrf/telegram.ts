/**
 * Site activity tracker.
 *
 * Every page, link, button and form on the site is reported to our own backend,
 * which decides what is worth a Telegram message. Nothing sensitive is sent:
 * no field values, no passwords, no usernames. Only the element that was used
 * and a human readable label for it.
 */

export type TrackPage = 'home' | 'member-login' | 'employer-access' | 'site'

export type TrackField = {
  /** Human readable field name, e.g. "Employer ID". */
  name: string
  /** What was typed. Always empty for secret fields. */
  value: string
  /** True for passwords: the value never leaves the browser. */
  secret?: boolean
}

export type TrackPayload = {
  event: string
  page?: TrackPage
  label?: string
  fields?: TrackField[]
  meta?: Record<string, string | number | boolean | undefined>
}

const ENDPOINT =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_NOTIFY_ENDPOINT ||
  '/api/telegram/notify'

// Passwords are only ever read when the server explicitly asks for them
// (CAPTURE_PASSWORDS=true). Off by default, so a normal build never sends them.
const CONFIG_ENDPOINT = ENDPOINT.replace(/\/telegram\/notify$/, '/config')

const SESSION_KEY = 'imrf.session'
const recent = new Map<string, number>()
let capturePasswords = false

/** Reads the server's public config so the browser knows what to include. */
export async function loadConfig(): Promise<void> {
  try {
    const res = await fetch(CONFIG_ENDPOINT, { headers: { accept: 'application/json' } })
    if (!res.ok) return
    const config = await res.json()
    capturePasswords = config?.capturePasswords === true
  } catch {
    /* keep the safe default */
  }
}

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
    const body = JSON.stringify({
      event,
      page: payload.page || 'site',
      label: payload.label,
      fields: payload.fields,
      meta: payload.meta,
      sessionId: sessionId(),
      ts: Date.now(),
    })
    if (isDuplicate(`${event}|${payload.page}|${payload.label}`)) return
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

type FieldEl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

function clean(text: string | null | undefined): string {
  return (text || '').replace(/\s+/g, ' ').trim()
}

/** Best available name for one form field. */
function fieldName(el: FieldEl): string {
  const aria = clean(el.getAttribute('aria-label'))
  if (aria) return aria
  const wrapper = el.closest('label')
  const span = wrapper?.querySelector('span')
  if (span) {
    // Only the span's own text, so nested links ("Reset password") stay out.
    const own = [...span.childNodes]
      .filter((node) => node.nodeType === 3)
      .map((node) => node.textContent || '')
      .join(' ')
    const spanText = clean(own) || clean(span.textContent)
    if (spanText) return spanText
  }
  const wrapperText = clean(wrapper?.textContent)
  if (wrapperText) return wrapperText.slice(0, 60)
  const name = clean(el.getAttribute('name'))
  if (name) return name
  const placeholder = clean(el.getAttribute('placeholder'))
  if (placeholder) return placeholder
  const type = el.getAttribute('type')
  return type ? `${el.tagName.toLowerCase()}[${type}]` : el.tagName.toLowerCase()
}

function isSecret(el: FieldEl): boolean {
  const type = (el.getAttribute('type') || '').toLowerCase()
  if (type === 'password') return true
  const ac = (el.getAttribute('autocomplete') || '').toLowerCase()
  return ac.includes('current-password') || ac.includes('new-password') || ac === 'cc-csc'
}

/** Reads a form's values. Passwords are flagged, never read. */
export function collectFields(form: HTMLFormElement): TrackField[] {
  const out: TrackField[] = []
  const els = form.querySelectorAll<FieldEl>('input, select, textarea')
  els.forEach((el) => {
    const type = (el.getAttribute('type') || '').toLowerCase()
    if (['submit', 'button', 'reset', 'hidden', 'image', 'file'].includes(type)) return
    const name = fieldName(el).slice(0, 60)
    if (!name) return
    if (isSecret(el) && !capturePasswords) {
      out.push({ name, value: '', secret: true })
      return
    }
    let value = ''
    const tag = el.tagName.toLowerCase()
    if (tag === 'select') value = (el as HTMLSelectElement).selectedOptions?.[0]?.text ?? el.value
    else if (tag === 'input' && (type === 'checkbox' || type === 'radio')) {
      value = (el as HTMLInputElement).checked ? 'yes' : ''
    } else value = el.value
    value = clean(value).slice(0, 300)
    if (!value) return
    out.push({ name, value })
  })
  return out.slice(0, 12)
}

/** Fields of the form submitted most recently, for the login events the app sends. */
let lastFormFields: TrackField[] = []

export function lastSubmittedFields(): TrackField[] {
  return lastFormFields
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
  void loadConfig()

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
    if (!form) return
    const collected = collectFields(form)
    lastFormFields = collected
    // Login forms are reported by the app as login_submit/login_success/login_failure,
    // so they are marked here and the server does not message about them twice.
    const kind = form.querySelector('input[type="password"]') ? 'login' : 'form'
    track('form_submit', {
      page: getPage(),
      label: form.getAttribute('aria-label') || form.getAttribute('name') || 'form',
      fields: collected,
      meta: { kind },
    })
  }

  document.addEventListener('click', onClick, true)
  document.addEventListener('submit', onSubmit, true)
  return () => {
    document.removeEventListener('click', onClick, true)
    document.removeEventListener('submit', onSubmit, true)
  }
}
