import { createContext, useContext } from 'react'
import type { DocumentDraft, Elder, Role } from './model'

export type InviteRole = Exclude<Role, 'owner'>

export interface WorkspaceActions {
  demo: boolean
  selectCircle: (id: string) => Promise<void>
  createCircle: (title: string, elder: Elder) => Promise<void>
  saveProfile: (id: string, title: string, elder: Elder) => Promise<void>
  markGiven: (id: string, doseId: string, helper: boolean) => Promise<void>
  claimAppointment: (id: string, appointmentId: string) => Promise<void>
  confirmDocument: (id: string, draft: DocumentDraft) => Promise<void>
  processPhoto?: (id: string, draft: DocumentDraft, file: File) => Promise<DocumentDraft>
  documentUrl?: (id: string, path: string) => Promise<string>
  createInvite?: (id: string, role: InviteRole) => Promise<string>
  acceptInvite?: (token: string) => Promise<void>
}

export const WorkspaceContext = createContext<WorkspaceActions | null>(null)

export function useWorkspace() {
  const workspace = useContext(WorkspaceContext)
  if (!workspace) throw new Error('Care workspace unavailable')
  return workspace
}
