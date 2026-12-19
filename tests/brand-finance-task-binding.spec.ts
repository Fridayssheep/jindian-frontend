import { expectFixedFinanceSubject, selectFinanceReceiptFile } from './helpers/financeSubjectFixture'
import { chooseFinanceSubjects } from './helpers/financeSubjectFixture'
import { expect, test, type Page } from '@playwright/test'
import { fixture, recordId, taskId } from './helpers/taskAssistanceFixture'
import type { BrandPrimaryTaskSummary } from '../src/portals/brand/services/primaryTaskAssistance'
import type { BrandTaskAssistance } from '../src/portals/brand/services/taskAssistance'

test.use({ baseURL: process.env.BRAND_E2E_URL || 'http://127.0.0.1:5192' })

const projectName = '接口返回的工程项目'
const primaryTaskName = '工程监理服务投标一标段'
const supervisionTaskName = '监理履约项目 · 监理任务'
const readOnlyTaskName = '仅供查阅的投标任务'

async function taskPickerFixture(page: Page, type = 'BOND_PAYMENT') {
  const finance = await fixture(page, type)
  finance.taskTotal = 1
  const primary = (id: string, number: string, taskType: 'TENDER' | 'SUPERVISION', projectName: string, name: string): BrandPrimaryTaskSummary => ({
    projectId: 'project-1', projectName, projectVersion: 1, projectPartyId: 'brand-party',
    primaryTaskId: id, primaryTaskNumber: number, primaryTaskName: name, primaryTaskTypeCode: taskType,
    primaryTaskStatus: 'OPEN', primaryTaskVersion: 1, brandNameSnapshot: '当前品牌',
    operationsCenterNameSnapshot: '授权运营中心', allowedActions: ['READ_SUMMARY'],
  })
  const primaries = [
    primary('primary-1', 'YJ-001', 'TENDER', projectName, primaryTaskName),
    primary('primary-supervision', 'JL-001', 'SUPERVISION', '监理履约项目', supervisionTaskName),
    primary('primary-readonly', 'YJ-003', 'TENDER', '仅供查阅的项目', readOnlyTaskName),
  ]
  const supervision: BrandTaskAssistance = { ...structuredClone(finance.task), sourceIdentity: { ...finance.task.sourceIdentity, taskId: 'task-supervision', primaryTaskId: 'primary-supervision', primaryTaskTypeCode: 'SUPERVISION', taskTypeCode: 'SUPERVISION_PERFORMANCE_BOND_PAYMENT' }, taskNumber: 'JL-CW-001', taskName: '监理履约保证金付款', projectName: '监理履约项目', allowedActions: ['READ_SUMMARY', 'CREATE_PAYMENT'] }
  const blocked = { ...structuredClone(supervision), sourceIdentity: { ...supervision.sourceIdentity, taskId: 'task-blocked' }, taskName: '尚未开放的财务节点', taskNumber: 'JL-CW-002', blockedReason: '主办部门尚未开放此节点', allowedActions: ['READ_SUMMARY'] }
  const tenderNodes = [finance.task]
  const state = { ...finance, primaries, supervision, blocked, tenderNodes, taskReads: [] as URL[], sourceDenied: false, primaryDenied: false, missingPrimaryTaskId: false, expandedPages: false, expandedTaskPages: false }
  await page.route('**/api/internal/task-assistance/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname.replace('/api/internal/', '')
    state.taskReads.push(url)
    expect(route.request().method()).toBe('GET')
    expect(url.searchParams.has('subjectId')).toBe(false)
    expect(url.searchParams.has('departmentId')).toBe(false)
    if (path.startsWith('task-assistance/primary-tasks')) {
      if (state.primaryDenied) return route.fulfill({ status: 403, json: { message: '当前账号不能查看此一级任务' } })
      if (path.endsWith('/primary-tasks')) {
        expect(url.searchParams.get('taskNameOrNumberOnly')).toBe('true')
        const all = state.expandedPages ? Array.from({ length: 22 }, (_, index) => ({ ...primaries[0]!, primaryTaskId: `page-primary-${index}`, primaryTaskNumber: `TB-${index}`, primaryTaskName: `分页任务${index}` })) : primaries
        const keyword = url.searchParams.get('keyword') || ''
        const rows = all.filter(row => (!url.searchParams.get('primaryTaskTypeCode') || row.primaryTaskTypeCode === url.searchParams.get('primaryTaskTypeCode')) && (row.primaryTaskNumber.includes(keyword) || row.primaryTaskName.includes(keyword)))
        const current = Number(url.searchParams.get('page') || 1), size = Number(url.searchParams.get('pageSize') || 20)
        return route.fulfill({ json: { items: rows.slice((current - 1) * size, current * size), page: current, pageSize: size, total: rows.length } })
      }
      const row = primaries.find(item => path.endsWith(item.primaryTaskId)) || primaries[0]!
      return route.fulfill({ json: { summary: row, nodes: [{ taskId: 'main-node', taskNumber: 'YW-001', taskName: '主办部门负责的业务节点', status: 'COMPLETED', version: 1 }] } })
    }
    if (path === 'task-assistance/tasks') {
      const kind = url.searchParams.get('financeKind'), id = url.searchParams.get('primaryTaskId')
      let rows = id === 'primary-supervision' ? [supervision, blocked] : tenderNodes.filter(row => row.sourceIdentity.primaryTaskId === id)
      if (state.expandedTaskPages) rows = Array.from({ length: 22 }, (_, index) => ({ ...supervision, sourceIdentity: { ...supervision.sourceIdentity, taskId: `secondary-${index}` }, taskNumber: `CW-${index}`, taskName: `监理财务节点${index}` }))
      rows = rows.filter(row => (!kind || (row.sourceIdentity.taskTypeCode === 'BOND_REFUND' || row.sourceIdentity.taskTypeCode === 'COMMISSION_COLLECTION' ? 'INCOME' : 'PAYMENT') === kind) && `${row.taskName} ${row.taskNumber}`.includes(url.searchParams.get('keyword') || ''))
      const current = Number(url.searchParams.get('page') || 1), size = Number(url.searchParams.get('pageSize') || 20)
      return route.fulfill({ json: { items: rows.slice((current - 1) * size, current * size), page: current, pageSize: size, total: rows.length } })
    }
    if (state.sourceDenied) return route.fulfill({ status: 403, json: { message: '任务权限已撤销' } })
    if (state.missingPrimaryTaskId && path.endsWith(taskId)) {
      const sourceIdentity = { ...finance.task.sourceIdentity }
      delete (sourceIdentity as Partial<typeof sourceIdentity>).primaryTaskId
      return route.fulfill({ json: { ...finance.task, sourceIdentity } })
    }
    const node = [supervision, blocked, ...tenderNodes].find(row => path.endsWith(`/${row.sourceIdentity.taskId}`))
    return route.fulfill(node ? { json: node } : { status: 404, json: { message: '没有找到此二级任务' } })
  })
  return state
}

