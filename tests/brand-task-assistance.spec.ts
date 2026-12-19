import { partyDisplayFixture } from './helpers/financePartyFixture'
import { expect, test } from '@playwright/test'
import { fixture, fillSourceForm, openSourceNodes, associateSourceTask, taskId, accountId, recipientAccountId, recordId, sourceBondPaymentId } from './helpers/taskAssistanceFixture'
import { brandContext, brandDepartmentId, brandIdentity } from './helpers/brandBusinessContextFixture'
import { chooseFinanceSubjects, expectFixedFinanceSubject, selectFinanceReceiptFile } from './helpers/financeSubjectFixture'
import { installFinanceDocumentUpload } from './helpers/financeDocumentUploadFixture'

test.use({ baseURL: process.env.BRAND_E2E_URL || 'http://127.0.0.1:5192' })

test('保证金回收保存被拒后定位报错，可打开关联二级任务并保留表单', async ({ page, context }) => {
  const state = await fixture(page, 'BOND_REFUND')
  const message = '原保证金支付登记与来源案卷不一致'
  await page.route('**/api/internal/finance/income-records', route => route.request().method() === 'POST'
    ? route.fulfill({ status: 409, json: { message } }) : route.fallback())
  await context.route('**/api/internal/auth/me', route => route.fulfill({ json: brandIdentity() }))
  await context.route('**/api/internal/auth/me/business-contexts', route => route.fulfill({ json: [brandContext()] }))
  await context.route(`**/api/internal/task-assistance/tasks/${taskId}`, route => route.fulfill({ json: state.task }))

  await page.goto(`/#/finance/income-registrations/new?taskId=${taskId}`)
  const ownAccount = page.getByRole('combobox', { name: '协作本方账户' })
  await ownAccount.press('ArrowDown')
  await page.getByRole('option', { name: /品牌公户/ }).click()
  await page.getByRole('spinbutton', { name: '协作登记金额' }).fill('90')
  const remitter = page.getByRole('textbox', { name: /汇款账户户名$/ })
  await remitter.fill('回单上的汇款户名')
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  const feedback = page.locator('[data-registration-error]')
  await expect(feedback).toContainText(message)
  await expect(feedback).toBeFocused()
  const popupPromise = page.waitForEvent('popup')
  await feedback.getByRole('link', { name: '查看关联任务' }).click()
  const popup = await popupPromise
  await expect(popup).toHaveURL(new RegExp(`/tasks/work/${taskId}$`))
  await expect(popup.getByText(state.task.taskName, { exact: true })).toBeVisible()
  await popup.close()

  await expect(page).toHaveURL(new RegExp(`/income-registrations/new\\?taskId=${taskId}$`))
  await expect(remitter).toHaveValue('回单上的汇款户名')
  await expect(page.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('90.00')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '清除', exact: true }).click()
  await expect(feedback).toHaveCount(0)
})

for (const scenario of [
  { name: '已返回禁选但原因为空', response: [{ taskId, selectable: false, disabledReason: '' }], expected: '当前条件不允许关联，请刷新后重试' },
  { name: '明确的占用原因', response: [{ taskId, selectable: false, disabledReason: '该任务在本账簿已绑定收款' }], expected: '该任务在本账簿已绑定收款' },
  { name: '接口未返回当前任务', response: [], expected: '未读取到任务占用状态，请刷新后重试' },
  { name: '查询失败', response: [], status: 503, expected: '任务占用状态读取失败，请刷新后重试' },
]) {
  test(`收款候选状态：${scenario.name}不会误显示为仍在加载`, async ({ page }) => {
    const state = await fixture(page, 'COMMISSION_COLLECTION')
    state.taskTotal = 1
    state.task.taskStatus = 'COMPLETED'
    await page.route('**/api/internal/finance/task-registration-availability', route => route.fulfill({ status: scenario.status || 200, json: scenario.response }))
    await page.goto('/#/finance/income-registrations/new')
    const picker = await openSourceNodes(page)
    const hint = picker.getByRole('row').filter({hasText:'本品牌获准协作'}).locator('.el-tag').last()
    await hint.hover()
    await expect(page.getByRole('tooltip').filter({hasText:scenario.expected})).toBeVisible()
    await expect(page.getByRole('tooltip').filter({hasText:'正在核对任务占用状态'})).toHaveCount(0)
    await expect(picker.getByRole('button', { name: '关联此任务', exact: true })).toBeDisabled()
    expect(state.writes).toEqual([])
  })
}

test('投标待财务确认期间，实际受托品牌可以关联进行中的委托金节点', async ({ page }) => {
  const state = await fixture(page, 'COMMISSION_COLLECTION')
  state.taskTotal = 1

  await page.goto('/#/finance/income-registrations/new')
  const picker = await openSourceNodes(page)
  await expect(picker.getByText('1,234.00 元', { exact: true })).toBeVisible()
  await picker.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  const associate = picker.getByRole('button', { name: '关联此任务', exact: true })
  await expect(associate).toBeEnabled()
  await associate.click()
  await expect(picker).not.toBeVisible()
  await expect(page).toHaveURL(new RegExp(`taskId=${taskId}$`))
  await expect(page.getByTestId('brand-task-binding')).toContainText('本品牌获准协作')
  expect(state.writes).toEqual([])
})

test('已完成委托金节点在占用查询完成后可关联，加载状态及时解除', async ({ page }) => {
  const state = await fixture(page, 'COMMISSION_COLLECTION')
  state.taskTotal = 1
  state.task.taskStatus = 'COMPLETED'
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/internal/finance/task-registration-availability', async route => {
    await pending
    await route.fulfill({ json: [{ taskId, selectable: true, disabledReason: null }] })
  })
  await page.goto('/#/finance/income-registrations/new')
  const picker = await openSourceNodes(page)
  try {
    await picker.getByText('正在核对',{exact:true}).hover()
    await expect(page.getByRole('tooltip').filter({hasText:'正在核对任务占用状态'})).toBeVisible()
  } finally { release() }
  await expect(picker).toContainText('未登记')
  await expect(picker).not.toContainText('正在核对任务占用状态')
  await picker.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  await picker.getByRole('button', { name: '关联此任务', exact: true }).click()
  await expect(picker).not.toBeVisible()
  await expect(page.getByTestId('brand-task-binding')).toContainText('本品牌获准协作')
  expect(state.writes).toEqual([])
})

