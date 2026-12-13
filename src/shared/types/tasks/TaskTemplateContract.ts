import type { TaskDisplayRow, TaskOverviewDisplay } from './TaskDisplayTypes'
import type { ParticipantDisplayItem } from '../participants/ParticipantDisplayTypes'

/** 前端展示契约，不是已实现的 HTTP DTO 或权限计算器。 */
export type PrimaryTaskTypeCode = 'TENDER' | 'SUPERVISION'
export interface TaskActionAvailability {
  allowedActions: string[]
  /** 与 allowedActions 互斥；未返回的动作默认不可操作。 */
  unavailableActions: { action: string; reasonCode: string; reason: string }[]
}
export interface TaskDataSource {
  kind: 'mock' | 'protected-api'
  label: string
}
export interface PrimaryTaskTypeOption extends TaskActionAvailability {
  code: PrimaryTaskTypeCode
  name: string
}
export interface SecondaryTaskTypeOption {
  taskType: string
  taskName: string
}
export interface TaskTemplateReference {
  templateId: string
  templateVersionId: string
  versionNo: number
}
export interface TaskTemplateOption extends TaskActionAvailability {
  templateId: string
  primaryTaskTypeCode: PrimaryTaskTypeCode
  name: string
  /** 只用于新选择，绝不能据此替换已有任务绑定的版本。 */
  publishedVersion: TaskTemplateReference | null
}
export interface TaskTemplateVersionSnapshot extends TaskTemplateReference {
  primaryTaskTypeCode: PrimaryTaskTypeCode
  name: string
  status: 'PUBLISHED' | 'RETIRED'
  steps: {
    stepId: string
    sequenceNo: number
    taskType: string
    taskName: string
    requiredTask: boolean
    requiredDeliverable: string | null
  }[]
  dependencies: { predecessorSequenceNo: number; successorSequenceNo: number; relationType: string }[]
  taskTypePolicies: {
    taskType: string
    defaultInstanceCount: number
    allowAdditional: boolean
    defaultGenerationSource: string
    additionalCreationSource: string
    applicabilityRule: string
    requiredTaskPolicy: string
  }[]
  taskTypeDependencies: { predecessorTaskType: string; successorTaskType: string; requiredPredecessorOnly: boolean }[]
}
export interface SecondaryTaskNode extends TaskDisplayRow, TaskActionAvailability {
  primaryTaskId: string
  taskType: string
  version: number
  /** 原始码只供门户适配；中文标签与色调由门户提供。 */
  status: string
  templateVersionId: string | null
}
export interface TaskParticipant extends ParticipantDisplayItem {
  /** 允许历史资料尚未解析；不得按名称猜测主体。 */
  partyId: string | null
  projectPartyId: string | null
  roleCode: string
  participationMode: string
}
export interface PrimaryTaskSummary extends TaskActionAvailability {
  primaryTaskId: string
  projectId: string
  primaryTaskTypeCode: PrimaryTaskTypeCode
  version: number
  status: string
  financeCloseStatus: string | null
  responsibleName: string | null
  /** 历史无法证明版本时保留 null，不能套用最新模板。 */
  template: TaskTemplateReference | null
  overview: TaskOverviewDisplay
}
export interface TaskDisplaySnapshot {
  source: TaskDataSource
  summary: PrimaryTaskSummary
  nodes: SecondaryTaskNode[]
  participants: TaskParticipant[]
}
export interface TaskQueryResult<T> { source: TaskDataSource; data: T }

/** 只读，实例/模板选择不包含创建任务、发布模板或资金操作。 */
export interface TaskTemplateQueryAdapter {
  listPrimaryTypes(): Promise<TaskQueryResult<PrimaryTaskTypeOption[]>>
  listSecondaryTypes(type: PrimaryTaskTypeCode): Promise<TaskQueryResult<SecondaryTaskTypeOption[]>>
  listTemplates(type: PrimaryTaskTypeCode): Promise<TaskQueryResult<TaskTemplateOption[]>>
  getTemplateVersion(type: PrimaryTaskTypeCode, reference: TaskTemplateReference): Promise<TaskQueryResult<TaskTemplateVersionSnapshot>>
  getTask(id: string): Promise<TaskDisplaySnapshot>
}