async function selectPrimary(page: Page, name = primaryTaskName) {
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: /选择|更换/, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '选择一级任务', exact: true })
  await dialog.getByTestId('finance-task-picker-primary').getByRole('row')
    .filter({ has: page.getByRole('cell', { name, exact: true }) }).getByRole('button', { name: '查看并选择' }).click()
  return page.getByRole('dialog', { name: '选择财务关联节点', exact: true })
}

test('同项目的同前缀一级任务各自可搜索和关联', async ({ page }) => {
  const state = await taskPickerFixture(page, 'BOND_REFUND')
  const first = state.primaries[0]!
  first.primaryTaskName = 'ceshi1129'
  const second = { ...first, primaryTaskId: 'primary-2', primaryTaskNumber: 'YJ-002', primaryTaskName: 'ceshi1129_2' }
  state.primaries.push(second)
  const secondNode = {
    ...structuredClone(state.task),
    sourceIdentity: { ...state.task.sourceIdentity, primaryTaskId: second.primaryTaskId, taskId: 'task-second-refund' },
    taskNumber: 'XB-002',
    taskName: '第二条任务的回收节点',
  }
  state.tenderNodes.push(secondNode)

  await page.goto('/#/finance/income-registrations/new')
  const primaryCell = page.getByTestId('brand-primary-task-cell')
  await primaryCell.getByRole('button', { name: '选择', exact: true }).click()
  const picker = page.getByRole('dialog', { name: '选择一级任务', exact: true })
  const table = picker.getByTestId('finance-task-picker-primary')
  const primaryRow = (name: string) => table.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) })
  const search = picker.getByPlaceholder('一级任务编号或名称')
  await search.fill(first.primaryTaskName)
  await expect(picker.getByRole('button', { name: '查看并选择', exact: true })).toHaveCount(2)
  await expect(primaryRow(first.primaryTaskName)).toContainText(first.primaryTaskNumber)
  await expect(primaryRow(second.primaryTaskName)).toContainText(second.primaryTaskNumber)
  await expect(table).not.toContainText(projectName)

  await search.fill(second.primaryTaskName)
  await expect(primaryRow(first.primaryTaskName)).toHaveCount(0)
  await expect(primaryRow(second.primaryTaskName)).toHaveCount(1)
  for (const [primary, node] of [[second, secondNode], [first, state.task]] as const) {
    await primaryRow(primary.primaryTaskName).getByRole('button', { name: '查看并选择', exact: true }).click()
    const nodes = page.getByRole('dialog', { name: '选择财务关联节点', exact: true })
    const summary = nodes.getByTestId('brand-task-picker-summary')
    await expect(summary.locator('strong')).toHaveText(primary.primaryTaskName)
    await expect(summary).toContainText(primary.primaryTaskNumber)
    await expect(summary).not.toContainText(projectName)
    await expect(nodes.getByPlaceholder('搜索财务节点')).toHaveValue('')
    await nodes.getByRole('radio', { name: `查看节点：${node.taskName}`, exact: true }).press('Space')
    await nodes.getByRole('button', { name: '关联此任务', exact: true }).click()
    await expect(nodes).not.toBeVisible()
    await expect(primaryCell.getByRole('button', { name: '查看任务', exact: true })).toHaveText(primary.primaryTaskName)
    await expect(page.getByLabel('项目名称', { exact: true })).toHaveValue(projectName)
    expect(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('taskId')).toBe(node.sourceIdentity.taskId)
    expect(state.taskReads.filter(url => url.pathname.endsWith('/tasks') && url.searchParams.get('primaryTaskId') === primary.primaryTaskId).map(url => url.searchParams.get('keyword'))).toEqual([''])
    expect(state.taskReads.some(url => url.pathname.endsWith(`/tasks/${node.sourceIdentity.taskId}`))).toBe(true)
    if (primary === second) {
      await primaryCell.getByRole('button', { name: '更换', exact: true }).click()
      await search.fill(first.primaryTaskName)
      await expect(picker.getByRole('button', { name: '查看并选择', exact: true })).toHaveCount(2)
    }
  }
  expect(state.writes).toEqual([])
})

