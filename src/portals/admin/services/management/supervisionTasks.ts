import { request } from './configuration'

export interface SupervisionHandoverSource {
  sourceTenderPrimaryTaskId: string
  expectedHandoverVersion: number
  sourceTaskVersion: number
  sourceTenderCaseId: string | null
  sourceOpeningResultId: string | null
  sourceHandoverTaskId: string | null
  awardAmount: number | null
  implementationDepartmentId: string | null
  handoverAt: string
}
export interface SupervisionCreationProject {
  id: string; name: string; status: string; archived: boolean; ready: boolean; version: number
  parties: Array<{ projectPartyId: string; role: string; sourceId: string; name: string }>
  handoverSources: SupervisionHandoverSource[]
}
export interface SupervisionCreationContext {
  projects: SupervisionCreationProject[]
  responsibleAccounts: Array<{ id: string; name: string }>
  templates: Array<{ templateId: string; templateCode: string; templateName: string; currentVersion: number; version: number }>
  defaultTemplateVersionId: string
  allowedActions: string[]
}
export interface CreateSupervisionTaskInput {
  projectId: string
  sourceTenderPrimaryTaskId: string
  responsibleAccountId: string | null
  templateId: string | null
  expectedProjectVersion: number
  expectedHandoverVersion: number
  requestKey: string
}
export interface SupervisionCreationResult {
  task: { id: string; code: string; projectId: string; responsibleAccountId: string; status: string; version: number }
  name: string
}

const base = '/api/internal/supervision'
export const supervisionTasksApi = {
  creationContext: () => request<SupervisionCreationContext>(`${base}/creation-context`),
  create: (body: CreateSupervisionTaskInput) => request<SupervisionCreationResult>(`${base}/tasks`, 'POST', body),
}
