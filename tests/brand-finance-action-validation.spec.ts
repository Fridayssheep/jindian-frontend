import { expect, test, type Locator, type Page } from '@playwright/test'
import { brandDepartmentId } from './helpers/brandBusinessContextFixture'
import { completeFinanceUploadDialog, installFinanceDocumentUpload } from './helpers/financeDocumentUploadFixture'
import { selectLocalFile } from './helpers/fileSelectionFixture'
import { accountId, fixture, recordId, taskId } from './helpers/taskAssistanceFixture'

test.use({ baseURL: process.env.BRAND_E2E_URL || 'http://127.0.0.1:5192' })

type Kind = 'PAYMENT' | 'INCOME'
const errorSelector = '.el-form-item.is-error, [data-validation-error="true"]'
const proof = { name: '实际支付凭证.pdf', mimeType: 'application/pdf', buffer: Buffer.from('proof') }
const oversized = { name: '超限凭证.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 synthetic limit fixture') }
const resource = (kind: Kind) => kind === 'PAYMENT' ? 'payment-requests' : 'income-records'
const routeName = (kind: Kind) => kind === 'PAYMENT' ? 'payment-requests' : 'income-registrations'

function field(root: Page | Locator, key: string) {
  return root.locator(`[data-validation-field="${key}"]`).first()
}

async function expectField(root: Page | Locator, key: string, invalid = true) {
  const target = field(root, key)
  await expect(target).toBeVisible()
  if (invalid) {
    await expect(target).toHaveClass(/is-error/)
    await expect(target.locator('.el-form-item__error')).toBeVisible()
  } else {
    await expect(target).not.toHaveClass(/is-error/)
    await expect(target.locator('.el-form-item__error')).toBeHidden()
  }
}

async function chooseFirst(page: Page, target: Locator) {
  const select = target.locator('.el-select').first()
  await select.click()
  const popupId = await select.getByRole('combobox').getAttribute('aria-controls')
  await page.locator(`[id="${popupId}"]`).getByRole('option').first().click()
  await page.keyboard.press('Escape')
}

async function fillNumber(root: Locator, key: string, value: string) {
  const input = field(root, key).getByRole('spinbutton')
  await input.fill(value)
  await input.blur()
}

async function fillTime(root: Locator, index: number, value: string) {
  const input = field(root, `bankTransactions.${index}.occurredAt`).locator('input')
  await input.fill(value)
  await input.press('Enter')
  await input.blur()
  await expect(input).toHaveValue(value)
}

function financeRow(kind: Kind, overrides: Record<string, unknown> = {}) {
  return {
    id: recordId, kind, sourceType: 'GENERAL', typeCode: kind === 'PAYMENT' ? 'BRAND_PAYMENT' : 'OTHER_INCOME',
    subjectId: 'brand-subject', subjectName: '测试品牌', departmentId: null,
    status: kind === 'PAYMENT' ? 'AWAITING_PAYMENT' : 'FINANCE_PENDING', requestedAmount: 100,
    actualAmount: null, currencyCode: 'CNY', version: 3, applicantAccountId: 'brand-user',
    executionRole: kind === 'PAYMENT' ? 'OWN_PAYMENT' : 'OWN_RECEIPT', invoiceMode: 'NO_INVOICE',
    allowedActions: ['READ', kind === 'PAYMENT' ? 'PAYMENT_CONFIRM' : 'INCOME_CONFIRM'], attachmentIds: ['proof-existing'],
    details: { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'customer-1', accountReferenceId: '' },
    ...overrides,
  }
}

async function actionFixture(page: Page, kind: Kind, overrides: Record<string, unknown> = {}) {
  // 复用真实品牌会话与请求范围检查，只替换本用例需要的财务事实。
  const state = await fixture(page, kind === 'PAYMENT' ? 'BOND_PAYMENT' : 'BOND_REFUND')
  const row = financeRow(kind, overrides)
  state.records.push(row)
  await page.route('**/api/internal/finance/obligations**', route => {
    const direction = kind === 'PAYMENT' ? 'OUTFLOW' : 'INCOME'
    const rows = [70, 50].map((amount, index) => ({
      obligation: { id: `obligation-${index + 1}`, subjectId: 'brand-subject', counterpartyKind: 'CUSTOMER', counterpartyId: 'customer-1', direction, currencyCode: 'CNY', amount, remainingAmount: amount, state: 'OPEN', createdAt: '2026-10-01T10:00:00Z' },
      subjectName: '测试品牌', counterpartyName: '业主单位', sourceRecordId: `historical-${index + 1}`,
    }))
    return route.fulfill({ json: { page: { items: rows, page: 1, pageSize: 100, total: rows.length }, summary: null } })
  })
  return { state, row }
}

