import { createClient } from '@supabase/supabase-js'
import { authConfigured, supabaseKey, supabaseUrl } from './config'
import type { InviteRole } from './workspace'
import {
  currentDay, dayOffset, documentTypes, instant, languages, TIME_ZONE,
  type Appointment, type Circle, type CircleProfile, type DocumentDraft,
  type DocumentType, type Dose, type Elder, type Explanation, type Language,
  type Medication, type Participant, type Role, type SavedDocument,
} from './model'

export const supabase = authConfigured ? createClient(supabaseUrl, supabaseKey) : null

function client() {
  if (!supabase) throw new Error('Care Circle is not configured')
  return supabase
}

function dataOrThrow<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error
  return data
}

const timeInSingapore = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

function localTime(iso: string) {
  const date = new Date(iso)
  return { date: currentDay(date), time: timeInSingapore.format(date) }
}

export async function loadProfiles(): Promise<CircleProfile[]> {
  const rows = dataOrThrow(await client().rpc('list_care_circles')) ?? []
  return rows.map((row: {
    id: string; name: string; elder_name: string; elder_language: Language;
    elder_birth_date: string | null; elder_notes: string | null; role: Role;
  }) => ({
    id: row.id, title: row.name, role: row.role,
    elder: {
      name: row.elder_name, language: row.elder_language,
      birthDate: row.elder_birth_date ?? '', notes: row.elder_notes ?? '',
    },
  }))
}

interface MedicationRow {
  id: string
  document_id: string | null
  name: string
  dose: string
  instructions: string
  start_date: string
  medication_times: { time_of_day: string }[]
}

interface AppointmentRow {
  id: string
  document_id: string | null
  title: string
  starts_at: string
  location: string
  notes: string
  escort_user_id: string | null
}

async function loadMembers(id: string): Promise<Participant[]> {
  const rows = dataOrThrow(await client().from('circle_members').select('user_id,role,profiles(display_name)')
    .eq('circle_id', id).returns<{ user_id: string; role: Role; profiles: { display_name: string } | null }[]>()) ?? []
  return rows.map((row) => ({ id: row.user_id, role: row.role, name: row.profiles?.display_name ?? 'Caregiver' }))
}

async function loadDoses(id: string, day: string) {
  dataOrThrow(await client().rpc('ensure_today_doses', { circle_id: id }))
  const bounds = (value: string) => instant(value, '00:00').toISOString()
  return dataOrThrow(await client().from('dose_logs')
    .select('id,scheduled_for,status,completed_by,completed_at,medications!dose_logs_circle_id_medication_id_fkey(name,dose,instructions)')
    .eq('circle_id', id).gte('scheduled_for', bounds(day)).lt('scheduled_for', bounds(dayOffset(day, 1)))
    .order('scheduled_for').returns<{
      id: string; scheduled_for: string; status: Dose['status']; completed_by: string | null;
      completed_at: string | null; medications: Dose['medication'] | null;
    }[]>()) ?? []
}

export async function loadCircle(profile: CircleProfile, day: string): Promise<Circle> {
  const { id, role } = profile
  const [members, doses, details] = await Promise.all([
    loadMembers(id),
    loadDoses(id, day),
    role === 'helper' ? null : loadCaregiverDetails(id),
  ])
  const nameOf = (userId: string | null) => members.find((member) => member.id === userId)?.name ?? 'Caregiver'
  const circle: Circle = {
    ...profile, members, medications: [], appointments: [], documents: [], completions: {},
    serverDoses: doses.flatMap((row) => row.medications ? [{
      id: row.id, time: localTime(row.scheduled_for).time, status: row.status,
      medication: row.medications,
      completion: row.completed_at ? { by: nameOf(row.completed_by), at: row.completed_at } : undefined,
    }] : []),
  }
  if (!details) return circle
  const medications = details.medications.map((row): Medication & { documentId: string | null } => ({
    id: row.id, documentId: row.document_id, name: row.name, dose: row.dose, instructions: row.instructions,
    activeFrom: row.start_date, times: row.medication_times.map(({ time_of_day }) => time_of_day.slice(0, 5)).sort(),
  }))
  const appointments = details.appointments.map((row): Appointment & { documentId: string | null } => ({
    id: row.id, documentId: row.document_id, title: row.title, location: row.location, notes: row.notes,
    ...localTime(row.starts_at), escort: row.escort_user_id ? nameOf(row.escort_user_id) : null,
  }))
  circle.appointments = appointments
  circle.documents = details.documents.map((row): SavedDocument => ({
    id: row.id, type: row.doc_type, source: null, confidence: 'manual',
    savedOn: currentDay(new Date(row.confirmed_at ?? row.created_at)),
    storagePath: row.storage_path ?? undefined,
    explanation: explanation(row.summary_en, row.summary_translated, row.summary_language),
    medications: medications.filter(({ documentId }) => documentId === row.id),
    appointments: appointments.filter(({ documentId }) => documentId === row.id),
  }))
  return circle
}