for (const entry of ['选择任务', '任务直达'] as const) {
  test(`关联回填：${entry}带入科目、汇款户名、到账账号与任务金额`, async ({ page }, testInfo) => {
    const state = await fixture(page, 'COMMISSION_COLLECTION')
    state.taskTotal = 1
    await page.goto(`/#/finance/income-registrations/new${entry === '任务直达' ? `?taskId=${taskId}` : ''}`)
    if (entry === '选择任务') {
      await page.getByRole('textbox', { name: '收款说明', exact: true }).fill('保留原填写说明')
      await associateSourceTask(page)
    }
    const form = page.locator('.brand-task-finance-form')
    await expectFixedFinanceSubject(page, '一级', '投标委托金')
    await expectFixedFinanceSubject(page, '二级', '投标委托金收入')
    await expect(form.getByRole('textbox', { name: /汇款账户户名$/ })).toHaveValue('来源汇款账户户名')
    await expect(form.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('1234.00')
    await expect(form.getByRole('spinbutton', { name: '任务收款金额', exact: true })).toHaveValue('1234.00')
    await expect(form.getByLabel('收款账户户名', { exact: true })).toHaveValue('品牌公户')
    await expect(form.locator('.finance-account-bank-fields')).toBeVisible()
    await form.getByRole('spinbutton', { name: '协作登记金额' }).fill('1200.50')
    await form.getByRole('spinbutton', { name: '协作登记金额' }).blur()
    const taskAmount = form.getByRole('spinbutton', { name: '任务收款金额', exact: true })
    await expect(taskAmount).toHaveValue('1200.50')
    await taskAmount.fill('1222.75')
    await taskAmount.blur()
    await expect(form.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('1222.75')
    if (entry === '选择任务') {
      await expect(form.getByRole('textbox', { name: '说明', exact: true })).toHaveValue('保留原填写说明')
    }
    await page.screenshot({ path: testInfo.outputPath('commission-prefill.png'), fullPage: true })
    await page.getByRole('button', { name: '保存草稿', exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`/income-registrations/${recordId}$`))
    const saved = state.writes.find(item => item.method === 'POST' && item.path === 'finance/income-records')!.body
    expect(saved).toMatchObject({ taskId, typeCode: 'BID_COMMISSION_INCOME', amount: 1222.75, details: { financeCategoryCode: 'BID_COMMISSION', financeSubcategoryCode: 'BID_COMMISSION_INCOME', remitterName: '来源汇款账户户名', principalSubjectId: 'tender-subject', agentSubjectId: 'brand-subject', accountReferenceId: accountId } })
    expect(saved.details).not.toHaveProperty('taskPrefill')
    await page.reload()
    await page.getByRole('button', { name: '修改登记', exact: true }).click()
    await expect(page.getByRole('textbox', { name: /汇款账户户名$/ })).toHaveValue('来源汇款账户户名')
    await expectFixedFinanceSubject(page, '二级', '投标委托金收入')
  })
}

test('关联回填：项目成本请款使用原单指定的品牌公户', async ({ page }) => {
  const state = await fixture(page, 'GENERAL', true)
  const originalAccount = 'source-payment-account'
  state.task.route = 'PROJECT_COST_BRAND_PAYS'
  state.task.allowedActions = ['READ_SUMMARY', 'CREATE_PAYMENT']
  state.task.paymentAccountReferenceId = originalAccount
  state.task.sourceDefaultsRevision = 'source-payment-revision'
  state.task.paymentDefaults = { financeCategoryCode: 'MAIN_COST', financeSubcategoryCode: 'MAIN_COST_19', amount: 500, payeeName: '原单收款方' }
  await page.route(url => url.pathname === '/api/internal/finance/bank-accounts', route => {
    const basic = { accountReferenceId: accountId, subjectId: 'brand-subject', accountName: '其他品牌公户', bankName: '测试银行', maskedAccountNumber: '****1234', accountAttribute: 'BASIC', status: 'ACTIVE' }
    return route.fulfill({ json: [basic, { ...basic, accountReferenceId: originalAccount, accountName: '原单指定的公户', maskedAccountNumber: '****3789', accountAttribute: 'GENERAL' }] })
  })
  await page.goto('/#/finance/payment-requests/new?taskId=' + taskId)
  const payer = page.getByLabel('付款账户户名', { exact: true })
  await expect(payer).toHaveValue('原单指定的公户')
  await expect(page.getByLabel('付款银行卡号', { exact: true })).toHaveValue('****3789')
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page).toHaveURL(new RegExp('/payment-requests/' + recordId + '$'))
  expect(state.writes[0].body.details).toMatchObject({ accountReferenceId: originalAccount, sourceDefaultsRevision: 'source-payment-revision' })
  expect(state.writes[0].body).not.toHaveProperty('manual')
  expect(state.writes[0].body).not.toHaveProperty('beforeTaskDefaults')
})

const bondRecipientSnapshot = {
  payeeType: 'UNIT' as const, payeeName: '原单收款单位', payeeAccountName: '原单收款户名',
  payeeBankName: '原单收款银行', payeeBankCard: '****5678', payeeAccountAttribute: 'GENERAL', payeeAccountHolder: '',
}

test('品牌保证金原单付款和收款账户分别回填，核对新来源后保存，由服务端保留快照', async ({ page }) => {
  const state = await fixture(page, 'BOND_PAYMENT', true)
  state.task.paymentAccountReferenceId = accountId
  state.task.bondPaymentRecipientDefaults = bondRecipientSnapshot
  state.task.sourceDefaultsRevision = 'bond-source-first'
  await page.goto('/#/finance/payment-requests/new?taskId=' + taskId)
  const payeeBank = page.getByLabel('收款银行卡号', { exact: true })
  await expect(page.getByLabel('付款账户户名', { exact: true })).toHaveValue('品牌公户')
  await expect(page.getByLabel('付款银行卡号', { exact: true })).toHaveValue('****1234')
  await expect(page.getByLabel('收款单位', { exact: true })).toHaveValue('原单收款单位')
  await expect(page.getByLabel('收款账户户名', { exact: true })).toHaveValue('原单收款户名')
  await expect(page.getByLabel('收款开户银行', { exact: true })).toHaveValue('原单收款银行')
  await expect(payeeBank).toHaveValue('****5678')
  await expect(payeeBank).not.toBeEditable()
  await page.getByRole('spinbutton', { name: '协作登记金额' }).fill('85')
  state.task.sourceDefaultsRevision = 'bond-source-updated'
  state.task.bondPaymentRecipientDefaults = { ...bondRecipientSnapshot, payeeBankCard: '****9876' }
  const save = page.getByRole('button', { name: '保存草稿', exact: true })
  await save.click()
  await expect(page.getByText('关联任务的自动填写来源已更新，请核对当前表单后重新保存。', { exact: true })).toBeVisible()
  await expect(payeeBank).toHaveValue('****9876')
  await expect(page.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('85.00')
  expect(state.writes).toEqual([])
  await save.click()
  await expect(page).toHaveURL(new RegExp('/payment-requests/' + recordId + '$'))
  const create = state.writes.find(row => row.method === 'POST' && row.path === 'finance/payment-requests')!
  expect(create.body.details).toMatchObject({ accountReferenceId: accountId, useSourceBondPaymentRecipient: true, sourceDefaultsRevision: 'bond-source-updated' })
  expect(create.body.details).not.toHaveProperty('payeeBankCard')
  expect(create.body.details).not.toHaveProperty('payeeAccountName')
  expect(state.records[0].details).toMatchObject({ sourceBondPaymentRecipientRecordId: sourceBondPaymentId, payeeBankCard: '****9876' })

  state.task.bondPaymentRecipientDefaults = { ...bondRecipientSnapshot, payeeBankCard: '****5467' }
  await page.goto('/#/finance/payment-requests/' + recordId + '/edit')
  await expect(payeeBank).toHaveValue('****9876')
  await page.getByRole('spinbutton', { name: '协作登记金额' }).fill('87')
  await save.click()
  await expect(page).toHaveURL(new RegExp('/payment-requests/' + recordId + '$'))
  const update = state.writes.find(row => row.method === 'PATCH')!
  expect(update.body.record.details).toMatchObject({ useSourceBondPaymentRecipient: true })
  expect(update.body.record.details).not.toHaveProperty('payeeBankCard')
  expect(update.body.record.details).not.toHaveProperty('sourceDefaultsRevision')
  expect(state.records[0].details).toMatchObject({ sourceBondPaymentRecipientRecordId: sourceBondPaymentId, payeeBankCard: '****9876' })

  await page.goto('/#/finance/payment-requests/' + recordId + '/edit')
  await page.getByRole('button', { name: '修改收款资料', exact: true }).click()
  const manualBank = page.locator('[data-validation-field="payeeBankCard"] input')
  await expect(manualBank).toHaveValue('')
  await page.getByRole('textbox', { name: /收款账户户名/ }).fill('新收款户名')
  await manualBank.fill('6222000000001188')
  await page.locator('[data-validation-field="payeeBankName"] input').fill('新开户银行')
  await save.click()
  await expect(page).toHaveURL(new RegExp('/payment-requests/' + recordId + '$'))
  const replacement = state.writes.filter(row => row.method === 'PATCH').at(-1)!
  expect(replacement.body.record.details).toMatchObject({ payeeAccountName: '新收款户名', payeeBankCard: '6222000000001188', payeeBankName: '新开户银行' })
  expect(replacement.body.record.details).not.toHaveProperty('useSourceBondPaymentRecipient')
  expect(state.records[0].details).not.toHaveProperty('sourceBondPaymentRecipientRecordId')
})

test('品牌保证金移除关联清除原单收款资料，手填收款资料在重新绑定后保留', async ({ page }) => {
  const state = await fixture(page)
  state.taskTotal = 1
  state.task.bondPaymentRecipientDefaults = bondRecipientSnapshot
  state.task.sourceDefaultsRevision = 'bond-recipient-only'
  await page.goto('/#/finance/payment-requests/new')
  await associateSourceTask(page)
  await expect(page.getByLabel('收款账户户名', { exact: true })).toHaveValue('原单收款户名')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '清除', exact: true }).click()
  const accountName = page.getByRole('textbox', { name: /收款账户户名/ })
  await expect(accountName).toHaveValue('')
  await accountName.fill('手工修改的收款人')
  const bankCard = page.locator('[data-validation-field="payeeBankCard"] input')
  await bankCard.fill('6222000000001199')
  await page.locator('[data-validation-field="payeeBankName"] input').fill('手填银行')
  await associateSourceTask(page)
  await expect(accountName).toHaveValue('手工修改的收款人')
  await expect(bankCard).toHaveValue('6222 0000 0000 1199')
  await expect(page.getByRole('button', { name: '修改收款资料', exact: true })).toHaveCount(0)
  state.task.paymentAmount = 105
  state.task.sourceDefaultsRevision = 'bond-recipient-refreshed'
  const save = page.getByRole('button', { name: '保存草稿', exact: true })
  await save.click()
  await expect(page.getByText('关联任务的自动填写来源已更新，请核对当前表单后重新保存。', { exact: true })).toBeVisible()
  await expect(page.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('105.00')
  await expect(accountName).toHaveValue('手工修改的收款人')
  await expect(bankCard).toHaveValue('6222 0000 0000 1199')
  expect(state.writes).toEqual([])
  await save.click()
  await expect(page).toHaveURL(new RegExp('/payment-requests/' + recordId + '$'))
  const create = state.writes.find(row => row.method === 'POST' && row.path === 'finance/payment-requests')!
  expect(create.body.details).toMatchObject({ payeeAccountName: '手工修改的收款人', payeeBankCard: '6222000000001199', payeeBankName: '手填银行' })
  expect(create.body.details).not.toHaveProperty('useSourceBondPaymentRecipient')
})

test('关联回填：保存前来源变化保留手填户名，刷新默认金额后要求再次保存', async ({ page }) => {
  const state = await fixture(page, 'COMMISSION_COLLECTION', true)
  await installFinanceDocumentUpload(page, {onUploaded: (_, result) => {state.records[0].attachmentIds.push(result.attachmentId); state.records[0].version = result.businessVersion}})
  state.task.sourceDefaultsRevision = 'commission-source-old'
  await page.goto('/#/finance/income-registrations/new?taskId=' + taskId)
  const form = page.locator('.brand-task-finance-form')
  const remitter = form.getByRole('textbox', { name: /汇款账户户名$/ })
  const amount = form.getByRole('spinbutton', { name: '协作登记金额' })
  await expect(amount).toHaveValue('1234.00')
  await remitter.fill('经办已核对户名')
  state.task.sourceDefaultsRevision = 'commission-source-new'
  state.task.receiptDefaults = { ...state.task.receiptDefaults!, amount: 960, remitterName: '来源新户名' }
  const save = form.getByRole('button', { name: '保存草稿', exact: true })
  await save.click()
  await expect(page.getByText('关联任务的自动填写来源已更新，请核对当前表单后重新保存。', { exact: true })).toBeVisible()
  await expect(remitter).toHaveValue('经办已核对户名')
  await expect(amount).toHaveValue('960.00')
  expect(state.writes).toHaveLength(0)
  await save.click()
  await expect(page).toHaveURL(new RegExp('/income-registrations/' + recordId + '$'))
  expect(state.writes[0].body).toMatchObject({ amount: 960, details: { remitterName: '经办已核对户名', sourceDefaultsRevision: 'commission-source-new' } })
})

test('关联回填：服务端写入时发现来源变化，恢复最新默认值并保留手填户名', async ({ page }) => {
  const state = await fixture(page, 'COMMISSION_COLLECTION', true)
  await installFinanceDocumentUpload(page, {onUploaded: (_, result) => {state.records[0].attachmentIds.push(result.attachmentId); state.records[0].version = result.businessVersion}})
  state.task.sourceDefaultsRevision = 'commission-source-first'
  let attempts = 0
  await page.route(url => url.pathname === '/api/internal/finance/income-records', route => {
    if (route.request().method() !== 'POST' || ++attempts > 1) return route.fallback()
    state.task.sourceDefaultsRevision = 'commission-source-next'
    state.task.receiptDefaults = { ...state.task.receiptDefaults!, amount: 1110 }
    return route.fulfill({ status: 409, json: { code: 'STATE_CONFLICT', message: '关联任务的自动填写来源已变化，请刷新后重新核对' } })
  })
  await page.goto('/#/finance/income-registrations/new?taskId=' + taskId)
  const form = page.locator('.brand-task-finance-form')
  const remitter = form.getByRole('textbox', { name: /汇款账户户名$/ })
  await remitter.fill('经办核对后户名')
  const save = form.getByRole('button', { name: '保存草稿', exact: true })
  await save.click()
  await expect(page.getByText('关联任务的自动填写来源已更新，请核对当前表单后重新保存。', { exact: true })).toBeVisible()
  await expect(remitter).toHaveValue('经办核对后户名')
  await expect(form.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('1110.00')
  expect(state.writes).toHaveLength(0)
  await save.click()
  await expect(page).toHaveURL(new RegExp('/income-registrations/' + recordId + '$'))
  expect(state.writes[0].body.details).toMatchObject({ sourceDefaultsRevision: 'commission-source-next', remitterName: '经办核对后户名' })
})

test('关联回填：手动重录同名和主动清空都通过任务切换保留', async ({ page }) => {
  const state = await fixture(page, 'COMMISSION_COLLECTION', true)
  await installFinanceDocumentUpload(page, {onUploaded: (_, result) => {state.records[0].attachmentIds.push(result.attachmentId); state.records[0].version = result.businessVersion}})
  state.taskTotal = 1
  await page.goto('/#/finance/income-registrations/new?taskId=' + taskId)
  const remitter = page.getByRole('textbox', { name: /汇款账户户名$/ })
  await expect(remitter).toHaveValue('来源汇款账户户名')
  await remitter.fill('重新核对')
  await remitter.fill('来源汇款账户户名')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '清除', exact: true }).click()
  await expect(remitter).toHaveValue('来源汇款账户户名')
  await remitter.clear()
  await associateSourceTask(page)
  await expect(page.locator('.brand-task-finance-form')).toBeVisible()
  await expect(remitter).toHaveValue('')
  expect(state.writes).toHaveLength(0)
})

