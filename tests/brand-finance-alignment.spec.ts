import { partyDisplayFixture, workflowPartyFixture } from './helpers/financePartyFixture'
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { financeInvoiceFixture } from './helpers/financeInvoiceFixture'

test('品牌请款删除遵循服务端允许动作，成功后刷新列表', async ({ page }) => {
  const fixture = await financeInvoiceFixture(page, 'brand', 'PAID_BEFORE_INVOICE', false, 'DRAFT')
  Object.assign(fixture.current(), { allowedActions: ['READ', 'DELETE'] })
  let deletes = 0, listReads = 0
  await page.route('**/api/internal/finance/payment-requests', route => {
    listReads++
    return route.fulfill({ json: deletes ? [] : [fixture.current()] })
  })
  await page.route(`**/finance/payment-requests/${fixture.id}`, async route => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    expect(route.request().postDataJSON()).toEqual({ version: 0 })
    deletes++
    fixture.current().allowedActions = []
    return route.fulfill({ status: 204 })
  })
  await page.goto(`${fixture.base}/#/finance/payment-requests`)
  const readsBeforeDelete = listReads
  await page.getByRole('row').filter({ hasText: fixture.id }).getByRole('button', { name: '删除', exact: true }).click()
  await page.getByRole('dialog', { name: '删除登记' }).getByRole('button', { name: '删除', exact: true }).click()
  await expect(page.getByRole('row').filter({ hasText: fixture.id })).toHaveCount(0)
  expect(listReads).toBeGreaterThan(readsBeforeDelete)
  expect(deletes).toBe(1)
})

for (const scenario of [
  { status: 'DRAFT', role: 'OWN_PAYMENT', actualAmount: null, actual: '尚未确认' },
  { status: 'TICKET_PENDING', role: 'DELEGATED_PAYMENT', actualAmount: null, actual: '无本方实际收付' },
  { status: 'TICKET_PENDING', role: 'OWN_PAYMENT', actualAmount: 100, actual: '到账确认户 · ****9876 · 实际银行' },
] as const) test(`品牌请款详情区分登记和实际账户 · ${scenario.actual}`, async ({ page }) => {
  const fixture = await financeInvoiceFixture(page, 'brand', 'PAID_BEFORE_INVOICE', false, 'DRAFT')
  const row = fixture.current()
  Object.assign(row, {
    status: scenario.status, executionRole: scenario.role, actualAmount: scenario.actualAmount,
    allowedActions: ['READ'], accountName: '到账确认户', bankName: '实际银行', maskedAccountNumber: '0000000000009876',
    details: { ...row.details, paymentAccountName: '原登记户', paymentBankName: '登记银行', paymentMaskedAccountNumber: '0000000000000123' },
  })
  await page.goto(`${fixture.base}/#/finance/payment-requests/${fixture.id}`)
  const detail = page.getByRole('dialog', { name: /请款详情/ })
  await expect(detail.getByText('登记付款账户', { exact: true })).toBeVisible()
  await expect(detail.getByText('原登记户 · ****0123 · 登记银行', { exact: true })).toBeVisible()
  await expect(detail.getByText('实际付款账户', { exact: true })).toBeVisible()
  await expect(detail.getByText(scenario.actual, { exact: true }).last()).toBeVisible()
  await expect(detail).not.toContainText('0000000000000123')
})

