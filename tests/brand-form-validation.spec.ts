import { expect, test, type Locator, type Page } from '@playwright/test'
import { fixture, taskId } from './helpers/taskAssistanceFixture'
import { chooseFinanceSubjects, selectFinanceReceiptFile } from './helpers/financeSubjectFixture'

test.use({ baseURL: process.env.BRAND_E2E_URL || 'http://127.0.0.1:5192' })
test.beforeEach(({ page }) => {
  page.on('pageerror', error => console.error(error.stack || error.message))
})

const receipt = { name: '申请人到账回单.pdf', mimeType: 'application/pdf', buffer: Buffer.from('receipt') }
const invoice = { name: '申请发票.pdf', mimeType: 'application/pdf', buffer: Buffer.from('invoice') }
const errorSelector = '.el-form-item.is-error, [data-validation-error="true"]'

function field(page: Page, key: string) {
  return page.locator(`[data-validation-field="${key}"]`).first()
}

async function expectFieldError(page: Page, key: string, invalid = true) {
  const target = field(page, key)
  await expect(target).toBeVisible()
  await expect.poll(() => target.evaluate(element =>
    element.classList.contains('is-error') || element.getAttribute('data-validation-error') === 'true',
  ), { message: `${key} ${invalid ? '应显示' : '应清除'}字段错误` }).toBe(invalid)
  if (await target.evaluate(element => element.classList.contains('el-form-item'))) {
    if (invalid) await expect(target.locator('.el-form-item__error')).toBeVisible()
    else await expect(target.locator('.el-form-item__error')).toBeHidden()
  }
}

async function choose(page: Page, key: string, option: string | RegExp) {
  const select = field(page, key).locator('.el-select').first()
  await chooseOption(page, select, option)
}

async function chooseOption(page: Page, select: Locator, option: string | RegExp) {
  await select.click()
  const popupId = await select.getByRole('combobox').getAttribute('aria-controls')
  await page.locator(`[id="${popupId}"]`).getByRole('option', { name: option, exact: typeof option === 'string' }).click()
}

async function chooseInvoiceMode(page: Page, option: string) {
  await chooseOption(page, page.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '票据办理方式', exact: true }) }), option)
}

async function fillNumber(page: Page, key: string, value: string) {
  const input = field(page, key).getByRole('spinbutton')
  await input.fill(value)
  await input.blur()
}

async function chooseUnitPayee(page: Page) {
  await page.getByRole('radio', { name: '单位', exact: true }).check()
  await choose(page, 'payeeCounterpartyObjectId', /业主单位.*客户/)
  await choose(page, 'payeeAccountReferenceId', '业主公户 · 业主开户行 · ****5678')
}

async function ordinaryFixture(page: Page) {
  // 复用既有可信品牌会话、目录和请求记录；本文件不修改共享夹具。
  const state = await fixture(page)
  await page.route('**/api/internal/finance/counterparty-options**', route => {
    const category = new URL(route.request().url()).searchParams.get('category')
    const rows = category === 'CUSTOMER'
      ? [{ category, objectId: 'customer-1', subjectId: 'customer-subject', name: '业主单位', mapped: true }]
      : category === 'DEPARTMENT'
        ? [{ category, objectId: 'bid-department', subjectId: 'tender-subject', name: '投标部门', mapped: true }]
        : []
    return route.fulfill({ json: rows })
  })
  return state
}

async function fillOrdinaryPayment(page: Page) {
  await choose(page, 'accountReferenceId', '品牌公户 · 测试银行 · ****1234 · 基本户')
  await field(page, 'feeLines.0.remark').getByRole('textbox').fill('本方业务费用')
  await fillNumber(page, 'feeLines.0.amount', '100')
  await chooseUnitPayee(page)
}