test('关联回填：保证金实际回收采用精确批次金额并固定原委托方', async ({ page }) => {
  const state = await fixture(page, 'BOND_REFUND', true)
  state.task.principalSubjectId = 'project-partner'
  state.task.refundablePrincipalAmount = 70
  state.task.sourceDefaultsRevision = 'refund-source'
  state.task.receiptDefaults = { financeCategoryCode: 'CURRENT_ACCOUNT', financeSubcategoryCode: 'CURRENT_ACCOUNT_01',
    remitterName: '退款凭证户名', amount: 65, principalAmount: 60, interestAmount: 5, accountReferenceId: accountId }
  await page.goto('/#/finance/income-registrations/new?taskId=' + taskId)
  const form = page.locator('.brand-task-finance-form')
  await expect(form.getByTestId('brand-refundable-principal')).toHaveText('剩余可退本金 ¥70.00')
  await expect(form.getByRole('textbox', { name: /汇款账户户名/ })).toHaveValue('退款凭证户名')
  await expect(form.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('65.00')
  await expect(form.getByRole('spinbutton', { name: '回收利息' })).toHaveValue('5.00')
  const principal = form.locator('[data-validation-field="principalId"]')
  await expect(principal).toContainText('项目合作单位')
  await expect(principal.getByRole('combobox')).toBeDisabled()
  await form.getByRole('spinbutton', { name: '协作登记金额' }).fill('85')
  await form.getByRole('button', { name: '保存并提交' }).click()
  await expect(form.getByText('回收本金不能超过原支付剩余可退本金')).toBeVisible()
  expect(state.writes).toHaveLength(0)
})

test('关联回填：来源未提供品牌账户和回收批次时保留空输入', async ({ page }) => {
  const state = await fixture(page, 'BOND_REFUND', true)
  state.task.refundablePrincipalAmount = 100
  state.task.accountDefaultIssue = '原退款资料未指定本方收款账户，请按回单选择。'
  await page.goto('/#/finance/income-registrations/new?taskId=' + taskId)
  const form = page.locator('.brand-task-finance-form')
  await expect(form.getByText(state.task.accountDefaultIssue, { exact: true })).toBeVisible()
  await expect(form.getByLabel('收款账户户名', { exact: true })).toHaveValue('')
  await expect(form.getByRole('textbox', { name: /汇款账户户名/ })).toHaveValue('')
  await expect(form.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('0.00')
  expect(state.writes).toHaveLength(0)
})

test('保证金回收默认原付款银行卡，可按回单改选并保存', async ({ page }) => {
  const state = await fixture(page, 'BOND_REFUND', true)
  state.task.refundablePrincipalAmount = 100
  state.task.receiptDefaults = { financeCategoryCode: 'CURRENT_ACCOUNT', financeSubcategoryCode: 'CURRENT_ACCOUNT_01',
    remitterName: '退款单位', amount: 65, accountReferenceId: accountId }
  await page.route(url => url.pathname === '/api/internal/finance/bank-accounts', route => route.fulfill({ json: [
    { accountReferenceId: 'refund-account', accountName: '回单实际账户', bankName: '测试银行', maskedAccountNumber: '****8899', accountAttribute: 'GENERAL', status: 'ACTIVE' },
    { accountReferenceId: accountId, accountName: '原保证金付款户', bankName: '测试银行', maskedAccountNumber: '****1234', accountAttribute: 'BASIC', status: 'ACTIVE' },
  ] }))
  await page.goto('/#/finance/income-registrations/new?taskId=' + taskId)
  const form = page.locator('.brand-task-finance-form')
  const accountName = form.getByLabel('收款账户户名', { exact: true })
  await expect(accountName).toHaveValue('原保证金付款户')
  await expect(form.getByText('已带入原保证金付款银行卡，如实际到账账号不同，请按回单更换。')).toBeVisible()
  await form.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '协作本方账户' }) }).click()
  await page.getByRole('option', { name: /回单实际账户/ }).click()
  await expect(accountName).toHaveValue('回单实际账户')
  await expect(form.getByLabel('收款银行卡号', { exact: true })).toHaveValue('****8899')
  await form.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/income-registrations/${recordId}$`))
  expect(state.writes[0].body).toMatchObject({ taskId, details: { accountReferenceId: 'refund-account' } })
  await page.goto(`/#/finance/income-registrations/${recordId}/edit`)
  await expect(accountName).toHaveValue('回单实际账户')
})

