import React from 'react'

const COLS = [
  { h: 'Members', l: ['Member Access', 'Benefit Estimates', 'Voluntary Additional', 'Disability Benefits'] },
  { h: 'Employers', l: ['Employer Access', 'Wage Reporting', 'Employer Manual', 'Contribution Rates'] },
  { h: 'About', l: ['Board of Trustees', 'Annual Reports', 'Investments', 'Careers'] },
]

export function SiteFooter() {
  return (
    <footer className="bg-navy-deep text-white/80">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:grid-cols-2 sm:gap-10 sm:py-12 lg:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div>
          <p className="font-serif text-xl font-bold text-white">IMRF</p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed">
            2211 York Road, Suite 500<br />Oak Brook, IL 60523-2337
          </p>
          <p className="mt-3 text-sm">Member Services: <span className="text-white">1-800-ASK-IMRF</span></p>
          <p className="text-sm">(1-800-275-4673)</p>
        </div>
        {COLS.map((c) => (
          <div key={c.h}>
            <p className="text-sm font-bold text-white">{c.h}</p>
            <ul className="mt-3 space-y-2 text-sm">
              {c.l.map((l) => (
                <li key={l}><a href="#" className="transition-colors duration-150 hover:text-white">{l}</a></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-5 py-4 text-xs text-white/60">
          <span>©2026 IMRF All Rights Reserved</span>
          <span>Privacy Policy · Accessibility · Terms of Use</span>
        </div>
      </div>
    </footer>
  )
}