test('品牌普通付款：空资料可点提交，一次展示适用字段错误并定位首错，费用明细修改和增删实时清错', async ({ page }) => {
  const state = await ordinaryFixture(page)
  await page.goto('/#/finance/payment-requests/new')
  const form = page.locator('.brand-registration-page')
  const submit = form.getByRole('button', { name: '提交请款', exact: true })
  await expect(submit).toBeEnabled()
  await expect(form.locator(errorSelector)).toHaveCount(0)
  await expect(page.getByTestId('finance-form-readiness')).toHaveCount(0)
  await page.getByRole('radio', { name: '单位', exact: true }).check()
  await submit.click()
  for (const key of ['accountReferenceId', 'feeLines.0.remark', 'feeLines.0.amount', 'payeeAccountName', 'payeeBankCard', 'payeeBankName']) {
    await expectFieldError(page, key)
  }
  await expectFieldError(page, 'payeeCounterpartyObjectId', false)
  const first = form.locator(errorSelector).first()
  await expect.poll(() => first.evaluate(element => element.contains(document.activeElement))).toBe(true)
  await expect(first).toBeInViewport()
  expect(state.writes).toHaveLength(0)

  await field(page, 'feeLines.0.remark').getByRole('textbox').fill('第一项费用')
  await expectFieldError(page, 'feeLines.0.remark', false)
  await expectFieldError(page, 'feeLines.0.amount')
  await fillNumber(page, 'feeLines.0.amount', '30')
  await expectFieldError(page, 'feeLines.0.amount', false)
  await form.getByRole('button', { name: '＋ 新增款项明细', exact: true }).click()
  await expectFieldError(page, 'feeLines.1.remark')
  await expectFieldError(page, 'feeLines.1.amount')
  await field(page, 'feeLines.1.remark').getByRole('textbox').fill('第二项费用')
  await fillNumber(page, 'feeLines.1.amount', '20')
  await expectFieldError(page, 'feeLines.1.remark', false)
  await expectFieldError(page, 'feeLines.1.amount', false)
  await form.getByRole('button', { name: '移除明细', exact: true }).nth(1).click()
  await expect(field(page, 'feeLines.1.amount')).toHaveCount(0)
  await expectFieldError(page, 'feeLines.0.amount', false)
  expect(state.writes).toHaveLength(0)
})

test('品牌普通付款：委托角色动态更新适用字段，委托他方不要求本方卡，切回自行付款恢复账户错误', async ({ page }) => {
  const state = await ordinaryFixture(page)
  await page.goto('/#/finance/payment-requests/new')
  const form = page.getByTestId('shared-payment-request-form')
  await page.getByRole('button', { name: '提交请款', exact: true }).click()
  await expectFieldError(page, 'accountReferenceId')
  await form.locator('label.el-radio').filter({ hasText: /^是$/ }).click()
  await expect(field(page, 'accountReferenceId')).toBeHidden()
  await expectFieldError(page, 'agentId')
  await choose(page, 'agentId', '投标部门')
  await expectFieldError(page, 'agentId', false)
  await form.locator('label.el-radio').filter({ hasText: /^否$/ }).click()
  await expect(field(page, 'agentId')).toBeHidden()
  await expectFieldError(page, 'accountReferenceId')
  await choose(page, 'accountReferenceId', '品牌公户 · 测试银行 · ****1234 · 基本户')
  await expectFieldError(page, 'accountReferenceId', false)
  expect(state.writes).toHaveLength(0)
})

test('品牌普通付款：申请票据错误就地展示，切换票据方式及上传移除实时更新而不提交无效请求', async ({ page }) => {
  const state = await ordinaryFixture(page)
  await page.goto('/#/finance/payment-requests/new')
  await fillOrdinaryPayment(page)
  await chooseInvoiceMode(page, '先票后款')
  await expect(page.locator('.brand-registration-page').locator(errorSelector)).toHaveCount(0)
  await page.getByRole('button', { name: '提交请款', exact: true }).click()
  await expectFieldError(page, 'invoiceAttachments')
  expect(state.writes).toHaveLength(0)
  await chooseInvoiceMode(page, '无需开票')
  await expect(field(page, 'invoiceAttachments')).toBeHidden()
  await chooseInvoiceMode(page, '先票后款')
  await expectFieldError(page, 'invoiceAttachments')
  await selectFinanceReceiptFile(page, invoice)
  await expectFieldError(page, 'invoiceAttachments', false)
  await field(page, 'invoiceAttachments').getByRole('button', { name: '移除', exact: true }).click()
  await expectFieldError(page, 'invoiceAttachments')
  expect(state.writes).toHaveLength(0)
})

