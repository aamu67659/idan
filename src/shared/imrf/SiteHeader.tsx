import React, { useState } from 'react'
import { Building2, ChevronDown, Menu, Search, User, X } from 'lucide-react'

type Props = {
  active?: 'home' | 'members' | 'employers'
  onHome?: () => void
  onMemberLogin?: () => void
  onEmployerAccess?: () => void
}

const NAV = ['Members', 'Retirees', 'Employers', 'Investments', 'About IMRF', 'Publications and Archive']

export function SiteHeader({ onHome, onMemberLogin, onEmployerAccess }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <header className="relative bg-white">
      {/* Utility bar */}
      <div className="bg-navy">
        <div className="mx-auto flex max-w-[1240px] items-center justify-end gap-2 px-5 py-2.5 sm:gap-4">
          <a href="#" className="hidden text-sm text-white hover:underline sm:inline">Contact Us</a>
          <button
            onClick={onEmployerAccess}
            className="flex items-center gap-1.5 whitespace-nowrap rounded bg-steel px-2 py-2 text-xs font-semibold text-navy transition-colors duration-150 hover:bg-white sm:gap-2 sm:px-3 sm:text-sm"
          >
            <Building2 size={16} /> Employer Access
          </button>
          <button
            onClick={onMemberLogin}
            className="flex items-center gap-1.5 whitespace-nowrap rounded bg-white px-2 py-2 text-xs font-semibold text-navy transition-colors duration-150 hover:bg-steel sm:gap-2 sm:px-3 sm:text-sm"
          >
            <User size={16} fill="currentColor" /> Member Login
          </button>
        </div>
      </div>

      {/* Logo + main nav */}
      <div className="border-b-[5px] border-rule">
        <div className="mx-auto flex max-w-[1240px] items-end gap-6 px-5 pb-5">
          <button onClick={onHome} className="-mt-7 shrink-0 text-left" aria-label="IMRF home">
            <Logo />
            <span className="mt-2 hidden font-sans text-[15px] italic text-navy sm:block">
              Locally funded, financially sound.
            </span>
          </button>

          <nav className="ml-auto hidden items-center gap-5 pb-1 xl:flex">
            {NAV.map((n) => (
              <a
                key={n}
                href="#"
                className="flex max-w-[150px] items-center gap-1.5 text-[15px] font-semibold leading-tight text-navy transition-colors duration-150 hover:text-blue"
              >
                {n} <ChevronDown size={15} className="shrink-0" />
              </a>
            ))}
            <button aria-label="Search" className="text-navy hover:text-blue">
              <Search size={20} />
            </button>
          </nav>

          <div className="ml-auto flex items-center gap-1 pb-1 xl:hidden">
            <button aria-label="Search" className="grid h-10 w-10 place-items-center text-navy">
              <Search size={20} />
            </button>
            <button aria-label="Menu" onClick={() => setOpen(!open)} className="grid h-10 w-10 place-items-center text-navy">
              {open ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
        {open && (
          <nav className="border-t border-line px-5 py-2 xl:hidden">
            {NAV.map((n) => (
              <a key={n} href="#" className="flex items-center justify-between py-2.5 font-semibold text-navy">
                {n} <ChevronDown size={16} />
              </a>
            ))}
          </nav>
        )}
      </div>
    </header>
  )
}

function Logo() {
  return (
    <svg viewBox="0 0 120 70" className="h-[58px] w-[100px] shadow-sm sm:h-[70px] sm:w-[120px]" role="img" aria-label="IMRF">
      <rect width="120" height="70" fill="#fff" />
      <rect x="2" y="2" width="116" height="66" fill="#013a5f" />
      <rect x="2" y="2" width="116" height="34" fill="#d8b44a" />
      {Array.from({ length: 11 }).map((_, i) => {
        const a = Math.PI + (Math.PI * (i + 0.5)) / 11
        return (
          <line key={i} x1={84} y1={30} x2={84 + Math.cos(a) * 60} y2={30 + Math.sin(a) * 60} stroke="#f6e7a8" strokeWidth={2.2} />
        )
      })}
      <circle cx="84" cy="30" r="8" fill="#fbf1c4" />
      <path d="M2 40 Q 50 18 118 28 L118 36 Q 60 30 2 52 Z" fill="#fff" />
      <text x="60" y="62" textAnchor="middle" fontFamily="'Libre Caslon Text', Georgia, serif" fontWeight="700" fontSize="17" fill="#fff" letterSpacing="1">
        IMRF
      </text>
    </svg>
  )
}
