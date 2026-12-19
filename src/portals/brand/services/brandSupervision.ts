import { createFinancePlan, advanceFinancePlan, projectFinancePlan, financeDemoActor, type FinanceDemoActor, type FinancePlanAction, type FinancePlanMode } from '../../../shared/services/finance/financePlanLifecycle'
import { brandSupervisionActions, brandSupervisionCash, brandSupervisionLedger, validateBrandSupervisionLedger, type BrandSupervisionSnapshot, type BrandSupervisionTask } from './brandSupervisionModel'

/** 合成案例的模拟服务端。按真实会话账号与品牌上下文隔离，不是真实跨门户同步。 */
const scopes = new Map<string, Map<string, BrandSupervisionTask>>()
function scopeTasks(scope: string) {
  if (!scope.trim()) throw new Error('请先核验当前品牌会话。')
  if (!scopes.has(scope)) scopes.set(scope, new Map<string, BrandSupervisionTask>([
    ['brand-stage-example', { id: 'brand-stage-example', name: '市政工程监理 · 阶段结算示例', project: '示例市政工程', operations: '示例运营中心', affiliate: '示例挂靠公司', owner: '示例业主单位', completedActions: 5, version: 1, vouchers: { 0: '示例保证金回单02', 1: '示例成本回单04', 2: '示例业主回款05', 3: '示例双方抵账06', 4: '示例代付回单07' } }],
    ['brand-stage-pending', { id: 'brand-stage-pending', name: '市政工程监理 · 待办理演练', project: '示例市政工程', operations: '示例运营中心', affiliate: '示例挂靠公司', owner: '示例业主单位', completedActions: 0, version: 1, vouchers: {} }],
  ]))
  return scopes.get(scope)!
}
function taskFor(scope: string, id: string) { const task = scopeTasks(scope).get(id); if (!task) throw new Error('未找到当前品牌的监理协作任务。'); return task }
const modes: FinancePlanMode[] = ['ENTRUSTED_PAYMENT', 'ENTRUSTED_PAYMENT', 'OWN_RECEIPT', 'OFFSET', 'ENTRUSTED_PAYMENT']
const amounts = [20000, 50000, 500000, 70000, 175000]
export const brandFinanceActor = (role: FinanceDemoActor['role']) => financeDemoActor('品牌公司', role)
function currentPlan(task: BrandSupervisionTask) {
  return task.financePending || createFinancePlan(`${task.id}:action:${task.completedActions}`, '品牌公司', modes[task.completedActions], amounts[task.completedActions], task.version, task.completedActions >= 3 ? 'CLEAR_EXISTING' : 'CREATE_OBLIGATIONS')
}
function snapshot(task: BrandSupervisionTask, actor = brandFinanceActor('STAFF')): BrandSupervisionSnapshot {
  return structuredClone({ task: { ...task, financePending: task.completedActions < 5 ? projectFinancePlan(currentPlan(task), actor) : undefined }, ledger: brandSupervisionLedger.filter(row => row.actionIndex < task.completedActions), cash: brandSupervisionCash.filter(row => row.actionIndex < task.completedActions) })
}
export const brandSupervisionKeys = { list: (scope: string) => ['brand', 'supervision', 'mock', scope, 'list'] as const, detail: (scope: string, id: string, actor = brandFinanceActor('STAFF').id) => ['brand', 'supervision', 'mock', scope, 'detail', id, actor] as const }
export const brandSupervisionQueryOptions = { staleTime: Infinity, cacheTime: 5 * 60_000, retry: false } as const
export async function listBrandSupervisionTasks(scope: string): Promise<BrandSupervisionTask[]> { return structuredClone([...scopeTasks(scope).values()]) }
export async function getBrandSupervisionTask(scope: string, id: string, actor = brandFinanceActor('STAFF')): Promise<BrandSupervisionSnapshot> { return snapshot(taskFor(scope, id), actor) }
export interface ConfirmBrandSupervisionInput { scope: string; taskId: string; actionIndex: number; version: number; voucher: string; offsetConfirmed: boolean; actor: FinanceDemoActor; action: FinancePlanAction; completionKey?: string }
export async function confirmBrandSupervisionAction(input: ConfirmBrandSupervisionInput): Promise<BrandSupervisionSnapshot> {
  const task = taskFor(input.scope, input.taskId)
  const prior = task.financeHistory?.find(row => row.id === `${task.id}:action:${input.actionIndex}`)
  const active = prior || (input.actionIndex === task.completedActions && task.completedActions < 5 ? currentPlan(task) : undefined)
  if (!active || !brandSupervisionActions[input.actionIndex]) throw new Error('请按协作顺序办理，已确认动作不能重复记账。')
  if (input.action === 'OFFSET_CONFIRM' && !input.offsetConfirmed) throw new Error('抵账前须确认已取得双方抵账确认。')
  const result = advanceFinancePlan(active, { actor: input.actor, action: input.action, version: input.version, note: input.voucher, completionKey: input.completionKey })
  if (result.replayed) return snapshot(task, input.actor)
  if (result.completed) {
    validateBrandSupervisionLedger(brandSupervisionLedger.filter(row => row.actionIndex <= input.actionIndex))
  }
  task.version = result.record.version
  task.financePending = result.completed ? undefined : result.record
  if (result.completed) {
    task.completedActions++
    task.vouchers[input.actionIndex] = result.record.note || ''
    task.financeHistory = [...(task.financeHistory || []), result.record]
  }
  return snapshot(task, input.actor)
}
