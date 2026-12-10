import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ArrowLeft, CalendarDays, CalendarHeart, Files, Heart, Plus, UserRound, UsersRound } from 'lucide-react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { authConfigured } from './config'
import { claimAppointment, confirmDocument, createCircle, demoStore, markGiven, saveProfile, selectCircle } from './demo'
import { Appointments, Today } from './Today'
import { AddDocument, DocumentDetail, Documents } from './Documents'
import { CircleSettings, CreateCircle } from './Circle'
import { JoinInvite, pendingInvite } from './Invites'
import { Notice, PageTitle } from './ui'
import { currentDay } from './model'
import { useLiveWorkspace } from './useLiveWorkspace'
import { WorkspaceContext, type WorkspaceActions } from './workspace'

const Auth = lazy(() => import('./Auth'))
const previewKey = 'care-circle-preview'

const demoActions: WorkspaceActions = {
  demo: true, selectCircle, createCircle, saveProfile, markGiven, claimAppointment, confirmDocument,
}

const tabs = [
  { to: '/today', label: 'Today', icon: CalendarHeart },
  { to: '/documents', label: 'Documents', icon: Files },
  { to: '/appointments', label: 'Appointments', icon: CalendarDays },
  { to: '/circle', label: 'Circle', icon: UsersRound },
]

function initialPreview() {
  if (!authConfigured) return true
  try {
    return sessionStorage.getItem(previewKey) === 'yes'
  } catch {
    return false
  }
}

export function App() {
  const { pathname, state: locationState } = useLocation()
  const [demo, setDemo] = useState(initialPreview)
  const state = useSyncExternalStore(demoStore.subscribe, demoStore.snapshot)
  const [now, setNow] = useState(() => new Date())
  const live = useLiveWorkspace(authConfigured, !demo, currentDay(now))
  const circle = demo ? state.circles.find(({ id }) => id === state.selected) ?? state.circles[0] : live.active
  const circles = demo ? state.circles : live.circles
  const actions = demo ? demoActions : live.actions
  const main = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)
  const demoHelper = demo && pathname === '/helper'
  const liveHelper = !demo && circle?.role === 'helper'
  const helper = demoHelper || liveHelper
  const auth = pathname === '/sign-in'
  const joining = pathname === '/join'
  const today = pathname === '/' || pathname === '/today'
  const nav = Boolean(circle && !helper && !auth && !joining)
  const notice = (locationState as { notice?: string } | null)?.notice

  function setPreview(value: boolean) {
    setDemo(value || !authConfigured)
    try {
      if (value) sessionStorage.setItem(previewKey, 'yes')
      else sessionStorage.removeItem(previewKey)
    } catch {
      // The mode still changes for this tab.
    }
  }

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

  if (!demo && !auth && !joining && live.userId === null) return <Navigate to="/sign-in" replace />

  return <div className={`app-shell ${nav ? 'with-navigation' : ''} ${auth ? 'sign-in-shell' : ''}`}>
    <a href="#main" className="skip-link">Skip to content</a>
    <header className="app-header">
      <Link to={demoHelper ? '/helper' : '/today'} className="wordmark">
        <span className="brand-icon"><Heart aria-hidden="true" size={20} /><span /></span>
        <span>Care Circle</span>
      </Link>
      <div className="header-actions">
        {demo && !auth && <span className="demo-label">Demo data</span>}
        {demoHelper && <Link className="icon-button header-exit" to="/circle" aria-label="Exit helper preview"><ArrowLeft size={20} aria-hidden="true" /></Link>}
        {!demoHelper && !auth && (demo
          ? <Link className="avatar" to="/circle" aria-label="MT, care circle settings">MT</Link>
          : <Link className="avatar" to="/sign-in" aria-label="Account"><UserRound size={19} aria-hidden="true" /></Link>)}
      </div>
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
        <Auth enterDemo={() => setPreview(true)} enterLive={() => setPreview(false)} returnToInvite={Boolean(pendingInvite())} />
      </Suspense> : joining ? <JoinInvite
        accept={live.actions?.acceptInvite}
        signedIn={live.userId === undefined ? undefined : Boolean(live.userId)}
        enterLive={() => setPreview(false)}
      /> : <>
        {!demo && live.error && <Notice error>{live.error} <button className="text-button" type="button" onClick={live.retry}>Try again</button></Notice>}
        {actions ? <WorkspaceContext.Provider value={actions}>
          {circle ? <>
            {liveHelper && circles && circles.length > 1 && <label className="circle-select">Care circle
              <select value={circle.id} onChange={(event) => void actions.selectCircle(event.target.value)}>
                {circles.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            </label>}
            {liveHelper ? <Today key={circle.id} circle={circle} now={now} helper /> : <Routes>
              <Route path="/" element={<Today key={circle.id} circle={circle} now={now} />} />
              <Route path="/today" element={<Today key={circle.id} circle={circle} now={now} />} />
              <Route path="/documents" element={<Documents circle={circle} />} />
              <Route path="/documents/new" element={<AddDocument key={circle.id} circle={circle} />} />
              <Route path="/documents/:id" element={<DocumentDetail circle={circle} />} />
              <Route path="/appointments" element={<Appointments circle={circle} now={now} />} />
              <Route path="/circle" element={<CircleSettings circle={circle} circles={circles ?? []} />} />
              <Route path="/circles/new" element={<CreateCircle />} />
              <Route path="/helper" element={demoHelper && circle.members.some((member) => member.role === 'helper')
                ? <Today key={circle.id} circle={circle} now={now} helper />
                : <Navigate to="/today" replace />} />
              <Route path="*" element={<PageTitle title="Page unavailable">Choose a screen from the care circle navigation.</PageTitle>} />
            </Routes>}
          </> : circles?.length === 0 ? <CreateCircle /> : !live.error && <p role="status">Loading your care circle…</p>}
        </WorkspaceContext.Provider> : !live.error && <p role="status">Connecting to Care Circle…</p>}
      </>}
    </main>
  </div>
}