test('品牌申请人修复使用共享弹窗和当前记录版本，冲突保留输入后允许重试', async ({ page }) => {
  const fixture = await financeInvoiceFixture(page, 'brand', 'PAID_BEFORE_INVOICE', false, 'DRAFT')
  Object.assign(fixture.current(), { applicantAccountExists: false, allowedActions: ['READ', 'REPAIR_APPLICANT'] })
  await page.route('**/finance/applicant-repair-candidates?*', route => route.fulfill({ json: [{ accountId: 'replacement', username: 'brand.staff', displayName: '本方职员' }] }))
  let fail = true, writes = 0
  await page.route('**/finance/applicant-ownership-repairs', route => {
    expect(route.request().postDataJSON()).toEqual({ kind: 'PAYMENT', recordId: fixture.id, version: 0, applicantAccountId: 'replacement', reason: '已核实历史经办人' })
    writes++
    if (fail) return route.fulfill({ status: 409, json: { message: '归属版本冲突，请核实后重试' } })
    Object.assign(fixture.current(), { applicantName: '本方职员', applicantAccountExists: true, version: 1, allowedActions: ['READ'] })
    return route.fulfill({ json: fixture.current() })
  })
  await page.goto(`${fixture.base}/#/finance/payment-requests`)
  await page.getByRole('button', { name: '修复申请人', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '修复申请人归属' })
  await dialog.getByRole('combobox').click()
  await page.getByRole('option', { name: '本方职员（brand.staff）', exact: true }).click()
  await dialog.getByPlaceholder('填写归属修复原因').fill('已核实历史经办人')
  await dialog.getByRole('button', { name: '确认修复', exact: true }).click()
  await expect(dialog).toContainText('归属版本冲突，请核实后重试')
  await expect(dialog.getByPlaceholder('填写归属修复原因')).toHaveValue('已核实历史经办人')
  fail = false
  await dialog.getByRole('button', { name: '确认修复', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('row').filter({ hasText: fixture.id })).toContainText('本方职员')
  expect(writes).toBe(2)
})

test('品牌请款导出全部筛选结果并防护公式，不限于当前页', async ({ page }) => {
  const fixture = await financeInvoiceFixture(page, 'brand', 'PAID_BEFORE_INVOICE', false)
  const rows = Array.from({ length: 12 }, (_, index) => ({ ...fixture.current(), id: `export-${index}`, allowedActions: ['READ'], counterpartyName: null, partyDisplay: workflowPartyFixture([partyDisplayFixture('CUSTOMER', 'customer-export', '=SUM(1,2)')]), details: { ...fixture.current().details, applicationNumber: `导出-${index}`, caseNameSnapshot: '跨页任务', projectNameSnapshot: '合成项目' } }))
  await page.route('**/api/internal/finance/payment-requests', route => route.fulfill({ json: rows }))
  await page.goto(`${fixture.base}/#/finance/payment-requests`)
  await page.getByRole('textbox', { name: '关键词筛选' }).fill('跨页任务')
  await page.getByRole('button', { name: '查询', exact: true }).click()
  await expect(page.locator('.finance-workspace-toolbar')).toContainText('12 条记录')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出', exact: true }).click()])
  const text = await readFile((await download.path())!, 'utf8')
  expect(text.trim().split('\r\n')).toHaveLength(13)
  expect(text).toContain('导出-11')
  expect(text).toContain("'=SUM(1,2)")
  expect(text).toContain('财务科目类型')
})

test('品牌收款类型独立于财务科目，筛选只列本方真实类型', async ({ page }) => {
  const fixture = await financeInvoiceFixture(page, 'brand', 'PAID_BEFORE_INVOICE', false)
  const rows = ['BID_BOND_RETURN', 'BID_COMMISSION_INCOME'].map((typeCode, index) => ({ ...fixture.current(), id: `income-${index}`, kind: 'INCOME', typeCode, allowedActions: ['READ'], details: { receiptNumber: `收款-${index}`, remitterName: '本方汇款人', caseNameSnapshot: '同一任务' } }))
  await page.route('**/api/internal/finance/income-records', route => route.fulfill({ json: rows }))
  await page.goto(`${fixture.base}/#/finance/income-registrations`)
  const select = page.getByRole('combobox', { name: '收款业务类型筛选' })
  await page.locator('.el-select').filter({ has: select }).click()
  await page.getByRole('option', { name: '保证金回收', exact: true }).click()
  await page.getByRole('button', { name: '查询', exact: true }).click()
  await expect(page.getByRole('row').filter({ hasText: '收款-0' })).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: '收款-1' })).toHaveCount(0)
  await page.getByRole('button', { name: '重置', exact: true }).click()
  await expect(page.getByRole('row').filter({ hasText: '收款-1' })).toBeVisible()
})

test('品牌列表与详情不根据申请人缺失或草稿状态自行授予删除和修复入口', async ({ page }) => {
  const fixture = await financeInvoiceFixture(page, 'brand', 'NO_INVOICE', false, 'DRAFT')
  Object.assign(fixture.current(), { applicantAccountExists: false, allowedActions: ['READ'] })
  await page.goto(`${fixture.base}/#/finance/payment-requests`)
  const row = page.getByRole('row').filter({ hasText: fixture.id })
  for (const label of ['删除', '修复申请人', '上传付款凭证']) await expect(row.getByRole('button', { name: label, exact: true })).toHaveCount(0)
  await row.getByRole('button', { name: '查看', exact: true }).click()
  const drawer = page.locator('.brand-finance-record-drawer')
  await expect(drawer).toBeVisible()
  for (const label of ['删除', '修复申请人', '上传付款凭证']) await expect(drawer.getByRole('button', { name: label, exact: true })).toHaveCount(0)
  expect(fixture.commands).toHaveLength(0)
})