test('品牌普通收款：往来、汇款户名、金额利息和回单均就地校验，修正及对象类型变化清除旧错误', async ({ page }) => {
  const state = await ordinaryFixture(page)
  await page.goto('/#/finance/income-registrations/new')
  await chooseFinanceSubjects(page, '主营收入', '盖章收入')
  const form = page.locator('.brand-registration-page')
  const submit = form.getByRole('button', { name: '提交收款登记', exact: true })
  await expect(submit).toBeEnabled()
  await expect(form.locator(errorSelector)).toHaveCount(0)
  await submit.click()
  for (const key of ['counterpartyCategory', 'counterpartyObjectId', 'remitterName', 'accountReferenceId', 'amount', 'receipts']) {
    await expectFieldError(page, key)
  }
  await expect(page.getByTestId('finance-form-readiness')).toHaveCount(0)
  expect(state.writes).toHaveLength(0)
  await choose(page, 'counterpartyCategory', '品牌客户')
  await choose(page, 'counterpartyObjectId', '业主单位')
  await expectFieldError(page, 'counterpartyCategory', false)
  await expectFieldError(page, 'counterpartyObjectId', false)
  await choose(page, 'counterpartyCategory', '内部部门')
  await expectFieldError(page, 'counterpartyObjectId')
  await choose(page, 'counterpartyObjectId', '投标部门')
  await field(page, 'remitterName').getByRole('textbox').fill('实际汇款户')
  await choose(page, 'accountReferenceId', '品牌公户 · 测试银行 · ****1234 · 基本户')
  await fillNumber(page, 'amount', '100')
  await fillNumber(page, 'interestAmount', '101')
  await expectFieldError(page, 'interestAmount')
  await fillNumber(page, 'interestAmount', '1')
  await selectFinanceReceiptFile(page, receipt)
  for (const key of ['counterpartyObjectId', 'remitterName', 'accountReferenceId', 'amount', 'interestAmount', 'receipts']) {
    await expectFieldError(page, key, false)
  }
  await expect(form.locator(errorSelector)).toHaveCount(0)
  expect(state.writes).toHaveLength(0)
})

test('品牌普通付款：合法表单的服务端失败保留业务错误，不误标为缺填且不继续提交', async ({ page }) => {
  const state = await ordinaryFixture(page)
  await page.route('**/api/internal/finance/payment-requests', route => {
    if (route.request().method() !== 'POST') return route.fallback()
    state.writes.push({ path: 'finance/payment-requests', method: 'POST', body: route.request().postDataJSON() })
    return route.fulfill({ status: 409, json: { message: '账户资料版本已变化，请刷新后重新核验。' } })
  })
  await page.goto('/#/finance/payment-requests/new')
  await fillOrdinaryPayment(page)
  await chooseFinanceSubjects(page, '管理费用', '办公费（含电脑租赁）')
  await field(page, 'feeLines.0.remark').getByRole('textbox').press('Enter')
  await expect(page.getByText('账户资料版本已变化，请刷新后重新核验。', { exact: true }).first()).toBeVisible()
  await expect(page.locator('.brand-registration-page').locator(errorSelector)).toHaveCount(0)
  await expect.poll(() => state.writes.length).toBe(1)
  expect(state.writes[0]?.path).toBe('finance/payment-requests')
  expect(state.writes.some(write => write.path.endsWith('/submit'))).toBe(false)
})

