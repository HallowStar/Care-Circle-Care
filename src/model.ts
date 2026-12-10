export const TIME_ZONE = 'Asia/Singapore'
export const DISCLAIMER = 'This is a simple explanation, not medical advice. Please confirm with your doctor or pharmacist.'

export const languages = {
  en: 'English',
  zh: 'Mandarin',
  ms: 'Malay',
  ta: 'Tamil',
}

export type Language = keyof typeof languages
export type Role = 'owner' | 'member' | 'helper'

export const documentTypes = {
  medication_label: 'Medication label',
  discharge_letter: 'Hospital letter',
  appointment_slip: 'Appointment slip',
  other: 'Other document',
}
export type DocumentType = keyof typeof documentTypes

export interface Elder {
  name: string
  language: Language
  birthDate: string
  notes: string
}

export interface Participant {
  id: string
  name: string
  role: Role
}

export interface Medication {
  id: string
  name: string
  dose: string
  times: string[]
  instructions: string
  activeFrom: string
}

export interface Appointment {
  id: string
  title: string
  date: string
  time: string
  location: string
  notes: string
  escort: string | null
}

export interface Explanation {
  en: string
  translated: string
  language: Language
}

export type MedicationDraft = Omit<Medication, 'activeFrom'>
export type AppointmentDraft = Omit<Appointment, 'escort'>

export interface DocumentDraft {
  id: string
  type: DocumentType
  medications: MedicationDraft[]
  appointments: AppointmentDraft[]
  explanation: Explanation | null
  source: 'medication' | null
  confidence: 'high' | 'medium' | 'low' | 'manual'
  registered?: boolean
}

export interface SavedDocument extends DocumentDraft {
  savedOn: string
  storagePath?: string
}

export interface Dose {
  id: string
  time: string
  medication: Pick<Medication, 'name' | 'dose' | 'instructions'>
  status: 'pending' | 'given' | 'missed'
  completion?: { by: string; at: string }
}

export interface Circle {
  id: string
  title: string
  elder: Elder
  role: Role
  members: Participant[]
  medications: Medication[]
  appointments: Appointment[]
  documents: SavedDocument[]
  completions: Record<string, { by: string; at: string }>
  serverDoses?: Dose[]
}

export type CircleProfile = Pick<Circle, 'id' | 'title' | 'elder' | 'role'>

export const currentDay = (date = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)

export const instant = (date: string, time = '12:00') => new Date(`${date}T${time}:00+08:00`)

export function formatDay(day: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('en-SG', { ...options, timeZone: TIME_ZONE }).format(instant(day))
}

export function formatTime(time: string) {
  return new Intl.DateTimeFormat('en-SG', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TIME_ZONE })
    .format(instant('2026-01-01', time)).toUpperCase()
}

export function dayOffset(day: string, offset: number) {
  const date = instant(day)
  date.setUTCDate(date.getUTCDate() + offset)
  return currentDay(date)
}

export function todaysDoses(circle: Circle, day: string): Dose[] {
  return circle.serverDoses ?? circle.medications
    .filter((medication) => medication.activeFrom <= day)
    .flatMap((medication) => medication.times.map((time): Dose => {
      const id = `${medication.id}:${day}:${time}`
      const completion = circle.completions[id]
      return { id, time, medication, status: completion ? 'given' : 'pending', completion }
    }))
    .sort((a, b) => a.time.localeCompare(b.time))
}

export function upcomingAppointments(circle: Circle, now: Date) {
  return circle.appointments
    .filter((appointment) => instant(appointment.date, appointment.time) >= now)
    .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`))
}

export function emptyDraft(): DocumentDraft {
  return {
    id: crypto.randomUUID(), type: 'other', explanation: null,
    medications: [], appointments: [], source: null, confidence: 'manual',
  }
}