async function openConfirmation(page: Page, kind: Kind) {
  await page.goto(`/#/finance/${routeName(kind)}/${recordId}`)
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: kind === 'PAYMENT' ? '付款确认' : '到账确认', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: kind === 'PAYMENT' ? '确认实际付款' : '确认实际到账', exact: true })
  await expect(dialog.getByTestId('shared-payment-confirmation')).toBeVisible()
  await expect(dialog.getByRole('button', { name: kind === 'PAYMENT' ? '确认付款' : '确认到账', exact: true })).toBeEnabled()
  return dialog
}

function installPaymentEvidence(page: Page, row: ReturnType<typeof financeRow>) {
  return installFinanceDocumentUpload(page, {
    onUploaded: (_, upload) => {
      row.version = upload.businessVersion
      row.attachmentIds.push(upload.attachmentId)
    },
  })
}

test('品牌收款补传回单后的草稿可在列表提交审核', async ({ page }) => {
  const { state } = await actionFixture(page, 'INCOME', {
    status: 'DRAFT', typeCode: 'BID_BOND_RETURN', sourceType: 'TASK_ASSISTANCE',
    allowedActions: ['READ', 'EDIT', 'SUBMIT', 'ATTACH', 'DELETE'],
    details: { receiptNumber: 'SK-回单已补传' },
  })
  await page.goto('/#/finance/income-registrations')
  const row = page.getByRole('row').filter({ hasText: 'SK-回单已补传' })
  await expect(row.getByRole('button', { name: '修改', exact: true })).toBeVisible()
  await row.getByRole('button', { name: '提交', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '提交收款登记', exact: true })
  await expect(dialog).toBeVisible()
  expect(state.writes).toEqual([])
  await dialog.getByRole('button', { name: '确认提交', exact: true }).click()
  await expect(row).toContainText('待部门审核')
  expect(state.writes).toEqual([expect.objectContaining({
    path: `finance/income-records/${recordId}/submit`, body: { version: 3 },
  })])
  await expect(row.getByRole('button', { name: '提交', exact: true })).toHaveCount(0)
})

test('品牌到账确认缺少可用回单时从凭证栏进入退回办理', async ({ page }) => {
  const { state } = await actionFixture(page, 'INCOME', {
    typeCode: 'BID_BOND_RETURN', attachmentIds: [], allowedActions: ['READ', 'INCOME_CONFIRM', 'INCOME_RETURN'],
  })
  const confirmation = await openConfirmation(page, 'INCOME')
  await confirmation.getByRole('button', { name: '退回补充回单', exact: true }).click()
  const returned = page.getByRole('dialog', { name: '退回收款登记', exact: true })
  await expect(returned).toBeVisible()
  expect(state.writes).toEqual([])
  await field(returned, 'reason').getByRole('textbox').fill('请补充可归档的银行回单')
  await returned.getByRole('button', { name: '确认退回', exact: true }).click()
  await expect(returned).toBeHidden()
  expect(state.writes).toEqual([expect.objectContaining({
    path: `finance/income-records/${recordId}/return`, body: { version: 3, reason: '请补充可归档的银行回单' },
  })])
})

