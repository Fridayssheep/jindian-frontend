import type { FinanceExecutionRole } from '../../types/finance/FinanceModels'

/** 公共责任终点与合成演练服务使用的状态机；真实接口的授权仍以服务端 allowedActions 为准。 */
export type FinancePlanMode = FinanceExecutionRole | 'EXTERNAL_RECEIPT' | 'OFFSET'
export type FinanceDemoRole = 'STAFF' | 'SUPERVISOR' | 'FINANCE'
export type FinancePlanAction = 'SUBMIT' | 'APPROVE' | 'RETURN' | 'CONFIRM_PAYMENT' | 'CONFIRM_RECEIPT' | 'EXTERNAL_PAYMENT_COMPLETE' | 'BUSINESS_CONFIRM' | 'OFFSET_CONFIRM'
export interface FinanceDemoActor { id: string; subject: string; role: FinanceDemoRole }
export interface FinancePlanRecord {
  id: string; subject: string; applicantId: string; mode: FinancePlanMode; amount: number
  purpose: 'CREATE_OBLIGATIONS' | 'CLEAR_EXISTING'; status: 'DRAFT' | 'RETURNED' | 'SUPERVISOR_REVIEW' | 'AWAITING_PAYMENT' | 'FINANCE_PENDING' | 'BUSINESS_PENDING' | 'COMPLETED'
  version: number; allowedActions: FinancePlanAction[]; note?: string; completionKey?: string
  history: { action: FinancePlanAction; actorId: string; note: string }[]
  completionAuthority?: 'TASK_OWNER'
}
export const financeDemoActor = (subject: string, role: FinanceDemoRole): FinanceDemoActor => ({ id: `${subject}:${role}`, subject, role })
export const financeCompletion = {
  OWN_PAYMENT: { action: 'CONFIRM_PAYMENT', label: '财务确认实际付款', evidence: '本方付款回单编号', materializeAt: 'AFTER_PAYMENT_CONFIRMATION' },
  ENTRUSTED_PAYMENT: { action: 'CONFIRM_PAYMENT', label: '财务确认实际付款', evidence: '本方付款回单编号', materializeAt: 'AFTER_PAYMENT_CONFIRMATION' },
  DELEGATED_PAYMENT: { action: 'EXTERNAL_PAYMENT_COMPLETE', label: '发起人确认委托完成', evidence: '外部通知与履行确认说明', placeholder: '填写受托方通知、付款结果及核实情况', materializeAt: 'AFTER_EXTERNAL_PAYMENT_COMPLETION' },
  OWN_RECEIPT: { action: 'CONFIRM_RECEIPT', label: '财务确认实际到账', evidence: '本方收款回单编号', materializeAt: 'AFTER_RECEIPT_CONFIRMATION' },
  EXTERNAL_RECEIPT: { action: 'BUSINESS_CONFIRM', label: '确认外部账簿分配', evidence: '分配依据与确认说明', materializeAt: 'AFTER_BUSINESS_CONFIRMATION' },
  OFFSET: { action: 'OFFSET_CONFIRM', label: '确认本方原往来核销', evidence: '本方抵账确认依据', materializeAt: 'CLEAR_EXISTING' },
} as const
export function createFinancePlan(id: string, subject: string, mode: FinancePlanMode, amount: number, version: number, purpose: FinancePlanRecord['purpose'] = 'CREATE_OBLIGATIONS'): FinancePlanRecord {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('计划金额必须为正数整数元。')
  return { id, subject, applicantId: financeDemoActor(subject, 'STAFF').id, mode, amount, version, purpose, status: 'DRAFT', allowedActions: [], history: [] }
}
export function projectFinancePlan(row: FinancePlanRecord, actor: FinanceDemoActor, delegatedOwner?: FinanceDemoActor): FinancePlanRecord {
  const actions: FinancePlanAction[] = []
  const owner = row.mode === 'DELEGATED_PAYMENT' ? delegatedOwner : undefined
  const isOwner = owner && owner.subject === row.subject && actor.id === owner.id && actor.role === owner.role
  const canonicalActor = actor.id === financeDemoActor(actor.subject, actor.role).id
  if (actor.subject === row.subject && ['STAFF', 'SUPERVISOR', 'FINANCE'].includes(actor.role)) {
    if (canonicalActor && ['DRAFT', 'RETURNED'].includes(row.status) && actor.id === row.applicantId) actions.push('SUBMIT')
    if (canonicalActor && row.status === 'SUPERVISOR_REVIEW' && actor.role === 'SUPERVISOR') actions.push('APPROVE', 'RETURN')
    if (['AWAITING_PAYMENT', 'FINANCE_PENDING', 'BUSINESS_PENDING'].includes(row.status)) {
      const applicant = ['DELEGATED_PAYMENT', 'EXTERNAL_RECEIPT'].includes(row.mode)
      if (owner ? isOwner : canonicalActor && (applicant ? actor.id === row.applicantId : actor.role === 'FINANCE')) actions.push(financeCompletion[row.mode].action)
    }
  }
  return { ...structuredClone(row), completionAuthority: owner ? 'TASK_OWNER' : undefined, allowedActions: actions }
}
export interface FinancePlanCommand { actor: FinanceDemoActor; action: FinancePlanAction; version: number; note: string; completionKey?: string }
export function advanceFinancePlan(row: FinancePlanRecord, command: FinancePlanCommand, delegatedOwner?: FinanceDemoActor): { record: FinancePlanRecord; completed: boolean; replayed: boolean } {
  const note = command.note.trim()
  const owner = row.mode === 'DELEGATED_PAYMENT' ? delegatedOwner : undefined
  const isOwner = owner && owner.subject === row.subject && command.actor.subject === owner.subject && command.actor.id === owner.id && command.actor.role === owner.role
  // 完成重放仍校验原完成账号、动作和依据；旧版本只允许完全相同的已确认事实重放。
  if (row.status === 'COMPLETED' && row.completionKey === command.completionKey && command.completionKey
      && command.actor.subject === row.subject && row.history.at(-1)?.actorId === command.actor.id
      && (owner ? isOwner : command.actor.id === financeDemoActor(command.actor.subject, command.actor.role).id)
      && row.history.at(-1)?.action === command.action && row.note === note) return { record: projectFinancePlan(row, command.actor, owner), completed: true, replayed: true }
  if (row.version !== command.version) throw new Error('任务版本已更新，请关闭办理窗口后重新核对。')
  if (!projectFinancePlan(row, command.actor, owner).allowedActions.includes(command.action)) throw new Error('当前职责或办理状态不允许此操作。')
  const terminal = command.action === financeCompletion[row.mode].action
  if ((terminal || command.action === 'RETURN') && !note) throw new Error('请填写确认依据或退回原因。')
  if (note.length > 2000) throw new Error('确认说明不能超过 2000 字。')
  if (terminal && (!command.completionKey?.trim() || command.completionKey.length > 200)) throw new Error('请提供不超过 200 字的本次完成凭据。')
  const next = structuredClone(row)
  next.version++
  if (command.action === 'SUBMIT') next.status = row.mode === 'OFFSET' ? 'FINANCE_PENDING' : 'SUPERVISOR_REVIEW'
  else if (command.action === 'RETURN') next.status = 'RETURNED'
  else if (command.action === 'APPROVE') next.status = row.mode === 'OWN_RECEIPT' ? 'FINANCE_PENDING' : row.mode === 'EXTERNAL_RECEIPT' ? 'BUSINESS_PENDING' : 'AWAITING_PAYMENT'
  else { next.status = 'COMPLETED'; next.completionKey = command.completionKey; next.note = note }
  next.history.push({ action: command.action, actorId: command.actor.id, note })
  return { record: projectFinancePlan(next, command.actor, owner), completed: terminal, replayed: false }
}