for (const taskType of ['GENERAL', 'EXPENSE_REIMBURSEMENT']) test(`品牌关联已审核招标代理费，按来源金额科目登记本方请款 · ${taskType}`, async ({ page }) => {
  const state = await taskPickerFixture(page, taskType)
  Object.assign(state.task, {
    taskName: '招标代理费支付',
    allowedActions: ['READ_SUMMARY', 'CREATE_PAYMENT'],
    route: 'PROJECT_COST_BRAND_PAYS',
    bondType: null,
    definedPrincipal: null,
    paymentDefaults: { financeCategoryCode: 'MAIN_COST', financeSubcategoryCode: 'MAIN_COST_21', amount: 1280.50,
      payeeName: taskType === 'GENERAL' ? '合成招标代理机构' : '测试收款人',
      recipient: { payeeType: taskType === 'GENERAL' ? 'UNIT' : 'PERSON', payeeAccountName: '原请款户名', payeeBankName: '原开户行',
        payeeBankCard: '****4567', payeeAccountAttribute: '', payeeAccountHolder: '' } },
  })
  await page.goto('/#/finance/payment-requests/new')
  await page.getByRole('spinbutton').fill('80')
  const associate = async () => {
    const dialog = await selectPrimary(page)
    const node = dialog.getByRole('row').filter({ hasText: '招标代理费支付' })
    await expect(node).toContainText('1,280.50')
    await node.getByRole('radio').press('Space')
    await dialog.getByRole('button', { name: '关联此任务' }).click()
    await expect(dialog).not.toBeVisible()
  }
  await associate()
  await expectFixedFinanceSubject(page, '一级', '主营成本')
  await expectFixedFinanceSubject(page, '二级', '投标成本（招标代理费）')
  const amount = page.getByRole('spinbutton', { name: '协作登记金额' })
  await expect(amount).toHaveValue('1280.50')
  await expect(amount).toBeDisabled()
  await expect(page.getByLabel('原投标请款收款方')).toHaveValue(taskType === 'GENERAL' ? '合成招标代理机构' : '测试收款人')
  await expect(page.getByLabel('收款对象类型', { exact: true })).toHaveValue(taskType === 'GENERAL' ? '单位' : '其他个人')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '清除' }).click()
  await expect(page.getByRole('spinbutton')).toHaveValue('80.00')
  await associate()
  await expect(page.getByRole('textbox', { name: '收款账户户名' })).toHaveValue('原请款户名')
  await expect(page.getByRole('textbox', { name: '收款银行卡号' })).toHaveValue('****4567')
  await expect(page.getByRole('textbox', { name: '收款开户银行' })).toHaveValue('原开户行')
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect.poll(() => state.writes.find(write => write.path === 'finance/payment-requests')?.body).toMatchObject({
    taskId,
    typeCode: 'PAYMENT_REQUEST',
    amount: 1280.50,
    details: {
      financeCategoryCode: 'MAIN_COST', financeSubcategoryCode: 'MAIN_COST_21',
      payeeType: taskType === 'GENERAL' ? 'UNIT' : 'PERSON', payeeAccountName: '原请款户名', payeeBankCard: '****4567',
      principalSubjectId: 'tender-subject', agentSubjectId: 'brand-subject',
    },
  })
})

for (const linked of [false, true]) test(`品牌${linked ? '任务' : '普通'}请款可将新付款账户直接存档并回填`, async ({ page }) => {
  await taskPickerFixture(page)
  const account = { accountReferenceId: 'new-brand-card', accountName: '品牌新付款户', bankName: '合成银行',
    maskedAccountNumber: '****1357', accountAttribute: 'GENERAL', status: 'ACTIVE', version: 0, departmentId: null }
  const writes: unknown[] = []
  await page.route(url => url.pathname === '/api/internal/finance/bank-accounts', route => {
    if (route.request().method() === 'POST') {
      writes.push(route.request().postDataJSON())
      return route.fulfill({ status: 201, json: account })
    }
    return route.fulfill({ json: writes.length ? [account] : [] })
  })
  await page.goto(`/#/finance/payment-requests/new${linked ? '?taskId=' + taskId : ''}`)
  await page.getByLabel('付款账户户名', { exact: true }).fill(account.accountName)
  await page.getByLabel('付款银行卡号', { exact: true }).fill('000000001357')
  await page.getByLabel('付款开户银行', { exact: true }).fill(account.bankName)
  await page.getByRole('button', { name: '保存到账户档案' }).click()
  const dialog = page.getByRole('dialog', { name: '保存到账户档案' })
  await expect(dialog.getByLabel('银行账号')).toHaveValue('000000001357')
  await dialog.locator('[data-validation-field="accountAttribute"] .el-select').click()
  await page.getByRole('option', { name: '一般户', exact: true }).click()
  await dialog.getByRole('button', { name: '保存银行卡' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByLabel('付款银行卡号', { exact: true })).toHaveValue(account.maskedAccountNumber)
  expect(writes).toEqual([{ accountName: account.accountName, bankName: account.bankName,
    maskedAccountNumber: '000000001357', accountAttribute: 'GENERAL' }])
})

test('普通登记保持任务懒加载，取消与键盘关闭保留输入', async ({ page }) => {
  const state = await taskPickerFixture(page)
  await page.goto('/#/finance/payment-requests/new')
  await expect(page.getByTestId('shared-payment-fee-editor').getByTestId('brand-task-binding')).toBeVisible()
  await page.getByPlaceholder('填写费用内容和用途').fill('保留费用内容')
  await page.getByPlaceholder('填写请款用途及补充说明').fill('保留请款说明')
  await page.getByRole('spinbutton').fill('86')
  expect(state.taskReads).toEqual([])
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '选择一级任务' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('spinbutton')).toHaveValue('86.00')
  await expect(page.getByPlaceholder('填写费用内容和用途')).toHaveValue('保留费用内容')
  await expect(page.getByPlaceholder('填写请款用途及补充说明')).toHaveValue('保留请款说明')
  expect(state.writes).toEqual([])
})

