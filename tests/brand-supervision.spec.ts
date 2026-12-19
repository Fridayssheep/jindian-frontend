import { expect, test } from '@playwright/test'
import { fixture, fillSourceForm, associateSourceTask, taskId, recordId } from './helpers/taskAssistanceFixture'
import { completeBrandPlan } from './helpers/financePlanSteps'
import { brandFinanceActor, confirmBrandSupervisionAction, getBrandSupervisionTask, listBrandSupervisionTasks } from '../src/portals/brand/services/brandSupervision'
import { brandBankRows, brandSupervisionLedger, brandSupervisionTotals, validateBrandSupervisionLedger } from '../src/portals/brand/services/brandSupervisionModel'

test('真实监理协作按后端节点查询，进入既有共享请款表单及财务详情', async ({ page }) => {
  const state = await fixture(page, 'SUPERVISION_PERFORMANCE_BOND_PAYMENT')
  state.taskTotal = 1
  await page.goto('/#/finance/payment-requests/new')
  await associateSourceTask(page)
  expect(state.reads.some(url => url.searchParams.get('primaryTaskTypeCode') === 'SUPERVISION' && url.searchParams.get('financeKind') === 'PAYMENT')).toBe(true)
  await expect(page.getByText('本地模拟数据', { exact: true })).toHaveCount(0)
  await expect(page.getByText('阶段结算示例')).toHaveCount(0)
  await expect(page.getByTestId('shared-payment-request-form')).toBeVisible()
  await fillSourceForm(page, true)
  await page.getByRole('spinbutton', { name: '协作登记金额' }).fill('12345.67')
  await page.getByRole('button', { name: '提交请款', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`payment-requests/${recordId}$`))
  const created = state.writes.find(row => row.method === 'POST' && row.path === 'finance/payment-requests')
  expect(created?.body).toMatchObject({ taskId, typeCode: 'PAYMENT_REQUEST', amount: 12345.67 })
  expect(state.writes.some(row => row.path === `finance/payment-requests/${recordId}/submit`)).toBe(true)
  expect(state.records[0].status).toBe('SUPERVISOR_REVIEW')
  await expect(page.locator('.brand-finance-record-drawer')).toContainText('主管审核')
  await expect(page.getByRole('button', { name: '办理下一项' })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/brand-supervision-shared-finance.png', fullPage: true })
})

for (const type of ['BOND_PAYMENT', 'SUPERVISION_PERFORMANCE_BOND_PAYMENT']) {
  test(`复用证明：${type}使用同一个共享付款表单保存真实来源`, async ({ page }) => {
    const state = await fixture(page, type)
    await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
    await expect(page.getByTestId('shared-payment-request-form')).toHaveCount(1)
    await fillSourceForm(page, true)
    if (type.startsWith('SUPERVISION')) {
      await page.screenshot({ path: 'test-results/brand-supervision-shared-form.png', fullPage: true })
      await page.setViewportSize({ width: 390, height: 844 })
      await expect(page.getByTestId('shared-payment-request-form')).toBeVisible()
      await page.screenshot({ path: 'test-results/brand-supervision-shared-form-narrow.png', fullPage: true })
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    }
    await page.getByRole('button', { name: '保存草稿', exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`payment-requests/${recordId}$`))
    expect(state.writes.find(row => row.path === 'finance/payment-requests')?.body.typeCode)
      .toBe(type === 'BOND_PAYMENT' ? 'BID_BOND' : 'PAYMENT_REQUEST')
  })
}

test('协作读取失败直接展示接口错误，不恢复品牌演练数据', async ({ page }) => {
  const state = await fixture(page, 'SUPERVISION_PERFORMANCE_BOND_PAYMENT')
  state.denied = true
  await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
  await expect(page.getByText('当前品牌不是此项目的协作方', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('市政工程监理 · 待办理演练')).toHaveCount(0)
  expect(state.writes).toHaveLength(0)
})

test('监理来源复用共享财务列表，保留草稿与来源筛选后继续登记', async ({ page }) => {
  const state = await fixture(page, 'SUPERVISION_PERFORMANCE_BOND_PAYMENT')
  state.records.push(
    { id: recordId, taskId, sourceType: 'TASK_ASSISTANCE', kind: 'PAYMENT', typeCode: 'PAYMENT_REQUEST', subjectName: '当前测试品牌', requestedAmount: 90, status: 'DRAFT', version: 0, allowedActions: ['READ', 'EDIT'], details: {} },
    { id: 'other-record', taskId: 'other-task', kind: 'PAYMENT', subjectName: '其他任务', requestedAmount: 99, status: 'DRAFT', version: 0, allowedActions: ['READ'], details: {} },
  )
  await page.goto(`/#/finance/payment-requests?taskId=${taskId}`)
  const list = page.getByTestId('shared-finance-workspace')
  await expect(list).toContainText(recordId)
  await expect(list).not.toContainText('other-record')
  await list.getByRole('button', { name: '新增请款' }).click()
  await expect(page).toHaveURL(new RegExp(`new\\?taskId=${taskId}$`))
  await expect(page.getByTestId('shared-payment-request-form')).toBeVisible()
})

test('品牌五项逐步核对银行和往来，重复/越序/抵账确认/跨作用域约束', async () => {
  const scope = `brand-unit-${Date.now()}`
  const id = 'brand-stage-pending'
  expect(await listBrandSupervisionTasks(scope)).toHaveLength(2)
  let state = await getBrandSupervisionTask(scope, id)
  expect(brandSupervisionTotals(state)).toMatchObject({ bank: 0, receivable: 0, payable: 0 })
  await expect(confirmBrandSupervisionAction({ scope, taskId: id, actionIndex: 1, version: 1, voucher: '越序', offsetConfirmed: true, actor: brandFinanceActor('STAFF'), action: 'SUBMIT' })).rejects.toThrow('按协作顺序')
  const expected = [[-20000, 20000, 0], [-70000, 70000, 0], [430000, 70000, 450000], [430000, 0, 380000], [255000, 0, 205000]]
  for (let actionIndex = 0; actionIndex < 5; actionIndex++) {
    state = await completeBrandPlan(state, scope, actionIndex, `凭证${actionIndex}`)
    const totals = brandSupervisionTotals(state)
    expect([totals.bank, totals.receivable, totals.payable]).toEqual(expected[actionIndex])
  }
  expect(state.cash.filter(row => row.sourceStep === 6)).toHaveLength(0)
  expect(state.cash.filter(row => row.sourceStep === 7)).toHaveLength(1)
  expect(state.ledger.find(row => row.id === 'Y02')?.counterpartReferences).toEqual(['X04', 'X05'])
  expect(brandBankRows(state).map(row => row.balance)).toEqual([-20000, -70000, 430000, 430000, 255000])
  expect((await getBrandSupervisionTask(`${scope}-other`, id)).task.completedActions).toBe(0)
  const wrong = structuredClone(brandSupervisionLedger)
  wrong.find(row => row.id === 'Y02')!.allocations[0].amount = 999999
  expect(() => validateBrandSupervisionLedger(wrong)).toThrow('累计核销超过')
})


test('请款详情按服务端动作确认委托完成，不请求现金确认（Mock）', async ({ page }) => {
  await fixture(page)
  await page.route('**/api/internal/finance/audit-events**', route => route.fulfill({ json: { items: [], total: 0 } }))
  let row = { id: 'external-payment', kind: 'PAYMENT', status: 'AWAITING_PAYMENT', subjectName: '运营主体', requestedAmount: 12345.67, version: 3, allowedActions: ['READ', 'EXTERNAL_PAYMENT_COMPLETE'], attachmentIds: [], details: {}, applicantAccountId: 'supervisor' }
  const writes: string[] = []
  await page.route('**/api/internal/finance/payment-requests**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (request.method() === 'POST') {
      writes.push(path)
      expect(path).toBe('/api/internal/finance/payment-requests/external-payment/external-complete')
      expect(request.postDataJSON()).toEqual({ version: 3, completionKey: 'delegated:external-payment:3' })
      row = { ...row, status: 'COMPLETED', version: 4, allowedActions: ['READ'] }
      return route.fulfill({ json: row })
    }
    return route.fulfill({ json: path.endsWith('/history') || path.endsWith('/attachments') ? [] : path.endsWith('/payment-requests') ? [row] : row })
  })
  await page.goto('/#/finance/payment-requests')
  await page.getByRole('button', { name: '查看', exact: true }).first().click()
  const drawer = page.locator('.brand-finance-record-drawer')
  await expect(drawer).toBeVisible()
  await drawer.getByRole('button', { name: '确认委托完成', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认委托完成' })
  await expect(dialog.getByRole('button', { name: '确认', exact: true })).toBeEnabled()
  await expect(dialog.getByText('完成依据与说明', { exact: false })).toHaveCount(0)
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await dialog.getByRole('button', { name: '确认', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.getByRole('button', { name: '确认委托完成', exact: true })).toHaveCount(0)
  expect(writes).toHaveLength(1)
})
