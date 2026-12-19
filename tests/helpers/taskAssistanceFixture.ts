import { financeSubjectDictionaries, chooseFinanceSubjects } from './financeSubjectFixture'
import { expect, type Page } from '@playwright/test'
import type { BrandTaskAssistance } from '../../src/portals/brand/services/taskAssistance'
import { brandBankScopeContext, brandContext, brandDepartmentId, brandIdentity } from './brandBusinessContextFixture'

// HTTP契约替身用于浏览器回归；真实后端行为由独立的TenderBrandAssistanceHttpTests核验。
export const taskId = 'ab000000-0000-0000-0000-000000000001'
export const accountId = 'ac000000-0000-0000-0000-000000000001'
export const recipientAccountId = 'ac000000-0000-0000-0000-000000000002'
export const recordId = 'ad000000-0000-0000-0000-000000000001'
export const sourceBondPaymentId = 'ad000000-0000-0000-0000-000000000002'
function task(type = 'BOND_PAYMENT'): BrandTaskAssistance {
  return {
    sourceIdentity: { projectId: 'project-1', primaryTaskId: 'primary-1', primaryTaskTypeCode: type.startsWith('SUPERVISION_') ? 'SUPERVISION' : 'TENDER', taskId, taskTypeCode: type, departmentId: 'bid-dept', primaryTaskVersion: 2, taskVersion: 3 },
    taskNumber: 'XB-001', taskName: '本品牌获准协作', projectName: '接口返回的工程项目', taskStatus: 'IN_PROGRESS', handlingStatus: 'PENDING',
    principalSubjectId: 'tender-subject', agentSubjectId: 'brand-subject', cashCounterpartyName: '业主单位',
    receiptDefaults: type === 'COMMISSION_COLLECTION' ? { financeCategoryCode: 'BID_COMMISSION', financeSubcategoryCode: 'BID_COMMISSION_INCOME', remitterName: '来源汇款账户户名', amount: 1234, accountReferenceId: accountId } : null,
    delegationParties: [{ subjectId: 'tender-subject', name: '投标部门' }, { subjectId: 'brand-subject', name: '本品牌' }, { subjectId: 'project-partner', name: '项目合作单位' }],
    paymentAmount: type === 'BOND_PAYMENT' ? 100 : null,
    bondType: 'BID_BOND', definedPrincipal: 100, entrustment: 'ENTRUSTED', route: null, blockedReason: '',
    allowedActions: ['READ_SUMMARY', ['BOND_PAYMENT', 'SUPERVISION_PERFORMANCE_BOND_PAYMENT'].includes(type) ? 'CREATE_PAYMENT' : 'CREATE_RECEIPT'], fundsResults: [],
  }
}