test('历史任务缺少一级任务标识时不请求 primary-tasks/undefined', async ({ page }) => {
  const state = await taskPickerFixture(page)
  state.missingPrimaryTaskId = true
  await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
  const primaryCell = page.getByTestId('brand-primary-task-cell')
  await expect(primaryCell).toContainText('一级任务关联信息不完整')
  await expect(primaryCell.getByRole('button', { name: '查看任务', exact: true })).toHaveCount(0)
  expect(state.taskReads.some(url => /\/primary-tasks\//.test(url.pathname))).toBe(false)
})

test('服务器筛选一级任务类型与分页，监理节点保留阻塞原因并显式携带方向', async ({ page }) => {
  const state = await taskPickerFixture(page)
  await page.goto('/#/finance/payment-requests/new')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true }).click()
  let dialog = page.getByRole('dialog', { name: '选择一级任务', exact: true })
  await dialog.getByRole('radio', { name: '监理', exact: true }).press('Space')
  await expect(dialog.getByTestId('finance-task-picker-primary')).toContainText(supervisionTaskName)
  await expect.poll(() => state.taskReads.some(url => url.searchParams.get('primaryTaskTypeCode') === 'SUPERVISION')).toBe(true)
  await dialog.getByRole('button', { name: '查看并选择' }).click()
  dialog = page.getByRole('dialog', { name: '选择财务关联节点', exact: true })
  await expect(dialog.getByTestId('brand-task-picker-summary')).toContainText('授权运营中心')
  const blockedRow = dialog.getByRole('row').filter({ hasText: '尚未开放的财务节点' })
  await expect(blockedRow).toContainText('暂不可关联')
  await blockedRow.locator('.el-tag').hover()
  await expect(page.getByRole('tooltip').filter({ hasText: '主办部门尚未开放此节点' })).toBeVisible()
  await dialog.getByRole('radio', { name: '查看节点：尚未开放的财务节点', exact: true }).press('Space')
  await expect(dialog.getByRole('button', { name: '关联此任务' })).toBeDisabled()
  await dialog.getByRole('radio', { name: '查看节点：监理履约保证金付款', exact: true }).press('Space')
  await expect(dialog.getByRole('button', { name: '关联此任务' })).toBeEnabled()
  const listRequest = state.taskReads.find(url => url.pathname.endsWith('/tasks'))!
  expect(Object.fromEntries(listRequest.searchParams)).toMatchObject({ primaryTaskId: 'primary-supervision', primaryTaskTypeCode: 'SUPERVISION', financeKind: 'PAYMENT', page: '1', pageSize: '20' })
  await dialog.getByRole('button', { name: '返回一级任务' }).click()
  state.expandedPages = true
  await page.getByRole('dialog').getByRole('radio', { name: '全部', exact: true }).press('Space')
  await page.getByRole('dialog').getByRole('button', { name: '刷新', exact: true }).click()
  await page.getByRole('dialog').getByLabel('第 2 页', { exact: true }).click()
  await expect(page.getByTestId('finance-task-picker-primary')).toContainText('分页任务20')
  await expect.poll(() => state.taskReads.some(url => url.pathname.endsWith('/primary-tasks') && url.searchParams.get('page') === '2')).toBe(true)
  expect(state.writes).toEqual([])
})

