import { expect, test } from '@playwright/test'
import { advanceFinancePlan, createFinancePlan, financeCompletion, financeDemoActor, projectFinancePlan, type FinancePlanMode } from '../src/shared/services/finance/financePlanLifecycle'
import { createSupervisionTask, getSupervisionTask, confirmSupervisionStep, operationsFinanceActor, operationsTaskOwnerActor } from './fixtures/supervision/supervisionService'
import { getBrandSupervisionTask } from '../src/portals/brand/services/brandSupervision'
import { balances, sourceBalance, validateLedger, type LedgerEntry } from './fixtures/supervision/supervisionModel'
import { completeOperationsPlan } from './helpers/financePlanSteps'

// 金额及反例来自工作区 docs/业务知识库/案例；历史账例仅验证保留事实，不引入释放制度。
for (const mode of ['OWN_PAYMENT', 'ENTRUSTED_PAYMENT', 'DELEGATED_PAYMENT', 'OWN_RECEIPT'] as FinancePlanMode[]) {
  test(`各主体统一审核：${mode} 终点、退回、原发起人及完成重放`, () => {
    for (const subject of ['投标部', '运营中心', '品牌公司']) {
      const staff = financeDemoActor(subject, 'STAFF'), supervisor = financeDemoActor(subject, 'SUPERVISOR'), finance = financeDemoActor(subject, 'FINANCE')
      let plan = createFinancePlan(`${subject}:${mode}`, subject, mode, 20000, 1)
      const original = structuredClone(plan)
      expect(projectFinancePlan(plan, finance).allowedActions).toEqual([])
      const move = (actor: typeof staff, action: Parameters<typeof advanceFinancePlan>[1]['action'], note = '') => advanceFinancePlan(plan, { actor, action, note, version: plan.version, completionKey: '完成事实一' })
      plan = move(staff, 'SUBMIT').record
      expect(original.status).toBe('DRAFT')
      expect(() => move(finance, 'APPROVE')).toThrow('职责')
      expect(() => move(supervisor, 'RETURN')).toThrow('退回原因')
      plan = move(supervisor, 'RETURN', '补齐业务说明').record
      plan = move(staff, 'SUBMIT').record
      plan = move(supervisor, 'APPROVE').record
      expect(plan.status).toBe(mode === 'OWN_RECEIPT' ? 'FINANCE_PENDING' : 'AWAITING_PAYMENT')
      const actor = mode === 'DELEGATED_PAYMENT' ? staff : finance
      const action = financeCompletion[mode].action
      expect(projectFinancePlan(plan, mode === 'DELEGATED_PAYMENT' ? finance : staff).allowedActions).toEqual([])
      const command = { actor, action, version: plan.version, note: '本方已核实完成结果', completionKey: '完成事实一' }
      expect(() => advanceFinancePlan(plan, { ...command, actor: { ...actor, subject: '其他主体' } })).toThrow('职责')
      expect(() => advanceFinancePlan(plan, { ...command, actor: { ...actor, id: '其他经办人' } })).toThrow('职责')
      expect(() => advanceFinancePlan(plan, { ...command, version: plan.version - 1 })).toThrow('版本')
      expect(() => advanceFinancePlan(plan, { ...command, note: '' })).toThrow('确认依据')
      plan = advanceFinancePlan(plan, command).record
      expect(plan.status).toBe('COMPLETED')
      expect(advanceFinancePlan(plan, command).replayed).toBe(true)
      expect(() => advanceFinancePlan(plan, { ...command, note: '变更原完成结果' })).toThrow()
      expect(() => advanceFinancePlan(plan, { ...command, completionKey: '另一笔完成' })).toThrow()
      expect(() => advanceFinancePlan(plan, { ...command, actor: { ...actor, role: 'SUPERVISOR' } })).toThrow()
    }
  })
}

test('监理来源的现任负责人权限独立于原发起人，转交后旧负责人不能完成或重放', () => {
  const staff = financeDemoActor('运营中心', 'STAFF'), supervisor = financeDemoActor('运营中心', 'SUPERVISOR')
  const owner = operationsTaskOwnerActor(), successor = { ...owner, id: '运营中心:新负责人' }
  let plan = createFinancePlan('监理委托', '运营中心', 'DELEGATED_PAYMENT', 20000, 1)
  expect(projectFinancePlan(plan, owner, owner).allowedActions).toEqual([])
  plan = advanceFinancePlan(plan, { actor: staff, action: 'SUBMIT', version: 1, note: '' }, owner).record
  const supervisorOwner = { ...owner, role: 'SUPERVISOR' as const }
  expect(projectFinancePlan(plan, supervisorOwner, supervisorOwner).allowedActions).toEqual([])
  plan = advanceFinancePlan(plan, { actor: supervisor, action: 'APPROVE', version: 2, note: '' }, owner).record
  expect(projectFinancePlan(plan, staff, owner).allowedActions).toEqual([])
  expect(projectFinancePlan(plan, supervisor, owner).allowedActions).toEqual([])
  expect(projectFinancePlan(plan, owner, successor).allowedActions).toEqual([])
  const command = { actor: owner, action: 'EXTERNAL_PAYMENT_COMPLETE' as const, version: plan.version, note: '现任负责人已核实通知', completionKey: '监理依据一' }
  expect(() => advanceFinancePlan(plan, command, successor)).toThrow('职责')
  plan = advanceFinancePlan(plan, command, owner).record
  expect(advanceFinancePlan(plan, command, owner).replayed).toBe(true)
  expect(() => advanceFinancePlan(plan, command, successor)).toThrow()
})

