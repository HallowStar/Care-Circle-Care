import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { CalendarDays, CalendarHeart, Files, Heart, Plus, UserRound, UsersRound } from 'lucide-react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { authConfigured } from './config'
import { Appointments, Today } from './Today'
import { AddDocument, DocumentDetail, Documents } from './Documents'
import { CircleSettings, CreateCircle } from './Circle'
import { JoinInvite, pendingInvite } from './Invites'
import { Notice, PageTitle } from './ui'
import { currentDay } from './model'
import { useLiveWorkspace } from './useLiveWorkspace'
import { WorkspaceContext } from './workspace'

const Auth = lazy(() => import('./Auth'))

const tabs = [
  { to: '/today', label: 'Today', icon: CalendarHeart },
  { to: '/documents', label: 'Documents', icon: Files },
  { to: '/appointments', label: 'Appointments', icon: CalendarDays },
  { to: '/circle', label: 'Circle', icon: UsersRound },
]

export function App() {
  const { pathname, state: locationState } = useLocation()
  const [now, setNow] = useState(() => new Date())
  const live = useLiveWorkspace(authConfigured, currentDay(now))
  const { active: circle, circles, actions } = live
  const main = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)
  const helper = circle?.role === 'helper'
  const auth = pathname === '/sign-in'
  const joining = pathname === '/join'
  const today = pathname === '/' || pathname === '/today'
  const nav = Boolean(circle && !helper && !auth && !joining)
  const notice = (locationState as { notice?: string } | null)?.notice

  useEffect(() => {
    const refresh = () => setNow(new Date())
    const timer = window.setInterval(refresh, 15000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [pathname])

  if (!auth && !joining && (!authConfigured || live.userId === null)) return <Navigate to="/sign-in" replace />

  return <div className={`app-shell ${nav ? 'with-navigation' : ''} ${auth ? 'sign-in-shell' : ''}`}>
    <a href="#main" className="skip-link">Skip to content</a>
    <header className="app-header">
      <Link to="/today" className="wordmark">
        <span className="brand-icon"><Heart aria-hidden="true" size={20} /><span /></span>
        <span>Care Circle</span>
      </Link>
      {!auth && live.userId && <Link className="avatar" to="/sign-in" aria-label="Account"><UserRound size={19} aria-hidden="true" /></Link>}
    </header>
    {nav && circle && <div className="workspace-dock">
      <div className="dock-circle">
        <span className="item-icon"><UsersRound size={20} aria-hidden="true" /></span>
        <div>
          <p className="dock-circle-label">Care circle</p>
          <p className="dock-circle-name">{circle.elder.name}</p>
        </div>
      </div>
      <nav className="workspace-nav" aria-label="Care circle">
        {tabs.map(({ to, label, icon: Icon }) => {
          const link = <><Icon size={21} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span></>
          return pathname === '/' && to === '/today'
            ? <Link key={to} to={to} className="active" aria-current="page">{link}</Link>
            : <NavLink key={to} to={to}>{link}</NavLink>
        })}
      </nav>
      {(today || pathname === '/documents') && <div className="dock-action">
        <Link className="button primary add-document" to="/documents/new"><Plus size={21} aria-hidden="true" /> Add document</Link>
      </div>}
    </div>}
    <main id="main" ref={main} tabIndex={-1} className={`app-main ${nav ? '' : 'no-nav'}`}>
      {notice && <div className="success-notice" role="status">{notice}</div>}
      {auth ? <Suspense fallback={<p role="status">Loading sign-in…</p>}>
        <Auth returnToInvite={Boolean(pendingInvite())} />
      </Suspense> : joining ? <JoinInvite
        accept={actions?.acceptInvite}
        signedIn={live.userId === undefined ? undefined : Boolean(live.userId)}
      /> : <>
        {live.error && <Notice error>{live.error} <button className="text-button" type="button" onClick={live.retry}>Try again</button></Notice>}
        {actions ? <WorkspaceContext.Provider value={actions}>
          {circle ? <>
            {helper && circles && circles.length > 1 && <label className="circle-select">Care circle
              <select value={circle.id} onChange={(event) => void actions.selectCircle(event.target.value)}>
                {circles.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            </label>}
            {helper ? <Today key={circle.id} circle={circle} now={now} helper /> : <Routes>
              <Route path="/" element={<Today key={circle.id} circle={circle} now={now} />} />
              <Route path="/today" element={<Today key={circle.id} circle={circle} now={now} />} />
              <Route path="/documents" element={<Documents circle={circle} />} />
              <Route path="/documents/new" element={<AddDocument key={circle.id} circle={circle} />} />
              <Route path="/documents/:id" element={<DocumentDetail circle={circle} />} />
              <Route path="/appointments" element={<Appointments circle={circle} now={now} />} />
              <Route path="/circle" element={<CircleSettings circle={circle} circles={circles ?? []} />} />
              <Route path="/circles/new" element={<CreateCircle />} />
              <Route path="*" element={<PageTitle title="Page unavailable">Choose a screen from the care circle navigation.</PageTitle>} />
            </Routes>}
          </> : circles?.length === 0 ? <CreateCircle /> : !live.error && <p role="status">Loading your care circle…</p>}
        </WorkspaceContext.Provider> : !live.error && <p role="status">Connecting to Care Circle…</p>}
      </>}
    </main>
  </div>
}
