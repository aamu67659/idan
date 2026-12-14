import { AlertCircle, Lock, Phone, FileText } from 'lucide-react'

import { SiteHeader } from '../shared/imrf/SiteHeader'
import { SiteFooter } from '../shared/imrf/SiteFooter'

type Props = Partial<typeof args> & {
  onSubmit?: () => void
  onHome?: () => void
  onMemberLogin?: () => void
}

export default function EmployerAccess(props: Props) {
  const { state } = { ...args, ...props }
  const busy = state === 'signing-in'
  const err = state === 'error'
  return (
    <div className="flex min-h-full flex-col bg-paper">
      <SiteHeader onHome={props.onHome} onMemberLogin={props.onMemberLogin} />

      <div className="bg-navy text-white">
        <div className="mx-auto max-w-6xl px-5 py-8">
          <h1 className="font-serif text-3xl font-bold sm:text-4xl">Employer Access</h1>
          <p className="mt-2 max-w-2xl text-white/80">
            For authorized agents and payroll staff of IMRF participating employers.
          </p>
        </div>
      </div>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-5 py-12 lg:grid-cols-[minmax(0,440px)_1fr]">
        <section className="rounded-lg border border-line bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-bold text-navy">Log in</h2>

          {err && (
            <div role="alert" className="mt-5 flex gap-3 rounded-md bg-danger-bg p-3 text-sm text-danger">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              We couldn't match that Employer ID and username. Check with your Authorized Agent if you need access.
            </div>
          )}

          <form
            className="mt-5 space-y-5"
            onSubmit={(e) => {
              e.preventDefault()
              props.onSubmit?.()
            }}
          >
            <label className="block">
              <span className="text-sm font-semibold text-ink">Employer ID</span>
              <input
                inputMode="numeric"
                className={`mt-1.5 w-full rounded-md border bg-white px-3 py-2.5 outline-none transition-colors duration-150 focus:border-blue focus:ring-2 focus:ring-blue/20 ${err ? 'border-danger' : 'border-line'}`}
              />
              <span className="mt-1 block text-xs text-muted">The 4–5 digit number on your Employer Manual.</span>
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-ink">Username</span>
              <input
                autoComplete="username"
                className={`mt-1.5 w-full rounded-md border bg-white px-3 py-2.5 outline-none transition-colors duration-150 focus:border-blue focus:ring-2 focus:ring-blue/20 ${err ? 'border-danger' : 'border-line'}`}
              />
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-ink">Email</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                className={`mt-1.5 w-full rounded-md border bg-white px-3 py-2.5 outline-none transition-colors duration-150 focus:border-blue focus:ring-2 focus:ring-blue/20 ${err ? 'border-danger' : 'border-line'}`}
              />
            </label>
            <label className="block">
              <span className="flex items-center justify-between text-sm font-semibold text-ink">
                Password
                <a href="#" className="font-semibold text-blue hover:underline">Reset password</a>
              </span>
              <input
                type="password"
                autoComplete="current-password"
                className={`mt-1.5 w-full rounded-md border bg-white px-3 py-2.5 outline-none transition-colors duration-150 focus:border-blue focus:ring-2 focus:ring-blue/20 ${err ? 'border-danger' : 'border-line'}`}
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-navy py-3 font-bold text-white transition-colors duration-150 hover:bg-blue disabled:opacity-70"
            >
              <Lock size={16} /> {busy ? 'Logging in…' : 'Log in to Employer Access'}
            </button>
          </form>
          <p className="mt-6 border-t border-line pt-5 text-sm text-muted">
            Are you a member?{' '}
            <button onClick={props.onMemberLogin} className="font-bold text-blue hover:underline">Go to Member Access</button>
          </p>
        </section>

        <aside>
          <h2 className="font-serif text-2xl font-bold text-navy">Employer tasks</h2>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {TASKS.map((t) => (
              <li key={t.title} className="py-4">
                <p className="font-semibold text-ink">{t.title}</p>
                <p className="mt-0.5 text-sm text-muted">{t.body}</p>
              </li>
            ))}
          </ul>
          <div className="mt-8 space-y-4">
            <a href="#" className="flex items-center gap-3 text-sm font-semibold text-blue hover:underline">
              <FileText size={18} /> Employer Manual (PDF)
            </a>
            <p className="flex gap-3 text-sm leading-relaxed text-muted">
              <Phone size={18} className="mt-0.5 shrink-0 text-blue" />
              Employer Services: <span className="font-semibold text-ink">1-800-728-7088</span>
            </p>
          </div>
        </aside>
      </main>

      <SiteFooter />
    </div>
  )
}

export const args = {
  state: 'default',
}

export const argTypes = {
  state: { control: 'select', options: ['default', 'error', 'signing-in'] },
}

const TASKS = [
  { title: 'Submit monthly wage reports', body: 'Upload payroll files or key wages for each pay period.' },
  { title: 'Enroll and terminate members', body: 'Add new hires who meet the 600-hour standard.' },
  { title: 'Pay contributions', body: 'View invoices and schedule ACH payments.' },
  { title: 'Manage Authorized Agents', body: 'Grant or remove staff access to Employer Access.' },
]