for (const kind of ['PAYMENT', 'INCOME'] as const) {
  test(`品牌${kind}实际确认：多笔金额、未来时间、账户和凭证一次就地标错，纠正与删行后仅提交有效流水`, async ({ page }) => {
    const details = kind === 'PAYMENT'
      ? { payeeAccountName: '本笔登记单位', payeeBankCard: '000012340055' }
      : { remitterName: '本笔登记单位', remitterMaskedAccountNumber: '****0055' }
    const { state } = await actionFixture(page, kind, {
      ...(kind === 'INCOME' ? { typeCode: 'BID_BOND_RETURN' } : {}),
      details: { ...details, accountReferenceId: '' },
    })
    await page.route(`**/api/internal/finance/${resource(kind)}/${recordId}/document-evidence`, route => route.fulfill({ json: [{
      attachmentId: 'proof-existing', documentId: 'proof-document', documentVersionId: 'proof-version',
      originalFilename: '银行凭证.pdf', attachmentType: kind === 'INCOME' ? 'EVIDENCE' : 'PAYMENT_PROOF',
      contentUrl: '/api/internal/document-versions/proof-version/content',
    }] }))
    const dialog = await openConfirmation(page, kind)
    const component = dialog.getByTestId('shared-payment-confirmation')
    const submit = dialog.getByRole('button', { name: kind === 'PAYMENT' ? '确认付款' : '确认到账', exact: true })
    const holder = component.getByLabel('对方户名', { exact: true })
    const tail = component.getByLabel('对方脱敏账号', { exact: true })
    await expect(holder).toHaveValue('本笔登记单位')
    await expect(tail).toHaveValue('****0055')
    await holder.fill('第一笔回单单位')
    await component.getByRole('button', { name: kind === 'PAYMENT' ? '分多笔付款' : '分多笔到账', exact: true }).click()
    await fillNumber(component, 'bankTransactions.0.amount', '0')
    for (const index of [0, 1]) await fillTime(component, index, '2099-01-01 10:00:00')
    await expect(component.locator(errorSelector)).toHaveCount(0)
    await expect(submit).toBeEnabled()
    await submit.click()
    for (const index of [0, 1]) for (const key of ['amount', 'occurredAt', 'accountReferenceId']) await expectField(component, `bankTransactions.${index}.${key}`)
    await expectField(component, 'bankTransactions.1.evidenceAttachmentIds')
    await expectField(component, 'bankTransactionTotal')
    await expect(field(component, 'bankTransactions.0.amount').getByRole('spinbutton')).toBeFocused()
    expect(state.writes).toEqual([])
    await fillNumber(component, 'bankTransactions.0.amount', '40')
    await fillNumber(component, 'bankTransactions.1.amount', '60')
    for (const index of [0, 1]) {
      await fillTime(component, index, '2026-10-01 10:00:00')
      await chooseFirst(page, field(component, `bankTransactions.${index}.accountReferenceId`))
    }
    await chooseFirst(page, field(component, 'bankTransactions.1.evidenceAttachmentIds'))
    await expect(component.locator(errorSelector)).toHaveCount(0)
    expect(state.writes).toEqual([])

    await component.getByRole('button', { name: '继续添加银行流水', exact: true }).click()
    await fillNumber(component, 'bankTransactions.1.amount', '20')
    await fillNumber(component, 'bankTransactions.2.amount', '60')
    await chooseFirst(page, field(component, 'bankTransactions.2.accountReferenceId'))
    await chooseFirst(page, field(component, 'bankTransactions.2.evidenceAttachmentIds'))
    const retainedInput = await field(component, 'bankTransactions.2.amount').getByRole('spinbutton').elementHandle()
    await component.locator('.finance-confirmation-bank-line').first().getByRole('button', { name: '删除', exact: true }).click()
    await expect(component.locator('.finance-confirmation-bank-line')).toHaveCount(1)
    const retained = field(component, 'bankTransactions.1.amount').getByRole('spinbutton')
    await expect(retained).toHaveValue('60.00')
    expect(await retained.evaluate((element, original) => element === original, retainedInput)).toBe(true)
    const second = component.locator('.finance-confirmation-bank-line')
    await second.getByText('补充银行流水信息（选填）', { exact: true }).click()
    await expect(second.getByLabel('对方户名', { exact: true })).toHaveValue('')
    await second.getByLabel('对方户名', { exact: true }).fill('第二笔回单单位')
    await second.getByLabel('对方脱敏账号', { exact: true }).fill('****6677')
    await expect(component.locator(errorSelector)).toHaveCount(0)
    expect(state.writes).toEqual([])
    await retained.press('Enter')
    await expect.poll(() => state.writes.length).toBe(1)
    expect(state.writes[0]?.path).toBe(`finance/${resource(kind)}/${recordId}/confirm`)
    expect(state.writes[0]?.body).toMatchObject({ version: 3, amount: 100, obligationAllocations: [], bankTransactions: [
      { amount: 40, accountReferenceId: accountId, evidenceAttachmentIds: ['proof-existing'], counterpartyName: '第一笔回单单位', counterpartyMaskedAccountNumber: '****0055' },
      { amount: 60, accountReferenceId: accountId, evidenceAttachmentIds: ['proof-existing'], counterpartyName: '第二笔回单单位', counterpartyMaskedAccountNumber: '****6677' },
    ] })
    await expect(dialog).toBeHidden()
  })

  test(`品牌${kind}实际确认：核销未选、非正数、超余额和重复责任分别就地报错，改正与移除后清错`, async ({ page }) => {
    const { state } = await actionFixture(page, kind, { details: { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'customer-1', accountReferenceId: accountId } })
    const dialog = await openConfirmation(page, kind)
    const submit = dialog.getByRole('button', { name: kind === 'PAYMENT' ? '确认付款' : '确认到账', exact: true })
    await dialog.getByRole('button', { name: '添加往来责任', exact: true }).click()
    await expect(dialog.locator(errorSelector)).toHaveCount(0)
    await expect(submit).toBeEnabled()
    await submit.click()
    for (const key of ['allocations.0.obligationId', 'allocations.0.amount', 'allocationTotal']) await expectField(dialog, key)
    expect(state.writes).toEqual([])
    await chooseFirst(page, field(dialog, 'allocations.0.obligationId'))
    await fillNumber(dialog, 'allocations.0.amount', '71')
    await expectField(dialog, 'allocations.0.obligationId', false)
    await expect(field(dialog, 'allocations.0.amount')).toContainText('分配金额不能超过未结余额')
    await submit.click()
    expect(state.writes).toEqual([])
    await fillNumber(dialog, 'allocations.0.amount', '70')
    await dialog.getByRole('button', { name: '添加往来责任', exact: true }).click()
    await chooseFirst(page, field(dialog, 'allocations.1.obligationId'))
    await fillNumber(dialog, 'allocations.1.amount', '30')
    for (const index of [0, 1]) await expect(field(dialog, `allocations.${index}.obligationId`)).toContainText('同一往来责任不能重复分配')
    await submit.click()
    expect(state.writes).toEqual([])
    const select = field(dialog, 'allocations.1.obligationId').locator('.el-select')
    await select.click()
    const popupId = await select.getByRole('combobox').getAttribute('aria-controls')
    await page.locator(`[id="${popupId}"]`).getByRole('option').nth(1).click()
    await expect(dialog.locator(errorSelector)).toHaveCount(0)
    await dialog.getByRole('button', { name: '添加往来责任', exact: true }).click()
    await expectField(dialog, 'allocations.2.obligationId')
    await dialog.locator('.brand-allocation-line').last().getByRole('button', { name: '移除', exact: true }).click()
    await expect(dialog.locator(errorSelector)).toHaveCount(0)
    expect(state.writes).toEqual([])
    await submit.click()
    await expect.poll(() => state.writes.length).toBe(1)
    expect(state.writes[0]?.body).toMatchObject({ version: 3, obligationAllocations: [{ obligationId: 'obligation-1', amount: 70 }, { obligationId: 'obligation-2', amount: 30 }] })
    await expect(dialog).toBeHidden()
  })

  test(`品牌${kind}退回：空原因可点击且就地报错，补正后只发送一次退回`, async ({ page }) => {
    const { state } = await actionFixture(page, kind, { status: kind === 'PAYMENT' ? 'SUPERVISOR_REVIEW' : 'SUBMITTED', allowedActions: ['READ', kind === 'PAYMENT' ? 'PAYMENT_RETURN' : 'INCOME_RETURN'] })
    await page.goto(`/#/finance/${routeName(kind)}/${recordId}`)
    await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '退回', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: kind === 'PAYMENT' ? '退回请款' : '退回收款登记', exact: true })
    const submit = dialog.getByRole('button', { name: '确认退回', exact: true })
    const reason = field(dialog, 'reason').getByRole('textbox')
    await expect(dialog.locator(errorSelector)).toHaveCount(0)
    await expect(submit).toBeEnabled()
    await reason.fill('说明可以换行')
    await reason.press('Enter')
    await expect(reason).toHaveValue('说明可以换行\n')
    await expect(dialog.locator(errorSelector)).toHaveCount(0)
    expect(state.writes).toEqual([])
    await reason.fill('')
    await submit.click()
    await expectField(dialog, 'reason')
    await expect(reason).toBeFocused()
    expect(state.writes).toEqual([])
    await dialog.getByRole('button', { name: '取消', exact: true }).click()
    await expect(dialog).toBeHidden()
    await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '退回', exact: true }).click()
    await expect(dialog.locator(errorSelector)).toHaveCount(0)
    await expect(reason).toHaveValue('')
    await reason.fill('  请补充业务依据  ')
    await expectField(dialog, 'reason', false)
    await submit.press('Enter')
    await expect.poll(() => state.writes.length).toBe(1)
    expect(state.writes[0]).toMatchObject({ path: `finance/${resource(kind)}/${recordId}/return`, body: { version: 3, reason: '请补充业务依据' } })
    await expect(dialog).toBeHidden()
  })

  test(`品牌${kind}新建与编辑直接显示申请信息`, async ({ page }) => {
    const { state } = await actionFixture(page, kind, { status: 'DRAFT', allowedActions: ['READ', 'EDIT', 'SUBMIT', 'ATTACH'] })
    await page.goto(`/#/finance/${routeName(kind)}/new`)
    await expect(page.locator('.brand-registration-page')).toBeVisible()
    await expect(page.getByLabel('申请信息', { exact: true })).toBeVisible()
    await page.goto(`/#/finance/${routeName(kind)}/${recordId}/edit`)
    await expect(page.locator('.brand-registration-page')).toBeVisible()
    await expect(page.getByLabel('申请信息', { exact: true })).toBeVisible()
    expect(state.writes).toEqual([])
  })
}

