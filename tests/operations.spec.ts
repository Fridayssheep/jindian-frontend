import { completeOperationsPlan } from './helpers/financePlanSteps'
import { operationsFinanceActor } from './fixtures/supervision/supervisionService'
import { expect, test } from '@playwright/test'
import { balances, bankRows, scenarioCash, scenarioLedger, sourceBalance, validateLedger } from './fixtures/supervision/supervisionModel'
import { confirmSupervisionStep, createSupervisionTask, getSupervisionTask } from './fixtures/supervision/supervisionService'

test('七步案例逐步核对银行与往来，拒绝越序、重复和超额核销', async () => {
  const initial = await createSupervisionTask({ name: '结算验算', project: '验算项目', owner: '业主', affiliate: '挂靠', brand: '品牌' })
  const id = initial.task.id
  await expect(confirmSupervisionStep({ id, version: 1, step: 2, receipt: '越序', actor: operationsFinanceActor('STAFF'), action: 'SUBMIT' })).rejects.toThrow('按顺序')
  await expect(confirmSupervisionStep({ id, version: 1, step: 1, receipt: ' ', actor: operationsFinanceActor('FINANCE'), action: 'CONFIRM_RECEIPT' })).rejects.toThrow('职责')
  const expectedCash = [[2, 0], [2, -2], [-3, -2], [-3, -7], [-3, 43], [-3, 43], [-3, 25.5]]
  const expectedBalances = [
    [[0, 2], [0, 0], [0, 0], [0, 0]],
    [[2, 2], [0, 2], [0, 0], [2, 0]],
    [[7, 2], [0, 2], [0, 0], [2, 0]],
    [[12, 2], [0, 7], [0, 0], [7, 0]],
    [[12, 39.5], [45, 7], [0, 2.5], [7, 45]],
    [[0, 27.5], [38, 0], [0, 2.5], [0, 38]],
    [[0, 10], [20.5, 0], [0, 2.5], [0, 20.5]],
  ]
  const parties = [['运营中心', '挂靠公司'], ['运营中心', '品牌公司'], ['运营中心', '商务部'], ['品牌公司', '运营中心']]
  let result = initial
  for (let step = 1; step <= 7; step++) {
    const command = { id, version: result.task.version, step, receipt: `凭证${step}` }
    result = await completeOperationsPlan(result, step, `凭证${step}`)
    const last = bankRows(result.cash, step).at(-1)!
    expect([last.operationsBalance / 10000, last.brandBalance / 10000]).toEqual(expectedCash[step - 1])
    const rows = balances(result.ledger)
    expect(parties.map(([book, party]) => { const row = rows.find(item => item.book === book && item.party === party); return [(row?.receivable || 0) / 10000, (row?.payable || 0) / 10000] })).toEqual(expectedBalances[step - 1])
    await expect(confirmSupervisionStep({ ...command, actor: operationsFinanceActor('STAFF'), action: 'SUBMIT' })).rejects.toThrow('版本已更新')
  }
  expect(result.cash.filter(row => row.step === 7)).toHaveLength(1)
  expect(result.cash.filter(row => row.step === 6)).toHaveLength(0)
  expect(sourceBalance(result.ledger.find(row => row.id === 'O07')!, result.ledger, 'receivable')).toBe(205000)
  expect(sourceBalance(result.ledger.find(row => row.id === 'O09')!, result.ledger, 'payable')).toBe(100000)
  expect(sourceBalance(result.ledger.find(row => row.id === 'O04')!, result.ledger, 'receivable')).toBe(0)
  await expect(confirmSupervisionStep({ id, version: result.task.version, step: 8, receipt: '重复', actor: operationsFinanceActor('STAFF'), action: 'SUBMIT' })).rejects.toThrow('按顺序')
  expect((await getSupervisionTask(id)).ledger).toEqual(result.ledger)
  const bad = structuredClone(scenarioLedger)
  bad.find(row => row.id === 'X04')!.allocations[0].amount = 999999
  expect(() => validateLedger(bad)).toThrow('超过')
  const wrongParty = structuredClone(scenarioLedger)
  wrongParty.find(row => row.id === 'X05')!.allocations[0].sourceId = 'B03'
  expect(() => validateLedger(wrongParty)).toThrow('本主体')
  expect(scenarioCash.reduce((sum, row) => sum + row.income - row.expense, 0)).toBe(225000)
})

test('新建任务逐项验证必填字段并规范空白，不保存额外字段', async () => {
  await expect(createSupervisionTask({ name: '字段缺失' } as Parameters<typeof createSupervisionTask>[0])).rejects.toThrow('请填写完整信息')
  await expect(createSupervisionTask({ name: '测试', project: ' ', owner: '业主', affiliate: '挂靠', brand: '品牌' })).rejects.toThrow('请填写完整信息')
  const result = await createSupervisionTask({ name: ' 测试任务 ', project: ' 测试项目 ', owner: ' 业主 ', affiliate: ' 挂靠 ', brand: ' 品牌 ', completedStep: 7 } as Parameters<typeof createSupervisionTask>[0])
  expect(result.task).toMatchObject({ name: '测试任务', project: '测试项目', owner: '业主', affiliate: '挂靠', brand: '品牌', completedStep: 0 })
  expect(result.cash).toEqual([])
  expect(result.ledger).toEqual([])
})
