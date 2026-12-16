import { request } from './configuration'

export interface BrandOperationsCenterMapping {
  mappingId: string; brandSubjectId: string; brandSubjectName: string
  operationsDepartmentId: string; operationsDepartmentName: string
  status: string; validFrom: string; validTo: string | null; version: number
}
export interface MappingImpactProject {
  projectId: string; projectName: string; primaryTaskId: string; caseId: string | null
  projectVersion: number; primaryTaskVersion: number
  brandNameSnapshot: string | null; operationsDepartmentIdSnapshot: string | null
  operationsCenterNameSnapshot: string | null; classification: string; issues: string[]
}
export interface MappingImpactPreview {
  brandSubjectId: string; brandSubjectName: string
  currentMapping: BrandOperationsCenterMapping | null
  proposedMapping: { active: boolean; operationsDepartmentId: string | null; operationsDepartmentName: string | null }
  projects: { items: MappingImpactProject[]; total: number; page: number; pageSize: number }
  historicalProjectsWillBeChanged: boolean; futureCreationBlocked: boolean
}
export interface MappingPreviewInput {
  brandSubjectId: string; proposedOperationsDepartmentId: string; proposedActive: boolean
  expectedMappingVersion?: number; page: number; pageSize: number
}
export interface ProjectOperationsSource { kind: string; recordId: string; name: string }
export interface ProjectOperationsRefreshPreview {
  projectId: string; primaryTaskId: string; caseId: string | null
  projectVersion: number; primaryTaskVersion: number
  brand: ProjectOperationsSource | null; previousOperationsCenter: ProjectOperationsSource | null
  currentOperationsCenter: ProjectOperationsSource | null; mappingId: string | null; mappingVersion: number | null
  blockedReasons: string[]; sourceFingerprint: string
}
export interface ProjectOperationsRefreshInput {
  primaryTaskId: string
  expectedProjectVersion: number
  expectedMappingVersion: number
  expectedPrimaryTaskVersion: number
  sourceFingerprint: string
  requestKey: string
  reason: string
}
export interface ProjectOperationsRefreshResult {
  projectId: string; primaryTaskId: string; projectVersion: number; primaryTaskVersion: number
  snapshot: ProjectOperationsRefreshPreview
}
const base = '/api/internal/admin/foundation/brand-operations-center-mappings'
export const brandOperationsCenterMappingsApi = {
  list: () => request<BrandOperationsCenterMapping[]>(base),
  create: (body: { brandSubjectId: string; operationsDepartmentId: string }) => request<BrandOperationsCenterMapping>(base, 'POST', body),
  update: (id: string, body: { operationsDepartmentId: string; expectedVersion: number; active: boolean }) => request<BrandOperationsCenterMapping>(`${base}/${encodeURIComponent(id)}`, 'PUT', body),
  disable: (id: string, expectedVersion: number) => request<BrandOperationsCenterMapping>(`${base}/${encodeURIComponent(id)}/disable`, 'POST', { expectedVersion }),
  refreshPreview: (projectId: string, primaryTaskId: string) => request<ProjectOperationsRefreshPreview>(`${base}/projects/${encodeURIComponent(projectId)}/refresh-preview?${new URLSearchParams({ primaryTaskId })}`),
  refreshProject: (projectId: string, body: ProjectOperationsRefreshInput) => request<ProjectOperationsRefreshResult>(`${base}/projects/${encodeURIComponent(projectId)}/refresh`, 'POST', body),
  preview: (input: MappingPreviewInput) => {
    const query = new URLSearchParams({ brandSubjectId: input.brandSubjectId, proposedOperationsDepartmentId: input.proposedOperationsDepartmentId, proposedActive: String(input.proposedActive), page: String(input.page), pageSize: String(input.pageSize) })
    if (input.expectedMappingVersion !== undefined) query.set('expectedMappingVersion', String(input.expectedMappingVersion))
    return request<MappingImpactPreview>(`${base}/impact-preview?${query}`)
  },
}
