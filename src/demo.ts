import {
  currentDay, dayOffset, emptyDraft, todaysDoses,
  type Appointment, type Circle, type DocumentDraft, type Elder, type Language,
} from './model'

export const sampleImage = '/sample-medication-label.png'
export const defaultElder: Elder = { name: '', language: 'en', birthDate: '', notes: '' }

const sampleExplanations: Record<Language, string> = {
  en: 'The label says to take one tablet of Sample Medication C at 8 in the evening.',
  zh: '标签上写着：晚上八点服用一片示例药品 C。',
  ms: 'Label menyatakan supaya anda mengambil satu tablet Ubat Contoh C pada pukul 8 malam.',
  ta: 'மாலை 8 மணிக்கு மாதிரி மருந்து C-யின் ஒரு மாத்திரையை எடுத்துக்கொள்ளுமாறு லேபிள் கூறுகிறது.',
}

export function medicationSample(language: Language): DocumentDraft {
  return {
    ...emptyDraft(),
    type: 'medication_label',
    source: 'medication',
    confidence: 'high',
    explanation: { en: sampleExplanations.en, translated: sampleExplanations[language], language },
    medications: [{ id: crypto.randomUUID(), name: 'Sample Medication C', dose: '1 tablet', times: ['20:00'], instructions: '' }],
  }
}

const key = 'care-circle-demo-v1'
const owner = { id: 'mei', name: 'Mei Tan', role: 'owner' } as const
const helper = { id: 'rina', name: 'Rina', role: 'helper' } as const

interface DemoState {
  circles: Circle[]
  selected: string
}

function newCircle(title: string, elder: Elder): Circle {
  return {
    id: crypto.randomUUID(), title, elder, role: 'owner', members: [owner], medications: [],
    appointments: [], documents: [], completions: {},
  }
}

function seed(): DemoState {
  const today = currentDay()
  const circle = newCircle('Mdm Tan’s Care Circle', { ...defaultElder, name: 'Mdm Tan', language: 'zh' })
  circle.members.push({ id: 'daniel', name: 'Daniel Tan', role: 'member' }, helper)
  const appointment: Appointment = {
    id: 'checkup', title: 'Follow-up check-up', date: dayOffset(today, 4), time: '10:30',
    location: 'Sample Community Clinic', notes: 'Bring the appointment slip.', escort: null,
  }
  circle.appointments.push(appointment)
  circle.documents.push({
    ...emptyDraft(), type: 'appointment_slip', appointments: [appointment], savedOn: today,
  })
  circle.medications = [
    { id: 'morning', name: 'Sample Medication A', dose: '1 tablet', times: ['08:00'], instructions: 'After breakfast', activeFrom: today },
    { id: 'midday', name: 'Sample Medication B', dose: '1 tablet', times: ['13:00'], instructions: 'After lunch', activeFrom: today },
    { id: 'evening', name: 'Sample Medication A', dose: '1 tablet', times: ['20:00'], instructions: 'After dinner', activeFrom: today },
  ]
  circle.completions[`morning:${today}:08:00`] = { by: owner.name, at: `${today}T08:06:00+08:00` }
  return { circles: [circle], selected: circle.id }
}

function readState(): DemoState | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) as DemoState : null
  } catch {
    return null
  }
}

let state = readState() ?? seed()
const listeners = new Set<() => void>()

function publish() {
  listeners.forEach((listener) => listener())
}

function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(state))
  } catch {
    // Storage restrictions leave the preview usable for the current tab.
  }
}

persist()
window.addEventListener('storage', (event) => {
  if (event.key === key) {
    state = readState() ?? state
    publish()
  }
})

export const demoStore = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },
  snapshot: () => state,
}

async function update(change: (latest: DemoState) => DemoState) {
  const apply = () => {
    state = change(readState() ?? state)
    persist()
    publish()
  }
  if (navigator.locks) await navigator.locks.request(key, apply)
  else apply()
}

function changeCircle(id: string, change: (circle: Circle) => Circle) {
  return update((latest) => ({
    ...latest,
    circles: latest.circles.map((circle) => circle.id === id ? change(circle) : circle),
  }))
}

export function createCircle(title: string, elder: Elder) {
  const circle = newCircle(title, elder)
  return update((latest) => ({ circles: [...latest.circles, circle], selected: circle.id }))
}

export function selectCircle(id: string) {
  return update((latest) => ({ ...latest, selected: id }))
}

export function saveProfile(id: string, title: string, elder: Elder) {
  return changeCircle(id, (circle) => ({ ...circle, title, elder }))
}

export function confirmDocument(id: string, draft: DocumentDraft) {
  const today = currentDay()
  return changeCircle(id, (circle) => {
    if (circle.documents.some((document) => document.id === draft.id)) return circle
    return {
      ...circle,
      documents: [{ ...draft, savedOn: today }, ...circle.documents],
      medications: [...circle.medications, ...draft.medications.map((medication) => ({ ...medication, activeFrom: today }))],
      appointments: [...circle.appointments, ...draft.appointments.map((appointment) => ({ ...appointment, escort: null }))],
    }
  })
}

export function markGiven(id: string, doseId: string, asHelper: boolean) {
  return changeCircle(id, (circle) => {
    if (!todaysDoses(circle, currentDay()).some((dose) => dose.id === doseId) || circle.completions[doseId]) return circle
    return {
      ...circle,
      completions: {
        ...circle.completions,
        [doseId]: { by: asHelper ? helper.name : owner.name, at: new Date().toISOString() },
      },
    }
  })
}

export function claimAppointment(id: string, appointmentId: string) {
  return changeCircle(id, (circle) => ({
    ...circle,
    appointments: circle.appointments.map((appointment) => (
      appointment.id === appointmentId && !appointment.escort ? { ...appointment, escort: owner.name } : appointment
    )),
  }))
}