async function loadCaregiverDetails(id: string) {
  const db = client()
  const [medications, appointments, documents] = await Promise.all([
    db.from('medications').select('id,document_id,name,dose,instructions,start_date,medication_times(time_of_day)')
      .eq('circle_id', id).returns<MedicationRow[]>(),
    db.from('appointments').select('id,document_id,title,starts_at,location,notes,escort_user_id')
      .eq('circle_id', id).order('starts_at').returns<AppointmentRow[]>(),
    db.from('documents').select('id,doc_type,summary_en,summary_translated,summary_language,confirmed_at,created_at,storage_path')
      .eq('circle_id', id).eq('status', 'confirmed').order('confirmed_at', { ascending: false })
      .returns<{
        id: string; doc_type: DocumentType; summary_en: string | null; summary_translated: string | null;
        summary_language: Language | null; confirmed_at: string | null; created_at: string; storage_path: string | null;
      }[]>(),
  ])
  return {
    medications: dataOrThrow(medications) ?? [],
    appointments: dataOrThrow(appointments) ?? [],
    documents: dataOrThrow(documents) ?? [],
  }
}

function explanation(en: unknown, translated: unknown, language: unknown): Explanation | null {
  if (typeof language !== 'string' || !Object.hasOwn(languages, language)) return null
  if (typeof en !== 'string' || typeof translated !== 'string' || !en.trim() || !translated.trim()) return null
  return { en, translated, language: language as Language }
}

export async function createLiveCircle(title: string, elder: Elder) {
  return dataOrThrow(await client().rpc('create_care_circle', {
    circle_name: title, elder_name: elder.name, elder_language: elder.language,
    elder_birth_date: elder.birthDate || null, elder_notes: elder.notes,
  })) as string
}

export async function saveLiveProfile(id: string, title: string, elder: Elder) {
  dataOrThrow(await client().from('care_circles').update({
    name: title, elder_name: elder.name, elder_language: elder.language,
    elder_birth_date: elder.birthDate || null, elder_notes: elder.notes,
  }).eq('id', id).select('id').single())
}

const photoFormats = {
  jpg: 'image/jpeg', png: 'image/png', heic: 'image/heic', heif: 'image/heif',
} as const

export async function createLiveInvite(id: string, role: InviteRole) {
  const invitation = dataOrThrow(await client().rpc('create_circle_invite', {
    circle: id, invite_role: role,
  }).single<{ token: string }>())
  if (!invitation) throw new Error('Invite unavailable')
  return invitation.token
}

export async function acceptLiveInvite(token: string) {
  return dataOrThrow(await client().rpc('accept_circle_invite', { invite_token: token })) as string
}

async function register(id: string, draftId: string, path: string | null) {
  dataOrThrow(await client().rpc('register_care_document', { circle: id, document: draftId, object_path: path }))
}

interface Extraction {
  doc_type: DocumentType
  medications: { name: string | null; dose: string | null; times: string[]; instructions: string | null }[]
  appointments: { title: string | null; starts_at: string | null; location: string | null; notes: string | null }[]
  summary_en: string | null
  summary_translated: string | null
  confidence: 'high' | 'medium' | 'low'
}

export async function processLivePhoto(id: string, draft: DocumentDraft, file: File): Promise<DocumentDraft> {
  const filenameExtension = file.name.split('.').at(-1)?.toLowerCase().replace('jpeg', 'jpg')
  const extension = (Object.keys(photoFormats) as (keyof typeof photoFormats)[])
    .find((item) => file.type ? photoFormats[item] === file.type : item === filenameExtension)
  if (!extension) throw new Error('Unsupported image format')
  const path = `${id}/${draft.id}.${extension}`
  dataOrThrow(await client().storage.from('documents').upload(path, file, { contentType: photoFormats[extension] }))
  await register(id, draft.id, path)
  const registered = { ...draft, registered: true }
  const { data, error } = await client().functions.invoke<{ extraction: Extraction | null; language?: Language }>(
    'process-document', { body: { document_id: draft.id } },
  )
  const result = data?.extraction
  if (error || !result || !Object.hasOwn(documentTypes, result.doc_type)
      || !Array.isArray(result.medications) || !Array.isArray(result.appointments)) return registered

  return {
    ...registered,
    type: result.doc_type,
    confidence: result.confidence,
    explanation: explanation(result.summary_en, result.summary_translated, data?.language),
    medications: result.medications.map((row) => ({
      id: crypto.randomUUID(), name: row.name ?? '', dose: row.dose ?? '',
      instructions: row.instructions ?? '', times: row.times.length ? row.times : [''],
    })),
    appointments: result.appointments.map((row) => ({
      id: crypto.randomUUID(), title: row.title ?? '', location: row.location ?? '', notes: row.notes ?? '',
      ...(row.starts_at ? localTime(row.starts_at) : { date: '', time: '' }),
    })),
  }
}

export async function confirmLiveDocument(id: string, draft: DocumentDraft) {
  if (!draft.registered) await register(id, draft.id, null)
  dataOrThrow(await client().rpc('confirm_care_document', {
    circle: id, document: draft.id, document_type: draft.type,
    medication_items: draft.medications, appointment_items: draft.appointments,
  }))
}

export async function markLiveDose(id: string, doseId: string) {
  dataOrThrow(await client().rpc('mark_dose_given', { circle: id, dose_id: doseId }))
}

export async function claimLiveVisit(id: string, appointmentId: string) {
  dataOrThrow(await client().rpc('claim_care_appointment', { circle: id, appointment: appointmentId }))
}

export async function signedDocumentUrl(id: string, path: string) {
  if (path.split('/')[0] !== id) throw new Error('Document unavailable')
  const data = dataOrThrow(await client().storage.from('documents').createSignedUrl(path, 60))
  if (!data) throw new Error('Photo unavailable')
  return data.signedUrl
}
