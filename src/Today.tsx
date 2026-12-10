import { useState } from 'react'
import { ArrowRight, CalendarDays, Check, CheckCircle2, ChevronRight, Clock3, HeartHandshake, Pill, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { currentDay, formatDay, formatTime, instant, todaysDoses, upcomingAppointments, TIME_ZONE, type Appointment, type Circle } from './model'
import { EmptyState, PageTitle } from './ui'
import { useWorkspace } from './workspace'

export function AppointmentCard({ appointment, circleId }: { appointment: Appointment; circleId?: string }) {
  const { claimAppointment } = useWorkspace()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function claim() {
    if (!circleId || busy) return
    setBusy(true)
    setError('')
    try {
      await claimAppointment(circleId, appointment.id)
    } catch {
      setError('The visit could not be claimed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <article className="appointment-card">
    <div className="date-tile" aria-hidden="true">
      <span>{formatDay(appointment.date, { month: 'short' }).toUpperCase()}</span>
      <strong>{formatDay(appointment.date, { day: 'numeric' })}</strong>
    </div>
    <div className="min-w-0">
      <h3>{appointment.title}</h3>
      <p>{formatDay(appointment.date, { weekday: 'short', day: 'numeric', month: 'short' })} · {formatTime(appointment.time)}</p>
      {appointment.location && <p>{appointment.location}</p>}
      {circleId && appointment.notes && <p>{appointment.notes}</p>}
      {appointment.escort && <p className="assigned"><Check size={16} aria-hidden="true" /> {appointment.escort} is going</p>}
      {circleId && !appointment.escort && <button className="text-button" type="button" disabled={busy} onClick={() => void claim()}>
        <HeartHandshake size={18} aria-hidden="true" /> {busy ? 'Claiming…' : 'I’ll go with them'}
      </button>}
      {error && <p role="alert">{error}</p>}
    </div>
  </article>
}

const timeLabel = (time: string) => {
  if (time < '12:00') return 'Morning'
  if (time < '17:00') return 'Afternoon'
  return 'Evening'
}

export function Today({ circle, now, helper = false }: { circle: Circle; now: Date; helper?: boolean }) {
  const { markGiven } = useWorkspace()
  const [pending, setPending] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const day = currentDay(now)
  const doses = todaysDoses(circle, day)
  const completed = doses.filter((dose) => dose.status === 'given').length
  const times = [...new Set(doses.map((dose) => dose.time))]
  const appointments = upcomingAppointments(circle, now)
  const todayAppointments = circle.appointments.filter((appointment) => appointment.date === day)
    .sort((a, b) => a.time.localeCompare(b.time))
  const featuredAppointments = todayAppointments.length ? todayAppointments : appointments.slice(0, 1)

  async function complete(id: string, name: string) {
    setPending(id)
    try {
      await markGiven(circle.id, id, helper)
      setStatus(`${name} marked given.`)
    } catch {
      setStatus('The dose could not be updated. Try again.')
    } finally {
      setPending(null)
    }
  }

  return <div className={helper ? undefined : 'today-dashboard'}>
    {helper
      ? <PageTitle title="Today’s doses">Care for {circle.elder.name} · {formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}</PageTitle>
      : <section className="today-hero" data-enter>
        <div className="hero-message">
          <p className="hero-date"><CalendarDays size={15} aria-hidden="true" />{formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>Today’s care</h1>
          <p className="hero-circle">{circle.title}</p>
        </div>
        <img src="/care-at-home.webp" alt="" width="650" height="559" fetchPriority="high" />
      </section>}
    {doses.length > 0 && <section className="progress-card" aria-labelledby="dose-progress-title">
      <div className="progress-icon"><Pill size={21} aria-hidden="true" /></div>
      <div className="grow min-w-0">
        <div className="progress-label"><h2 id="dose-progress-title">Dose progress</h2><span>{completed} of {doses.length} given</span></div>
        <progress value={completed} max={doses.length} aria-labelledby="dose-progress-title" />
      </div>
    </section>}
    <section className="schedule" aria-labelledby="schedule-title">
      <div className="section-title"><h2 id="schedule-title">{helper ? 'Checklist' : 'Medication schedule'}</h2><span>Singapore time</span></div>
      {times.length === 0 && <EmptyState title="No doses scheduled">{helper
        ? 'Any doses added for today will appear here.'
        : 'Confirm a medication document to add doses to this schedule.'}</EmptyState>}
      {times.map((time) => <div className="time-group" key={time}>
        <h3 className="time-heading"><Clock3 size={15} aria-hidden="true" /><span>{formatTime(time)}</span><span className="time-divider" /><span>{timeLabel(time)}</span></h3>
        <ul>
          {doses.filter((dose) => dose.time === time).map(({ id, medication, completion, status }) => {
            const pastDue = status === 'pending' && instant(day, time) < now
            return <li className={`dose-card ${pastDue ? 'dose-due' : ''}`} key={id}>
              <div className="dose-icon"><Pill aria-hidden="true" size={20} /></div>
              <div className="dose-details">
                <h4>{medication.name}</h4>
                <p>{medication.dose}{medication.instructions ? ` · ${medication.instructions}` : ''}</p>
                {completion && <p className="dose-attribution">By {completion.by} at {new Date(completion.at).toLocaleTimeString('en-SG', { hour: 'numeric', minute: '2-digit', timeZone: TIME_ZONE }).toUpperCase()}</p>}
                {pastDue && <span className="due-status"><TriangleAlert size={14} aria-hidden="true" /> Overdue</span>}
              </div>
              {status === 'given'
                ? <span className="given-status"><CheckCircle2 size={16} aria-hidden="true" /> Given</span>
                : status === 'missed'
                  ? <span className="due-status"><TriangleAlert size={16} aria-hidden="true" /> Missed</span>
                  : <button className="button dose-button" type="button" disabled={pending !== null} aria-label={`Mark ${medication.name} at ${formatTime(time)} as given`} onClick={() => void complete(id, medication.name)}>
                  <Check size={17} aria-hidden="true" /> Given
                </button>}
            </li>
          })}
        </ul>
      </div>)}
    </section>
    <div role="status" className="sr-only">{status}</div>
    {!helper && featuredAppointments.length > 0 && <section className="next-visit" aria-labelledby="next-visit-title">
      <div className="section-title"><h2 id="next-visit-title">{todayAppointments.length ? 'Today’s appointments' : 'Next appointment'}</h2>
        <Link className="text-button" to="/appointments">View all <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
      <div className="list-stack">
        {featuredAppointments.map((appointment) => <AppointmentCard key={appointment.id} appointment={appointment} />)}
      </div>
    </section>}
  </div>
}

export function Appointments({ circle, now }: { circle: Circle; now: Date }) {
  const appointments = upcomingAppointments(circle, now)
  return <>
    <PageTitle title="Appointments">Upcoming visits for {circle.elder.name}.</PageTitle>
    {appointments.length > 0
      ? <section className="list-stack resource-grid" aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="sr-only">Upcoming appointments</h2>
        {appointments.map((appointment) => <AppointmentCard key={appointment.id} appointment={appointment} circleId={circle.id} />)}
      </section>
      : <EmptyState title="No upcoming appointments">Confirmed visits will appear here in date order.</EmptyState>}
    <Link className="text-button appointment-add" to="/documents/new">Add an appointment slip <ChevronRight size={17} aria-hidden="true" /></Link>
  </>
}
