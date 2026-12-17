import { requestInternalR4 } from './http/client'

export interface ProjectParticipant {
  projectPartyId: string | null
  roleCode: string
  roleName: string
  sourceKind: string
  sourceRecordId: string | null
  name: string | null
  participationMode: string | null
  resolutionStatus: string
  version: number
  allowedActions: string[]
  unavailableReason: string | null
}
export interface ProjectParticipants {
  projectId: string
  primaryTaskId: string
  projectVersion: number
  primaryTaskVersion: number
  items: ProjectParticipant[]
}
export const projectParticipantKeys = {
  detail: (projectId: string, primaryTaskId: string, identity: string) =>
    ['internal', 'foundation', 'project-participants', projectId, primaryTaskId, identity] as const,
}
/** 保留既有项目路径和必填 primaryTaskId；后端按该一级任务读取，不读取兄弟任务。 */
export function getProjectParticipants(projectId: string, primaryTaskId: string): Promise<ProjectParticipants> {
  return requestInternalR4(`/foundation/projects/${encodeURIComponent(projectId)}/participants?${new URLSearchParams({ primaryTaskId })}`)
}