test('品牌委托完成可直接提交，409允许用同一请求重试', async ({ page }) => {
  const { state, row } = await actionFixture(page, 'PAYMENT', { executionRole: 'DELEGATED_PAYMENT', allowedActions: ['READ', 'EXTERNAL_PAYMENT_COMPLETE'] })
  let conflict = true
  await page.route(`**/api/internal/finance/payment-requests/${recordId}/external-complete`, route => {
    state.writes.push({ path: `finance/payment-requests/${recordId}/external-complete`, method: 'POST', body: route.request().postDataJSON() })
    return conflict ? route.fulfill({ status: 409, json: { message: '受托方确认记录已变化，请核实后重试。' } })
      : route.fulfill({ json: { ...row, status: 'COMPLETED', version: 4, allowedActions: ['READ'] } })
  })
  await page.goto(`/#/finance/payment-requests/${recordId}`)
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '确认委托完成', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认委托完成', exact: true })
  const submit = dialog.getByRole('button', { name: '确认', exact: true })
  await expect(dialog.locator(errorSelector)).toHaveCount(0)
  await expect(submit).toBeEnabled()
  await expect(dialog.getByText('完成依据与说明', { exact: false })).toHaveCount(0)
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await submit.click()
  await expect(dialog.getByRole('alert').filter({ hasText: '受托方确认记录已变化，请核实后重试。' })).toBeVisible()
  await expect(dialog.locator(errorSelector)).toHaveCount(0)
  expect(state.writes).toHaveLength(1)
  expect(state.writes[0]?.body).toEqual({ version: 3, completionKey: `delegated:${recordId}:3` })
  conflict = false
  await submit.click()
  await expect(dialog).toBeHidden()
  expect(state.writes).toHaveLength(2)
  expect(state.writes[1]?.body).toEqual(state.writes[0]?.body)
  expect(state.writes.every(write => write.path.endsWith('/external-complete'))).toBe(true)
})

