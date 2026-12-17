import { api, writeApi } from '../http/client'

export interface InternalTaskTemplate {
  primaryTaskTypeCode: 'TENDER' | 'SUPERVISION'
  templateId: string
  templateCode: string
  templateName: string
  templateKey: string | null
  ownerAccountId: string
  status: string
  currentVersion: number
  version: number
}

export interface InternalTaskTemplateVersion { templateVersionId: string; versionNo: number; status: string; createdAt: string; publishedAt: string | null; publishedByAccountId: string | null }

export interface InternalTaskTemplateStep { stepId: string; sequenceNo: number; taskType: string; taskName: string; requiredDeliverable: string | null; reviewerAccountId: string | null; requiredTask: boolean }

export interface InternalTaskTemplateDependency { dependencyId: string; predecessorSequenceNo: number; successorSequenceNo: number; relationType: string }

export interface InternalTemplateTaskTypePolicy { taskType: string; taskName: string; defaultInstanceCount: number; allowAdditional: boolean; defaultGenerationSource: string; additionalCreationSource: string; applicabilityRule: string; requiredTaskPolicy: string }

export interface InternalTemplateTaskTypeDependency { predecessorTaskType: string; successorTaskType: string; requiredPredecessorOnly: boolean }

export interface InternalTaskTemplateDetail { template: InternalTaskTemplate; versions: InternalTaskTemplateVersion[]; steps: InternalTaskTemplateStep[]; dependencies: InternalTaskTemplateDependency[]; taskTypePolicies: InternalTemplateTaskTypePolicy[]; taskTypeDependencies: InternalTemplateTaskTypeDependency[] }

export function listInternalTaskTemplates(status?: string, primaryTaskTypeCode: 'TENDER' | 'SUPERVISION' = 'TENDER'): Promise<InternalTaskTemplate[]> {
  const params = new URLSearchParams({ primaryTaskTypeCode })
  if (status) params.set('status', status)
  const query = `?${params.toString()}`
  return api(`/admin/task-templates${query}`)
}

export function getInternalTaskTemplateDetail(id: string): Promise<InternalTaskTemplateDetail> {
  return api(`/admin/task-templates/${encodeURIComponent(id)}`)
}

export interface InternalTaskTemplateStepInput { sequenceNo: number; taskType: string; taskName: string; requiredDeliverable?: string | null; reviewerAccountId?: string | null; requiredTask?: boolean }

export interface InternalTaskTemplateDependencyInput { predecessorSequenceNo: number; successorSequenceNo: number; relationType?: string }

export function createInternalTaskTemplate(name: string, templateKey: string | null, steps: InternalTaskTemplateStepInput[], dependencies: InternalTaskTemplateDependencyInput[] = []): Promise<{ templateId: string }> { return writeApi('/admin/task-template-drafts', 'POST', { type: 'CREATE', primaryTaskTypeCode: 'TENDER', name, templateKey, steps, dependencies }) }

export async function publishInternalTaskTemplate(id: string, version: number): Promise<void> {
  const detail = await getInternalTaskTemplateDetail(id)
  const draft = detail.versions.find(item => item.status === 'DRAFT')
  if (!draft) throw new Error('模板没有待发布版本')
  return writeApi(`/admin/task-template-drafts/${encodeURIComponent(draft.templateVersionId)}/publish`, 'POST', { expectedVersion: version })
}

export function draftInternalTaskTemplateVersion(id: string, version: number, steps: InternalTaskTemplateStepInput[], dependencies: InternalTaskTemplateDependencyInput[] = []): Promise<{ version: number }> { return writeApi<{ versionNo: number }>('/admin/task-template-drafts', 'POST', { type: 'COPY', templateId: id, expectedVersion: version, steps, dependencies }).then(draft => ({ version: draft.versionNo })) }