test('案例-监理50万：委托两笔往来与 X01 分开，外部通知无需读取品牌审核或银行资料', async () => {
  let state = await createSupervisionTask({ name: '知识库终点复核', project: '合成项目', owner: '合成业主', affiliate: '合成挂靠', brand: '合成品牌' })
  state = await completeOperationsPlan(state, 1, '运营实际收到保证金 2 万')
  state = await completeOperationsPlan(state, 2, '品牌通知已经代交，原发起人已核实')
  expect(state.ledger.filter(row => row.book === '运营中心').map(row => row.id)).toEqual(['O01', 'O02', 'O03'])
  expect(state.ledger.some(row => row.id === 'X01')).toBe(false)
  expect(balances(state.ledger)).toContainEqual({ book: '运营中心', party: '挂靠公司', receivable: 20000, payable: 20000 })
  expect(state.cash.filter(row => row.book === '运营中心')).toHaveLength(1)
  const brand = await getBrandSupervisionTask(`knowledge-independent-${state.task.id}`, 'brand-stage-pending')
  expect(brand.task.completedActions).toBe(0)
  expect(brand.ledger).toEqual([])
  const before = await getSupervisionTask(state.task.id)
  await expect(confirmSupervisionStep({ id: state.task.id, step: 3, version: before.task.version, receipt: '越权', actor: operationsFinanceActor('FINANCE'), action: 'CONFIRM_PAYMENT', completionKey: '越权事实' })).rejects.toThrow('职责')
  expect(await getSupervisionTask(state.task.id)).toEqual(before)
  for (let step = 3; step <= 7; step++) state = await completeOperationsPlan(state, step, `知识库第 ${step} 步确认`)
  const operations = balances(state.ledger).filter(row => row.book === '运营中心')
  expect(operations).toEqual(expect.arrayContaining([
    { book: '运营中心', party: '品牌公司', receivable: 205000, payable: 0 },
    { book: '运营中心', party: '挂靠公司', receivable: 0, payable: 100000 },
    { book: '运营中心', party: '商务部', receivable: 0, payable: 25000 },
  ]))
  expect(state.cash.filter(row => row.book === '运营中心').reduce((sum, row) => sum + row.income - row.expense, 0)).toBe(-30000)
  expect(state.ledger.filter(row => row.step === 7).every(row => row.receivable === 0 && row.payable === 0)).toBe(true)
})

test('历史案例-监理61万与11万：原往来部分核销后保留 11 万，无实际付款不清零', () => {
  const original: LedgerEntry = { id: '历史原应付', step: 1, book: '运营中心', party: '挂靠公司', receivable: 0, payable: 720000, allocations: [], note: '按历史独立输入，已抵成本后的原责任' }
  const paid: LedgerEntry = { id: '历史已付61万', step: 2, book: '运营中心', party: '挂靠公司', receivable: 0, payable: 0, allocations: [{ sourceId: original.id, direction: 'payable', amount: 610000 }], note: '历史实际付款核销' }
  const ledger = [original, paid]
  validateLedger(ledger)
  expect(sourceBalance(original, ledger, 'payable')).toBe(110000)
  expect(balances(ledger)[0].payable).toBe(110000)
  // 尚未发生的后续付款只保留计划，不把“留款可处理”写成核销事实。
  const future = createFinancePlan('历史后续11万', '运营中心', 'OWN_PAYMENT', 110000, 1, 'CLEAR_EXISTING')
  expect(projectFinancePlan(future, financeDemoActor('运营中心', 'FINANCE')).allowedActions).toEqual([])
  expect(sourceBalance(original, ledger, 'payable')).toBe(110000)
  const later = { ...paid, id: '历史后续实付11万', step: 3, allocations: [{ sourceId: original.id, direction: 'payable' as const, amount: 110000 }] }
  validateLedger([...ledger, later])
  expect(sourceBalance(original, [...ledger, later], 'payable')).toBe(0)
  expect(() => validateLedger([...ledger, { ...later, allocations: [{ ...later.allocations[0], amount: 110001 }] }])).toThrow('超过')
})