test('品牌任务付款：金额、账户与收款对象一次校验，委托双方冲突及切换付款主体按当前规则更新', async ({ page }) => {
  const state = await fixture(page)
  await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
  const form = page.locator('.brand-task-finance-form')
  await fillNumber(page, 'amount', '0')
  await expect(form.locator(errorSelector)).toHaveCount(0)
  await expect(form.getByRole('button', { name: '提交请款', exact: true })).toBeEnabled()
  await form.getByRole('button', { name: '提交请款', exact: true }).click()
  for (const key of ['amount', 'accountReferenceId', 'payeeAccountName', 'payeeBankCard', 'payeeBankName']) {
    await expectFieldError(page, key)
  }
  await expectFieldError(page, 'payeeCounterpartyObjectId', false)
  await expect(page.getByTestId('finance-form-readiness')).toHaveCount(0)
  await choose(page, 'principalId', '本品牌')
  await expectFieldError(page, 'principalId')
  await expectFieldError(page, 'agentId')
  await choose(page, 'agentId', '投标部门')
  await expectFieldError(page, 'principalId', false)
  await expectFieldError(page, 'agentId', false)
  await expect(field(page, 'accountReferenceId')).toBeHidden()
  await fillNumber(page, 'amount', '90')
  await chooseUnitPayee(page)
  await expect(form.locator(errorSelector)).toHaveCount(0)
  expect(state.writes).toHaveLength(0)
})

test('品牌任务退款收款：利息不得超过到账总额，回单错误随补齐消失，不以底部清单阻止点击', async ({ page }) => {
  const state = await fixture(page, 'BOND_REFUND')
  await page.goto(`/#/finance/income-registrations/new?taskId=${taskId}`)
  const form = page.locator('.brand-task-finance-form')
  await expect(form.getByRole('combobox', { name: '一级财务科目', exact: true })).toBeDisabled()
  await expect(form.getByRole('combobox', { name: '二级财务科目', exact: true })).toBeDisabled()
  await expect(form.getByText('投标保证金', { exact: true })).toBeVisible()
  await form.getByRole('textbox', { name: /汇款账户户名$/ }).fill('测试退款汇款方')
  await choose(page, 'accountReferenceId', '品牌公户 · 测试银行 · ****1234 · 基本户')
  await fillNumber(page, 'amount', '90')
  await fillNumber(page, 'interestAmount', '91')
  await form.getByRole('button', { name: '保存并提交', exact: true }).click()
  await expectFieldError(page, 'interestAmount')
  await expectFieldError(page, 'receipts')
  expect(state.writes).toHaveLength(0)
  await fillNumber(page, 'interestAmount', '5')
  await selectFinanceReceiptFile(page, receipt)
  await expectFieldError(page, 'interestAmount', false)
  await expectFieldError(page, 'receipts', false)
  await expect(form.locator(errorSelector)).toHaveCount(0)
  await expect(page.getByTestId('finance-form-readiness')).toHaveCount(0)
  expect(state.writes).toHaveLength(0)
})

for (const width of [1440, 390]) {
  for (const kind of ['PAYMENT', 'INCOME'] as const) {
    test(`品牌表单视觉截图：${kind === 'PAYMENT' ? '普通付款' : '普通收款'} ${width}px 提交后就地标红`, async ({ page }, testInfo) => {
      const state = await ordinaryFixture(page)
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 })
      await page.goto(`/#/finance/${kind === 'PAYMENT' ? 'payment-requests' : 'income-registrations'}/new`)
      const form = page.locator('.brand-registration-page')
      if (kind === 'PAYMENT') await page.getByRole('radio', { name: '单位', exact: true }).check()
      await form.getByRole('button', { name: kind === 'PAYMENT' ? '提交请款' : '提交收款登记', exact: true }).click()
      await expect(form.locator(errorSelector).first()).toBeVisible()
      await expect(form.locator('.el-form-item__error').first()).toBeVisible()
      expect(state.writes).toHaveLength(0)
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: testInfo.outputPath(`${kind.toLowerCase()}-${width}-errors.png`), fullPage: true, animations: 'disabled' })
    })
  }
}
