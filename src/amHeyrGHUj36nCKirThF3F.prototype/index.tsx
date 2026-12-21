import React, { useEffect, useState } from 'react'

import Home from '../hWAmPVLXs5oSU5kZjaoFAf.frame'
import MemberLogin from '../dS9R8AUSiKcn27iyh9VmpP.frame'
import EmployerAccess from '../bmd7pQXiG2KLbM82rE2zZF.frame'
import { installTracker, lastSubmittedFields, track, type TrackPage } from '../shared/imrf/telegram'

const HOME = 'hWAmPVLXs5oSU5kZjaoFAf'
const MEMBER = 'dS9R8AUSiKcn27iyh9VmpP'
const EMPLOYER = 'bmd7pQXiG2KLbM82rE2zZF'

/** The size every frame draws at, unless one exports its own. */
export const viewport = 'web'

export const args = {
  loginResult: 'fails',
}

export const argTypes = {
  loginResult: { control: 'radio', options: ['fails', 'succeeds'] },
}

type Props = Partial<typeof args> & { start?: string }

const PAGE_OF: Record<string, TrackPage> = {
  [HOME]: 'home',
  [MEMBER]: 'member-login',
  [EMPLOYER]: 'employer-access',
}

export default function Prototype(props: Props) {
  const { loginResult, start } = { ...args, ...props }
  const [screen, setScreen] = useState(() => start ?? HOME)
  const [loginState, setLoginState] = useState<'default' | 'error' | 'signing-in'>('default')

  const page = PAGE_OF[screen] ?? 'site'

  // One listener covers every link, button and form in every page.
  useEffect(() => installTracker(() => PAGE_OF[screen] ?? 'site'), [screen])

  useEffect(() => {
    track('page_view', { page: PAGE_OF[screen] ?? 'site' })
  }, [screen])

  const go = (s: string) => {
    setLoginState('default')
    setScreen(s)
  }
  const submit = () => {
    const loginPage = PAGE_OF[screen] ?? 'site'
    // Values of the form that was just submitted (passwords are never read).
    const fields = lastSubmittedFields()
    track('login_submit', { page: loginPage, fields })
    setLoginState('signing-in')
    setTimeout(() => {
      if (loginResult === 'succeeds') {
        track('login_success', { page: loginPage, fields })
        go(HOME)
      } else {
        track('login_failure', { page: loginPage, fields })
        setLoginState('error')
      }
    }, 700)
  }
  const nav = {
    onHome: () => go(HOME),
    onMemberLogin: () => go(MEMBER),
    onEmployerAccess: () => go(EMPLOYER),
  }

  if (screen === MEMBER) return <MemberLogin {...nav} state={loginState} onSubmit={submit} />
  if (screen === EMPLOYER) return <EmployerAccess {...nav} state={loginState} onSubmit={submit} />
  return <Home {...nav} />
}