export async function fixture(page: Page, type = 'BOND_PAYMENT', maskedOwnAccount = false) {
  await page.route('**/api/internal/finance/task-registration-availability', route => route.fulfill({ json: (route.request().postDataJSON().taskIds as string[]).map(taskId => ({ taskId, selectable: true, disabledReason: null, recordKind: null, recordId: null })) }))
  const state = { taskTotal: 21, primaryTotal: 21, primaryNodes: null as Array<{ taskId: string; taskNumber: string; taskName: string; status: string; version: number }> | null, task: task(type), duties: ['BID_STAFF'], records: [] as any[], history: [] as Array<{ eventType: string; actorName: string; occurredAt: string; detail: string }>, writes: [] as Array<{ path: string; method: string; body: any }>, reads: [] as URL[], denied: false, attachmentFails: false }
  await page.route('**/api/internal/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace('/api/internal/', '')
    const method = request.method()
    if (path === 'finance/task-registration-availability') return route.fulfill({ json: (request.postDataJSON().taskIds as string[]).map(taskId => ({ taskId, selectable: true, disabledReason: null, recordKind: null, recordId: null })) })
    if (path === 'finance/reference-data') return route.fulfill({ json: { dictionaries: financeSubjectDictionaries, paymentRequestCategories: financeSubjectDictionaries.filter(item => item.type === 'FIN_PAYMENT_CATEGORY') } })
    if (path !== 'auth/me' && path !== 'auth/me/business-contexts') {
      expect(request.headers()['x-jindian-business-department-id']).toBe(brandDepartmentId)
    }
    if (method !== 'GET') {
      const body = request.postDataJSON()
      state.writes.push({ path, method, body })
      expect(body).not.toHaveProperty('departmentId')
      expect(body).not.toHaveProperty('subjectId')
    } else state.reads.push(url)
    if (path === 'foundation/projects/project-1/owner') return route.fulfill({ json: { resolutionStatus: 'UNLINKED', source: { projectId: 'project-1', primaryTaskId: 'primary-1', submissionId: null, directoryId: null, contactId: null, nameSnapshot: '来源业主', contactNameSnapshot: '来源联系人', contactDetailSnapshot: '13800000000' }, currentUnit: null, currentContacts: [] } })
    if (path === 'auth/me') return route.fulfill({ json: { ...brandIdentity(), grants: state.duties.map(roleCode => ({ departmentId: brandDepartmentId, departmentType: 'BRAND', roleCode, dataScope: 'DEPARTMENT' })) } })
    if (path === 'auth/me/business-contexts') return route.fulfill({ json: [brandContext({ duties: state.duties })] })
    if (path === 'finance/context' && url.searchParams.get('include') === 'bankAccountScopes') return route.fulfill({ json: brandBankScopeContext() })
    if (path === 'finance/payee-persons/context') return route.fulfill({ json: {
      subjectId: 'brand-subject', businessDepartmentId: brandDepartmentId,
      allowedActions: ['MAINTAIN_PAYEE', 'MAINTAIN_BANK_ACCOUNT'], readOnlyReason: null,
    } })
    if (path.startsWith('task-assistance/primary-tasks')) {
      expect(url.searchParams.has('subjectId')).toBe(false)
      expect(url.searchParams.has('departmentId')).toBe(false)
      if (state.denied) return route.fulfill({ status: 403, json: { message: '当前品牌不是此项目的协作方' } })
      const supervision = state.task.sourceIdentity.primaryTaskTypeCode === 'SUPERVISION'
      const summary = {
        projectId: state.task.sourceIdentity.projectId, projectName: state.task.projectName, projectVersion: 1,
        projectPartyId: 'brand-party', primaryTaskId: state.task.sourceIdentity.primaryTaskId,
        primaryTaskNumber: supervision ? 'JL-001' : 'YJ-001',
        primaryTaskName: supervision ? `${state.task.projectName} · 监理任务` : '本品牌获准查阅的投标任务',
        primaryTaskTypeCode: state.task.sourceIdentity.primaryTaskTypeCode, primaryTaskStatus: 'OPEN',
        primaryTaskVersion: 2, brandNameSnapshot: '当前测试品牌',
        operationsCenterNameSnapshot: '原运营中心', allowedActions: ['READ_SUMMARY'],
      }
      if (path === 'task-assistance/primary-tasks') {
        const code = url.searchParams.get('primaryTaskTypeCode'), keyword = url.searchParams.get('keyword') || ''
        const taskMatch = summary.primaryTaskNumber.includes(keyword) || summary.primaryTaskName.includes(keyword)
        const projectMatch = !url.searchParams.has('taskNameOrNumberOnly') && summary.projectName.includes(keyword)
        const visible = (!code || code === summary.primaryTaskTypeCode) && (taskMatch || projectMatch)
        return route.fulfill({ json: { items: visible ? [{ ...summary, primaryTaskNumber: url.searchParams.get('page') === '2' ? 'YJ-002' : summary.primaryTaskNumber }] : [], page: Number(url.searchParams.get('page') || 1), pageSize: Number(url.searchParams.get('pageSize') || 20), total: visible ? state.primaryTotal : 0 } })
      }
      return route.fulfill({ json: { summary, nodes: state.primaryNodes || [{ taskId, taskNumber: state.task.taskNumber, taskName: state.task.taskName, status: state.task.taskStatus, version: 3 }] } })
    }
    if (path.startsWith('task-assistance/tasks')) {
      expect(url.searchParams.has('subjectId')).toBe(false)
      expect(url.searchParams.has('departmentId')).toBe(false)
      if (state.denied) return route.fulfill({ status: 403, json: { message: '当前品牌不是此项目的协作方' } })
      if (path !== 'task-assistance/tasks') return route.fulfill({ json: state.task })
      const primary = url.searchParams.get('primaryTaskId'), primaryType = url.searchParams.get('primaryTaskTypeCode') || 'TENDER', financeKind = url.searchParams.get('financeKind'), keyword = url.searchParams.get('keyword') || ''
      const expectedKind = ['BOND_PAYMENT', 'SUPERVISION_PERFORMANCE_BOND_PAYMENT'].includes(state.task.sourceIdentity.taskTypeCode) ? 'PAYMENT' : 'INCOME'
      const visible = (!primary || primary === state.task.sourceIdentity.primaryTaskId) && primaryType === state.task.sourceIdentity.primaryTaskTypeCode && (!financeKind || financeKind === expectedKind) && (!keyword || `${state.task.taskNumber} ${state.task.taskName} ${state.task.projectName}`.includes(keyword)) && state.taskTotal > 0
      return route.fulfill({ json: { items: visible ? [state.task] : [], page: Number(url.searchParams.get('page') || 1), pageSize: Number(url.searchParams.get('pageSize') || 20), total: visible ? state.taskTotal : 0 } })
    }
    if (path === 'finance/bank-accounts' || path.endsWith('/confirmation-bank-accounts')) {
      if (method === 'GET') return route.fulfill({ json: [{ accountReferenceId: accountId, subjectId: 'brand-subject', departmentId: null, accountName: '品牌公户', bankName: '测试银行', maskedAccountNumber: maskedOwnAccount ? '****1234' : '6222000000001234', accountAttribute: 'BASIC', accountHolder: null, status: 'ACTIVE', version: 0 }] })
      return route.fulfill({ json: { ...request.postDataJSON(), accountReferenceId: accountId, subjectId: 'brand-subject', departmentId: null, status: 'ACTIVE', version: 0 } })
    }
    if (path === 'finance/counterparty-options') {
      const category = url.searchParams.get('category')
      return route.fulfill({ json: category === 'CUSTOMER' ? [{ category, objectId: 'customer-1', subjectId: 'customer-subject', name: '业主单位' }] : [] })
    }
    if (path === 'finance/recipient-accounts/context') {
      expect(url.searchParams.get('counterpartyCategory')).toBe('CUSTOMER')
      expect(url.searchParams.get('counterpartyObjectId')).toBe('customer-1')
      return route.fulfill({ json: {
        counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'customer-1', departmentId: brandDepartmentId,
        accounts: [{ accountReferenceId: recipientAccountId, subjectId: 'customer-subject', departmentId: null, accountName: '业主公户', bankName: '业主开户行', maskedAccountNumber: '6222000000005678', accountAttribute: 'BASIC', accountHolder: null, status: 'ACTIVE', version: 4 }],
        allowedActions: [],
      } })
    }
    if (path === 'finance/payee-persons' && method === 'GET') {
      return route.fulfill({ json: [{ payeeId: 'payee-1', personId: 'person-1', displayName: '测试个人收款人', status: 'ACTIVE', version: 2 }] })
    }
    if (/^finance\/payee-persons\/[^/]+\/bank-accounts$/.test(path) && method === 'GET') {
      return route.fulfill({ json: [{ accountReferenceId: 'personal-account-1', payeeId: 'payee-1', personId: 'person-1', accountName: '测试个人收款人', bankName: '个人开户行', maskedAccountNumber: '****9012', accountAttribute: 'PRIVATE_RESERVE', status: 'ACTIVE', version: 3 }] })
    }
    if (path === 'finance/audit-events') return route.fulfill({ json: { items: state.history.map(workflow => ({ workflow })), page: 1, pageSize: 100, total: state.history.length } })
    if (path === 'finance/income-records' || path === 'finance/payment-requests') {
      if (method === 'GET') return route.fulfill({ json: { items: state.records.filter(row => row.kind === (path.endsWith('payment-requests') ? 'PAYMENT' : 'INCOME')), page: 1, pageSize: 20, total: state.records.length } })
      if (state.denied) return route.fulfill({ status: 403, json: { message: '当前项目角色不允许此协作动作' } })
      const body = request.postDataJSON()
      const row = { ...body, id: recordId, sourceType: 'TASK_ASSISTANCE', kind: path.endsWith('payment-requests') ? 'PAYMENT' : 'INCOME', requestedAmount: body.amount, subjectName: '当前测试品牌', applicantAccountId: 'brand-person', status: 'DRAFT', version: 0, attachmentIds: [], allowedActions: ['READ', 'EDIT', 'SUBMIT', 'ATTACH'] }
      if (body.details?.useSourceBondPaymentRecipient && state.task.bondPaymentRecipientDefaults) {
        const source = state.task.bondPaymentRecipientDefaults
        row.details = { ...body.details, ...source, sourceBondPaymentRecipientRecordId: sourceBondPaymentId }
        delete row.details.useSourceBondPaymentRecipient
        delete row.details.sourceDefaultsRevision
        row.counterpartyName = source.payeeName
      }
      state.records.push(row)
      state.history.push({ eventType: 'CREATED', actorName: '品牌经办', occurredAt: '2026-10-30T10:00:00Z', detail: body.typeCode })
      return route.fulfill({ json: row })
    }
    if (/finance\/(payment-requests|income-records)\//.test(path)) {
      const row = state.records.find(row => path.includes(row.id))
      if (!row) return route.fulfill({ status: 404, json: { message: '当前单据不存在' } })
      if (path.endsWith('/document-evidence') && method === 'GET') return route.fulfill({ json: row.attachmentIds.map((attachmentId: string) => ({
        attachmentId, documentId: 'document-' + attachmentId, documentVersionId: 'version-' + attachmentId,
        originalFilename: row.kind === 'PAYMENT' ? '付款凭证.pdf' : '到账回单.pdf',
        attachmentType: row.kind === 'PAYMENT' ? 'PAYMENT_PROOF' : 'EVIDENCE',
        contentUrl: '/api/internal/document-versions/version-' + attachmentId + '/content',
      })) })
      if (path.endsWith('/attachments')) {
        if (method === 'GET') return route.fulfill({ json: row.attachmentIds.map((id: string) => row.kind === 'PAYMENT' ? { attachmentId: id, filename: '付款凭证.pdf', attachmentType: 'PAYMENT_PROOF' } : { attachmentId: id, originalFilename: '到账回单.pdf' }) })
        if (state.attachmentFails) return route.fulfill({ status: 500, json: { message: '回单上传失败，请重试' } })
        row.attachmentIds.push('file-1'); row.version++
        return route.fulfill({ json: { attachmentId: 'file-1', version: row.version } })
      }
      if (path.endsWith('/submit')) { row.status = row.kind === 'PAYMENT' ? 'SUPERVISOR_REVIEW' : 'SUBMITTED'; row.version++; row.allowedActions = ['READ'] }
      if (path.endsWith('/confirm')) { row.status = 'COMPLETED'; row.version++; row.actualAmount = row.requestedAmount; row.allowedActions = ['READ'] }
      if (method === 'PATCH') {
        const { record } = request.postDataJSON()
        const details = { ...record.details }
        if (row.details?.sourceBondPaymentRecipientRecordId && details.useSourceBondPaymentRecipient) {
          for (const [key, value] of Object.entries(row.details)) {
            if (key.startsWith('payee') || key === 'sourceBondPaymentRecipientRecordId') details[key] = value
          }
          delete details.useSourceBondPaymentRecipient
          record.counterpartyName = row.counterpartyName
        }
        Object.assign(row, record, { details, requestedAmount: record.amount, version: row.version + 1 })
      }
      return route.fulfill({ json: row })
    }
    return route.fulfill({ status: 404, json: { message: `未配置测试接口：${path}` } })
  })
  return state
}