for (const conflict of ['撤销权限', '版本变化'] as const) test(`品牌删除提交前重新读取记录，${conflict}时禁止发送DELETE`, async ({ page }) => {
  const fixture = await financeInvoiceFixture(page, 'brand', 'NO_INVOICE', false, 'DRAFT')
  Object.assign(fixture.current(), { allowedActions: ['READ', 'DELETE'] })
  let deletes = 0
  await page.route(`**/finance/payment-requests/${fixture.id}`, route => {
    if (route.request().method() === 'DELETE') { deletes++; return route.fulfill({ status: 204 }) }
    return route.fallback()
  })
  await page.goto(`${fixture.base}/#/finance/payment-requests`)
  await page.getByRole('row').filter({ hasText: fixture.id }).getByRole('button', { name: '删除', exact: true }).click()
  if (conflict === '撤销权限') fixture.current().allowedActions = ['READ']
  else fixture.current().version++
  await page.getByRole('dialog', { name: '删除登记' }).getByRole('button', { name: '删除', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: conflict === '撤销权限' ? '当前记录已没有此操作权限，请刷新后重试。' : '记录已被更新，请刷新后重新核对。' })).toBeVisible()
  expect(deletes).toBe(0)
})

test('品牌详情删除成功关闭当前抽屉并刷新列表，不留下已删除单据', async ({ page }) => {
  const fixture = await financeInvoiceFixture(page, 'brand', 'NO_INVOICE', false, 'DRAFT')
  Object.assign(fixture.current(), { allowedActions: ['READ', 'DELETE'] })
  let removed = false
  await page.route('**/api/internal/finance/payment-requests', route => route.fulfill({ json: removed ? [] : [fixture.current()] }))
  await page.route(`**/finance/payment-requests/${fixture.id}`, route => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    removed = true
    return route.fulfill({ status: 204 })
  })
  await page.goto(`${fixture.base}/#/finance/payment-requests/${fixture.id}`)
  const drawer = page.locator('.brand-finance-record-drawer')
  await drawer.getByRole('button', { name: '删除', exact: true }).click()
  await page.getByRole('dialog', { name: '删除登记' }).getByRole('button', { name: '删除', exact: true }).click()
  await expect(drawer).toBeHidden()
  await expect(page).toHaveURL(/\/finance\/payment-requests$/)
  await expect(page.getByRole('row').filter({ hasText: fixture.id })).toHaveCount(0)
  expect(removed).toBe(true)
})

test('品牌修复候选无权限时显示服务端原因，不能提交空候选', async ({ page }) => {
  const fixture = await financeInvoiceFixture(page, 'brand', 'NO_INVOICE', false, 'DRAFT')
  Object.assign(fixture.current(), { applicantAccountExists: false, allowedActions: ['READ', 'REPAIR_APPLICANT'] })
  await page.route('**/finance/applicant-repair-candidates?*', route => route.fulfill({ status: 403, json: { message: '当前账号无权修复此品牌登记' } }))
  let writes = 0
  await page.route('**/finance/applicant-ownership-repairs', route => { writes++; return route.fulfill({ json: fixture.current() }) })
  await page.goto(`${fixture.base}/#/finance/payment-requests`)
  await page.getByRole('button', { name: '修复申请人', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '修复申请人归属' })
  await expect(dialog.getByRole('alert')).toContainText('当前账号无权修复此品牌登记')
  await expect(dialog.getByRole('button', { name: '确认修复', exact: true })).toBeDisabled()
  expect(writes).toBe(0)
})

test('品牌修复A请求409迟到时不能污染取消后打开的B单据', async ({ page }) => {
  const fixture = await financeInvoiceFixture(page, 'brand', 'NO_INVOICE', false, 'DRAFT')
  Object.assign(fixture.current(), { applicantAccountExists: false, allowedActions: ['READ', 'REPAIR_APPLICANT'] })
  const other = { ...fixture.current(), id: 'repair-record-b', details: { ...fixture.current().details, applicationNumber: '修复单据B' } }
  await page.route('**/api/internal/finance/payment-requests', route => route.fulfill({ json: [fixture.current(), other] }))
  await page.route('**/api/internal/finance/payment-requests/repair-record-b', route => route.fulfill({ json: other }))
  await page.route('**/finance/applicant-repair-candidates?*', route => route.fulfill({ json: [{ accountId: 'replacement', username: 'brand.staff', displayName: '本方职员' }] }))
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  let started = false, writes = 0
  await page.route('**/finance/applicant-ownership-repairs', async route => {
    writes++
    expect(route.request().postDataJSON().recordId).toBe(fixture.id)
    started = true
    await pending
    return route.fulfill({ status: 409, json: { message: 'A单据迟到的归属冲突' } })
  })
  await page.goto(`${fixture.base}/#/finance/payment-requests`)
  await page.getByRole('row').filter({ hasText: fixture.id }).getByRole('button', { name: '修复申请人', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '修复申请人归属' })
  await dialog.locator('.el-select').click()
  await page.getByRole('option', { name: '本方职员（brand.staff）', exact: true }).click()
  await dialog.getByPlaceholder('填写归属修复原因').fill('A单据已核实的修复原因')
  await dialog.getByRole('button', { name: '确认修复', exact: true }).click()
  await expect.poll(() => started).toBe(true)
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await page.getByRole('row').filter({ hasText: '修复单据B' }).getByRole('button', { name: '修复申请人', exact: true }).click()
  await expect(dialog).toContainText('修复单据B')
  await dialog.locator('.el-select').click()
  await page.getByRole('option', { name: '本方职员（brand.staff）', exact: true }).click()
  await dialog.getByPlaceholder('填写归属修复原因').fill('B单据尚未提交的修复原因')
  await expect(dialog.getByRole('button', { name: '确认修复', exact: true })).toBeDisabled()
  release()
  await expect(dialog.getByRole('button', { name: '确认修复', exact: true })).toBeEnabled()
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('修复单据B')
  await expect(dialog).not.toContainText('A单据迟到的归属冲突')
  await expect(dialog.getByPlaceholder('填写归属修复原因')).toHaveValue('B单据尚未提交的修复原因')
  expect(writes).toBe(1)
})

