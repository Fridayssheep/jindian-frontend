import type {
  PrimaryTaskTypeCode, TaskActionAvailability, TaskDataSource, TaskDisplaySnapshot,
  TaskQueryResult, TaskTemplateOption, TaskTemplateQueryAdapter, TaskTemplateReference,
  TaskTemplateVersionSnapshot,
} from '../../../shared/types/tasks/TaskTemplateContract'

const source: TaskDataSource = { kind: 'mock', label: '开发模拟数据 · 仅供类型与模板展示，不办理真实业务' }
const readOnly = (): TaskActionAvailability => ({
  allowedActions: ['VIEW'],
  unavailableActions: [{ action: 'EDIT', reasonCode: 'MOCK_READ_ONLY', reason: '模拟展示未接入业务办理接口' }],
})
// 这些名称与编码只是兼容范围演示，不是后端完整任务类型字典。
const secondaryTypes = {
  TENDER: [{ taskType: 'BID_DOCUMENT', taskName: '标书编制' }, { taskType: 'OPENING_RESULT', taskName: '开标结果' }],
  SUPERVISION: [{ taskType: 'SUPERVISION_BOND_RECEIPT', taskName: '监理收保证金（模拟）' }, { taskType: 'MOCK_SUPERVISION_REVIEW', taskName: '监理资料复核（模拟）' }],
} satisfies Record<PrimaryTaskTypeCode, { taskType: string; taskName: string }[]>
const names = { TENDER: '投标', SUPERVISION: '监理' } as const
function reference(type: PrimaryTaskTypeCode, versionNo: number): TaskTemplateReference {
  return { templateId: `mock-${type}`, templateVersionId: `mock-${type}-v${versionNo}`, versionNo }
}
function version(type: PrimaryTaskTypeCode, versionNo: number): TaskTemplateVersionSnapshot {
  const types = secondaryTypes[type].slice(0, versionNo)
  return {
    ...reference(type, versionNo), primaryTaskTypeCode: type, name: `${names[type]}展示模板（模拟）`,
    status: versionNo === 2 ? 'PUBLISHED' : 'RETIRED',
    steps: types.map((item, index) => ({ ...item, stepId: `mock-${type}-v${versionNo}-${index + 1}`, sequenceNo: index + 1, requiredTask: true, requiredDeliverable: null })),
    dependencies: versionNo === 2 ? [{ predecessorSequenceNo: 1, successorSequenceNo: 2, relationType: 'FINISH_TO_START' }] : [],
    taskTypePolicies: types.map(item => ({ taskType: item.taskType, defaultInstanceCount: 1, allowAdditional: false,
      defaultGenerationSource: 'TEMPLATE', additionalCreationSource: 'MANUAL', applicabilityRule: 'ALWAYS', requiredTaskPolicy: 'REQUIRED' })),
    taskTypeDependencies: [],
  }
}
const versions = (['TENDER', 'SUPERVISION'] as const).flatMap(type => [version(type, 1), version(type, 2)])
const templates: TaskTemplateOption[] = (['TENDER', 'SUPERVISION'] as const).map(type => ({
  templateId: reference(type, 2).templateId, primaryTaskTypeCode: type, name: `${names[type]}展示模板（模拟）`,
  publishedVersion: reference(type, 2), allowedActions: ['VIEW', 'SELECT'], unavailableActions: [],
}))
function snapshot(type: PrimaryTaskTypeCode, boundVersion: number | null): TaskDisplaySnapshot {
  const primaryTaskId = `mock-${type}-${boundVersion === null ? 'unrecorded' : `v${boundVersion}`}`
  // 节点是已有实例快照；不通过当前发布模板重新生成历史节点。
  const oldNodes = secondaryTypes[type].slice(0, 1)
  return {
    source,
    summary: {
      primaryTaskId, projectId: 'mock-project', primaryTaskTypeCode: type, version: 3,
      status: 'IN_PROGRESS', financeCloseStatus: null, responsibleName: '示例负责人',
      template: boundVersion === null ? null : reference(type, boundVersion), ...readOnly(),
      overview: { code: `${names[type]}模拟任务`, title: `${names[type]}历史任务（模拟）`, statusLabel: '办理中（模拟）',
        statusTone: 'warning', progress: 0, metrics: [{ label: '二级节点', value: oldNodes.length }] },
    },
    nodes: oldNodes.map((item, index) => ({
      id: `${primaryTaskId}-node-${index + 1}`, primaryTaskId, taskType: item.taskType, version: 1,
      name: item.taskName, status: 'PENDING', statusLabel: '待办理（模拟）', statusTone: 'info', executor: '示例执行人',
      templateVersionId: boundVersion === null ? null : reference(type, boundVersion).templateVersionId, ...readOnly(),
    })),
    participants: [{ id: `${primaryTaskId}-participant`, partyId: 'mock-party', projectPartyId: 'mock-project-party',
      roleCode: type === 'TENDER' ? 'BID_DEPARTMENT' : 'OPERATION_CENTER', participationMode: 'HOST',
      roleLabel: '主办方（模拟）', name: type === 'TENDER' ? '示例投标部' : '示例运营中心', description: '参与方式不产生真实授权' }],
  }
}
const tasks = (['TENDER', 'SUPERVISION'] as const).flatMap(type => [snapshot(type, 1), snapshot(type, null)])
function ensureDevelopment() {
  if (!import.meta.env.DEV) throw new Error('任务类型与模板模拟查询仅允许在开发环境使用')
}
function ensureType(type: PrimaryTaskTypeCode) {
  if (!Object.hasOwn(secondaryTypes, type)) throw new Error('任务类型尚未接入，请确认类型目录')
}
function result<T>(data: T): TaskQueryResult<T> {
  return structuredClone({ source, data })
}

