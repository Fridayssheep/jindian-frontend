import { completeOperationsPlan, completeBrandPlan } from './helpers/financePlanSteps'
import acceptance from './fixtures/contracts/监理与品牌协作/阶段结算验收样例.json' with { type: 'json' }
import { expect, test } from '@playwright/test'
import { confirmBrandSupervisionAction, getBrandSupervisionTask } from '../src/portals/brand/services/brandSupervision'
import { brandSupervisionActions, brandSupervisionTotals } from '../src/portals/brand/services/brandSupervisionModel'
import { balances, bankRows } from './fixtures/supervision/supervisionModel'
import { confirmSupervisionStep, createSupervisionTask } from './fixtures/supervision/supervisionService'

test('运营七步与品牌五项动作在各阶段逐笔对账，代付不重复记现金', async () => {
  let operations = await createSupervisionTask({ name: '双方对账验收', project: '示例市政工程', owner: '示例业主', affiliate: '示例挂靠', brand: '示例品牌' })
  const scope = 'reconciliation-synthetic-account:synthetic-brand'
  let brand = await getBrandSupervisionTask(scope, 'brand-stage-pending')
  for (let step = 1; step <= 7; step++) {
    operations = await completeOperationsPlan(operations, step, `运营确认${step}`)
    const expected = acceptance.expectedSteps.find(row => row.step === step)!
    const bank = bankRows(operations.cash, step).at(-1)!
    expect(bank.operationsBalance).toBe(Number(expected.operationsBank))
    expect(bank.brandBalance).toBe(Number(expected.brandBank))
    const actionIndex = brandSupervisionActions.findIndex(action => action.sourceStep === step)
    if (actionIndex < 0) continue
    brand = await completeBrandPlan(brand, scope, actionIndex, `品牌回单${step}`)
    const totals = brandSupervisionTotals(brand)
    const operationsToBrand = balances(operations.ledger).find(row => row.book === '运营中心' && row.party === '品牌公司')!
    expect(totals.receivable).toBe(operationsToBrand.payable)
    expect(totals.payable).toBe(operationsToBrand.receivable)
    expect(totals.bank).toBe(bankRows(operations.cash, step).at(-1)!.brandBalance)
    // 两个门户的合成案例独立计算，但应遵循同一原流水核销合同。
    expect(brand.ledger.map(row => ({ id: row.id, receivable: row.receivable, payable: row.payable, allocations: row.allocations }))).toEqual(
      operations.ledger.filter(row => row.book === '品牌公司').map(row => ({ id: row.id, receivable: row.receivable, payable: row.payable, allocations: row.allocations })),
    )
    for (const row of brand.ledger) for (const reference of row.counterpartReferences) expect(operations.ledger.some(item => item.id === reference)).toBe(true)
  }
  expect(brandSupervisionTotals(brand)).toMatchObject({ bank: 255000, receivable: 0, payable: 205000, share: 50000 })
  expect(brand.cash.filter(row => row.sourceStep === 6)).toHaveLength(0)
  expect(brand.cash.filter(row => row.sourceStep === 7)).toHaveLength(1)
  expect(operations.cash.filter(row => row.step === 7)).toHaveLength(1)
  expect(balances(operations.ledger)).toContainEqual({ book: '运营中心', party: '挂靠公司', receivable: 0, payable: 100000 })
  expect(balances(operations.ledger)).toContainEqual({ book: '运营中心', party: '商务部', receivable: 0, payable: 25000 })
  expect(operations.cash.map(row => ({ id: row.id, step: row.step, subject: row.book, income: row.income.toFixed(2), expense: row.expense.toFixed(2) })))
    .toEqual(acceptance.cashFacts.map(({ id, step, subject, income, expense }) => ({ id, step, subject, income, expense })))
  for (const expected of acceptance.originalObligations) {
    const actual = operations.ledger.find(row => row.id === expected.id)!
    expect({ step: actual.step, subject: actual.book, counterparty: actual.party, direction: actual.receivable > 0 ? 'RECEIVABLE' : 'PAYABLE', amount: (actual.receivable || actual.payable).toFixed(2) })
      .toEqual({ step: expected.step, subject: expected.subject, counterparty: expected.counterparty, direction: expected.direction, amount: expected.amount })
  }
  for (const expected of acceptance.writeOffs) {
    const actual = operations.ledger.find(row => row.id === expected.id)!
    expect({ step: actual.step, subject: actual.book, counterparty: actual.party, allocations: actual.allocations.map(row => ({ source: row.sourceId, direction: row.direction === 'receivable' ? 'RECEIVABLE' : 'PAYABLE', amount: row.amount.toFixed(2) })) })
      .toEqual({ step: expected.step, subject: expected.subject, counterparty: expected.counterparty, allocations: expected.allocations })
  }
})