for (const kind of ['PAYMENT', 'INCOME'] as const) test(`双门户${kind}列表保留公共列序及各门户的资金对方字段`, async ({ page, context }) => {
  const headers: string[][] = []
  for (const portal of ['bid', 'brand'] as const) {
    const target = portal === 'bid' ? page : await context.newPage()
    const fixture = await financeInvoiceFixture(target, portal, 'NO_INVOICE', false, 'DRAFT')
    if (kind === 'INCOME') {
      const row = { ...fixture.current(), kind, typeCode: 'BID_COMMISSION_INCOME', details: { ...fixture.current().details, receiptNumber: fixture.id, remitterName: '测试汇款户' } }
      await target.route('**/api/internal/finance/income-records', route => route.fulfill({ json: [row] }))
    }
    await target.goto(`${fixture.base}/#/finance/${kind === 'PAYMENT' ? 'payment-requests' : 'income-registrations'}`)
    await expect(target.getByRole('row').filter({ hasText: fixture.id })).toBeVisible()
    const actual = await target.getByRole('columnheader').allTextContents()
    expect(actual).toContain(portal === 'brand' ? '一级任务' : '一级投标任务')
    headers.push(actual.map(label => label.replace('一级投标任务', '一级任务')))
    if (portal === 'brand') await target.close()
  }
  const bidFields = kind === 'PAYMENT' ? ['款项类型', '往来方', '付款账户', '收款账户'] : ['往来方', '付款账户', '收款账户']
  const brandFields = kind === 'PAYMENT' ? ['财务科目类型', '责任对方', '实际收款对象'] : ['责任对方', '实际付款方', '汇款账户户名']
  expect(headers[0].filter(label => bidFields.includes(label))).toEqual(bidFields)
  expect(headers[1].filter(label => brandFields.includes(label))).toEqual(brandFields)
  expect(headers[1].filter(label => !brandFields.includes(label))).toEqual(headers[0].filter(label => !bidFields.includes(label)))
})


test('品牌关系单据按完整身份展示多方，责任、现金对象与账户户名分别读取', async ({ page }) => {
  const fixture = await financeInvoiceFixture(page, 'brand', 'PAID_BEFORE_INVOICE', false)
  const row = fixture.current()
  Object.assign(row, {
    status: 'COMPLETED', actualAmount: 100,
    counterpartyName: null,
    partyDisplay: workflowPartyFixture([
      partyDisplayFixture('CUSTOMER', 'same-id', '同名业务对象'),
      partyDisplayFixture('DEPARTMENT', 'same-id', '同名业务对象'),
    ], partyDisplayFixture('PERSON', 'employee', '实际收款员工')),
    allowedActions: ['READ'],
  })
  row.details.payeeAccountName = '银行凭证户名'
  await page.goto(`${fixture.base}/#/finance/payment-requests`)
  await page.getByRole('button', { name: '多方往来', exact: true }).click()
  const popover = page.locator('.el-popover:visible')
  await expect(popover).toContainText('同名业务对象（客户）')
  await expect(popover).toContainText('同名业务对象（部门）')
  await page.keyboard.press('Escape')
  await page.getByRole('row').filter({ hasText: fixture.id }).getByRole('button', { name: '查看', exact: true }).click()
  const drawer = page.locator('.el-drawer:visible')
  await expect(drawer).toContainText('实际收款员工')
  await expect(drawer).toContainText('银行凭证户名')
  await expect(drawer).toContainText('多方往来')
})