test('关联回填：没有原保证金请款时不采用任务额度或唯一品牌公户', async ({ page }) => {
  const state = await fixture(page, 'BOND_PAYMENT', true)
  state.task.paymentAmount = null
  state.task.accountDefaultIssue = '原请款未指定本方付款账户，请人工选择。'
  state.task.bondPaymentRecipientDefaultIssue = '原请款暂无可信收款账户，请核对后填写。'
  await page.goto('/#/finance/payment-requests/new?taskId=' + taskId)
  const form = page.locator('.brand-task-finance-form')
  await expect(form.getByText(state.task.accountDefaultIssue)).toBeVisible()
  await expect(form.getByLabel('付款账户户名', { exact: true })).toHaveValue('')
  await expect(form.getByText(state.task.bondPaymentRecipientDefaultIssue)).toBeVisible()
  await expect(form.getByRole('textbox', { name: /收款账户户名/ })).toHaveValue('')
  await expect(form.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('0.00')
  expect(state.writes).toHaveLength(0)
})

for (const available of [true, false]) test(`实际付款确认仅用单据候选预选已存的付款账户引用（${available ? '有效' : '无效'}）`, async ({ page }) => {
  const state = await fixture(page, 'BOND_PAYMENT', true)
  state.duties = ['FINANCE']
  state.records.push({ id: recordId, kind: 'PAYMENT', typeCode: 'BID_BOND', status: 'AWAITING_PAYMENT',
    taskId, sourceType: 'TASK_ASSISTANCE', requestedAmount: 100, subjectName: '测试品牌', allowedActions: ['READ', 'PAYMENT_CONFIRM'],
    details: { paymentAccountReferenceId: accountId }, attachmentIds: [], version: 0 })
  if (!available) {
    await page.route(url => url.pathname.endsWith('/confirmation-bank-accounts'), route => route.fulfill({ json: [
      { accountReferenceId: accountId, accountName: '失效的原登记户', bankName: '测试银行', maskedAccountNumber: '****1234', accountAttribute: 'BASIC', status: 'INACTIVE' },
      { accountReferenceId: 'another-account', accountName: '另一个有效公户', bankName: '测试银行', maskedAccountNumber: '****3344', accountAttribute: 'GENERAL', status: 'ACTIVE' },
    ] }))
  }
  await page.goto('/#/finance/payment-requests/' + recordId)
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '付款确认', exact: true }).click()
  const confirmation = page.getByRole('dialog', { name: '确认实际付款' })
  if (available) {
    await expect(confirmation.getByLabel('实际收付账户资料')).toContainText('品牌公户')
    expect(state.reads.some(url => url.pathname.endsWith('/confirmation-bank-accounts'))).toBe(true)
  } else {
    await expect(confirmation.getByText('原账户已不可用，请重新选择有效账户。')).toBeVisible()
    await expect(confirmation.getByLabel('实际收付账户资料')).toHaveCount(0)
  }
  expect(state.writes).toHaveLength(0)
})

test('关联回填：保留手填户名和普通科目，任务科目固定，空来源时不猜测户名', async ({ page }) => {
  const state = await fixture(page, 'COMMISSION_COLLECTION')
  state.taskTotal = 1
  await page.goto('/#/finance/income-registrations/new')
  await page.getByRole('textbox', { name: /汇款账户户名$/ }).fill('经办核对后的汇款账户')
  await chooseFinanceSubjects(page)
  await associateSourceTask(page)
  await expect(page.getByRole('textbox', { name: /汇款账户户名$/ })).toHaveValue('经办核对后的汇款账户')
  await expectFixedFinanceSubject(page, '一级', '投标委托金')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '清除', exact: true }).click()
  await expect(page.locator('[data-validation-field="financeCategory"]')).toContainText('主营收入')
  state.task.receiptDefaults = null
  await associateSourceTask(page)
  await page.reload()
  await expect(page.getByRole('textbox', { name: /汇款账户户名$/ })).toHaveValue('')
  await expect(page.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('0.00')
  await expect(page.locator('[data-validation-field="financeSubcategory"]')).toContainText('投标委托金收入')
})

test('关联回填：字典延迟返回后补齐科目，移除关联清除自动字段并保留手改户名', async ({ page }) => {
  await fixture(page, 'COMMISSION_COLLECTION')
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/internal/finance/reference-data', async route => { await pending; await route.fallback() })
  await page.goto(`/#/finance/income-registrations/new?taskId=${taskId}`)
  try {
    await expect(page.getByRole('textbox', { name: /汇款账户户名$/ })).toHaveValue('来源汇款账户户名')
  } finally { release() }
  await expect(page.locator('[data-validation-field="financeSubcategory"]')).toContainText('投标委托金收入')
  await page.getByRole('textbox', { name: /汇款账户户名$/ }).fill('手动更正户名')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '清除', exact: true }).click()
  await expect(page).not.toHaveURL(/taskId=/)
  await expect(page.getByRole('textbox', { name: /汇款账户户名$/ })).toHaveValue('手动更正户名')
  await expect(page.locator('[data-validation-field="financeCategory"]')).not.toContainText('投标委托金')
})

test('关联回填：更换任务清除旧任务默认值并采用新来源', async ({ page }) => {
  const state = await fixture(page, 'COMMISSION_COLLECTION')
  state.taskTotal = 1
  await page.goto(`/#/finance/income-registrations/new?taskId=${taskId}`)
  await expect(page.getByRole('textbox', { name: /汇款账户户名$/ })).toHaveValue('来源汇款账户户名')
  const replacement = 'ab000000-0000-0000-0000-000000000002'
  state.task.sourceIdentity.taskId = replacement
  state.task.receiptDefaults = { financeCategoryCode: 'BID_COMMISSION', financeSubcategoryCode: 'BID_COMMISSION_INCOME', remitterName: '另一任务汇款账户' }
  state.primaryNodes = [{ taskId: replacement, taskNumber: 'XB-002', taskName: state.task.taskName, status: 'IN_PROGRESS', version: 3 }]
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '更换', exact: true }).click()
  await page.getByRole('dialog', { name: '选择一级任务', exact: true }).getByRole('button', { name: '查看并选择', exact: true }).first().click()
  const picker = page.getByRole('dialog', { name: '选择财务关联节点', exact: true })
  await picker.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  await picker.getByRole('button', { name: '关联此任务', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`taskId=${replacement}`))
  await expect(page.getByRole('textbox', { name: /汇款账户户名$/ })).toHaveValue('另一任务汇款账户')
  await expectFixedFinanceSubject(page, '一级', '投标委托金')
})

test('契约：建单按所选一级查询财务节点，相关单据包含草稿与在途且仅本任务', async ({ page }) => {
  const state = await fixture(page)
  state.taskTotal = 1
  state.records.push(
    { id: 'draft-1', taskId, kind: 'PAYMENT', requestedAmount: 10, status: 'DRAFT', applicantName: '草稿记录人', subjectName: '当前品牌', allowedActions: ['READ'], details: {} },
    { id: 'review-1', taskId, kind: 'PAYMENT', requestedAmount: 20, status: 'SUPERVISOR_REVIEW', applicantName: '审核记录人', subjectName: '当前品牌', allowedActions: ['READ'], details: {} },
    { id: 'complete-1', taskId, kind: 'PAYMENT', requestedAmount: 30, status: 'COMPLETED', applicantName: '完成记录人', subjectName: '当前品牌', allowedActions: ['READ'], details: {} },
    { id: 'unrelated-1', taskId: 'other-task', kind: 'PAYMENT', requestedAmount: 40, status: 'COMPLETED', applicantName: '其他任务记录人', subjectName: '当前品牌', allowedActions: ['READ'], details: {} },
  )
  await page.goto('/#/finance/payment-requests/new')
  const picker = await openSourceNodes(page)
  const query = state.reads.filter(url => url.pathname.endsWith('/task-assistance/tasks')).at(-1)!
  expect(Object.fromEntries(query.searchParams)).toMatchObject({ primaryTaskTypeCode: 'TENDER', primaryTaskId: 'primary-1', financeKind: 'PAYMENT', page: '1', pageSize: '20' })
  await picker.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  await picker.getByRole('button', { name: '当前节点的本方相关请款单据', exact: true }).click()
  const records = picker.getByTestId('brand-task-picker-records')
  await expect(records).toContainText('草稿记录人')
  await expect(records).toContainText('审核记录人')
  await expect(records).toContainText('完成记录人')
  await expect(records).not.toContainText('其他任务记录人')
  await expect(records).toContainText('草稿')
  await expect(records).toContainText('已完成')
  expect(state.writes).toEqual([])
})

