import { useState, type FormEvent } from 'react'
import { Mail, Send } from 'lucide-react'

import { track } from './telegram'

/** Matches the per-field limit the server applies before messaging. */
const LIMIT = 200

const INPUT =
  'mt-1.5 w-full rounded-md border border-line bg-white px-3 py-2.5 outline-none transition-colors duration-150 focus:border-blue focus:ring-2 focus:ring-blue/20'

/**
 * The one form on the site whose values are reported: a contact message is
 * meant to reach the site owner, so name, email, subject and message are sent
 * along with the event. Login fields are never read (see telegram.ts).
 */
export function ContactForm() {
  const [sent, setSent] = useState(false)

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? '').trim().slice(0, LIMIT)

    track('form_submit', {
      page: 'home',
      label: 'Contact form',
      meta: {
        kind: 'contact',
        name: field('name'),
        email: field('email'),
        subject: field('subject'),
        message: field('message'),
      },
    })

    setSent(true)
    event.currentTarget.reset()
  }

  return (
    <form
      data-track-skip
      aria-label="Contact form"
      onSubmit={onSubmit}
      className="rounded-lg border border-line bg-white p-6 shadow-sm sm:p-8"
    >
      <h3 className="flex items-center gap-2 font-serif text-2xl text-navy">
        <Mail size={22} className="text-blue" /> Send us a message
      </h3>

      <div className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-semibold text-ink">Name</span>
            <input name="name" autoComplete="name" required maxLength={LIMIT} className={INPUT} />
          </label>
          <label className="block">
            <span className="text-sm font-semibold text-ink">Email</span>
            <input name="email" type="email" autoComplete="email" required maxLength={LIMIT} className={INPUT} />
          </label>
        </div>

        <label className="block">
          <span className="text-sm font-semibold text-ink">Subject</span>
          <input name="subject" maxLength={LIMIT} className={INPUT} />
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-ink">Message</span>
          <textarea name="message" required rows={4} maxLength={LIMIT} className={INPUT} />
        </label>
      </div>

      <button
        type="submit"
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-md bg-navy py-3 font-bold text-white transition-colors duration-150 hover:bg-blue sm:w-auto sm:px-6"
      >
        <Send size={16} /> Send message
      </button>

      {sent && (
        <p role="status" className="mt-4 rounded-md bg-mint px-3 py-2.5 text-sm text-navy">
          Thanks — your message was sent. We'll reply to the email address you gave us.
        </p>
      )}
    </form>
  )
}