test('关联、编辑后更换与移除均保留当前金额和两类说明，不产生财务写入', async ({ page }) => {
  const state = await taskPickerFixture(page)
  await page.goto('/#/finance/payment-requests/new')
  await chooseFinanceSubjects(page, '主营成本', '税金支出（定核公司、灵工、个体）')
  await page.getByRole('spinbutton').fill('81')
  await page.getByPlaceholder('填写费用内容和用途').fill('原费用内容')
  await page.getByPlaceholder('填写请款用途及补充说明').fill('原业务说明')
  let dialog = await selectPrimary(page)
  await dialog.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  await page.screenshot({ path: test.info().outputPath('brand-task-binding-desktop.png'), fullPage: true, animations: 'disabled' })
  await dialog.getByRole('button', { name: '关联此任务' }).click()
  const binding = page.getByTestId('brand-task-binding')
  await expect(binding.getByRole('button', { name: '查看任务', exact: true })).toHaveAttribute('title', `${primaryTaskName}（YJ-001）`)
  await expect(binding.getByRole('button', { name: '查看任务', exact: true })).toHaveText(primaryTaskName)
  const fees = page.getByTestId('shared-payment-fee-editor')
  await expect(fees.getByRole('columnheader', { name: '项目名称', exact: true })).toBeVisible()
  const delegation = page.getByTestId('shared-payment-request-form').getByText('是否委托', { exact: true })
  await expect(delegation).toBeVisible()
  const [feesBox, delegationBox] = await Promise.all([fees.boundingBox(), delegation.boundingBox()])
  expect(feesBox!.y + feesBox!.height).toBeLessThanOrEqual(delegationBox!.y)
  await expect.poll(() => fees.locator('td input').evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value))).toContain(projectName)
  const secondary = page.getByTestId('brand-secondary-task-cell')
  await expect(secondary.getByRole('button', { name: '查看任务' })).toHaveText('本品牌获准协作')
  await page.getByTestId('shared-payment-fee-editor').screenshot({ path: test.info().outputPath('brand-payment-task-binding.png'), animations: 'disabled' })
  await secondary.getByRole('button', { name: '更换', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '选择财务关联节点' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(binding.getByRole('button', { name: '更换', exact: true })).toBeEnabled()
  await expect(binding.getByRole('button', { name: '清除', exact: true })).toBeEnabled()
  await expectFixedFinanceSubject(page, '一级', '往来')
  await expectFixedFinanceSubject(page, '二级', '投标保证金')
  await expect(page.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('81.00')
  await page.getByRole('spinbutton', { name: '协作登记金额' }).fill('93')
  await page.getByLabel('请款说明（选填）').fill('关联后更新业务说明')
  dialog = await selectPrimary(page, supervisionTaskName)
  await dialog.getByRole('radio', { name: '查看节点：监理履约保证金付款', exact: true }).press('Space')
  await dialog.getByRole('button', { name: '关联此任务' }).click()
  await expect(page.getByTestId('shared-payment-fee-editor').getByRole('cell').filter({ hasText: '监理履约保证金付款' })).toBeVisible()
  await expect(page.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('93.00')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '清除' }).click()
  await expect(page.getByPlaceholder('填写费用内容和用途')).toHaveValue('原费用内容')
  await expect(page.getByPlaceholder('填写请款用途及补充说明')).toHaveValue('关联后更新业务说明')
  await expect(page.getByRole('spinbutton')).toHaveValue('93.00')
  await expect(page.locator('[data-validation-field="financeCategory"]')).toContainText('主营成本')
  await expect(page.locator('[data-validation-field="financeSubcategory"]')).toContainText('税金支出（定核公司、灵工、个体）')
  expect(state.writes).toEqual([])
})

test('空白请款关联保证金后带入科目和本金，移除时清除任务默认值', async ({ page }) => {
  const state = await taskPickerFixture(page)
  state.task.paymentAmount = 126.45
  await page.goto('/#/finance/payment-requests/new')
  const dialog = await selectPrimary(page)
  await dialog.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  await dialog.getByRole('button', { name: '关联此任务' }).click()
  await expectFixedFinanceSubject(page, '一级', '往来')
  await expectFixedFinanceSubject(page, '二级', '投标保证金')
  await expect(page.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('126.45')
  await expect(page.getByTestId('shared-payment-fee-editor')).toContainText('126.45')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '清除' }).click()
  await expect(page.getByRole('combobox', { name: '一级财务科目' })).toBeVisible()
  await expect(page.getByRole('spinbutton')).toHaveValue('0.00')
  expect(state.writes).toEqual([])
})

test('本方相关单据按需读取，展示草稿审核完成并排除其他节点', async ({ page }) => {
  const state = await taskPickerFixture(page)
  for (const [index, status] of ['DRAFT', 'SUPERVISOR_REVIEW', 'COMPLETED'].entries()) state.records.push({ id: `local-${index}`, taskId, kind: 'PAYMENT', status, requestedAmount: index + 20, subjectName: '当前测试品牌', applicantName: `经办${index}`, allowedActions: ['READ'] })
  state.records.push({ id: 'other-task', taskId: 'other-node', kind: 'PAYMENT', status: 'DRAFT', requestedAmount: 999, subjectName: '当前测试品牌', applicantName: '其他节点经办', allowedActions: ['READ'] })
  await page.goto('/#/finance/payment-requests/new')
  const dialog = await selectPrimary(page)
  await dialog.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  expect(state.reads.some(url => url.pathname.endsWith('/finance/payment-requests'))).toBe(false)
  await dialog.getByRole('button', { name: '当前节点的本方相关请款单据' }).click()
  const records = dialog.getByTestId('brand-task-picker-records')
  await expect(records).toContainText('草稿')
  await expect(records).toContainText('主管审核')
  await expect(records).toContainText('已完成')
  await expect(records).not.toContainText('其他节点经办')
  await dialog.getByRole('button', { name: '主营任务其他节点与进度' }).click()
  await expect(dialog.getByText('主办部门负责的业务节点')).toBeVisible()
  expect(state.writes).toEqual([])
})

