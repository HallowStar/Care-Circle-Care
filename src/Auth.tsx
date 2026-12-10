import { useEffect, useState, type FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import { ArrowRight, HeartHandshake, Mail } from 'lucide-react'
import { Link } from 'react-router-dom'
import { authConfigured, supabaseKey, supabaseUrl } from './config'
import { supabase } from './supabase'
import { Notice, PageTitle } from './ui'

function GoogleIcon() {
  return <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <path fill="#4285f4" d="M43.6 24.5c0-1.5-.1-2.6-.4-3.8H24v7.2h11.3a9.5 9.5 0 0 1-4.2 6.1l-.1.2 6.1 4.7.4.1c3.7-3.4 6.1-8.4 6.1-14.5Z" />
    <path fill="#34a853" d="M24 44c5.5 0 10.1-1.8 13.5-5l-6.4-5c-1.7 1.2-4 2-7.1 2-5.4 0-10-3.7-11.7-8.7l-.2.1-6.4 5-.1.2A20 20 0 0 0 24 44Z" />
    <path fill="#fbbc05" d="M12.3 27.3a12 12 0 0 1 0-6.6v-.2l-6.5-5-.2.1a20 20 0 0 0 0 17l6.7-5.3Z" />
    <path fill="#ea4335" d="M24 12c3.8 0 6.4 1.7 7.9 3.1l5.8-5.6A19.3 19.3 0 0 0 24 4 20 20 0 0 0 5.6 15.6l6.7 5.1A12.4 12.4 0 0 1 24 12Z" />
  </svg>
}

export default function Auth({ enterDemo, enterLive, returnToInvite }: {
  enterDemo: () => void
  enterLive: () => void
  returnToInvite: boolean
}) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(authConfigured)
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [googleAvailable, setGoogleAvailable] = useState<boolean | null>(null)
  const [error, setError] = useState(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    const search = new URLSearchParams(window.location.search)
    return fragment.has('error') || search.has('error') ? 'The sign-in link could not be used. Try signing in again.' : ''
  })

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user ?? null)
      setLoading(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!authConfigured || user) return
    const controller = new AbortController()
    void fetch(new URL('/auth/v1/settings', supabaseUrl), {
      headers: { apikey: supabaseKey },
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) return
      const settings = await response.json()
      if (!controller.signal.aborted && typeof settings.external?.google === 'boolean') {
        setGoogleAvailable(settings.external.google)
      }
    }).catch(() => {
      // A settings error leaves both sign-in options available.
    })
    return () => controller.abort()
  }, [user])

  async function signIn(event?: FormEvent) {
    event?.preventDefault()
    if (!supabase || busy) return
    enterLive()
    setBusy(true)
    setError('')
    setSent(false)
    const redirectTo = new URL('/sign-in', window.location.origin).toString()
    try {
      const { error: authError } = event
        ? await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirectTo } })
        : await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
      if (authError) throw authError
      if (event) setSent(true)
    } catch {
      setError('Sign-in couldn’t start. Try again or use the other sign-in option.')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    if (!supabase) return
    setBusy(true)
    setError('')
    try {
      const { error: authError } = await supabase.auth.signOut()
      if (authError) throw authError
      setSent(false)
    } catch {
      setError('Sign-out failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="auth-screen">
    <section className="auth-hero">
      <img src="/care-at-home.webp" alt="" width="650" height="559" />
      <div><HeartHandshake size={27} aria-hidden="true" /><PageTitle title="Care for someone, together.">
        Keep family care documents, medication reminders and appointments in one place.
      </PageTitle></div>
    </section>
    <div className="auth-actions">
      {loading ? <p role="status">Checking your session…</p> : user ? <>
        <h2>You’re signed in</h2>
        <p>{user.email}</p>
        <Link className="button primary w-full" to={returnToInvite ? '/join' : '/today'} onClick={enterLive}>
          {returnToInvite ? 'Continue to invitation' : 'Open your care circle'} <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <button type="button" className="button secondary w-full" onClick={() => void signOut()} disabled={busy}>Sign out</button>
      </> : <>
        <h2>Sign in to Care Circle</h2>
        {!authConfigured && <Notice>Sign-in needs a Supabase project. You can explore the sample care circle below.</Notice>}
        <button className="button google-button w-full" type="button" onClick={() => void signIn()} disabled={busy || !authConfigured || googleAvailable === false}><GoogleIcon /> Continue with Google</button>
        {googleAvailable === false && <p>Google sign-in is unavailable for this workspace. You can use an email link.</p>}
        <form onSubmit={signIn} className="field-stack">
          <label>Email address<input type="email" required autoComplete="email" value={email} disabled={!authConfigured} onChange={(event) => setEmail(event.target.value)} /></label>
          <button className="button secondary w-full" type="submit" disabled={busy || !authConfigured}><Mail size={18} aria-hidden="true" /> Send magic link</button>
        </form>
        {sent && <p role="status">Check your email for a sign-in link.</p>}
      </>}
      {error && <Notice error>{error}</Notice>}
      <Link className={`button ${authConfigured ? 'secondary' : 'primary'} w-full`} to="/today" onClick={enterDemo}>Open demo circle <ArrowRight size={17} aria-hidden="true" /></Link>
    </div>
  </div>
}
