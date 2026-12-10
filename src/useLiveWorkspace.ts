import { useEffect, useState } from 'react'
import type { Circle, CircleProfile } from './model'
import type { WorkspaceActions } from './workspace'

type Api = typeof import('./supabase')
type ProfileState = { userId: string; profiles: CircleProfile[] }

const selectedKey = 'care-circle-selected'

function readSelected() {
  try { return sessionStorage.getItem(selectedKey) ?? '' } catch { return '' }
}

function storeSelected(id: string) {
  try {
    if (id) sessionStorage.setItem(selectedKey, id)
    else sessionStorage.removeItem(selectedKey)
  } catch {
    // The selected circle still changes for this tab.
  }
}

export function useLiveWorkspace(configured: boolean, enabled: boolean, day: string) {
  const [api, setApi] = useState<Api | null>(null)
  const [userId, setUserId] = useState<string | null | undefined>(undefined)
  const [profiles, setProfiles] = useState<ProfileState | null>(null)
  const [selected, setSelected] = useState(readSelected)
  const [snapshot, setSnapshot] = useState<{ scope: string; circle: Circle } | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [profileRevision, setProfileRevision] = useState(0)
  const [attempt, setAttempt] = useState(0)

  const circles = enabled && profiles?.userId === userId ? profiles?.profiles : undefined
  const profile = circles?.find(({ id }) => id === selected) ?? circles?.[0]
  const scope = `${userId}:${profile?.id}:${day}`
  const active = snapshot?.scope === scope ? snapshot.circle : null

  useEffect(() => {
    if (!configured) return
    let cancelled = false
    let unsubscribe: (() => void) | undefined

    void import('./supabase').then((module) => {
      if (cancelled || !module.supabase) return
      setApi(module)
      const { data } = module.supabase.auth.onAuthStateChange((event, session) => {
        setUserId(session?.user.id ?? null)
        if (event === 'SIGNED_OUT') {
          setProfiles(null)
          setSnapshot(null)
          setSelected('')
          storeSelected('')
          setError('')
        }
      })
      unsubscribe = () => data.subscription.unsubscribe()
    }).catch(() => { if (!cancelled) setError('Care Circle could not connect. Check the app configuration and retry.') })

    return () => { cancelled = true; unsubscribe?.() }
  }, [configured, attempt])

  useEffect(() => {
    if (!enabled || !api || !userId) return
    let cancelled = false
    void api.loadProfiles().then((values) => {
      if (!cancelled) {
        setProfiles({ userId, profiles: values })
        setError('')
      }
    }).catch(() => {
      if (!cancelled) setError('Your care circles could not load. Try again.')
    })
    return () => { cancelled = true }
  }, [enabled, api, userId, attempt, profileRevision])

  useEffect(() => {
    if (!enabled || !api || !profile || !userId) return
    let cancelled = false
    void api.loadCircle(profile, day).then((circle) => {
      if (!cancelled) {
        setSnapshot({ scope, circle })
        setError('')
      }
    }).catch(() => {
      if (!cancelled) {
        setSnapshot(null)
        setError('This care circle could not load. Try again.')
      }
    })
    return () => { cancelled = true }
  }, [enabled, api, profile, userId, day, scope, revision, attempt])

  const circleId = profile?.id
  const role = profile?.role
  useEffect(() => {
    if (!enabled || !api?.supabase || !circleId || !userId) return
    const client = api.supabase
    const refresh = () => setRevision((value) => value + 1)
    const filter = `circle_id=eq.${circleId}`
    const channel = client.channel(`care-circle:${circleId}:${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dose_logs', filter }, refresh)
      .on('system', {}, ({ extension, status }) => {
        if (extension === 'postgres_changes' && status === 'ok') refresh()
      })
    if (role !== 'helper') channel.on('postgres_changes', { event: '*', schema: 'public', table: 'appointments', filter }, refresh)
    channel.subscribe((status) => { if (status === 'SUBSCRIBED') refresh() })
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      void client.removeChannel(channel)
    }
  }, [enabled, api, circleId, role, userId])

  const actions: WorkspaceActions | null = api && userId ? {
    demo: false,
    async selectCircle(id) {
      setSelected(id)
      storeSelected(id)
    },
    async createCircle(title, elder) {
      const id = await api.createLiveCircle(title, elder)
      setProfiles((latest) => ({
        userId, profiles: [...(latest?.userId === userId ? latest.profiles : []), { id, title, elder, role: 'owner' }],
      }))
      setSelected(id)
      storeSelected(id)
    },
    async saveProfile(id, title, elder) {
      await api.saveLiveProfile(id, title, elder)
      setProfiles((latest) => latest?.userId === userId
        ? { userId, profiles: latest.profiles.map((item) => item.id === id ? { ...item, title, elder } : item) }
        : latest)
    },
    async markGiven(id, doseId) {
      await api.markLiveDose(id, doseId)
      setRevision((value) => value + 1)
    },
    async claimAppointment(id, appointmentId) {
      await api.claimLiveVisit(id, appointmentId)
      setRevision((value) => value + 1)
    },
    async confirmDocument(id, draft) {
      await api.confirmLiveDocument(id, draft)
      setRevision((value) => value + 1)
    },
    processPhoto: api.processLivePhoto,
    documentUrl: api.signedDocumentUrl,
    createInvite: api.createLiveInvite,
    async acceptInvite(token) {
      const id = await api.acceptLiveInvite(token)
      setProfiles(null)
      setSelected(id)
      storeSelected(id)
      setProfileRevision((value) => value + 1)
    },
  } : null

  return {
    actions, active, circles, userId, error,
    retry() { setError(''); setAttempt((value) => value + 1) },
  }
}
