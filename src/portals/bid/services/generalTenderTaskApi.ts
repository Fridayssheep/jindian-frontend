import { requestInternalR4 } from './http/client'
import { getTenderTaskDetail, requireTenderSection } from './task/tenderTasks'

export interface GeneralTenderTaskCreationInput {
  taskName: string
  taskGoal: string
  attachmentRequired: boolean
  financeRequirement: 'NONE' | 'PAYMENT' | 'INCOME'
  financeScenarioCode: '' | 'BID_SERVICE_FEE_ADVANCE' | 'DIRECT_EXPENSE'
  financeRelationshipRouteCode: '' | 'DEPARTMENT_PAYS' | 'AGENT_PAYS' | 'DEPARTMENT_RECEIVES' | 'AGENT_RECEIVES'
  requiredTask?: boolean
}

export interface GeneralTenderTaskDefinition {
  taskId: string
  taskGoal: string
  attachmentRequired: boolean
  financeRequirement: 'NONE' | 'PAYMENT' | 'INCOME'
  financeScenarioCode: string | null
  createdByAccountId: string
  createdAt: string
}

export async function createGeneralTenderTask(caseId: string, input: GeneralTenderTaskCreationInput): Promise<{ taskId: string }> {
  if (!caseId.trim()) throw new Error('请选择所属投标任务')
  if (!input.taskName.trim() || !input.taskGoal.trim()) throw new Error('请填写任务名称和任务目标')
  if (input.financeRequirement === 'INCOME' && input.financeScenarioCode !== 'BID_SERVICE_FEE_ADVANCE') throw new Error('其他收款任务当前支持提前收取服务费')
  if (input.financeRelationshipRouteCode) throw new Error('当前其他任务不需要选择委托责任路线')
  return requestInternalR4<{ taskIds: string[] }>(`/tender/cases/${encodeURIComponent(caseId)}/task-creation-requests`, 'POST', {
 type: 'ADD_GENERAL',
    ...input,
    taskName: input.taskName.trim(),
    taskGoal: input.taskGoal.trim(),
  }).then(created => ({ taskId: created.taskIds[0]! }))
}

export function getGeneralTenderTaskDefinition(taskId: string): Promise<GeneralTenderTaskDefinition> {
  return getTenderTaskDetail(taskId, ['definition']).then(detail => requireTenderSection(requireTenderSection(detail.definition).general))
}