test('确认时撤权保留当前表单并可重试，读取权限不授予建单动作', async ({ page }) => {
  const state = await taskPickerFixture(page)
  await page.goto('/#/finance/payment-requests/new')
  await page.getByRole('spinbutton').fill('72')
  const dialog = await selectPrimary(page)
  await dialog.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  state.sourceDenied = true
  await dialog.getByRole('button', { name: '关联此任务' }).click()
  await expect(dialog.getByText('任务权限已撤销', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await expect(page.getByRole('spinbutton')).toHaveValue('72.00')
  await expect(page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择' })).toBeVisible()
  state.sourceDenied = false
  const next = await selectPrimary(page, readOnlyTaskName)
  await expect(next).toContainText('暂无适用于当前登记方向的财务节点')
  await expect(next.getByRole('button', { name: '关联此任务' })).toBeDisabled()
  expect(state.writes).toEqual([])
})

test('已保存单据来源锁定，只读详情可查而不能更换或移除', async ({ page }) => {
  const state = await taskPickerFixture(page)
  state.records.push({ id: recordId, taskId, sourceType: 'TASK_ASSISTANCE', kind: 'PAYMENT', typeCode: 'BID_BOND', status: 'DRAFT', requestedAmount: 90, subjectName: '当前测试品牌', applicantAccountId: 'brand-person', version: 0, details: { feeLines: [{ remark: '来源费用', amount: 90 }] }, attachmentIds: [], allowedActions: ['READ', 'EDIT', 'SUBMIT', 'ATTACH'] })
  await page.goto(`/#/finance/payment-requests/${recordId}/edit`)
  const panel = page.getByTestId('brand-task-binding')
  await expect(panel.getByRole('button', { name: '查看任务' })).toBeVisible()
  await expect(panel.getByRole('button', { name: '更换' })).toHaveCount(0)
  await expect(panel.getByRole('button', { name: '清除' })).toHaveCount(0)
  await expect(panel.getByRole('button', { name: '查看任务' })).toHaveAttribute('title', `${primaryTaskName}（YJ-001）`)
  const detailReadsBeforeView = state.taskReads.filter(url => url.pathname.endsWith('/primary-tasks/primary-1')).length
  await panel.getByRole('button', { name: '查看任务' }).click()
  const dialog = page.getByRole('dialog', { name: '任务详情', exact: true })
  await expect(dialog.getByTestId('brand-task-picker-summary')).toContainText('YJ-001')
  await expect(dialog.getByTestId('brand-task-picker-summary')).toContainText(primaryTaskName)
  await expect(dialog.getByRole('button', { name: '关联此任务' })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: '返回一级任务' })).toHaveCount(0)
  expect(state.taskReads.filter(url => url.pathname.endsWith('/primary-tasks/primary-1')).length).toBe(detailReadsBeforeView)
  expect(state.writes).toEqual([])
})

test('收款关联与移除保留最新汇款人、金额、说明和待上传回单', async ({ page }) => {
  const state = await taskPickerFixture(page, 'BOND_REFUND')
  await page.goto('/#/finance/income-registrations/new')
  await chooseFinanceSubjects(page, '主营收入', '其他收入（含罚款收入、固定资产转让）')
  await page.getByRole('spinbutton').first().fill('106')
  await page.getByLabel('汇款账户户名', { exact: true }).fill('保留汇款人')
  await page.getByLabel('收款说明', { exact: true }).fill('原收款说明')
  await selectFinanceReceiptFile(page, { name: '保留回单.pdf', mimeType: 'application/pdf', buffer: Buffer.from('pending') })
  const dialog = await selectPrimary(page)
  await dialog.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  await dialog.getByRole('button', { name: '关联此任务' }).click()
  await expect(page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '查看任务', exact: true })).toHaveText(primaryTaskName)
  await expect(page.getByLabel('项目名称', { exact: true })).toHaveValue(projectName)
  await expect(page.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('106.00')
  await expectFixedFinanceSubject(page, '一级', '往来')
  await expectFixedFinanceSubject(page, '二级', '投标保证金')
  await expect(page.getByText('保留回单.pdf', { exact: true })).toBeVisible()
  await page.getByRole('spinbutton', { name: '协作登记金额' }).fill('112')
  await page.getByPlaceholder('填写到账说明').fill('关联后更新说明')
  const primary = page.getByTestId('brand-primary-task-cell')
  const secondary = page.getByTestId('brand-secondary-task-cell')
  await page.getByTestId('brand-task-binding').screenshot({ path: test.info().outputPath('brand-income-task-binding.png'), animations: 'disabled' })
  await secondary.getByRole('button', { name: '清除' }).click()
  await expect(primary).toContainText(primaryTaskName)
  await expect(secondary).toContainText('请选择二级任务')
  await expect(page.getByTestId('brand-task-binding').getByRole('textbox', { name: '项目名称' })).toHaveValue('接口返回的工程项目')
  await expect(page.locator('[data-validation-field="financeCategory"]')).toContainText('主营收入')
  await expect(page.locator('[data-validation-field="financeSubcategory"]')).toContainText('其他收入（含罚款收入、固定资产转让）')
  await secondary.getByRole('button', { name: '选择', exact: true }).click()
  const reselect = page.getByRole('dialog', { name: '选择财务关联节点' })
  await reselect.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  await reselect.getByRole('button', { name: '关联此任务' }).click()
  await expect(secondary.getByRole('button', { name: '查看任务' })).toHaveText('本品牌获准协作')
  await expectFixedFinanceSubject(page, '一级', '往来')
  await expectFixedFinanceSubject(page, '二级', '投标保证金')
  await primary.getByRole('button', { name: '清除' }).click()
  await expect(primary).toContainText('请选择一级任务')
  await expect(page.getByRole('spinbutton').first()).toHaveValue('112.00')
  await expect(page.getByLabel('汇款账户户名', { exact: true })).toHaveValue('保留汇款人')
  await expect(page.getByLabel('收款说明', { exact: true })).toHaveValue('关联后更新说明')
  await expect(page.getByText('保留回单.pdf', { exact: true })).toBeVisible()
  await expect(page.locator('[data-validation-field="financeCategory"]')).toContainText('主营收入')
  await expect(page.locator('[data-validation-field="financeSubcategory"]')).toContainText('其他收入（含罚款收入、固定资产转让）')
  expect(state.writes).toEqual([])
})