test('品牌付款确认内选中即上传，超限文件不写入，纠正后保留资金输入', async ({ page }) => {
  const { state, row } = await actionFixture(page, 'PAYMENT', { allowedActions: ['READ', 'ATTACH', 'PAYMENT_CONFIRM'] })
  const { uploads } = await installPaymentEvidence(page, row)
  await page.goto(`/#/finance/payment-requests/${recordId}`)
  const drawer = page.locator('.brand-finance-record-drawer')
  await expect(drawer.getByRole('button', { name: '上传付款凭证', exact: true })).toHaveCount(0)
  await drawer.getByRole('button', { name: '付款确认', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认实际付款', exact: true })
  await field(dialog, 'bankTransactions.0.amount').getByRole('spinbutton').fill('100')
  let exceedServerLimit = true
  await page.route('**/api/internal/documents', route =>
    route.request().method() === 'POST' && exceedServerLimit
      ? route.fulfill({ status: 413, json: { code: 'UPLOAD_TOO_LARGE', message: '单个文件不能超过 1 KB' } })
      : route.fallback())
  await selectLocalFile(page, dialog.getByRole('button', { name: '+ 上传附件', exact: true }), oversized)
  await expect(dialog.getByRole('alert')).toContainText('单个文件不能超过 1 KB')
  exceedServerLimit = false
  expect(state.writes).toEqual([])
  expect(uploads).toEqual([])
  await selectLocalFile(page, dialog.getByRole('button', { name: '+ 上传附件', exact: true }), proof)
  const uploaded = await completeFinanceUploadDialog(page, { title: '上传付款凭证', uploads })
  await expectField(dialog, 'upload.file', false)
  expect(uploaded).toMatchObject({
    filename: proof.name, businessVersion: 4,
    metadata: { businessLink: { businessType: 'FINANCE_PAYMENT_REQUEST', businessId: recordId, expectedBusinessVersion: 3, usageType: 'PAYMENT_PROOF' } },
  })
  await expect(dialog).toBeVisible()
  await expect(field(dialog, 'bankTransactions.0.amount').getByRole('spinbutton')).toHaveValue('100.00')
})

test('品牌实际确认409保留多笔流水、凭证和核销内容，不将业务冲突误标为缺填', async ({ page }) => {
  const { state } = await actionFixture(page, 'PAYMENT', { details: { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'customer-1', accountReferenceId: accountId } })
  await page.route(`**/api/internal/finance/payment-requests/${recordId}/confirm`, route => {
    state.writes.push({ path: `finance/payment-requests/${recordId}/confirm`, method: 'POST', body: route.request().postDataJSON() })
    return route.fulfill({ status: 409, json: { message: '往来责任余额已变化，请核实后重试。' } })
  })
  const dialog = await openConfirmation(page, 'PAYMENT')
  await dialog.getByRole('button', { name: '分多笔付款', exact: true }).click()
  await fillNumber(dialog, 'bankTransactions.0.amount', '40')
  await fillNumber(dialog, 'bankTransactions.1.amount', '60')
  await chooseFirst(page, field(dialog, 'bankTransactions.1.accountReferenceId'))
  await chooseFirst(page, field(dialog, 'bankTransactions.1.evidenceAttachmentIds'))
  await dialog.getByRole('button', { name: '添加往来责任', exact: true }).click()
  await chooseFirst(page, field(dialog, 'allocations.0.obligationId'))
  await fillNumber(dialog, 'allocations.0.amount', '70')
  await dialog.getByRole('button', { name: '添加往来责任', exact: true }).click()
  const second = field(dialog, 'allocations.1.obligationId').locator('.el-select')
  await second.click()
  const popupId = await second.getByRole('combobox').getAttribute('aria-controls')
  await page.locator(`[id="${popupId}"]`).getByRole('option').nth(1).click()
  await fillNumber(dialog, 'allocations.1.amount', '30')
  const times = await dialog.locator('.el-date-editor input').evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value))
  await dialog.getByRole('button', { name: '确认付款', exact: true }).click()
  await expect(dialog.getByRole('alert').filter({ hasText: '往来责任余额已变化，请核实后重试。' })).toBeVisible()
  await expect(field(dialog, 'bankTransactions.0.amount').getByRole('spinbutton')).toHaveValue('40.00')
  await expect(field(dialog, 'bankTransactions.1.amount').getByRole('spinbutton')).toHaveValue('60.00')
  expect(await dialog.locator('.el-date-editor input').evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value))).toEqual(times)
  await expect(field(dialog, 'bankTransactions.1.evidenceAttachmentIds')).toContainText('付款凭证.pdf')
  await expect(field(dialog, 'allocations.0.amount').getByRole('spinbutton')).toHaveValue('70.00')
  await expect(field(dialog, 'allocations.1.amount').getByRole('spinbutton')).toHaveValue('30.00')
  await expect(dialog.locator(errorSelector)).toHaveCount(0)
  expect(state.writes).toHaveLength(1)
  expect(state.writes[0]?.body.version).toBe(3)
})

