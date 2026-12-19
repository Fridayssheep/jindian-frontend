import { createFinancePlan, advanceFinancePlan, projectFinancePlan, financeDemoActor, type FinanceDemoActor, type FinancePlanAction, type FinancePlanMode } from '../../../src/shared/services/finance/financePlanLifecycle'
import { scenarioCash, scenarioLedger, validateLedger, type SupervisionTask, type TaskSnapshot } from './supervisionModel'

/** 本地模拟服务端，不使用浏览器存储；刷新恢复夹具，非真实业务或授权。 */
const tasks = new Map<string, SupervisionTask>([
  ['sample-stage', { id: 'sample-stage', name: '市政工程监理 · 阶段结算示例', project: '示例市政工程', owner: '示例业主单位', affiliate: '示例挂靠公司', brand: '示例品牌公司', contract: 1000000, completedStep: 7, version: 1, receipts: { 1: '示例收款凭证01', 2: '示例代交凭证02', 3: '示例付款凭证03', 4: '示例代付凭证04', 5: '示例回款凭证05', 6: '示例抵账确认06', 7: '示例代付回单07' } }],
])
const clone = <T>(value: T): T => structuredClone(value)
const taskFor = (id: string) => {
  const task = tasks.get(id)
  if (!task) throw new Error('监理任务不存在，请返回任务列表。')
  return task
}
const modes: FinancePlanMode[] = ['OWN_RECEIPT', 'DELEGATED_PAYMENT', 'OWN_PAYMENT', 'DELEGATED_PAYMENT', 'EXTERNAL_RECEIPT', 'OFFSET', 'DELEGATED_PAYMENT']
const amounts = [20000, 20000, 50000, 50000, 450000, 190000, 175000]
export const operationsFinanceActor = (role: FinanceDemoActor['role']) => financeDemoActor('运营中心', role)
/** 合成任务的现任负责人，与原登记人分开；真实接入必须由后端当前任务授权提供。 */
export const operationsTaskOwnerActor = (): FinanceDemoActor => ({ id: '运营中心:当前任务负责人', subject: '运营中心', role: 'STAFF' })
function currentPlan(task: SupervisionTask) {
  return task.financePending || createFinancePlan(`${task.id}:step:${task.completedStep + 1}`, '运营中心', modes[task.completedStep], amounts[task.completedStep], task.version, task.completedStep >= 5 ? 'CLEAR_EXISTING' : 'CREATE_OBLIGATIONS')
}
function snapshot(task: SupervisionTask, actor = operationsFinanceActor('STAFF')): TaskSnapshot {
  const visible = { ...task, financePending: task.completedStep < 7 ? projectFinancePlan(currentPlan(task), actor, operationsTaskOwnerActor()) : undefined }
  return clone({ task: visible, ledger: scenarioLedger.filter(row => row.step <= task.completedStep), cash: scenarioCash.filter(row => row.step <= task.completedStep) })
}
export const supervisionKeys = { list: ['operations', 'mock', 'supervision'] as const, detail: (id: string, actor = operationsFinanceActor('STAFF').id) => ['operations', 'mock', 'supervision', id, actor] as const }
export const supervisionQueryOptions = { staleTime: Infinity, cacheTime: Infinity, retry: false } as const

// 规划 GET /api/supervision/tasks：概览供列表、筛选与统计复用。
export async function listSupervisionTasks(): Promise<SupervisionTask[]> { return clone([...tasks.values()]) }
// 规划 GET /api/supervision/tasks/{id}：一次获取任务、往来和银行流水，各页签前端派生。
export async function getSupervisionTask(id: string, actor = operationsFinanceActor('STAFF')): Promise<TaskSnapshot> { return snapshot(taskFor(id), actor) }
// 规划 POST /api/supervision/tasks：首版仅创建标准示例模板任务。
export async function createSupervisionTask(input: Pick<SupervisionTask, 'name' | 'project' | 'owner' | 'affiliate' | 'brand'>): Promise<TaskSnapshot> {
  const fields = ['name', 'project', 'owner', 'affiliate', 'brand'] as const
  if (fields.some(key => typeof input[key] !== 'string' || !input[key].trim() || input[key].trim().length > 100)) throw new Error('请填写完整信息，每项不超过 100 字。')
  const task: SupervisionTask = { ...Object.fromEntries(fields.map(key => [key, input[key].trim()])) as typeof input, id: crypto.randomUUID(), contract: 1000000, completedStep: 0, version: 1, receipts: {} }
  tasks.set(task.id, task)
  return snapshot(task)
}
// 规划 POST /api/supervision/tasks/{id}/steps/{step}/confirm；版本与幂等键防重复入账。
export async function confirmSupervisionStep(input: { id: string; step: number; version: number; receipt: string; actor: FinanceDemoActor; action: FinancePlanAction; completionKey?: string }): Promise<TaskSnapshot> {
  const task = taskFor(input.id)
  const prior = task.financeHistory?.find(row => row.id === `${task.id}:step:${input.step}`)
  const active = prior || (input.step === task.completedStep + 1 && task.completedStep < 7 ? currentPlan(task) : undefined)
  if (!active || input.step < 1 || input.step > 7) throw new Error('请按顺序确认，已确认步骤不能重复入账。')
  const result = advanceFinancePlan(active, { actor: input.actor, action: input.action, version: input.version, note: input.receipt, completionKey: input.completionKey }, operationsTaskOwnerActor())
  if (result.replayed) return snapshot(task, input.actor)
  // 所有校验在修改前完成；审核节点不接触正式往来和银行事实。
  if (result.completed) validateLedger(scenarioLedger.filter(row => row.step <= input.step))
  task.version = result.record.version
  task.financePending = result.completed ? undefined : result.record
  if (result.completed) {
    task.completedStep = input.step
    task.receipts[input.step] = result.record.note || ''
    task.financeHistory = [...(task.financeHistory || []), result.record]
  }
  return snapshot(task, input.actor)
}