test('窄屏选择器居中、一级单套筛选，遮罩关闭不丢输入', async ({ page }) => {
  await taskPickerFixture(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/finance/payment-requests/new')
  await page.getByRole('spinbutton').fill('66')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '选择一级任务' })
  await expect(dialog.getByPlaceholder('一级任务编号或名称')).toHaveCount(1)
  await expect(dialog.locator('.el-pagination')).toHaveCount(1)
  const box = await dialog.boundingBox()
  expect(box!.width).toBeLessThanOrEqual(390)
  expect(box!.x).toBeGreaterThanOrEqual(0)
  await page.screenshot({ path: 'test-results/internal/brand-task-binding-mobile.png', fullPage: true, animations: 'disabled' })
  await page.mouse.click(3, 3)
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('spinbutton')).toHaveValue('66.00')
})

test('任务搜索和二级分页均交由服务器处理，切换筛选回第一页', async ({ page }) => {
  const state = await taskPickerFixture(page)
  state.expandedTaskPages = true
  await page.goto('/#/finance/payment-requests/new')
  const dialog = await selectPrimary(page, supervisionTaskName)
  await expect(dialog.getByTestId('finance-task-picker-secondary')).toContainText('监理财务节点0')
  await dialog.getByLabel('第 2 页', { exact: true }).click()
  await expect(dialog.getByTestId('finance-task-picker-secondary')).toContainText('监理财务节点20')
  await dialog.getByPlaceholder('搜索财务节点').fill('CW-11')
  await expect(dialog.getByTestId('finance-task-picker-secondary')).toContainText('监理财务节点11')
  await expect.poll(() => state.taskReads.some(url => url.pathname.endsWith('/tasks') && url.searchParams.get('keyword') === 'CW-11' && url.searchParams.get('page') === '1' && url.searchParams.get('primaryTaskTypeCode') === 'SUPERVISION' && url.searchParams.get('financeKind') === 'PAYMENT')).toBe(true)
  expect(state.writes).toEqual([])
})

test('任务加载失败明确显示并可刷新恢复，错误时不沿用过期列表', async ({ page }) => {
  const state = await taskPickerFixture(page)
  state.primaryDenied = true
  await page.goto('/#/finance/payment-requests/new')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '选择一级任务', exact: true })
  await expect(dialog.getByText('当前账号不能查看此一级任务', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: '查看并选择' })).toHaveCount(0)
  state.primaryDenied = false
  await dialog.getByRole('button', { name: '刷新', exact: true }).click()
  await expect(dialog.getByTestId('finance-task-picker-primary')).toContainText(readOnlyTaskName)
  expect(state.writes).toEqual([])
})

