import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Pause, Play, ChevronRight } from 'lucide-react'

import { SiteHeader } from '../shared/imrf/SiteHeader'
import { SiteFooter } from '../shared/imrf/SiteFooter'

type Props = Partial<typeof args> & {
  onMemberLogin?: () => void
  onEmployerAccess?: () => void
  onHome?: () => void
}

export default function Home(props: Props) {
  const { slide: startSlide, autoplay } = { ...args, ...props }
  const [index, setIndex] = useState(startSlide)
  const [playing, setPlaying] = useState(autoplay)
  const reduce = useReducedMotion()

  useEffect(() => setIndex(startSlide), [startSlide])
  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => setIndex((i) => (i + 1) % SLIDES.length), 7000)
    return () => clearTimeout(t)
  }, [playing, index])

  const s = SLIDES[index] ?? SLIDES[0]
  const go = (d: number) => setIndex((i) => (i + d + SLIDES.length) % SLIDES.length)

  return (
    <div className="min-h-full bg-white">
      <SiteHeader active="home" onHome={props.onHome} onMemberLogin={props.onMemberLogin} onEmployerAccess={props.onEmployerAccess} />

      {/* Hero carousel */}
      <section className="bg-navy text-white" aria-roledescription="carousel">
        <div className="mx-auto grid max-w-[1240px] lg:grid-cols-[1fr_1.15fr]">
          <div className="flex flex-col px-5 py-10 lg:py-12 lg:pr-12">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={index}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              >
                <p className="text-sm font-semibold uppercase tracking-wide sm:text-base">{s.eyebrow}</p>
                <h1 className="mt-4 font-serif text-4xl leading-[1.15] sm:text-5xl xl:text-[56px]">{s.title}</h1>
                <button
                  onClick={s.action === 'member' ? props.onMemberLogin : s.action === 'employer' ? props.onEmployerAccess : undefined}
                  className="mt-8 rounded-md bg-white px-6 py-3.5 text-lg font-semibold text-navy transition-colors duration-150 hover:bg-steel"
                >
                  {s.cta}
                </button>
              </motion.div>
            </AnimatePresence>

            <div className="mt-auto flex items-center pt-10">
              <div className="flex gap-2.5">
                {SLIDES.map((sl, i) => (
                  <button
                    key={sl.title}
                    aria-label={`Show slide ${i + 1}`}
                    onClick={() => setIndex(i)}
                    className={`h-1.5 rounded-sm transition-[width,background-color] duration-200 ${i === index ? 'w-8 bg-white' : 'w-5 bg-white/60 hover:bg-white/90'}`}
                  />
                ))}
              </div>
              <div className="ml-auto flex gap-5">
                <button aria-label="Previous slide" onClick={() => go(-1)} className="text-white hover:text-steel"><ArrowLeft size={26} /></button>
                <button aria-label="Next slide" onClick={() => go(1)} className="text-white hover:text-steel"><ArrowRight size={26} /></button>
              </div>
            </div>
          </div>

          <div className="relative min-h-[260px] overflow-hidden bg-mint">
            <AnimatePresence initial={false}>
              <motion.img
                key={s.image}
                src={s.image}
                alt={s.alt}
                initial={reduce ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </AnimatePresence>
            <button
              aria-label={playing ? 'Pause slideshow' : 'Play slideshow'}
              onClick={() => setPlaying(!playing)}
              className="absolute bottom-5 right-5 grid h-12 w-12 place-items-center rounded-full border-[3px] border-navy bg-white text-navy shadow transition-colors duration-150 hover:bg-steel"
            >
              {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </button>
          </div>
        </div>
      </section>

      {/* Quick links */}
      <section className="bg-paper">
        <div className="mx-auto max-w-[1240px] px-5 py-12">
          <h2 className="font-serif text-3xl text-navy">Quick Links</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {QUICK.map((q) => (
              <a
                key={q}
                href="#"
                className="group flex items-center justify-between gap-3 border border-line bg-white px-5 py-5 font-serif text-lg leading-snug text-navy transition-colors duration-150 hover:border-navy"
              >
                {q}
                <ChevronRight size={18} className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* News & events */}
      <section className="mx-auto max-w-[1240px] px-5 py-14">
        <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr]">
          <div>
            <h2 className="font-serif text-3xl text-navy">News</h2>
            <ul className="mt-5 divide-y divide-line border-t border-line">
              {NEWS.map((n) => (
                <li key={n.title} className="py-4">
                  <p className="text-sm text-muted">{n.date}</p>
                  <a href="#" className="mt-1 block text-lg font-semibold text-navy hover:underline">{n.title}</a>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="font-serif text-3xl text-navy">Events</h2>
            <div className="mt-5 border-t-[5px] border-rule bg-paper p-6">
              <p className="text-sm font-semibold text-blue">May 6, 2026 · Virtual</p>
              <a href="#" className="mt-2 block font-serif text-2xl leading-snug text-navy hover:underline">
                Listening Session with Vladimir Shuliga
              </a>
              <p className="mt-3 leading-relaxed text-ink/80">
                Share your questions about benefits, service, and the future of the Fund.
              </p>
            </div>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}

export const args = {
  slide: 0,
  autoplay: true,
}

export const argTypes = {
  slide: { control: 'select', options: [0, 1, 2, 3, 4] },
  autoplay: { control: 'boolean' },
}

const DEVICES = 'https://cdn.magicpatterns.com/patterns/generated-images/2e3a4ae2-267b-4dde-8234-519535dd9147.jpg'
const COUPLE = 'https://cdn.magicpatterns.com/patterns/generated-images/5b02fa1d-89f2-4f94-a141-22d508b6e629.jpg'

const SLIDES = [
  { eyebrow: 'No updates to Member & Employer Access', title: 'Our new updated public website is live.', cta: 'Learn more', action: '', image: DEVICES, alt: 'The new IMRF website shown on a laptop and a phone' },
  { eyebrow: 'Members and retirees', title: 'Do you have a Member Access account?', cta: 'Sign up today', action: 'member', image: DEVICES, alt: 'Member Access on a laptop and a phone' },
  { eyebrow: 'Events', title: 'Listening Session with Vladimir Shuliga', cta: 'Register now', action: '', image: COUPLE, alt: 'Retired couple walking down a main street in autumn' },
  { eyebrow: 'Employers', title: 'Get started with the Employer Access Learning Center.', cta: 'Go to Employer Access', action: 'employer', image: DEVICES, alt: 'Employer Access on a laptop' },
  { eyebrow: 'Retirement planning', title: 'Planning to retire this year? Start here.', cta: 'Learn more', action: '', image: COUPLE, alt: 'Retired couple walking down a main street in autumn' },
]

const QUICK = [
  'Create a Member Access Account',
  'Employer Access Learning Center',
  'Member Access Learning Center',
  'Partner and Reciprocal Access Learning Center',
]

const NEWS = [
  { date: 'Apr 14, 2026', title: '2026 Board of Trustees election results announced' },
  { date: 'Mar 28, 2026', title: 'IMRF reports 2025 investment return' },
  { date: 'Mar 02, 2026', title: '1099-R forms now available in Member Access' },
]