export async function fillSourceForm(page: Page, payment: boolean, ownAccountLabel = '品牌公户 · 测试银行 · ****1234 · 基本户') {
  const category = page.locator('[data-validation-field="financeCategory"]')
  const categoryPicker = category.getByRole('combobox')
  await expect(categoryPicker).toBeVisible()
  if (await categoryPicker.isDisabled()) {
    const refund = !payment && Boolean(await page.getByRole('spinbutton', { name: '回收利息' }).count())
    await expect(category).toContainText(payment || refund ? '往来' : '投标委托金')
  } else if (payment) await chooseFinanceSubjects(page, '往来', '履约保证金')
  else await chooseFinanceSubjects(page)
  await page.getByRole('spinbutton', { name: '协作登记金额' }).fill('90')
  const ownAccount = page.getByRole('combobox', { name: '协作本方账户' })
  await ownAccount.click()
  await expect(ownAccount).toHaveAttribute('aria-expanded', 'true')
  const ownPopupId = await ownAccount.getAttribute('aria-controls')
  await page.locator(`[id="${ownPopupId}"]`).getByRole('option', { name: ownAccountLabel, exact: true }).click()
  await expect(ownAccount).toHaveAttribute('aria-expanded', 'false')
  if (payment) {
    const selector = page.locator('.finance-payee-selector')
    const unit = selector.getByRole('combobox', { name: '收款单位', exact: true })
    await unit.click()
    await expect(unit).toHaveAttribute('aria-expanded', 'true')
    const popupId = await unit.getAttribute('aria-controls')
    await page.locator(`[id="${popupId}"]`).getByRole('option', { name: '业主单位 · 客户', exact: true }).click()
    await expect(page.getByRole('textbox', { name: '收款账户户名' })).toHaveValue('业主公户')
  }
}

export async function openSourceNodes(page: Page) {
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true }).click()
  const primary = page.getByRole('dialog', { name: '选择一级任务', exact: true })
  await primary.getByRole('button', { name: '查看并选择', exact: true }).first().click()
  const secondary = page.getByRole('dialog', { name: '选择财务关联节点', exact: true })
  await expect(secondary.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true })).toBeVisible()
  return secondary
}

export async function associateSourceTask(page: Page) {
  const secondary = await openSourceNodes(page)
  await secondary.getByRole('radio', { name: '查看节点：本品牌获准协作', exact: true }).press('Space')
  await secondary.getByRole('button', { name: '关联此任务', exact: true }).click()
  await expect(secondary).not.toBeVisible()
}
