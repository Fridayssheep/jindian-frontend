import { expect } from '@playwright/test'
import { financeCompletion } from '../../src/shared/services/finance/financePlanLifecycle'
import { confirmSupervisionStep, operationsFinanceActor, operationsTaskOwnerActor } from '../fixtures/supervision/supervisionService'
import type { TaskSnapshot } from '../fixtures/supervision/supervisionModel'
import { brandFinanceActor, confirmBrandSupervisionAction } from '../../src/portals/brand/services/brandSupervision'
import type { BrandSupervisionSnapshot } from '../../src/portals/brand/services/brandSupervisionModel'

/** 测试驱动真实演练命令，逐节点检查无提前事实，不提供生产一键完成入口。 */
export async function completeOperationsPlan(before: TaskSnapshot, step: number, note: string) {
  const base = { id: before.task.id, step, receipt: note }
  let state = await confirmSupervisionStep({ ...base, version: before.task.version, actor: operationsFinanceActor('STAFF'), action: 'SUBMIT' })
  expect(state.ledger).toEqual(before.ledger); expect(state.cash).toEqual(before.cash)
  if (state.task.financePending?.mode !== 'OFFSET') {
    state = await confirmSupervisionStep({ ...base, version: state.task.version, actor: operationsFinanceActor('SUPERVISOR'), action: 'APPROVE' })
    expect(state.ledger).toEqual(before.ledger); expect(state.cash).toEqual(before.cash)
  }
  const row = state.task.financePending!
  const actor = row.mode === 'DELEGATED_PAYMENT' ? operationsTaskOwnerActor() : operationsFinanceActor(row.mode === 'EXTERNAL_RECEIPT' ? 'STAFF' : 'FINANCE')
  const command = { ...base, version: state.task.version, actor, action: financeCompletion[row.mode].action, completionKey: `operations:${base.id}:${step}` }
  await expect(confirmSupervisionStep({ ...command, actor: operationsFinanceActor('SUPERVISOR') })).rejects.toThrow('职责')
  await expect(confirmSupervisionStep({ ...command, receipt: '' })).rejects.toThrow('确认依据')
  const result = await confirmSupervisionStep(command)
  expect(await confirmSupervisionStep(command)).toEqual(result)
  await expect(confirmSupervisionStep({ ...command, receipt: '不同完成依据' })).rejects.toThrow()
  return result
}

export async function completeBrandPlan(before: BrandSupervisionSnapshot, scope: string, actionIndex: number, note: string) {
  const base = { scope, taskId: before.task.id, actionIndex, voucher: note, offsetConfirmed: actionIndex === 3 }
  let state = await confirmBrandSupervisionAction({ ...base, version: before.task.version, actor: brandFinanceActor('STAFF'), action: 'SUBMIT' })
  expect(state.ledger).toEqual(before.ledger); expect(state.cash).toEqual(before.cash)
  if (state.task.financePending?.mode !== 'OFFSET') {
    state = await confirmBrandSupervisionAction({ ...base, version: state.task.version, actor: brandFinanceActor('SUPERVISOR'), action: 'APPROVE' })
    expect(state.ledger).toEqual(before.ledger); expect(state.cash).toEqual(before.cash)
  }
  const row = state.task.financePending!
  const command = { ...base, version: state.task.version, actor: brandFinanceActor('FINANCE'), action: financeCompletion[row.mode].action, completionKey: `brand:${scope}:${actionIndex}` }
  await expect(confirmBrandSupervisionAction({ ...command, actor: brandFinanceActor('STAFF') })).rejects.toThrow('职责')
  await expect(confirmBrandSupervisionAction({ ...command, voucher: ' ' })).rejects.toThrow('确认依据')
  if (actionIndex === 3) await expect(confirmBrandSupervisionAction({ ...command, offsetConfirmed: false })).rejects.toThrow('双方抵账确认')
  const result = await confirmBrandSupervisionAction(command)
  expect(await confirmBrandSupervisionAction(command)).toEqual(result)
  if (actionIndex === 3) await expect(confirmBrandSupervisionAction({ ...command, offsetConfirmed: false })).rejects.toThrow('双方抵账确认')
  return result
}