for (const [taskType, financeType, resource, typeName] of [
  ['BOND_PAYMENT', 'BID_BOND', 'payment-requests', '保证金代付'],
  ['BOND_REFUND', 'BID_BOND_RETURN', 'income-records', '保证金回收'],
  ['COMMISSION_COLLECTION', 'BID_COMMISSION_INCOME', 'income-records', '委托金代收'],
] as const) {
  test(`契约：${taskType}从获准原任务保存，修改保持来源与财务类型`, async ({ page }) => {
    const state = await fixture(page, taskType)
    await page.route(url => url.pathname === '/api/internal/finance/bank-accounts', route => route.fulfill({ json: [
      { accountReferenceId: accountId, accountName: '品牌公户', bankName: '测试银行', maskedAccountNumber: '6222000000001234', accountAttribute: 'BASIC', status: 'ACTIVE' },
      { accountReferenceId: 'account-replacement', accountName: '更正账户', bankName: '测试银行', maskedAccountNumber: '6222000000008899', accountAttribute: 'GENERAL', status: 'ACTIVE' },
    ] }))
    const uiResource = resource === 'income-records' ? 'income-registrations' : resource
    await page.goto(`/#/finance/${uiResource}/new?taskId=${taskId}`)
    if (taskType === 'BOND_REFUND') {
      await expect(page.getByText('其中利息（元）', { exact: true })).toBeVisible()
      await expect(page.getByRole('spinbutton', { name: '回收利息' })).toBeVisible()
      await expect(page.getByRole('textbox', { name: '本金（元）' })).toBeVisible()
    }
    if (taskType === 'COMMISSION_COLLECTION') await expect(page.getByText('其中利息（元）', { exact: true })).toHaveCount(0)
    if (taskType === 'COMMISSION_COLLECTION') await expect(page.getByRole('textbox', { name: '本金（元）' })).toHaveCount(0)
    await fillSourceForm(page, taskType === 'BOND_PAYMENT')
    if (taskType === 'BOND_REFUND') await page.getByRole('spinbutton', { name: '回收利息' }).fill('5')
    await page.getByRole('button', { name: '保存草稿', exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`${uiResource}/${recordId}$`))
    const created = state.writes.find(item => item.method === 'POST' && item.path === `finance/${resource}`)!.body
    expect(created).toMatchObject({ taskId, typeCode: financeType, amount: 90, pendingClaim: false, details: { accountReferenceId: accountId, linkedTask: true } })
    if (taskType === 'BOND_PAYMENT') {
      expect(created.details).toMatchObject({
        payeeType: 'UNIT', payeeName: '业主单位', payeeCounterpartyCategory: 'CUSTOMER',
        payeeCounterpartyObjectId: 'customer-1', payeeCounterpartySubjectId: 'customer-subject',
        payeeAccountReferenceId: recipientAccountId, payeeAccountVersion: 4,
        payeeAccountName: '业主公户', payeeBankName: '业主开户行', payeeBankCard: '****5678',
      })
      expect(created.details.payeeBankCard).not.toBe('6222000000005678')
    }
    if (taskType === 'BOND_REFUND') expect(created.details).toMatchObject({ principalAmount: '85.00', interestAmount: '5.00' })
    const drawer = page.locator('.brand-finance-record-drawer')
    const typeField = drawer.locator('.finance-record-detail__field').filter({ has: page.locator('dt', { hasText: '业务来源类型' }) }).locator('dd')
    await expect(typeField).toHaveText(typeName)
    const createdEvent = drawer.locator('.finance-record-detail__events li').filter({ has: page.getByText('已创建', { exact: true }) })
    await expect(createdEvent.locator('p')).toHaveText(typeName)
    state.history.push(
      { eventType: 'CREATED', actorName: '品牌经办', occurredAt: '2026-10-30T10:01:00Z', detail: 'UNKNOWN_SOURCE_DETAIL' },
      { eventType: 'UPDATED', actorName: '品牌经办', occurredAt: '2026-10-30T10:02:00Z', detail: financeType },
    )
    await page.reload()
    await expect(typeField).toHaveText(typeName)
    await expect(createdEvent.locator('p')).toHaveText([typeName, '业务类型无法识别'])
    await expect(drawer.locator('.finance-record-detail__events li').filter({ has: page.getByText('已修改', { exact: true }) }).locator('p')).toHaveText(financeType)
    await page.goto(`/#/finance/${uiResource}/${recordId}/edit`)
    await page.getByRole('spinbutton', { name: '协作登记金额' }).fill('80')
    await expect(page.getByRole('combobox', { name: '协作本方账户' })).toBeEnabled()
    await page.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '协作本方账户' }) }).click()
    await page.getByRole('option', { name: '更正账户 · 测试银行 · ****8899 · 一般户', exact: true }).click()
    await page.getByRole('button', { name: '保存草稿', exact: true }).click()
    await expect.poll(() => state.writes.some(item => item.method === 'PATCH')).toBe(true)
    expect(state.writes.find(item => item.method === 'PATCH')!.body.record).toMatchObject({ taskId, typeCode: financeType, amount: 80, details: { accountReferenceId: 'account-replacement', paymentAccountReferenceId: 'account-replacement' } })
    if (taskType === 'BOND_PAYMENT') expect(state.writes.find(item => item.method === 'PATCH')!.body.record.details).toMatchObject({
      payeeAccountReferenceId: recipientAccountId, payeeAccountVersion: 4,
      payeeCounterpartyObjectId: 'customer-1', payeeBankCard: '****5678',
    })
  })
}

test('契约：普通日常登记按已保存类型展示，已知日常创建记录保持中文', async ({ page }) => {
  const state = await fixture(page)
  state.records.push({ id: recordId, kind: 'PAYMENT', typeCode: 'BID_BOND', requestedAmount: 90, subjectName: '当前测试品牌', status: 'COMPLETED', version: 2, attachmentIds: [], allowedActions: ['READ'], details: {} })
  state.history.push({ eventType: 'CREATED', actorName: '品牌经办', occurredAt: '2026-10-30T10:00:00Z', detail: 'BID_BOND' })
  await page.goto(`/#/finance/payment-requests/${recordId}`)
  const drawer = page.locator('.brand-finance-record-drawer')
  const typeField = drawer.locator('.finance-record-detail__field').filter({ has: page.locator('dt', { hasText: '业务来源类型' }) }).locator('dd')
  await expect(typeField).toHaveText('保证金代付')
  await expect(drawer.locator('.finance-record-detail__events li p')).toHaveText('保证金代付')
  state.records[0].typeCode = 'BRAND_PAYMENT'
  state.history[0].detail = 'BRAND_PAYMENT'
  await page.reload()
  await expect(typeField).toHaveText('品牌请款')
  await expect(drawer.locator('.finance-record-detail__events li p')).toHaveText('品牌请款')
})

test('契约：来源可暂存未完账户资料，提交须补齐；有资金事实的历史退回冻结字段', async ({ page }) => {
  const state = await fixture(page)
  await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
  await page.getByRole('spinbutton', { name: '协作登记金额' }).fill('90')
  const submit = page.getByRole('button', { name: '提交请款', exact: true })
  await expect(submit).toBeEnabled()
  await expect(page.locator('.brand-task-finance-form .el-form-item.is-error')).toHaveCount(0)
  await expect(page.getByTestId('finance-form-readiness')).toHaveCount(0)
  const ownPicker = page.locator('.el-select').filter({has:page.getByRole('combobox',{name:'协作本方账户',exact:true})})
  await ownPicker.click()
  await page.getByRole('option',{name:/品牌公户/}).click()
  await expect(ownPicker).toContainText('品牌公户')
  await ownPicker.hover()
  await ownPicker.locator('.el-select__clear').click()
  await submit.click()
  await expect(page.locator('.el-form-item.is-error').filter({has:page.getByRole('combobox',{name:'协作本方账户',exact:true})})).toContainText('账户')
  await expect(page.locator('[data-validation-field="payeeAccountName"]')).toHaveClass(/is-error/)
  await expect(page.locator('[data-validation-field="payeeBankCard"].is-error')).toBeVisible()
  expect(state.writes).toHaveLength(0)
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`payment-requests/${recordId}$`))
  expect(state.records[0].details.accountReferenceId).toBe('')
  Object.assign(state.records[0], { status: 'RETURNED', actualAmount: 90, occurredAt: '2026-10-30T10:00:00Z', allowedActions: ['READ', 'EDIT', 'ATTACH'] })
  await page.reload()
  await page.getByRole('button', { name: '修改登记', exact: true }).click()
  await expect(page.getByRole('combobox', { name: '协作本方账户' })).toBeDisabled()
  await expect(page.getByRole('spinbutton', { name: '协作登记金额' })).toBeDisabled()
  await expect(page.getByRole('radio', { name: '单位' })).toBeDisabled()
  await expect(page.getByRole('combobox', { name: '收款单位' })).toBeDisabled()
  await expect(page.getByLabel('请款说明（选填）')).toBeEnabled()
  await expect(page.getByText('已发生实际收付款，账户与金额快照保持冻结；补票和附件请从单据详情办理。')).toBeVisible()
})

test('契约：业务状态、跨类型地址和项目角色失效不提供新增，失败不回退模拟', async ({ page }) => {
  const state = await fixture(page)
  state.task.allowedActions = ['READ_SUMMARY']
  await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
  await expect(page.getByText('当前任务不满足此项财务登记条件。')).toBeVisible()
  state.task.allowedActions = ['READ_SUMMARY', 'CREATE_PAYMENT']
  await page.goto(`/#/finance/income-registrations/new?taskId=${taskId}`)
  await expect(page.getByText('当前任务不满足此项财务登记条件。')).toBeVisible()
  state.denied = true
  await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
  // 同一任务的缓存摘要可以跨登记方向复用；重载明确触发服务端撤权后的新读取。
  await page.reload()
  await expect(page.locator('.brand-task-finance-form').getByRole('alert').filter({ hasText: '当前品牌不是此项目的协作方' })).toBeVisible()
  await expect(page.getByText('本品牌获准协作')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '保存草稿', exact: true })).toBeDisabled()
  expect(state.writes).toHaveLength(0)
})

test('契约：保存前来源读取撤权与保存时项目角色失效均拒绝成功', async ({ page }) => {
  const state = await fixture(page)
  await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
  await fillSourceForm(page, true)
  state.denied = true
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.locator('.brand-finance-error').getByText('当前品牌不是此项目的协作方', { exact: true })).toBeVisible()
  expect(state.writes).toHaveLength(0)
  expect(state.records).toHaveLength(0)
  await expect(page).toHaveURL(/\/new\?taskId=/)
  await expect(page.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('90.00')

  // fresh GET 放行后，命令仍须处理服务端锁定读发现的角色变化。
  state.denied = false
  await page.route(url => url.pathname === '/api/internal/finance/payment-requests', async route => {
    if (route.request().method() !== 'POST') return route.fallback()
    state.writes.push({ path: 'finance/payment-requests', method: 'POST', body: route.request().postDataJSON() })
    return route.fulfill({ status: 403, json: { message: '当前项目角色不允许此协作动作' } })
  })
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.locator('.brand-finance-error').getByText('当前项目角色不允许此协作动作', { exact: true })).toBeVisible()
  expect(state.writes).toHaveLength(1)
  expect(state.writes[0]).toMatchObject({ path: 'finance/payment-requests', method: 'POST', body: { taskId, typeCode: 'BID_BOND', amount: 90 } })
  expect(state.records).toHaveLength(0)
  await expect(page).toHaveURL(/\/new\?taskId=/)
})

