import { useId, useState, type FormEvent } from 'react'
import { Clipboard } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authConfigured } from './config'
import { Notice, PageTitle } from './ui'
import type { InviteRole } from './workspace'

const pendingInviteKey = 'care-circle-invite'
const validToken = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export function pendingInvite() {
  try {
    const token = sessionStorage.getItem(pendingInviteKey)
    return token && validToken.test(token) ? token : null
  } catch {
    return null
  }
}

function rememberInvite(token: string | null) {
  try {
    if (token) sessionStorage.setItem(pendingInviteKey, token)
    else sessionStorage.removeItem(pendingInviteKey)
  } catch {
    // The invitation can still be opened again from its original link.
  }
}

export function InviteForm({ create }: { create: (role: InviteRole) => Promise<string> }) {
  const roleId = useId()
  const [role, setRole] = useState<InviteRole>('member')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  async function generate(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setFeedback('')
    setUrl('')
    try {
      const token = await create(role)
      const link = new URL('/join', window.location.origin)
      link.hash = new URLSearchParams({ invite: token }).toString()
      setUrl(link.toString())
      setFeedback('Invite link created.')
    } catch {
      setError('The invite could not be created. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setFeedback('Invite link copied.')
    } catch {
      setFeedback('Select and copy the link from the field.')
    }
  }

  return <form className="profile-form invite-form" onSubmit={generate}>
    <h2>Invite a caregiver</h2>
    <p>Each link can be used once and expires after 48 hours.</p>
    <div className="grid gap-1.5">
      <label htmlFor={roleId}>Role</label>
      <select id={roleId} value={role} disabled={busy} onChange={(event) => {
        setRole(event.target.value as InviteRole)
        setUrl('')
        setFeedback('')
        setError('')
      }}>
        <option value="member">Family member</option>
        <option value="helper">Helper</option>
      </select>
    </div>
    <button className="button secondary" type="submit" disabled={busy}>{busy ? 'Creating link…' : 'Create invite link'}</button>
    {url && <>
      <label>Invite link<input readOnly value={url} onFocus={(event) => event.currentTarget.select()} /></label>
      <button className="button secondary" type="button" onClick={() => void copy()}><Clipboard size={17} aria-hidden="true" /> Copy invite link</button>
    </>}
    {error && <Notice error>{error}</Notice>}
    <p className="feedback" role="status">{feedback}</p>
  </form>
}

export function JoinInvite({ accept, signedIn, enterLive }: {
  accept?: (token: string) => Promise<void>
  signedIn: boolean | undefined
  enterLive: () => void
}) {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const fromLink = new URLSearchParams(hash.slice(1)).get('invite')
  const token = fromLink ?? pendingInvite()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function join() {
    if (!token || !accept || busy) return
    setBusy(true)
    setError('')
    try {
      await accept(token)
      rememberInvite(null)
      enterLive()
      navigate('/today', { replace: true, state: { notice: 'You joined the care circle.' } })
    } catch (cause) {
      const invalid = typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === '22023'
      setError(invalid ? 'This invite has expired or is already used. Ask the circle owner for a new link.' : 'The circle could not be joined. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <PageTitle title="Join a care circle">Accept the invitation to help with this circle’s care.</PageTitle>
    {!token || !validToken.test(token)
      ? <Notice error>Open the full invite link shared by the circle owner.</Notice>
      : !authConfigured ? <Notice>Invitations are available when Care Circle is connected to Supabase.</Notice>
      : signedIn === undefined ? <p role="status">Checking your session…</p>
      : signedIn ? <button className="button primary w-full" type="button" onClick={() => void join()} disabled={busy || !accept}>
        {busy ? 'Joining…' : 'Join care circle'}
      </button>
      : <>
        <p className="join-sign-in-note">Sign in, then return to this invitation to join.</p>
        <Link className="button primary w-full" to="/sign-in" onClick={() => rememberInvite(token)}>Sign in to join</Link>
      </>}
    {error && <Notice error>{error}</Notice>}
  </>
}