/** 独立导入、显式调用；没有真实 API 回退，也不替换现有 supervisionService。 */
export const taskTemplateMockAdapter: TaskTemplateQueryAdapter = {
  async listPrimaryTypes() {
    ensureDevelopment()
    return result((['TENDER', 'SUPERVISION'] as const).map(code => ({ code, name: names[code], allowedActions: ['VIEW', 'SELECT'], unavailableActions: [] })))
  },
  async listSecondaryTypes(type) {
    ensureDevelopment(); ensureType(type)
    return result(secondaryTypes[type])
  },
  async listTemplates(type) {
    ensureDevelopment(); ensureType(type)
    return result(templates.filter(item => item.primaryTaskTypeCode === type))
  },
  async getTemplateVersion(type, selected) {
    ensureDevelopment(); ensureType(type)
    const found = versions.find(item => item.primaryTaskTypeCode === type && item.templateId === selected.templateId
      && item.templateVersionId === selected.templateVersionId && item.versionNo === selected.versionNo)
    if (!found) throw new Error('模板版本不存在或不属于所选任务类型，请重新查询；不会替换为最新版本')
    return result(found)
  },
  async getTask(id) {
    ensureDevelopment()
    const found = tasks.find(item => item.summary.primaryTaskId === id)
    if (!found) throw new Error('模拟任务不存在，请检查任务标识')
    return structuredClone(found)
  },
}

/** 模拟查询不携带真实身份；真实 adapter 必须另纳入门户已有授权范围键。 */
export const taskTemplateMockKeys = {
  types: ['operations', 'mock', 'task-template', 'types'] as const,
  secondaryTypes: (type: PrimaryTaskTypeCode) => ['operations', 'mock', 'task-template', 'secondary-types', type] as const,
  templates: (type: PrimaryTaskTypeCode) => ['operations', 'mock', 'task-template', 'templates', type] as const,
  version: (type: PrimaryTaskTypeCode, ref: TaskTemplateReference | null) =>
    ['operations', 'mock', 'task-template', 'version', type, ref?.templateId, ref?.templateVersionId, ref?.versionNo] as const,
  task: (id: string) => ['operations', 'mock', 'task-template', 'task', id] as const,
}