test('契约：收款上传失败保留已存草稿，重试修改同单且使用最新版本提交', async ({ page }) => {
  const state = await fixture(page, 'COMMISSION_COLLECTION')
  const uploadState = { failure: { status:500, message:'回单上传失败，请重试' } as {status:number;message:string} | undefined,
    onUploaded: (_metadata: unknown, result: {attachmentId:string;businessVersion:number}) => {
      state.records[0].attachmentIds.push(result.attachmentId)
      state.records[0].version = result.businessVersion
    } }
  await installFinanceDocumentUpload(page, uploadState)
  await page.goto(`/#/finance/income-registrations/new?taskId=${taskId}`)
  await fillSourceForm(page, false)
  await selectFinanceReceiptFile(page, { name: '到账回单.pdf', mimeType: 'application/pdf', buffer: Buffer.from('fixture') })
  await page.getByRole('button', { name: '保存并提交' }).click()
  await expect(page).toHaveURL(new RegExp(`${recordId}/edit$`))
  await expect(page.getByText('回单上传失败，请重试')).toBeVisible()
  expect(state.writes.filter(item => item.path.endsWith('/submit'))).toHaveLength(0)
  uploadState.failure = undefined
  await selectFinanceReceiptFile(page, { name: '到账回单.pdf', mimeType: 'application/pdf', buffer: Buffer.from('fixture') })
  await page.getByRole('button', { name: '保存并提交' }).click()
  await expect(page).toHaveURL(new RegExp(`${recordId}$`))
  expect(state.records).toHaveLength(1)
  expect(state.writes.find(item => item.path.endsWith('/submit'))!.body.version).toBe(2)
})

test('契约：本方银行卡掩码可用于任务收款，提交仅携带稳定账户引用', async ({ page }) => {
  const state = await fixture(page, 'COMMISSION_COLLECTION', true)
  await installFinanceDocumentUpload(page, {onUploaded: (_, result) => {state.records[0].attachmentIds.push(result.attachmentId); state.records[0].version = result.businessVersion}})
  await page.goto(`/#/finance/income-registrations/new?taskId=${taskId}`)
  await expect(page.getByTestId('shared-income-registration-form')).toBeVisible()
  await fillSourceForm(page, false, '品牌公户 · 测试银行 · ****1234 · 基本户')
  await selectFinanceReceiptFile(page, { name: '到账回单.pdf', mimeType: 'application/pdf', buffer: Buffer.from('fixture') })
  await expect(page.getByRole('button', { name: '保存并提交' })).toBeEnabled()
  await page.getByRole('button', { name: '保存并提交' }).click()
  await expect(page).toHaveURL(new RegExp(`income-registrations/${recordId}$`))
  const created = state.writes.find(item => item.method === 'POST' && item.path === 'finance/income-records')!.body
  expect(created.details).toMatchObject({ accountReferenceId: accountId, linkedTask: true })
  expect(created.details).not.toHaveProperty('accountNumber')
  expect(created.details).not.toHaveProperty('maskedAccountNumber')
})

test('契约：已记录实收的品牌任务收款冻结金额但仍允许更正说明', async ({ page }) => {
  const state = await fixture(page, 'COMMISSION_COLLECTION')
  state.records.push({
    id: recordId, taskId, sourceType: 'TASK_ASSISTANCE', kind: 'INCOME', typeCode: 'BID_COMMISSION_INCOME',
    requestedAmount: 90, actualAmount: 90, occurredAt: '2026-11-06T10:00:00Z', subjectName: '当前测试品牌',
    status: 'RETURNED', version: 3, attachmentIds: ['proof-1'], allowedActions: ['READ', 'EDIT', 'ATTACH'],
    details: { accountReferenceId: accountId, principalAmount: '90.00', interestAmount: '0.00', remark: '原到账说明', linkedTask: true },
  })
  await page.goto(`/#/finance/income-registrations/${recordId}/edit`)
  await expect(page.getByTestId('shared-income-registration-form')).toBeVisible()
  await expect(page.getByRole('textbox', { name: /到账总额/ })).toHaveAttribute('readonly')
  await expect(page.getByRole('textbox', { name: '任务收款金额', exact: true })).toHaveAttribute('readonly')
  await expect(page.getByRole('spinbutton', { name: '任务收款金额', exact: true })).toHaveCount(0)
  await expect(page.getByLabel('说明')).not.toHaveAttribute('readonly')
})

test('契约：品牌账户维护完整账号及私人类型，持有人必填且不发送部门', async ({ page }) => {
  const state = await fixture(page)
  await page.goto('/#/account-sets')
  await page.getByRole('button', { name: '新增银行账户' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('.el-form-item').filter({ hasText: '账户名称' }).getByRole('textbox').fill('品牌备用金')
  await dialog.locator('.el-form-item').filter({ hasText: '开户银行' }).getByRole('textbox').fill('备用金银行')
  await page.getByLabel('完整银行账号').fill('6222000000009999')
  await page.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '本方账户类型' }) }).click()
  await page.locator('.el-select-dropdown:visible').getByText('私人备用金账户', { exact: true }).click()
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await expect(dialog.locator('[data-validation-field="accountHolder"]')).toHaveClass(/is-error/)
  await page.getByLabel('私人账户持有人', { exact: true }).fill('测试持有人')
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.writes.find(item => item.path === 'finance/bank-accounts')!.body).toMatchObject({ maskedAccountNumber: '6222000000009999', accountAttribute: 'PRIVATE_RESERVE', accountHolder: '测试持有人' })
})

test('契约：品牌财务确认原任务代付只提交本方资金，不读取或分配日常往来', async ({ page }) => {
  const state = await fixture(page)
  state.duties.push('FINANCE')
  state.records.push({ id: recordId, taskId, sourceType: 'TASK_ASSISTANCE', kind: 'PAYMENT', typeCode: 'BID_BOND', requestedAmount: 90, subjectName: '当前测试品牌', status: 'AWAITING_PAYMENT', version: 2, attachmentIds: ['proof-1'], allowedActions: ['READ', 'PAYMENT_CONFIRM'], details: { paymentAccountReferenceId: accountId, payeeAccountAttribute: 'BASIC' } })
  await page.goto(`/#/finance/payment-requests/${recordId}`)
  await page.locator('.el-drawer').getByRole('button', { name: '付款确认', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认实际付款' })
  await expect(dialog.getByRole('button', { name: '确认付款', exact: true })).toBeEnabled()
  await expect(dialog.getByText('其他账户', { exact: true })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: '添加往来责任' })).toHaveCount(0)
  await dialog.getByRole('button', { name: '确认付款', exact: true }).click()
  await expect(dialog).toBeHidden()
  const confirm = state.writes.find(item => item.path.endsWith('/confirm'))!.body
  expect(confirm).toMatchObject({ version: 2, amount: 90, accountReferenceId: accountId, accountSource: 'OWN', obligationAllocations: [], evidenceAttachmentIds: ['proof-1'] })
  expect(confirm.bankTransactions).toHaveLength(1)
  expect(state.reads.some(url => url.pathname.endsWith('/finance/obligations'))).toBe(false)
  expect(state.records[0].status).toBe('COMPLETED')
})

for (const duplicate of [false, true]) {
  test(`契约：财务列表${duplicate ? '拒绝重复分页且隐藏部分结果' : '加载后续分页而不遗漏授权记录'}`, async ({ page }) => {
    await fixture(page)
    const pages: string[] = []
    await page.route(url => url.pathname === '/api/internal/finance/payment-requests', route => {
      const number = Number(new URL(route.request().url()).searchParams.get('page') || 1)
      pages.push(String(number))
      return route.fulfill({ json: { items: [{ id: `分批单据-${duplicate ? 1 : number}`, kind: 'PAYMENT', status: 'COMPLETED', requestedAmount: 100, subjectName: '当前测试品牌', allowedActions: ['READ'], version: 0 }], page: number, pageSize: 1, total: 2 } })
    })
    await page.goto('/#/finance/payment-requests')
    if (duplicate) {
      await expect(page.getByText('财务记录已变化，请刷新后重试。')).toBeVisible()
      await expect(page.getByText('分批单据-1', { exact: true })).toHaveCount(0)
    } else {
      await expect(page.getByRole('button', { name: '分批单据-1', exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: '分批单据-2', exact: true })).toBeVisible()
    }
    expect(pages).toEqual(['1', '2'])
  })
}