test('取消确认中的来源读取会终止请求，迟到响应不能关联或覆盖输入', async ({ page }) => {
  const state = await taskPickerFixture(page)
  await page.goto('/#/finance/payment-requests/new')
  await page.getByRole('spinbutton').fill('77')
  const dialog = await selectPrimary(page)
  await dialog.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  const endpoint = `**/api/internal/task-assistance/tasks/${taskId}`
  await page.route(endpoint, async route => { await held; await route.fulfill({ json: state.task }).catch(() => undefined) })
  await Promise.all([page.waitForRequest(request => request.url().endsWith(`/tasks/${taskId}`)), dialog.getByRole('button', { name: '关联此任务' }).click()])
  const cancelled = page.waitForEvent('requestfailed', request => request.url().endsWith(`/tasks/${taskId}`))
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await cancelled
  release()
  await page.unroute(endpoint)
  await expect(page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择' })).toBeVisible()
  await expect(page.getByRole('spinbutton')).toHaveValue('77.00')
  await expect(page).toHaveURL(/\/new$/)
  expect(state.writes).toEqual([])
})

test('多行明细仅展示中文禁用理由且不泄漏源码，整理完成后恢复选择', async ({ page }) => {
  const state = await taskPickerFixture(page)
  await page.goto('/#/finance/payment-requests/new')
  await page.getByPlaceholder('填写费用内容和用途').fill('保留第一笔费用')
  await page.getByRole('spinbutton').fill('17')
  await page.getByRole('button', { name: '＋ 新增款项明细', exact: true }).click()
  await page.getByPlaceholder('填写费用内容和用途').nth(1).fill('第二笔费用由用户自行整理')
  const panel = page.getByTestId('brand-task-binding')
  await expect(panel.getByRole('button', { name: '选择', exact: true })).toBeDisabled()
  await expect(panel.locator('.brand-task-binding__note')).toHaveText('一笔任务来源登记只能关联一个二级任务。请先自行整理为一条费用明细，系统不会合并或删除已填写的内容。')
  await expect(panel).not.toContainText(/function\s|sourceIdentity|allowedActions|return\s|taskSelectionDisabledReason/)
  await expect(page.getByPlaceholder('填写费用内容和用途')).toHaveCount(2)
  await panel.screenshot({ path: 'test-results/internal/brand-task-binding-disabled-reason.png', animations: 'disabled' })
  await page.getByRole('button', { name: '移除明细', exact: true }).last().click()
  await expect(panel.getByRole('button', { name: '选择', exact: true })).toBeEnabled()
  await expect(panel.locator('.brand-task-binding__note')).toHaveCount(0)
  await expect(page.getByPlaceholder('填写费用内容和用途')).toHaveValue('保留第一笔费用')
  await expect(page.getByRole('spinbutton')).toHaveValue('17.00')
  expect(state.taskReads).toEqual([])
  expect(state.writes).toEqual([])
})


test('任务已被待审核登记占用时禁止再次选择，并提供当前账簿原单入口', async ({ page }) => {
  const state = await taskPickerFixture(page)
  await page.route('**/api/internal/finance/task-registration-availability', route => route.fulfill({ json: (route.request().postDataJSON().taskIds as string[]).map(id => ({ taskId: id, selectable: false, disabledReason: '该任务在本账簿已绑定请款或收款，请继续办理原单或新增同类型任务', recordKind: 'INCOME', recordId: 'pending-income', recordStatus: 'SUPERVISOR_REVIEW', recordExecutionRole: 'OWN_RECEIPT', recordAllowedActions: ['READ', 'INCOME_APPROVE'] })) }))
  await page.goto('/#/finance/payment-requests/new')
  await page.getByPlaceholder('填写费用内容和用途').fill('并发冲突后应保留的内容')
  const dialog = await selectPrimary(page)
  await expect(dialog.getByTestId('finance-task-picker-secondary')).toContainText('主管审核')
  await expect(dialog.getByRole('columnheader', { name: '办理提示', exact: true })).toHaveCount(0)
  await dialog.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  await expect(dialog.getByRole('button', { name: '关联此任务' })).toBeDisabled()
  await expect(dialog.getByRole('link', { name: '前往审核' })).toHaveAttribute('href', `#/finance/income-registrations?taskId=${taskId}`)
  await dialog.screenshot({ path: 'test-results/brand-finance-alignment/task-progress-review-desktop.png', animations: 'disabled' })
  await page.setViewportSize({ width: 390, height: 844 })
  const reviewLink = dialog.getByRole('link', { name: '前往审核' })
  await reviewLink.scrollIntoViewIfNeeded()
  await expect(reviewLink).toBeInViewport()
  await page.screenshot({ path: 'test-results/brand-finance-alignment/task-progress-review-mobile.png', animations: 'disabled' })
  await page.keyboard.press('Escape')
  await expect(page.getByPlaceholder('填写费用内容和用途')).toHaveValue('并发冲突后应保留的内容')
  expect(state.writes).toEqual([])
})

for (const status of ['DRAFT', 'RETURNED', 'FINANCE_PENDING', 'TICKET_PENDING', 'COMPLETED']) {
  test(`品牌办理进度 ${status} 只按本方单据状态展示并提供适当入口`, async ({ page }) => {
    const state = await taskPickerFixture(page)
    state.task.taskStatus = 'COMPLETED'
    await page.route('**/api/internal/finance/task-registration-availability', route => route.fulfill({ json: (route.request().postDataJSON().taskIds as string[]).map(id => ({ taskId: id, selectable: false, disabledReason: '该任务在本账簿已绑定请款或收款，请继续办理原单或新增同类型任务', recordKind: 'PAYMENT', recordId: 'own-payment', recordStatus: status, recordExecutionRole: 'OWN_PAYMENT', recordAllowedActions: status === 'COMPLETED' ? ['READ'] : ['READ', 'EDIT'] })) }))
    await page.goto('/#/finance/payment-requests/new')
    const dialog = await selectPrimary(page)
    const table = dialog.getByTestId('finance-task-picker-secondary')
    await expect(table.getByRole('columnheader', { name: '品牌办理', exact: true })).toBeVisible()
    await expect(table).not.toContainText('请继续办理原单或新增同类型任务')
    await expect(table.getByRole('columnheader', { name: '办理提示', exact: true })).toHaveCount(0)
    const link = table.getByRole('link', { name: status === 'COMPLETED' ? '查看单据' : '继续办理', exact: true })
    await expect(link).toHaveAttribute('href', status === 'COMPLETED' ? '#/finance/payment-requests/own-payment' : `#/finance/payment-requests?taskId=${taskId}`)
    await expect(link).toHaveAttribute('target', '_blank')
    if (status === 'COMPLETED') await expect(table.locator('.el-tag--success')).toHaveText('已完成')
    else await expect(table.locator('.el-tag--success')).toHaveCount(0)
    if (status === 'COMPLETED') {
      await dialog.screenshot({ path: 'test-results/brand-finance-alignment/task-progress-completed-desktop.png', animations: 'disabled' })
      await page.setViewportSize({ width: 390, height: 844 })
      await link.scrollIntoViewIfNeeded()
      await expect(link).toBeInViewport()
      await page.screenshot({ path: 'test-results/brand-finance-alignment/task-progress-completed-mobile.png', animations: 'disabled' })
    }
    expect(state.writes).toEqual([])
  })
}
