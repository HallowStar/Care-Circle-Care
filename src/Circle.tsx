import { useState, type FormEvent } from 'react'
import { ArrowLeft, ChevronRight, HeartHandshake, LogIn, Plus, UsersRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { defaultElder } from './demo'
import { InviteForm } from './Invites'
import { currentDay, languages, type Circle, type CircleProfile, type Elder, type Language } from './model'
import { Notice, PageTitle } from './ui'
import { useWorkspace } from './workspace'

export function CircleSettings({ circle, circles }: { circle: Circle; circles: CircleProfile[] }) {
  const { demo, selectCircle, createInvite } = useWorkspace()
  return <>
    <PageTitle title="Your care circle">Manage the elder profile and see who’s helping.</PageTitle>
    {circles.length > 1 && <label className="circle-select">Active circle
      <select value={circle.id} onChange={(event) => void selectCircle(event.target.value)}>
        {circles.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
    </label>}
    <div className="circle-layout">
      {(demo || circle.role === 'owner') ? <ProfileForm key={circle.id} circle={circle} /> :
        <section className="profile-form"><h2>Elder profile</h2>
          <p>{circle.elder.name} · {languages[circle.elder.language]}</p>
          {circle.elder.notes && <p>{circle.elder.notes}</p>}
        </section>}
      <div>
        <section className="members-section">
          <h2>Circle members</h2>
          <ul className="list-stack">
            {circle.members.map((member) => <li key={member.id} className="member-row">
              <span className="item-icon"><UsersRound size={20} aria-hidden="true" /></span><strong>{member.name}</strong><span className="member-role">{member.role}</span>
            </li>)}
          </ul>
        </section>
        {circle.role === 'owner' && createInvite && <InviteForm key={circle.id} create={(role) => createInvite(circle.id, role)} />}
        <div className="list-stack circle-actions">
          <Link to="/circles/new" className="document-row">
            <span className="item-icon"><Plus size={21} aria-hidden="true" /></span><strong className="grow">Create another circle</strong><ChevronRight size={19} aria-hidden="true" />
          </Link>
          {demo && circle.members.some((member) => member.role === 'helper') && <Link to="/helper" className="document-row">
            <span className="item-icon"><HeartHandshake size={21} aria-hidden="true" /></span>
            <span className="grow"><strong>Try helper view</strong><span>Open Rina’s daily dose checklist.</span></span><ChevronRight size={19} aria-hidden="true" />
          </Link>}
          <Link to="/sign-in" className="document-row">
            <span className="item-icon"><LogIn size={21} aria-hidden="true" /></span><strong className="grow">Account and sign-in</strong><ChevronRight size={19} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  </>
}

export function CreateCircle() {
  const { demo } = useWorkspace()
  return <>
    <Link className="back-link text-button" to={demo ? '/circle' : '/sign-in'}><ArrowLeft size={18} aria-hidden="true" /> {demo ? 'Circle settings' : 'Account'}</Link>
    <PageTitle title="Create a care circle">Add the person your family is caring for.</PageTitle>
    <ProfileForm />
  </>
}

function ProfileForm({ circle }: { circle?: Circle }) {
  const { saveProfile, createCircle } = useWorkspace()
  const [title, setTitle] = useState(circle?.title ?? '')
  const [elder, setElder] = useState(circle?.elder ?? defaultElder)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  function edit(values: Partial<Elder>) {
    setElder({ ...elder, ...values })
    setNotice('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const name = elder.name.trim()
    setError('')
    if (!name) {
      setError('Enter the elder’s name.')
      return
    }
    const circleTitle = title.trim() || `${name}’s Care Circle`
    const profile = { ...elder, name, notes: elder.notes.trim() }
    setBusy(true)
    try {
      if (circle) {
        await saveProfile(circle.id, circleTitle, profile)
        setNotice('Elder profile saved.')
      } else {
        await createCircle(circleTitle, profile)
        navigate('/today', { state: { notice: 'Care circle created.' } })
      }
    } catch {
      setError('The care circle could not be saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="profile-form" onSubmit={submit}>
    {circle && <h2>Elder profile</h2>}
    <label>Elder’s name<input required maxLength={80} value={elder.name} onChange={(event) => edit({ name: event.target.value })} /></label>
    <label>Circle name (optional)<input maxLength={100} placeholder="Uses the elder’s name by default" value={title} onChange={(event) => { setTitle(event.target.value); setNotice('') }} /></label>
    <label>Preferred explanation language<select value={elder.language} onChange={(event) => edit({ language: event.target.value as Language })}>
      {Object.entries(languages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    <label>Date of birth (optional)<input type="date" min="1900-01-01" max={currentDay()} value={elder.birthDate} onChange={(event) => edit({ birthDate: event.target.value })} /></label>
    <label>Care notes (optional)<textarea rows={3} maxLength={400} value={elder.notes} onChange={(event) => edit({ notes: event.target.value })} /></label>
    {error && <Notice error>{error}</Notice>}
    <button className="button primary w-full" type="submit" disabled={busy}>{busy ? 'Saving…' : circle ? 'Save elder profile' : 'Create care circle'}</button>
    <p className="feedback" role="status">{notice}</p>
  </form>
}
