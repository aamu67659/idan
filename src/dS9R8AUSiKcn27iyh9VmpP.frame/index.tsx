import { AlertCircle, Lock, Phone, ShieldCheck } from 'lucide-react'

import { SiteHeader } from '../shared/imrf/SiteHeader'
import { SiteFooter } from '../shared/imrf/SiteFooter'

type Props = Partial<typeof args> & {
  onSubmit?: () => void
  onHome?: () => void
  onEmployerAccess?: () => void
}

export default function MemberLogin(props: Props) {
  const { state } = { ...args, ...props }
  const busy = state === 'signing-in'
  return (
    <div className="flex min-h-full flex-col bg-paper">
      <SiteHeader onHome={props.onHome} onEmployerAccess={props.onEmployerAccess} />

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-5 py-12 lg:grid-cols-[minmax(0,440px)_1fr] lg:py-16">
        <section className="rounded-lg border border-line bg-white p-6 shadow-sm sm:p-8">
          <h1 className="font-serif text-3xl font-bold text-navy">Member Access</h1>
          <p className="mt-2 text-muted">Log in to view your account, benefits, and documents.</p>

          {state === 'error' && (
            <div role="alert" className="mt-6 flex gap-3 rounded-md bg-danger-bg p-3 text-sm text-danger">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              The username or password you entered is incorrect. You have 2 attempts remaining.
            </div>
          )}

          <form
            className="mt-6 space-y-5"
            onSubmit={(e) => {
              e.preventDefault()
              props.onSubmit?.()
            }}
          >
            <label className="block">
              <span className="text-sm font-semibold text-ink">Email</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                className={`mt-1.5 w-full rounded-md border bg-white px-3 py-2.5 outline-none transition-colors duration-150 focus:border-blue focus:ring-2 focus:ring-blue/20 ${state === 'error' ? 'border-danger' : 'border-line'}`}
              />
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-ink">Username</span>
              <input
                autoComplete="username"
                className={`mt-1.5 w-full rounded-md border bg-white px-3 py-2.5 outline-none transition-colors duration-150 focus:border-blue focus:ring-2 focus:ring-blue/20 ${state === 'error' ? 'border-danger' : 'border-line'}`}
              />
            </label>
            <label className="block">
              <span className="flex items-center justify-between text-sm font-semibold text-ink">
                Password
                <a href="#" className="font-semibold text-blue hover:underline">Forgot password?</a>
              </span>
              <input
                type="password"
                autoComplete="current-password"
                className={`mt-1.5 w-full rounded-md border bg-white px-3 py-2.5 outline-none transition-colors duration-150 focus:border-blue focus:ring-2 focus:ring-blue/20 ${state === 'error' ? 'border-danger' : 'border-line'}`}
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-navy py-3 font-bold text-white transition-colors duration-150 hover:bg-blue disabled:opacity-70"
            >
              <Lock size={16} /> {busy ? 'Logging in…' : 'Log in'}
            </button>
          </form>

          <div className="mt-6 border-t border-line pt-5 text-sm text-muted">
            First time here?{' '}
            <a href="#" className="font-bold text-blue hover:underline">Create a Member Access account</a>
          </div>
        </section>

        <aside className="md:pt-4">
          <h2 className="font-serif text-2xl font-bold text-navy">In Member Access you can</h2>
          <ul className="mt-4 space-y-3 text-[15px] leading-relaxed text-ink/85">
            {CAN.map((c) => (
              <li key={c} className="border-l-2 border-gold pl-4">{c}</li>
            ))}
          </ul>

          <div className="mt-10 space-y-5">
            <div className="flex gap-3">
              <ShieldCheck size={20} className="mt-0.5 shrink-0 text-blue" />
              <p className="text-sm leading-relaxed text-muted">
                IMRF will never ask for your password by phone or email. New devices are verified with a one-time code.
              </p>
            </div>
            <div className="flex gap-3">
              <Phone size={20} className="mt-0.5 shrink-0 text-blue" />
              <p className="text-sm leading-relaxed text-muted">
                Need help logging in? Call <span className="font-semibold text-ink">1-800-ASK-IMRF</span>, Monday–Friday, 8 a.m.–5 p.m. CT.
              </p>
            </div>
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

const CAN = [
  'Estimate your monthly pension for any retirement date',
  'Review your service credit and contribution history',
  'Update beneficiaries, address, and direct deposit',
  'Download your 1099-R and annual Member Statement',
]