test('品牌任务关联的新建与编辑直接显示申请信息', async ({ page }) => {
  const state = await fixture(page)
  state.records.push(financeRow('PAYMENT', { sourceType: 'TASK_ASSISTANCE', taskId, typeCode: 'BID_BOND', status: 'DRAFT', allowedActions: ['READ', 'EDIT', 'SUBMIT', 'ATTACH'] }))
  for (const path of [`/#/finance/payment-requests/new?taskId=${taskId}`, `/#/finance/payment-requests/${recordId}/edit`]) {
    await page.goto(path)
    await expect(page.locator('.brand-task-finance-form')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0)
    await expect(page.getByTestId('shared-payment-request-form').getByLabel('申请信息', { exact: true })).toBeVisible()
  }
  expect(state.writes).toEqual([])
})

test('品牌付款确认上传失败保留输入，同一文件可以重试', async ({ page }) => {
  const { row } = await actionFixture(page, 'PAYMENT', { allowedActions: ['READ', 'ATTACH', 'PAYMENT_CONFIRM'] })
  const { uploads } = await installPaymentEvidence(page, row)
  let fail = true
  await page.route('**/api/internal/documents', async route => {
    if (route.request().method() !== 'POST' || !fail) return route.fallback()
    return route.fulfill({ status: 409, json: { message: '材料版本已变化，请核实后重新上传。' } })
  })
  const dialog = await openConfirmation(page, 'PAYMENT')
  await selectLocalFile(page, dialog.getByRole('button', { name: '+ 上传附件', exact: true }), proof)
  await expect(dialog.getByText('材料版本已变化，请核实后重新上传。', { exact: true })).toBeVisible()
  await expect(dialog.getByText(proof.name, { exact: true })).toBeVisible()
  await expect(field(dialog, 'bankTransactions.0.amount').getByRole('spinbutton')).toHaveValue('100.00')
  expect(uploads).toEqual([])
  fail = false
  await dialog.getByRole('button', { name: '重新上传并关联', exact: true }).click()
  await completeFinanceUploadDialog(page, { title: '上传付款凭证', uploads })
})