test('契约：原任务形成的主体往来有中文类型且可按核算主体筛选', async ({ page }) => {
  await fixture(page)
  const queries: URL[] = []
  const counterparty = { counterpartyKind: 'SUBJECT', counterpartyId: 'tender-subject', counterpartyName: '投标核算主体', counterpartyType: 'INTERNAL_DEPARTMENT' }
  await page.route(url => url.pathname === '/api/internal/finance/reference-data', route => route.fulfill({ json: { dictionaries: [], paymentRequestCategories: [] } }))
  await page.route(url => url.pathname === '/api/internal/finance/obligations', route => {
    const request = route.request(), url = new URL(request.url())
    queries.push(url)
    expect(request.headers()['x-jindian-business-department-id']).toBe(brandDepartmentId)
    expect(url.searchParams.has('subjectId')).toBe(false)
    expect(url.searchParams.has('departmentId')).toBe(false)
    return route.fulfill({ json: {
      page: { items: [{ obligation: { id: 'obligation-source', subjectId: 'brand-subject', departmentId: null, counterpartyKind: 'SUBJECT', counterpartyId: 'tender-subject', direction: 'INCOME', amount: 100, remainingAmount: 100, state: 'OPEN', writeOffReason: null, successorId: null, version: 0, createdAt: '2026-10-30T10:00:00Z' }, taskId, taskName: '本品牌获准协作', projectName: '接口返回的工程项目', subjectName: '当前测试品牌', counterpartyName: counterparty.counterpartyName, counterpartyType: counterparty.counterpartyType, sourceRecordId: recordId, subjectDisplay: partyDisplayFixture('SUBJECT','brand-subject','当前测试品牌'), counterpartyDisplay: partyDisplayFixture('SUBJECT','tender-subject','投标核算主体') }], page: 1, pageSize: 10, total: 1 },
      summary: { total: 1, receivable: 100, payable: 0, openAmount: 100, settledAmount: 0, openReceivable: 100, openPayable: 0, byCounterparty: [{ ...counterparty, receivable: 100, payable: 0, openAmount: 100, openReceivable: 100, openPayable: 0 }] },
      subjects: [{ subjectId: 'brand-subject', subjectName: '当前测试品牌' }], counterparties: [counterparty],
    } })
  })
  await page.goto('/#/finance/ledger?view=obligations')
  await expect(page.locator('.ledger-counterparty-summary').getByRole('row').filter({hasText:'投标核算主体'})).toContainText('部门核算主体')
  expect(queries[0].searchParams.get('sections')).toBe('items,summary,options')
  await page.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '往来主体', exact: true }) }).click()
  await page.getByRole('option', { name: '投标核算主体（部门核算主体）', exact: true }).click()
  await page.getByRole('button', { name: '查询', exact: true }).click()
  await expect.poll(() => queries.some(url => url.searchParams.get('counterpartyKind') === 'SUBJECT' && url.searchParams.get('counterpartyId') === 'tender-subject')).toBe(true)
  await expect(page.getByRole('row').filter({hasText:'本品牌获准协作'})).toContainText('投标核算主体')
})


test('主营已完成但服务端仍允许本方登记时，不额外拦截或推进主营', async ({ page }) => {
  const state = await fixture(page)
  state.task.taskStatus = 'COMPLETED'
  state.task.handlingStatus = 'PENDING'
  await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
  await expect(page.getByTestId('shared-payment-request-form')).toBeVisible()
  await fillSourceForm(page, true)
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/payment-requests/${recordId}$`))
  expect(state.writes.every(row => row.path.startsWith('finance/'))).toBe(true)
  expect(state.task.taskStatus).toBe('COMPLETED')
  expect(state.task.handlingStatus).toBe('PENDING')
})


test('品牌任务请收款复用完整申请信息和任务明细，桌面展开且窄屏不溢出', async ({ page }) => {
  await fixture(page)
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
  const form = page.locator('.brand-task-finance-form')
  await expect(form.getByText('01 申请信息', { exact: true })).toBeVisible()
  await expect(form.getByText('品牌主体', { exact: true })).toBeVisible()
  const fees = form.getByTestId('shared-payment-fee-editor')
  await expect(fees.getByRole('columnheader', { name: '一级任务', exact: true })).toBeVisible()
  await expect(fees.getByRole('columnheader', { name: '二级任务', exact: true })).toBeVisible()
  await expect(fees.getByRole('cell').filter({ hasText: '本品牌获准协作' })).toBeVisible()
  await expect(fees.locator('input[readonly]')).toHaveValue('接口返回的工程项目')
  await expect(fees.locator('input[readonly]')).toBeDisabled()
  await expect(form.getByRole('columnheader', { name: '项目名称', exact: true })).toBeVisible()
  expect((await form.boundingBox())!.width).toBeGreaterThan(1000)
  await page.screenshot({ path: 'test-results/internal/brand-task-payment-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(form.getByRole('button', { name: '保存草稿', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})


test('品牌任务委托映射只预填，手选参与方保存、编辑和刷新均不被覆盖', async ({ page }) => {
  const state = await fixture(page)
  await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
  const principal = page.locator('.el-form-item').filter({ has: page.locator('label', { hasText: /^委托方$/ }) }).locator('.el-select')
  await expect(principal).toContainText('投标部门')
  await principal.click()
  await page.getByRole('option', { name: '项目合作单位', exact: true }).click()
  await fillSourceForm(page, true)
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/payment-requests/${recordId}$`))
  expect(state.writes.find(row => row.method === 'POST' && row.path === 'finance/payment-requests')!.body.details).toMatchObject({ principalSubjectId: 'project-partner', agentSubjectId: 'brand-subject' })
  await page.goto(`/#/finance/payment-requests/${recordId}/edit`)
  await expect(principal).toContainText('项目合作单位')
  await page.reload()
  await expect(principal).toContainText('项目合作单位')
  await page.screenshot({ path: 'test-results/internal/brand-task-delegation-desktop.png', fullPage: true })
})

test('品牌任务可委托非项目原品牌的有效主体，无需本方付款账户且保存后保持选择', async ({ page }) => {
  const state = await fixture(page)
  state.task.delegationParties!.push({ subjectId: 'other-active-brand', name: '非项目原品牌的有效公司' })
  await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
  await fillSourceForm(page, true)
  await page.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '付款责任方式', exact: true }) }).click()
  await page.getByRole('option', { name: '委托他方付款', exact: true }).click()
  await page.locator('.el-form-item').filter({ has: page.locator('label', { hasText: /^受托方$/ }) }).locator('.el-select').click()
  await page.getByRole('option', { name: '非项目原品牌的有效公司', exact: true }).click()
  await expect(page.getByRole('combobox', { name: '协作本方账户' })).toHaveCount(0)
  await expect(page.getByText('委托他方付款：主管审核后由原发起人确认委托完成，本方不做财务付款确认。确认成功后按实际委托关系建立正式往来。')).toBeVisible()
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/payment-requests/${recordId}$`))
  expect(state.writes.find(row => row.path === 'finance/payment-requests')!.body.details).toMatchObject({
    principalSubjectId: 'brand-subject', agentSubjectId: 'other-active-brand', accountReferenceId: '', paymentAccountReferenceId: '',
  })
  await page.goto(`/#/finance/payment-requests/${recordId}/edit`)
  await expect(page.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '付款责任方式', exact: true }) })).toContainText('委托他方付款')
  await expect(page.locator('.el-form-item').filter({ has: page.locator('label', { hasText: /^受托方$/ }) })).toContainText('非项目原品牌的有效公司')
  await expect(page.getByRole('combobox', { name: '协作本方账户' })).toHaveCount(0)
})

test('请款任务选择同时读取授权监理一级任务，绑定只保存本方财务', async ({ page }) => {
  const state = await fixture(page, 'SUPERVISION_PERFORMANCE_BOND_PAYMENT')
  state.taskTotal = 1
  await page.goto('/#/finance/payment-requests/new')
  await associateSourceTask(page)
  await expect(page.locator('.brand-task-finance-form')).toBeVisible()
  await fillSourceForm(page, true)
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/payment-requests/${recordId}$`))
  expect(state.reads.some(url => url.pathname.endsWith('/task-assistance/tasks') && url.searchParams.get('primaryTaskTypeCode') === 'SUPERVISION' && url.searchParams.get('primaryTaskId') === 'primary-1' && url.searchParams.get('financeKind') === 'PAYMENT')).toBe(true)
  expect(state.writes.every(row => row.path.startsWith('finance/'))).toBe(true)
  expect(state.writes[0].body).toMatchObject({ taskId, typeCode: 'PAYMENT_REQUEST' })
})

test('品牌任务先票后款沿公共附件序列保存，申请票据标记为INVOICE', async ({ page }) => {
  const state = await fixture(page)
  const { uploads } = await installFinanceDocumentUpload(page, {onUploaded: (_, result) => {
    state.records[0].attachmentIds.push(result.attachmentId)
    state.records[0].version = result.businessVersion
  }})
  await page.goto(`/#/finance/payment-requests/new?taskId=${taskId}`)
  await fillSourceForm(page, true)
  await page.locator('.el-form-item').filter({ hasText: '票据办理方式' }).locator('.el-select').click()
  await page.getByRole('option', { name: '先票后款', exact: true }).click()
  const submit = page.getByRole('button', { name: '提交请款', exact: true })
  await expect(submit).toBeEnabled()
  await submit.click()
  await expect(page.locator('.finance-registration-attachments[data-validation-error="true"]')).toContainText('先票后款须上传申请票据')
  expect(state.writes).toHaveLength(0)
  await selectFinanceReceiptFile(page, { name: '申请票据.pdf', mimeType: 'application/pdf', buffer: Buffer.from('invoice') })
  await expect(page.locator('[data-validation-error="true"]')).toHaveCount(0)
  await submit.click()
  await expect(page).toHaveURL(new RegExp(`/payment-requests/${recordId}$`))
  expect(state.writes.find(row => row.path === 'finance/payment-requests' && row.method === 'POST')!.body.invoiceMode).toBe('INVOICE_FIRST')
  expect(uploads.map(upload => upload.metadata.businessLink.usageType)).toEqual(['INVOICE'])
})