test('品牌付款凭证迟到响应不能重新打开资金确认或覆盖后来新建的草稿', async ({ page }) => {
  const { state, row } = await actionFixture(page, 'PAYMENT', { allowedActions: ['READ', 'ATTACH', 'PAYMENT_CONFIRM'] })
  await installPaymentEvidence(page, row)
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  let started = false
  let finish!: () => void
  const finished = new Promise<void>(resolve => { finish = resolve })
  await page.route('**/api/internal/documents', async route => {
    if (route.request().method() !== 'POST') return route.fallback()
    started = true
    await pending
    try { await route.fallback() } finally { finish() }
  })
  const dialog = await openConfirmation(page, 'PAYMENT')
  await selectLocalFile(page, dialog.getByRole('button', { name: '+ 上传附件', exact: true }), proof)
  await expect.poll(() => started).toBe(true)
  await page.evaluate(() => { window.location.hash = '#/finance/payment-requests/new' })
  const remark = page.getByPlaceholder('填写费用内容和用途')
  await remark.fill('新草稿应保留的费用说明')
  release()
  await finished
  await expect(page.getByRole('dialog', { name: '确认实际付款', exact: true })).toBeHidden()
  await expect(remark).toHaveValue('新草稿应保留的费用说明')
  await expect(page).toHaveURL(/payment-requests\/new$/)
  expect(state.writes.filter(write => write.path.endsWith('/confirm'))).toHaveLength(0)
  expect(state.writes.filter(write => write.path.endsWith('/attachments'))).toHaveLength(0)
})