test('品牌任务收款展示汇款户名与账户快照，并按输入保存', async ({ page }) => {
  const state = await fixture(page, 'COMMISSION_COLLECTION')
  await page.goto(`/#/finance/income-registrations/new?taskId=${taskId}`)
  const remitter = page.locator('.el-form-item').filter({ hasText: '汇款账户户名' }).locator('input')
  await expect(remitter).toHaveValue('来源汇款账户户名')
  await remitter.fill('实际汇款单位')
  await fillSourceForm(page, false)
  await expect(page.locator('.el-form-item').filter({ hasText: /^收款账户户名/ }).locator('input')).toHaveValue('品牌公户')
  await expect(page.locator('.el-form-item').filter({ hasText: /^收款账户户名/ }).locator('input')).toBeDisabled()
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/income-registrations/${recordId}$`))
  expect(state.writes.find(row => row.path === 'finance/income-records' && row.method === 'POST')!.body.details.remitterName).toBe('实际汇款单位')
})

test('品牌任务退款点击提交后就地标红汇款户名及回单，原委托方冻结', async ({ page }) => {
  const state = await fixture(page, 'BOND_REFUND')
  const { uploads } = await installFinanceDocumentUpload(page, {
    onUploaded: (metadata, upload) => {
      const record = state.records.find(row => row.id === metadata.businessLink.businessId)!
      record.attachmentIds.push(upload.attachmentId)
      record.version = upload.businessVersion
    },
  })
  await page.goto(`/#/finance/income-registrations/new?taskId=${taskId}`)
  const form = page.locator('.brand-task-finance-form')
  const submit = form.getByRole('button', { name: '保存并提交', exact: true })
  const remitterField = form.locator('.el-form-item').filter({ hasText: '汇款账户户名' })
  const principalField = form.locator('.el-form-item').filter({ hasText: /^委托方/ })
  await expect(submit).toBeEnabled()
  await expect(form.locator('.el-form-item.is-error')).toHaveCount(0)
  await expect(principalField.getByRole('combobox')).toBeDisabled()
  await form.getByRole('spinbutton', { name: '协作登记金额' }).fill('90')
  await form.getByRole('combobox', { name: '协作本方账户' }).press('ArrowDown')
  await page.getByRole('option', { name: /品牌公户/ }).click()
  await submit.click()
  await expect(remitterField).toHaveClass(/is-error/)
  await expect(remitterField).toContainText('请填写实际汇款账户户名')
  await expect(form.locator('.finance-registration-attachments[data-validation-error="true"]')).toContainText('请上传至少一份到账回单')
  await expect(page.getByTestId('finance-form-readiness')).toHaveCount(0)
  expect(state.writes).toHaveLength(0)

  await remitterField.locator('input').fill('退款实际汇款户名')
  await selectFinanceReceiptFile(page, { name: '保证金到账回单.pdf', mimeType: 'application/pdf', buffer: Buffer.from('receipt') }, form.getByTestId('shared-finance-registration-attachments'))
  await expect(form.locator('.el-form-item.is-error')).toHaveCount(0)
  await expect(form.locator('[data-validation-error="true"]')).toHaveCount(0)
  await submit.click()
  await expect(page).toHaveURL(new RegExp(`/income-registrations/${recordId}$`))
  expect(state.writes.find(row => row.path === 'finance/income-records' && row.method === 'POST')!.body).toMatchObject({
    taskId, typeCode: 'BID_BOND_RETURN', details: { remitterName: '退款实际汇款户名', principalSubjectId: 'tender-subject', agentSubjectId: 'brand-subject' },
  })
  expect(uploads[0].metadata.businessLink).toMatchObject({ businessId: recordId, usageType: 'EVIDENCE' })
  expect(state.writes.some(row => row.path === `finance/income-records/${recordId}/submit`)).toBe(true)
})


test('直接新增请款可选择一级二级任务，带入原输入并保存实际任务绑定', async ({ page }) => {
  const state = await fixture(page)
  const primaryName = '本品牌获准查阅的投标任务'
  state.taskTotal = 1
  await page.goto('/#/finance/payment-requests/new')
  const form = page.getByTestId('shared-payment-request-form')
  await expect(form.getByRole('columnheader', { name: '一级任务', exact: true })).toHaveCount(0)
  await expect(page.getByTestId('brand-task-binding')).toBeVisible()
  await form.getByPlaceholder('填写费用内容和用途').fill('保证金申请费用')
  await form.getByRole('spinbutton').fill('90')
  await form.getByPlaceholder('填写请款用途及补充说明').fill('原请款说明')
  await associateSourceTask(page)
  await expect(page.locator('.brand-task-finance-form')).toBeVisible()
  await expect(page.getByRole('spinbutton', { name: '协作登记金额' })).toHaveValue('90.00')
  await expect(page.getByLabel('请款说明（选填）')).toHaveValue('原请款说明')
  await expect(page.getByTestId('shared-payment-fee-editor').getByPlaceholder('说明备注（选填）')).toHaveValue('保证金申请费用')
  await expect(page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '查看任务' })).toHaveAttribute('title', `${primaryName}（YJ-001）`)
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/payment-requests/${recordId}$`))
  const saved = state.writes.find(row => row.method === 'POST' && row.path === 'finance/payment-requests')!.body
  expect(saved).toMatchObject({
    taskId, typeCode: 'BID_BOND', amount: 90,
    details: {
      financeCategoryCode: 'CURRENT_ACCOUNT', financeSubcategoryCode: 'CURRENT_ACCOUNT_01',
      linkedTask: true, linkedPrimaryTaskName: primaryName, linkedPrimaryTaskNumber: 'YJ-001',
      businessRemark: '原请款说明', feeLines: [{ remark: '保证金申请费用', amount: '90.00' }],
    },
  })
  await page.goto(`/#/finance/payment-requests/${recordId}/edit`)
  await expect(page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '查看任务' })).toHaveAttribute('title', `${primaryName}（YJ-001）`)
  await expect(page.locator('.brand-task-finance-form')).toContainText('本品牌获准协作')
  await expect(page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '更换', exact: true })).toHaveCount(0)
  await expect(page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '清除', exact: true })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/internal/brand-direct-task-binding.png', fullPage: true })
})


test('关联确认时权限撤销可取消，保留原说明金额且不发送资金写入', async ({ page }) => {
  const state = await fixture(page)
  state.taskTotal = 1
  await page.goto('/#/finance/payment-requests/new')
  await page.getByPlaceholder('填写费用内容和用途').fill('不能丢失的费用')
  await page.getByPlaceholder('填写请款用途及补充说明').fill('原说明')
  await page.getByRole('spinbutton').fill('81')
  const secondary = await openSourceNodes(page)
  await secondary.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  await page.route(`**/api/internal/task-assistance/tasks/${taskId}`, route => route.fulfill({ status: 403, json: { message: '任务权限已撤销' } }))
  await secondary.getByRole('button', { name: '关联此任务', exact: true }).click()
  await expect(secondary.getByText('任务权限已撤销', { exact: true })).toBeVisible()
  await secondary.getByRole('button', { name: '取消', exact: true }).click()
  await expect(page.getByPlaceholder('填写费用内容和用途')).toHaveValue('不能丢失的费用')
  await expect(page.getByPlaceholder('填写请款用途及补充说明')).toHaveValue('原说明')
  await expect(page.getByRole('spinbutton')).toHaveValue('81.00')
  expect(state.writes).toEqual([])
})

test('任务来源新建草稿后取消回单上传，保留已存草稿且不显示业务失败红条', async ({ page }) => {
  const state = await fixture(page, 'BOND_REFUND')
  state.task.receiptDefaults = { financeCategoryCode: 'CURRENT_ACCOUNT', financeSubcategoryCode: 'CURRENT_ACCOUNT_01',
    remitterName: '', amount: 100, principalAmount: 100, interestAmount: 0, accountReferenceId: accountId }
  await page.route('**/api/internal/documents?*', route => route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } }))
  await page.goto(`/#/finance/income-registrations/new?taskId=${taskId}`)
  const form = page.locator('.brand-task-finance-form')
  await form.getByRole('textbox', { name: /汇款账户户名$/ }).fill('取消上传验收汇款方')
  await selectFinanceReceiptFile(page, { name: '取消上传验收回单.pdf', mimeType: 'application/pdf', buffer: Buffer.from('synthetic-receipt') })
  await page.evaluate(async root => {
    const { registerBusinessDocumentUploadHandler } = await import(/* @vite-ignore */ `${root}/src/shared/services/documents/businessDocumentUploadCoordinator.ts`)
    registerBusinessDocumentUploadHandler(async () => null)
  }, `/@fs/${process.cwd().replaceAll('\\', '/').replace(/^\//, '')}`)
  await form.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/income-registrations/${recordId}/edit$`))
  await expect(page.getByText('已取消上传，未提交后续业务操作。', { exact: true })).toHaveCount(0)
  expect(state.writes.filter(row => row.path === 'finance/income-records' && row.method === 'POST')).toHaveLength(1)
  expect(state.writes.some(row => row.path.endsWith('/submit'))).toBe(false)
})
