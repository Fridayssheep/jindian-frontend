import { installFinanceDocumentContent, closeFinanceDocumentContent } from './helpers/financeDocumentContentFixture'
import { financeSubjectDictionaries, financeSubjectDetails, chooseFinanceSubjects, selectFinanceReceiptFile } from './helpers/financeSubjectFixture'
import { installBrandLedgerFixture } from './helpers/brandSystemLedgerFixture'
import { expectCompactActionButton } from './helpers/tableRowActionsAppearance'
import { expect, test, type Page, type Route } from '@playwright/test'
import { brandBankScopeContext, brandContext, brandDepartmentId, brandIdentity } from './helpers/brandBusinessContextFixture'
import { obligationDisplayFixture, partyDisplayFixture, workflowPartyFixture } from './helpers/financePartyFixture'
import type { FinanceWorkflowPartyDisplay } from '../src/shared/types/finance/FinancePartyDisplay'
import {
  completeFinanceUploadDialog,
  expectFinanceDocumentUpload,
  installFinanceDocumentUpload,
  type CapturedFinanceDocumentUpload,
  type FinanceDocumentUploadFixtureOptions,
} from './helpers/financeDocumentUploadFixture'

const brandUpstream = process.env.BRAND_E2E_URL || 'http://127.0.0.1:5192'
let brandBase = brandUpstream
const context = brandContext()
test.afterEach(async ({ page }) => { await closeFinanceDocumentContent(page); brandBase = brandUpstream })

function unitAccountContextFixture(route: Route, accounts: unknown[], allowedActions: string[] = []) {
  const query = new URL(route.request().url()).searchParams
  return route.fulfill({ json: {
    counterpartyCategory: query.get('counterpartyCategory'),
    counterpartyObjectId: query.get('counterpartyObjectId'),
    departmentId: brandDepartmentId, accounts, allowedActions,
  } })
}

async function expectInvalidSubmission(page: Page, field: string) {
  const writes: string[] = []
  const capture = (request: import('@playwright/test').Request) => {
    if (request.url().includes('/api/internal/finance/') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method())) writes.push(request.url())
  }
  page.on('request', capture)
  try {
    const submit = page.getByRole('button', { name: '提交请款', exact: true })
    await expect(submit).toBeEnabled()
    await submit.click()
    await expect(page.locator(`[data-validation-field="${field}"]`).first()).toHaveClass(/is-error/)
    expect(writes).toEqual([])
  } finally { page.off('request', capture) }
}
type FinanceRecord = { typeCode?: string; partyDisplay?: FinanceWorkflowPartyDisplay; executionRole?: string; id: string; kind: 'INCOME' | 'PAYMENT'; status: string; subjectName: string; requestedAmount: number; actualAmount?: number | null; currencyCode: string; version: number; allowedActions: string[]; attachmentIds: string[]; attachmentNames?: Record<string, string>; applicantAccountId: string; counterpartyName?: string; invoiceMode?: string; details: Record<string, unknown>; returnReason?: string; bankTransactions?: Array<{ amount: number; accountReferenceId?: string | null; accountName: string; bankName: string; maskedAccountNumber: string; occurredAt: string; accountSource: 'OWN' | 'OTHER'; evidenceAttachmentIds: string[] }> }

function record(kind: 'INCOME' | 'PAYMENT', id: string, amount: number, status = 'DRAFT'): FinanceRecord {
  return { id, kind, typeCode: kind === 'INCOME' ? 'OTHER_INCOME' : 'BRAND_PAYMENT', status, subjectName: '测试品牌', requestedAmount: amount, currencyCode: 'CNY', version: 0, allowedActions: ['READ', 'EDIT', 'SUBMIT', 'ATTACH'], attachmentIds: [], applicantAccountId: 'brand-user', invoiceMode: 'NO_INVOICE', details: { ...financeSubjectDetails, ...(kind === 'INCOME' ? { financeSubcategoryCode: 'MAIN_REVENUE_09', financeSubcategoryName: '盖章收入' } : {}) } }
}

// Main obligations API exposes optional page/summary sections and row provenance.
function obligationLedger(items: Array<Record<string, unknown>>, summary = { total: items.length, receivable: 100, payable: 0, openAmount: 100 }) {
  return { page: { items: items.map(({ subjectName, counterpartyName, sourceRecordId, financialEventId, obligationNo, ...obligation }, index) => ({
    obligation, subjectName, counterpartyName, sourceRecordId, financialEventId,
    ...obligationDisplayFixture(String(subjectName || ''), String(counterpartyName || ''), String(obligationNo || `WL20261113${String(index + 1).padStart(4, '0')}`)),
    subjectDisplay: partyDisplayFixture('SUBJECT', String(obligation.subjectId), String(subjectName || '')),
    counterpartyDisplay: partyDisplayFixture(String(obligation.counterpartyKind), String(obligation.counterpartyId), String(counterpartyName || '')),
  })), page: 1, pageSize: 10, total: items.length }, summary }
}

async function baseFixture(page: Page, options: { contextStatus?: number; requests?: string[] } = {}) {
  await page.route('**/api/internal/finance/reference-data?**', route => route.fulfill({ json: { dictionaries: financeSubjectDictionaries, paymentRequestCategories: financeSubjectDictionaries.filter(item => item.type === 'FIN_PAYMENT_CATEGORY') } }))
  await page.route(url => url.pathname === '/api/internal/documents', route => route.request().method() === 'GET' ? route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } }) : route.fallback())
  const requests = options.requests || []
  page.on('request', request => {
    const url = new URL(request.url()), path = url.pathname
    if (path.startsWith('/api/internal/finance/') && path !== '/api/internal/finance/context') {
      requests.push(path)
      expect(request.headers()['x-jindian-business-department-id']).toBe(brandDepartmentId)
      expect(url.searchParams.has('departmentId')).toBe(false)
      if (request.postData() && request.headers()['content-type']?.includes('application/json')) expect(request.postDataJSON()).not.toHaveProperty('departmentId')
    }
  })
  await page.route('**/api/internal/auth/me', route => route.fulfill({ json: brandIdentity() }))
  await page.route('**/api/internal/auth/me/business-contexts', route => route.fulfill({
    status: options.contextStatus || 200,
    json: options.contextStatus ? { message: '当前账号未绑定有效品牌公司，请联系管理员。' } : [context],
  }))
  await page.route(url => url.pathname === '/api/internal/finance/context' && url.searchParams.get('include') === 'bankAccountScopes',
    route => route.fulfill({ json: brandBankScopeContext() }))
  await page.route(url => url.pathname === '/api/internal/finance/bank-accounts' || url.pathname.endsWith('/confirmation-bank-accounts'), route => route.fulfill({ json: [{ accountReferenceId: 'brand-account-1', accountName: '测试品牌', bankName: '测试银行', maskedAccountNumber: '****1234', departmentId: null, status: 'ACTIVE', accountAttribute: 'BASIC', accountHolder: '' }] }))
  await page.route('**/api/internal/finance/recipient-accounts/context?*', route => unitAccountContextFixture(route, [{ accountReferenceId: 'brand-unit-account', subjectId: 'brand-customer', accountName: '测试客户', bankName: '测试银行', maskedAccountNumber: '****8899', accountAttribute: 'GENERAL', accountHolder: '测试客户', status: 'ACTIVE', version: 2 }]))
  await page.route('**/api/internal/finance/payee-persons**', route => route.fulfill({ json: [] }))
  await page.route(url => url.pathname === '/api/internal/finance/events', route => {
    const sections = new URL(route.request().url()).searchParams.get('sections') || 'items'
    return route.fulfill({ json: {
      page: sections.includes('items') ? { items: [{ eventId: 'event-1', eventType: 'INCOME_REGISTRATION', direction: 'INCOME', amount: 100, currencyCode: 'CNY', subjectName: '测试品牌', occurredAt: '2026-10-05T10:00:00Z', confirmedAt: '2026-10-05T10:01:00Z', confirmedByAccountId: 'brand-user' }], page: 1, pageSize: 10, total: 1 } : null,
      summary: sections.includes('summary') ? { recordCount: 1, income: 100, outflow: 0, nonCash: 0 } : null,
    } })
  })
  await page.route('**/api/internal/finance/counterparty-options**', route => {
    const category = new URL(route.request().url()).searchParams.get('category')
    return route.fulfill({ json: category === 'DEPARTMENT' ? [{ category, objectId: 'dept-bid', name: '投标一部' }] : [{ category: 'CUSTOMER', objectId: 'brand-customer', name: '测试客户' }] })
  })
  await page.route('**/api/internal/finance/obligations**', route => route.fulfill({ json: obligationLedger([{ id: 'brand-obligation-1', subjectId: 'brand-subject', subjectName: '测试品牌', counterpartyKind: 'CUSTOMER', counterpartyId: 'brand-customer', counterpartyName: '测试客户', currencyCode: 'CNY', direction: 'INCOME', amount: 100, remainingAmount: 100, state: 'OPEN', sourceRecordId: 'income-1', createdAt: '2026-10-06T10:00:00Z' }]) }))
  await page.route('**/api/internal/finance/events/event-1/history', route => route.fulfill({ json: [{ auditEventId: 'audit-1', eventType: 'FUNDS_CONFIRMED', actorAccountId: 'brand-user', occurredAt: '2026-10-05T10:01:00Z', detail: '已确认收款事实' }] }))
  await page.route('**/api/internal/finance/audit-events**', route => {
    const event = new URL(route.request().url()).searchParams.get('resourceType') === 'EVENT'
    const entry = event
      ? { event: { auditEventId: 'audit-1', eventType: 'FUNDS_CONFIRMED', actorAccountId: 'brand-user', occurredAt: '2026-10-05T10:01:00Z', detail: '已确认收款事实' } }
      : { workflow: { eventType: 'CREATED', actorName: '品牌操作员', occurredAt: '2026-10-06T09:00:00Z' } }
    return route.fulfill({ json: { items: [entry], total: 1, pageSize: 100 } })
  })
  await page.route('**/api/internal/finance/events/*?include=allocations', route => route.fulfill({ json: { eventId: 'event-1', allocations: [] } }))
  return requests
}

async function workflowFixture(page: Page, initial: FinanceRecord, attachmentActions: Record<string, string[]> = {}) {
  let state = { ...initial }
  const documents = new Map<string, CapturedFinanceDocumentUpload>()
  const attachmentTypes = new Map<string, 'EVIDENCE' | 'INVOICE' | 'PAYMENT_PROOF'>()
  const resource = state.kind === 'INCOME' ? 'income-records' : 'payment-requests'
  await baseFixture(page)
  brandBase = await installFinanceDocumentContent(page, brandUpstream, versionId => {
    const uploaded = [...documents.values()].find(item => item.uploadedVersionId === versionId)
    if (uploaded) return { bytes: uploaded.fileBytes, filename: uploaded.filename }
    const attachmentId = state.attachmentIds.find(id => `version-${id}` === versionId)
    return attachmentId ? { bytes: Buffer.from('attachment'), filename: state.attachmentNames?.[attachmentId] || (state.kind === 'INCOME' ? '到账凭证.pdf' : '支付凭证.pdf') } : undefined
  })
  await page.route('**/api/internal/finance/obligations**', route => {
    const url = new URL(route.request().url())
    const direction = url.searchParams.get('direction') || (state.kind === 'INCOME' ? 'INCOME' : 'OUTFLOW')
    const details = state.details || {}
    return route.fulfill({ json: obligationLedger([{ id: `${state.id}-obligation`, subjectId: 'brand-subject', subjectName: '测试品牌', counterpartyKind: details.counterpartyCategory || 'CUSTOMER', counterpartyId: details.counterpartyObjectId || 'brand-customer', counterpartyName: state.counterpartyName || '测试客户', currencyCode: state.currencyCode, direction, amount: state.requestedAmount, remainingAmount: state.requestedAmount, state: 'OPEN', sourceRecordId: state.id, createdAt: '2026-10-06T10:00:00Z' }]) })
  })
  await page.route(`**/api/internal/finance/${resource}**`, async (route: Route) => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname
    if (request.method() === 'GET' && path.endsWith('/confirmation-bank-accounts')) return route.fallback()
    if (request.method() === 'GET' && path.endsWith('/history')) return route.fulfill({ json: [{ eventType: 'CREATED', actorName: '品牌操作员', occurredAt: '2026-10-06T09:00:00Z' }] })
    if (request.method() === 'GET' && path.endsWith('/document-evidence')) {
      return route.fulfill({ json: state.attachmentIds.map(attachmentId => {
        const upload = documents.get(attachmentId)
        const documentVersionId = upload?.uploadedVersionId || `version-${attachmentId}`
        const type = attachmentTypes.get(attachmentId) || (state.kind === 'INCOME' ? 'EVIDENCE' : /invoice/i.test(attachmentId) ? 'INVOICE' : 'PAYMENT_PROOF')
        const originalFilename = state.attachmentNames?.[attachmentId] || (type === 'EVIDENCE' ? '到账凭证.pdf' : type === 'INVOICE' ? '申请票据.pdf' : '支付凭证.pdf')
        return {
          attachmentId,
          documentId: upload?.documentId || `document-${attachmentId}`,
          documentVersionId,
          originalFilename,
          attachmentType: type,
          contentUrl: `/api/internal/document-versions/${documentVersionId}/content`,
          byteLength: upload?.fileBytes.length ?? 10,
          mediaType: 'application/pdf',
          uploadedAt: '2026-10-06T09:00:00Z',
          allowedActions: attachmentActions[attachmentId] || [],
        }
      }) })
    }
    if (request.method() === 'GET' && path.endsWith('/attachments')) {
      if (state.kind === 'INCOME') return route.fulfill({ json: state.attachmentIds.map(attachmentId => ({ attachmentId, originalFilename: '到账凭证.pdf', uploadedAt: '2026-10-06T09:00:00Z' })) })
      return route.fulfill({ json: state.attachmentIds.map(attachmentId => ({ attachmentId, filename: attachmentTypes.get(attachmentId) === 'INVOICE' ? '申请票据.pdf' : '支付凭证.pdf', attachmentType: attachmentTypes.get(attachmentId) || 'PAYMENT_PROOF' })) })
    }
    if (request.method() === 'GET' && path.endsWith('/content')) return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: Buffer.from('attachment') })
    if (request.method() === 'GET') return route.fulfill({ json: path === `/api/internal/finance/${resource}` ? [state] : state })
    if (request.method() === 'DELETE') {
      const target = path.includes('/document-evidence/') ? decodeURIComponent(path.split('/').at(-1)!) : undefined
      state = { ...state, attachmentIds: target ? state.attachmentIds.filter(id => id !== target) : [], version: state.version + 1 }
      return route.fulfill({ json: state })
    }
    if (path.endsWith('/attachments')) {
      const type = request.postDataJSON()?.attachmentType
      const attachmentId = state.kind === 'INCOME' ? 'receipt-1' : type === 'INVOICE' ? 'invoice-1' : 'payment-proof-1'
      if (state.kind === 'PAYMENT') attachmentTypes.set(attachmentId, type === 'INVOICE' ? 'INVOICE' : 'PAYMENT_PROOF')
      state = { ...state, version: state.version + 1, attachmentIds: [...new Set([...state.attachmentIds, attachmentId])] }
      return route.fulfill({ json: { attachmentId, version: state.version } })
    }
    if (path.endsWith('/submit')) {
      state = { ...state, status: state.kind === 'INCOME' ? 'SUBMITTED' : 'SUPERVISOR_REVIEW', version: state.version + 1, allowedActions: [state.kind === 'INCOME' ? 'INCOME_APPROVE' : 'APPROVE', 'RETURN', 'READ'] }
      return route.fulfill({ json: state })
    }
    if (path.endsWith('/department-review') || path.endsWith('/approve')) {
      const approved = Boolean(request.postDataJSON()?.approved)
      const invoiceFirst = state.kind === 'PAYMENT' && state.invoiceMode === 'INVOICE_FIRST' && state.executionRole !== 'DELEGATED_PAYMENT'
      state = { ...state, status: approved ? (state.kind === 'INCOME' ? 'FINANCE_PENDING' : invoiceFirst ? 'INVOICE_REVIEW' : 'AWAITING_PAYMENT') : 'RETURNED', version: state.version + 1, returnReason: approved ? undefined : request.postDataJSON()?.reason, allowedActions: approved ? state.kind === 'INCOME' ? ['READ', 'INCOME_CONFIRM'] : invoiceFirst ? ['READ', 'INVOICE_REVIEW'] : state.executionRole === 'DELEGATED_PAYMENT' ? ['READ', 'EXTERNAL_PAYMENT_COMPLETE'] : ['READ', 'PAYMENT_CONFIRM', 'ATTACH'] : ['EDIT', 'SUBMIT', 'ATTACH', 'READ'] }
      return route.fulfill({ json: state })
    }
    if (path.endsWith('/invoice-review')) {
      const approved = Boolean(request.postDataJSON()?.approved)
      const paid = state.status === 'TICKET_PENDING'
      state = { ...state, status: approved ? paid ? 'COMPLETED' : 'AWAITING_PAYMENT' : paid ? 'TICKET_PENDING' : 'RETURNED', version: state.version + 1, allowedActions: approved ? paid ? ['READ'] : ['PAYMENT_CONFIRM', 'ATTACH', 'READ'] : paid ? ['READ', 'ATTACH', 'INVOICE_REVIEW'] : ['EDIT', 'SUBMIT', 'ATTACH', 'READ'] }
      return route.fulfill({ json: state })
    }
    if (path.endsWith('/external-complete')) {
      state = { ...state, status: state.invoiceMode === 'PAID_BEFORE_INVOICE' ? 'TICKET_PENDING' : 'COMPLETED', version: state.version + 1, allowedActions: state.invoiceMode === 'PAID_BEFORE_INVOICE' ? ['READ', 'ATTACH', 'INVOICE_REVIEW'] : ['READ'] }
      return route.fulfill({ json: state })
    }
    if (path.endsWith('/confirm')) {
      const body = request.postDataJSON() || {}
      expect(body).not.toHaveProperty('brandObligationAllocations')
      expect(Array.isArray(body.obligationAllocations)).toBe(true)
      state = { ...state, status: state.invoiceMode === 'PAID_BEFORE_INVOICE' ? 'TICKET_PENDING' : 'COMPLETED', actualAmount: state.requestedAmount, bankTransactions: body.bankTransactions, version: state.version + 1, allowedActions: state.invoiceMode === 'PAID_BEFORE_INVOICE' ? ['READ', 'ATTACH', 'INVOICE_REVIEW'] : ['READ'] }
      return route.fulfill({ json: state })
    }
    if (request.method() === 'PATCH') {
      const body = request.postDataJSON()?.record || {}
      expect(body.details).not.toHaveProperty('brandFinance')
      state = { ...state, ...body, requestedAmount: Number(body.amount ?? state.requestedAmount), status: 'DRAFT', version: state.version + 1, allowedActions: ['READ', 'EDIT', 'SUBMIT', 'ATTACH'] }
      return route.fulfill({ json: state })
    }
    if (request.method() === 'POST' && path === `/api/internal/finance/${resource}`) {
      const body = request.postDataJSON() || {}
      expect(body.details).not.toHaveProperty('brandFinance')
      state = { ...state, requestedAmount: Number(body.amount || state.requestedAmount), counterpartyName: body.counterpartyName, invoiceMode: body.invoiceMode, details: body.details || {}, status: 'DRAFT', version: 0,
        executionRole: body.details?.entrusted ? body.details.principalSubjectId === context.subjectId ? 'DELEGATED_PAYMENT' : 'ENTRUSTED_PAYMENT' : state.kind === 'INCOME' ? 'OWN_RECEIPT' : 'OWN_PAYMENT' }
      return route.fulfill({ json: state })
    }
    return route.fulfill({ json: state })
  })
  const other = state.kind === 'INCOME' ? 'payment-requests' : 'income-records'
  await page.route(`**/api/internal/finance/${other}**`, route => route.request().method() === 'GET' ? route.fulfill({ json: [] }) : route.fulfill({ json: {} }))
  return Object.assign(() => state, { documents })
}

async function chooseBrandAccount(page: Page) {
  await chooseFinanceSubjects(page, '主营收入', '盖章收入')
  await page.getByRole('combobox', { name: '品牌主体收款账户', exact: true }).click()
  await page.getByRole('option', { name: '测试品牌 · 测试银行 · ****1234 · 基本户', exact: true }).click()
}

async function completePaymentAccountFixture(page: Page, accountAttribute = 'BASIC') {
  await page.route('**/api/internal/finance/bank-accounts**', route => route.fulfill({ json: [{ accountReferenceId: 'brand-account-1', accountName: '测试品牌', bankName: '测试银行', maskedAccountNumber: '****1234', departmentId: null, status: 'ACTIVE', accountAttribute, accountHolder: accountAttribute === 'PRIVATE_RESERVE' ? '本方持有人' : '' }] }))
}

type BrandUploadPurpose = 'EVIDENCE' | 'INVOICE' | 'PAYMENT_PROOF'
/** 品牌财务原生上传成功后回写业务版本与固定版本附件。 */
async function installBrandUpload(
  page: Page,
  getRecord: Awaited<ReturnType<typeof workflowFixture>>,
  purpose: BrandUploadPurpose,
  options: FinanceDocumentUploadFixtureOptions = {},
) {
  return installFinanceDocumentUpload(page, {
    attachmentIdPrefix: purpose === 'EVIDENCE' ? 'evidence' : purpose === 'INVOICE' ? 'invoice' : 'payment-proof',
    ...options,
    onUploaded: (metadata, result) => {
      getRecord.documents.set(result.attachmentId, result)
      const row = getRecord()
      row.version = result.businessVersion
      row.attachmentIds = [...new Set([...row.attachmentIds.filter(id => id !== metadata.businessLink.replaceAttachmentId), result.attachmentId])]
      row.attachmentNames = { ...(row.attachmentNames || {}), [result.attachmentId]: result.filename }
      options.onUploaded?.(metadata, result)
    },
  })
}

async function finishBrandUpload(
  page: Page,
  uploads: CapturedFinanceDocumentUpload[],
  purpose: BrandUploadPurpose,
  options: { businessId: string; filename: string; fileContent: string; expectedBusinessVersion?: number; expectedUploadCount?: number },
) {
  const title = purpose === 'EVIDENCE' ? '上传银行回单' : purpose === 'INVOICE' ? '上传票据' : '上传付款凭证'
  const upload = await completeFinanceUploadDialog(page, {
    title, uploads,
    expectedUploadCount: options.expectedUploadCount,
  })
  expectFinanceDocumentUpload(upload, {
    businessType: purpose === 'EVIDENCE' ? 'FINANCE_INCOME_RECORD' : 'FINANCE_PAYMENT_REQUEST',
    businessId: options.businessId,
    usageType: purpose,
    expectedBusinessVersion: options.expectedBusinessVersion,
    filename: options.filename,
    fileContent: options.fileContent,
  })
  return upload
}

async function expectDocumentDownload(
  page: Page,
  trigger: () => Promise<unknown>,
  expected: { versionId: string; filename: string; bytes: Buffer },
) {
  const downloaded = page.waitForEvent('download')
  await trigger()
  const download = await downloaded
  expect(new URL(download.url()).pathname).toBe(`/api/internal/document-versions/${expected.versionId}/content`)
  expect(download.suggestedFilename()).toBe(expected.filename)
  expect(await download.failure()).toBeNull()
  const stream = await download.createReadStream()
  expect(stream).not.toBeNull()
  const chunks: Buffer[] = []
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk))
  expect(Buffer.concat(chunks)).toEqual(expected.bytes)
}

async function choosePaymentAccount(page: Page) {
  await page.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '品牌主体付款账户', exact: true }) }).click()
  await page.getByRole('option', { name: '测试品牌 · 测试银行 · ****1234 · 基本户', exact: true }).click()
}

async function chooseCounterparty(page: Page, category: 'CUSTOMER' | 'DEPARTMENT' = 'CUSTOMER') {
  await chooseFinanceSubjects(page, '主营收入', '盖章收入')
  const typeField = page.locator('.el-form-item').filter({ has: page.getByText('往来对象类型', { exact: true }) }).locator('.el-select')
  await typeField.click()
  await page.locator('.el-select-dropdown:visible').getByText(category === 'CUSTOMER' ? '品牌客户' : '内部部门', { exact: true }).click()
  const objectField = page.locator('.el-form-item').filter({ has: page.getByText('往来对象', { exact: true }) }).locator('.el-select')
  await objectField.click()
  await page.locator('.el-select-dropdown:visible').getByText(category === 'CUSTOMER' ? '测试客户' : '投标一部', { exact: true }).click()
}

async function chooseUnitPayee(page: Page, category = '客户', name = '测试客户', account: string | null = '测试客户 · 测试银行 · ****8899') {
  await chooseFinanceSubjects(page, '主营成本', '税金支出（定核公司、灵工、个体）')
  const selector = page.getByTestId('finance-payee-selector')
  const choose = async (label: string, option: string | RegExp, selectedLabel?: string) => {
    const field = selector.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: new RegExp(`^${label}$`) }) })
    const select = field.locator('.el-select')
    const combobox = select.getByRole('combobox')
    await expect(combobox).toBeEnabled()
    await combobox.press('ArrowDown')
    await expect(combobox).toHaveAttribute('aria-expanded', 'true')
    const popupId = await combobox.getAttribute('aria-controls')
    const popup = page.locator(`[id="${popupId}"]`)
    const target = popup.getByRole('option', { name: option, exact: typeof option === 'string' })
    await expect(target).toBeVisible()
    const targetId = await target.getAttribute('id')
    expect(targetId).not.toBeNull()
    const steps = await popup.getByRole('option').count()
    for (let step = 0; step <= steps; step++) {
      if (await combobox.getAttribute('aria-activedescendant') === targetId) break
      await combobox.press('ArrowDown')
    }
    await expect(combobox).toHaveAttribute('aria-activedescendant', targetId!)
    await combobox.press('Enter')
    await expect(select).toContainText(selectedLabel || option)
    await expect(combobox).toHaveAttribute('aria-expanded', 'false')
  }
  await choose('收款单位', new RegExp(`${name}.*${category}`), name)
  if (account) await choose('单位收款账户（选填）', account)
}

for (const kind of ['PAYMENT', 'INCOME'] as const) {
  test(`Mock：品牌${kind === 'PAYMENT' ? '请款' : '收款'}圆角账户区提供本门户账套入口`, async ({ page }) => {
    await workflowFixture(page, record(kind, 'account-navigation', 100))
    await page.goto(`${brandBase}/#/finance/${kind === 'PAYMENT' ? 'payment-requests' : 'income-registrations'}/new`)
    const panels = page.locator('.finance-account-panel')
    await expect(panels).toHaveCount(kind === 'PAYMENT' ? 2 : 1)
    const panel = panels.filter({ has: page.getByRole('link', {name:'前往账套管理',exact:true}) }).first()
    const link = panel.getByRole('link', { name: '前往账套管理', exact: true })
    await expect(link).toHaveCount(1)
    await expect(link).toHaveAttribute('href', '#/account-sets')
    await expectCompactActionButton(link)
    await panel.screenshot({ path: `playwright-report/button-navigation-20261113/brand-${kind.toLowerCase()}-account-management-button.png`, animations: 'disabled' })
    await link.click()
    await expect(page).toHaveURL(`${brandBase}/#/account-sets`)
    await expect(page.getByRole('tab', { name: '基本户', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('tab', { name: '本部门账户', exact: true })).toHaveAttribute('aria-selected', 'true')
  })
}

test('Mock：品牌请款暂无启用的本方账户时可在新标签页打开本品牌账套', async ({ page }) => {
  await workflowFixture(page, record('PAYMENT', 'own-account-empty', 100))
  await page.route(url => url.pathname === '/api/internal/finance/bank-accounts', route => route.fulfill({ json: [] }))
  await page.goto(`${brandBase}/#/finance/payment-requests/new`)
  await page.getByPlaceholder('填写请款用途及补充说明').fill('保留当前请款内容')
  const account = page.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '品牌主体付款账户' }) })
  await account.click()
  await expect(page.getByText('当前品牌主体暂无启用账户，请前往账套管理查看', { exact: true })).toBeVisible()
  await account.click()
  const link = page.getByRole('link', { name: '管理本方账户', exact: true })
  const [management] = await Promise.all([page.waitForEvent('popup'), link.click()])
  await expect(management).toHaveURL(`${brandBase}/#/account-sets?section=BANK`)
  await expect(page.getByPlaceholder('填写请款用途及补充说明')).toHaveValue('保留当前请款内容')
  await management.close()
})

test('Mock：品牌请款选择业主单位及原有公户，保存刷新回显且切换单位清除旧卡', async ({ page }) => {
  const initial = record('PAYMENT', 'owner-payee-edit', 100, 'RETURNED')
  initial.details = { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer', feeLines: [{ remark: '业主费用', amount: '100.00' }] }
  const current = await workflowFixture(page, initial)
  await completePaymentAccountFixture(page)
  await page.route(url => url.pathname === '/api/internal/finance/counterparty-options'
    && url.searchParams.get('category') === 'OWNER', route => route.fulfill({ json: [
    { category: 'OWNER', objectId: 'owner-directory-id', subjectId: 'owner-bank-subject', name: '测试业主单位', mapped: true },
  ] }))
  await page.route(url => url.pathname === '/api/internal/finance/recipient-accounts/context'
    && url.searchParams.get('counterpartyCategory') === 'OWNER', route => {
    expect(new URL(route.request().url()).searchParams.get('counterpartyObjectId')).toBe('owner-directory-id')
    return unitAccountContextFixture(route, [{ accountReferenceId: 'existing-owner-card', subjectId: 'owner-bank-subject', accountName: '测试业主单位', bankName: '业主银行', maskedAccountNumber: '****5566', accountAttribute: 'BASIC', status: 'ACTIVE', version: 3 }])
  })
  await page.goto(`${brandBase}/#/finance/payment-requests/${initial.id}/edit`)
  await chooseUnitPayee(page, '业主单位', '测试业主单位', '测试业主单位 · 业主银行 · ****5566')
  await choosePaymentAccount(page)
  await expect(page.getByRole('button', { name: '提交请款', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: '保存修改', exact: true }).click()
  const drawer = page.locator('.brand-finance-record-drawer')
  await expect(drawer).toContainText('测试业主单位')
  await expect(drawer).not.toContainText('收款账户类型')
  await expect(drawer).not.toContainText('收款账户实际持有人')
  expect(current().details).not.toHaveProperty('payeeAccountAttribute')
  expect(current().details).not.toHaveProperty('payeeAccountHolder')
  expect(current().details).toMatchObject({
    counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer',
    payeeType: 'UNIT', payeeCounterpartyCategory: 'OWNER', payeeCounterpartyObjectId: 'owner-directory-id',
    payeeCounterpartySubjectId: 'owner-bank-subject', payeeAccountReferenceId: 'existing-owner-card', payeeAccountVersion: 3, payeeBankCard: '****5566',
  })
  await page.reload()
  await page.getByRole('button', { name: '修改登记', exact: true }).click()
  const selector = page.getByTestId('finance-payee-selector')
  await expect(selector).toContainText('****5566')
  const unitField = selector.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: /^收款单位$/ }) })
  await unitField.locator('.el-select').click()
  await page.getByRole('option', { name: /测试客户.*客户/ }).click()
  await expect(selector.locator('.el-form-item').filter({ hasText: '单位收款账户（选填）' }).locator('.el-select')).toContainText('可选已维护账户')
  await expect(selector).not.toContainText('****5566')
  await expectInvalidSubmission(page, 'payeeBankCard')
})

test('品牌新建本方请款选用单位银行卡，不自动建立往来对象', async ({ page }) => {
  const current = await workflowFixture(page, record('PAYMENT', 'payee-only-draft', 100))
  await page.goto(`${brandBase}/#/finance/payment-requests/new`)
  await chooseUnitPayee(page)
  await choosePaymentAccount(page)
  await page.getByPlaceholder('填写费用内容和用途').fill('合成品牌单位费用')
  await page.getByRole('spinbutton').fill('100')
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.locator('.brand-finance-record-drawer')).toBeVisible()
  expect(current().details).toMatchObject({
    payeeType: 'UNIT', payeeCounterpartyCategory: 'CUSTOMER', payeeCounterpartyObjectId: 'brand-customer',
    payeeAccountReferenceId: 'brand-unit-account',
  })
  expect(current().details).not.toHaveProperty('counterpartyCategory')
  expect(current().details).not.toHaveProperty('counterpartyObjectId')
})

test('品牌草稿从受托付款切回本方，明确清除原委托往来且保留实际收款方', async ({ page }) => {
  const initial = record('PAYMENT', 'return-to-own-payment', 100)
  initial.details = {
    entrusted: true, principalSubjectId: 'bid-subject', agentSubjectId: context.subjectId,
    counterpartyCategory: 'DEPARTMENT', counterpartyObjectId: 'dept-bid', counterpartyObjectName: '投标一部', counterpartyDepartmentId: 'dept-bid',
    feeLines: [{ remark: '合成品牌单位费用', amount: '100.00' }],
  }
  const current = await workflowFixture(page, initial)
  await page.goto(`${brandBase}/#/finance/payment-requests/${initial.id}/edit`)
  await page.locator('label.el-radio').filter({ hasText: /^否$/ }).click()
  await chooseUnitPayee(page)
  await choosePaymentAccount(page)
  await page.getByRole('button', { name: '保存修改', exact: true }).click()
  await expect(page.locator('.brand-finance-record-drawer')).toBeVisible()
  expect(current().details).toMatchObject({
    entrusted: false, principalSubjectId: '', agentSubjectId: '',
    counterpartyCategory: '', counterpartyObjectId: '', counterpartyObjectName: '', counterpartyDepartmentId: '',
    payeeType: 'UNIT', payeeCounterpartyCategory: 'CUSTOMER', payeeCounterpartyObjectId: 'brand-customer',
    payeeAccountReferenceId: 'brand-unit-account',
  })
})

test('业主目录加载失败可继续手填品牌请款的单位账户', async ({ page }) => {
  await workflowFixture(page, record('PAYMENT', 'owner-directory-error', 100))
  await page.route(url => url.pathname === '/api/internal/finance/counterparty-options'
    && url.searchParams.get('category') === 'OWNER', route =>
    route.fulfill({ status: 503, json: { message: '业主单位目录暂不可用' } }))
  await page.goto(`${brandBase}/#/finance/payment-requests/new`)
  const selector = page.getByTestId('finance-payee-selector')
  await selector.getByText('单位', { exact: true }).click()
  await expect(selector.getByText('业主单位目录暂不可用')).toBeVisible()
  await expect(page.getByLabel('收款账户户名', {exact:true})).toBeEditable()
  await expectInvalidSubmission(page, 'payeeAccountName')
})

test('Mock：品牌请款通过共享收款单位目录选择单位卡并保存稳定引用', async ({ page }) => {
  const initial = record('PAYMENT', 'payee-type-edit', 100, 'RETURNED')
  initial.allowedActions = ['READ', 'EDIT', 'SUBMIT']
  initial.details = { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer', feeLines: [{ remark: '日常费用', amount: '100.00' }] }
  const current = await workflowFixture(page, initial)
  await completePaymentAccountFixture(page)
  await page.goto(`${brandBase}/#/finance/payment-requests/${initial.id}/edit`)
  await chooseUnitPayee(page)
  await choosePaymentAccount(page)
  const submit = page.getByRole('button', { name: '提交请款', exact: true })
  await expect(submit).toBeEnabled()
  await expect(page.getByRole('combobox', { name: '收款账户类型', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '保存修改', exact: true }).click()
  await expect(page.locator('.brand-finance-record-drawer')).toContainText('测试客户')
  expect(current().details).toMatchObject({ payeeType: 'UNIT', payeeCounterpartyCategory: 'CUSTOMER', payeeCounterpartyObjectId: 'brand-customer', payeeAccountReferenceId: 'brand-unit-account', payeeAccountVersion: 2, payeeBankCard: '****8899' })
  await page.reload()
  await page.getByRole('button', { name: '修改登记', exact: true }).click()
  await expect(page.getByTestId('finance-payee-selector')).toContainText('****8899')
  await expect(page.getByRole('button', { name: '提交请款', exact: true })).toBeEnabled()
})

test('Mock：新选单位后默认基本户，仍可改选一般户', async ({ page }) => {
  await workflowFixture(page, record('PAYMENT', 'basic-payee-default', 100, 'RETURNED'))
  await completePaymentAccountFixture(page)
  await page.route(url => url.pathname === '/api/internal/finance/recipient-accounts/context', route => unitAccountContextFixture(route, [
    { accountReferenceId: 'customer-basic', subjectId: 'brand-customer', accountName: '测试客户基本户', bankName: '测试银行', maskedAccountNumber: '****1111', accountAttribute: 'BASIC', status: 'ACTIVE', version: 1 },
    { accountReferenceId: 'customer-general', subjectId: 'brand-customer', accountName: '测试客户一般户', bankName: '测试银行', maskedAccountNumber: '****2222', accountAttribute: 'GENERAL', status: 'ACTIVE', version: 2 },
  ]))
  await page.goto(`${brandBase}/#/finance/payment-requests/new`)
  const selector = page.getByTestId('finance-payee-selector')
  await selector.getByText('单位', { exact: true }).click()
  const unitField = selector.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: /^收款单位$/ }) })
  await unitField.locator('.el-select').click()
  await page.getByRole('option', { name: /测试客户.*客户/ }).click()
  const accountField = selector.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: /^单位收款账户（选填）$/ }) })
  await expect(accountField.locator('.el-select')).toContainText('测试客户基本户')
  await accountField.locator('.el-select').click()
  await page.locator('.el-select-dropdown:visible').getByRole('option', { name: /测试客户一般户/ }).click()
  await expect(accountField.locator('.el-select')).toContainText('测试客户一般户')
})

test('Mock：品牌单位收款卡按单位动作保存，个人档案能力不授予或阻断单位新建', async ({ page }) => {
  await workflowFixture(page, record('PAYMENT', 'unit-account-capabilities', 100))
  let allowUnitCreate = false
  const writes: unknown[] = []
  const savedAccount = {
    accountReferenceId: 'verified-unit-account', subjectId: 'brand-customer', accountName: '实际单位收款户',
    bankName: '测试开户银行', maskedAccountNumber: '****5555', accountAttribute: 'GENERAL', status: 'ACTIVE', version: 0,
  }
  await page.route('**/api/internal/finance/payee-persons/context', route => route.fulfill({ json: {
    subjectId: context.subjectId, businessDepartmentId: brandDepartmentId,
    allowedActions: allowUnitCreate ? [] : ['MAINTAIN_BANK_ACCOUNT'],
  } }))
  await page.route('**/api/internal/finance/recipient-accounts/context?*', route =>
    unitAccountContextFixture(route, writes.length ? [savedAccount] : [], allowUnitCreate ? ['CREATE_ACCOUNT'] : []))
  await page.route('**/api/internal/finance/counterparty-bank-accounts/CUSTOMER/brand-customer', route => {
    expect(route.request().method()).toBe('POST')
    writes.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: savedAccount })
  })
  const open = async () => {
    await page.goto(`${brandBase}/#/finance/payment-requests/new`)
    await page.getByTestId('finance-payee-selector').getByText('单位', { exact: true }).click()
    await chooseUnitPayee(page, '客户', '测试客户', null)
    await expect(page.getByLabel('收款账户户名', { exact: true })).toBeEditable()
    await page.getByLabel('收款账户户名', { exact: true }).fill(savedAccount.accountName)
    await page.getByLabel('收款账号', { exact: true }).fill('000000005555')
    await page.getByLabel('开户银行', { exact: true }).fill(savedAccount.bankName)
  }
  await open()
  const create = page.getByRole('button', { name: '保存为单位收款账户', exact: true })
  await expect(create).toHaveCount(0)
  expect(writes).toHaveLength(0)
  allowUnitCreate = true
  await page.reload()
  await open()
  await create.click()
  await expect.poll(() => writes).toEqual([{ account: {
    departmentId: brandDepartmentId, accountName: savedAccount.accountName, bankName: savedAccount.bankName,
    maskedAccountNumber: '000000005555', accountAttribute: 'GENERAL',
  } }])
  await expect(page.getByLabel('收款账号', { exact: true })).toHaveValue('****5555')
})

test('品牌主体核验后可从侧栏访问财务列表和系统台账', async ({ page }) => {
  await baseFixture(page)
  await page.route('**/api/internal/finance/income-records', route => route.fulfill({ json: [{ ...record('INCOME', 'income-1', 100, 'SUBMITTED'), actualAmount: 100, allowedActions: ['READ', 'INCOME_RETURN', 'INCOME_CONFIRM'] }, record('INCOME', 'income-draft', 50)] }))
  await page.goto(`${brandBase}/#/finance/income-registrations`)
  await expect(page.getByRole('heading', { name: '收款记录' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: '财务登记筛选' }).getByRole('button', { name: '新增收款' })).toBeVisible()
  await expect(page.getByText('income-1')).toBeVisible()
  const rowActions = page.locator('.table-row-actions').first()
  const viewAction = rowActions.locator('.table-row-actions__secondary')
  await expect(viewAction).toHaveText('查看')
  const confirmAction = rowActions.locator('.table-row-actions__primary')
  await expect(confirmAction).toHaveText('到账确认')
  await expect(rowActions.getByRole('button', { name: '退回', exact: true })).toBeVisible()
  const actionsCell = rowActions.locator('xpath=ancestor::td')
  for (const width of [1100, 1600]) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(async () => Math.round((await actionsCell.boundingBox())?.width || 0)).toBeGreaterThanOrEqual(240)
    const buttonRows: number[] = []
    for (const button of await rowActions.getByRole('button').all()) {
      await expect(button).toBeVisible()
      const cellBox = await actionsCell.boundingBox()
      const buttonBox = await button.boundingBox()
      expect(buttonBox!.x).toBeGreaterThanOrEqual(cellBox!.x)
      expect(buttonBox!.x + buttonBox!.width).toBeLessThanOrEqual(cellBox!.x + cellBox!.width)
      buttonRows.push(Math.round(buttonBox!.y))
    }
    expect(new Set(buttonRows).size).toBe(1)
  }
  await page.setViewportSize({ width: 2560, height: 900 })
  const table = page.locator('.real-finance-table')
  const track = table.locator('.el-table__body-wrapper .el-scrollbar__bar.is-horizontal')
  const thumb = track.locator('.el-scrollbar__thumb')
  await expect(thumb).toBeVisible()
  const trackBox = (await track.boundingBox())!
  const thumbBox = (await thumb.boundingBox())!
  const tableBox = (await table.boundingBox())!
  const lastRowBox = (await table.getByRole('row').last().boundingBox())!
  expect(trackBox.y).toBeGreaterThanOrEqual(lastRowBox.y + lastRowBox.height)
  expect(trackBox.width).toBeGreaterThan(tableBox.width - 8)
  const actionsBeforeScroll = (await actionsCell.boundingBox())!
  const dragX = thumbBox.x + thumbBox.width / 2
  const dragY = thumbBox.y + thumbBox.height / 2
  await page.mouse.move(dragX, dragY)
  await page.mouse.down()
  await page.mouse.move(dragX + trackBox.width - thumbBox.width + 4, dragY, { steps: 8 })
  await page.mouse.up()
  const scrollArea = table.locator('.el-table__body-wrapper .el-scrollbar__wrap')
  await expect.poll(() => scrollArea.evaluate(element =>
    element.scrollLeft > 0 && element.scrollWidth - element.clientWidth - element.scrollLeft <= 1,
  )).toBe(true)
  const actionsAfterScroll = (await actionsCell.boundingBox())!
  const amountBox = (await table.getByRole('columnheader', { name: '到账金额（元）' }).boundingBox())!
  expect(actionsAfterScroll.x).toBeCloseTo(actionsBeforeScroll.x)
  expect(amountBox.x + amountBox.width).toBeLessThanOrEqual(actionsAfterScroll.x + 1)
  await expect(viewAction).toBeInViewport()
  await scrollArea.evaluate(element => { element.scrollLeft = 0 })
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.screenshot({ path: 'test-results/brand-income-row-actions.png', fullPage: true })
  await expect.poll(() => confirmAction.evaluate(element => getComputedStyle(element).color)).toBe('rgb(40, 104, 178)')
  await page.getByRole('combobox', { name: '办理状态筛选' }).press('Enter')
  await page.locator('.el-select-dropdown:visible').getByText('草稿', { exact: true }).click()
  await page.getByRole('button', { name: '查询' }).click()
  await expect(page.getByText('income-draft')).toBeVisible()
  await expect(page.getByText('income-1')).toHaveCount(0)
  await page.getByRole('button', { name: '重置' }).click()
  await installBrandLedgerFixture(page, { installSession: false })
  await page.getByRole('link', { name: '系统台账' }).click()
  await expect(page).toHaveURL(/#\/finance\/ledger$/)
  await expect(page.getByText('event-1')).toBeVisible()
  await page.getByText('event-1').click()
  await expect(page.getByText('已确认付款事实')).toHaveCount(2)
  await page.locator('.el-drawer:visible .el-drawer__close-btn').first().click()
  await page.getByRole('link', { name: '主体账户往来', exact: true }).click()
  await expect(page).toHaveURL(/#\/finance\/ledger\/obligations$/)
  await expect(page.getByText('主体账户往来 · 共 1 条')).toBeVisible()
  await expect(page.getByLabel('当前筛选结果汇总').getByText('未结清应收总额')).toBeVisible()
  await expect(page.getByLabel('当前筛选结果汇总')).toContainText('1,000.00')
  await expect(page.locator('.finance-ledger-view .el-table__body').last()).toContainText('测试客户')
  await page.reload()
  await expect(page.getByText('主体账户往来 · 共 1 条')).toBeVisible()
})

test('品牌请款按是否委托查询并在分页后重置结果', async ({ page }) => {
  await baseFixture(page)
  const rows = Array.from({ length: 12 }, (_, index) => ({
    ...record('PAYMENT', `brand-payment-${index + 1}`, 100),
    details: { entrusted: index === 11 },
  }))
  await page.route('**/api/internal/finance/payment-requests', route => route.fulfill({ json: rows }))
  await page.goto(`${brandBase}/#/finance/payment-requests`)
  const workspace = page.getByTestId('shared-finance-workspace')
  await expect(workspace.getByText('12 条记录')).toBeVisible()
  await expect(workspace.getByText('brand-payment-12', { exact: true })).toHaveCount(0)
  await workspace.locator('.btn-next').click()
  await expect(workspace.getByText('brand-payment-12', { exact: true })).toBeVisible()
  await workspace.getByRole('combobox', { name: '是否委托筛选' }).press('Enter')
  await page.locator('.el-select-dropdown:visible').getByText('是', { exact: true }).click()
  await workspace.getByRole('button', { name: '查询' }).click()
  await expect(workspace.getByText('1 条记录', { exact: true })).toBeVisible()
  await expect(workspace.getByText('brand-payment-12', { exact: true })).toBeVisible()
  await workspace.getByRole('button', { name: '重置' }).click()
  await expect(workspace.getByText('12 条记录')).toBeVisible()
  await expect(workspace.getByText('brand-payment-12', { exact: true })).toHaveCount(0)
})

test('品牌收款从列表退回时使用所选审核节点的命令', async ({ page }) => {
  const initial = {
    ...record('INCOME', 'income-review-return', 100, 'SUBMITTED'),
    allowedActions: ['READ', 'INCOME_APPROVE', 'INCOME_RETURN'],
  }
  await workflowFixture(page, initial)
  await page.goto(`${brandBase}/#/finance/income-registrations`)
  const row = page.getByRole('row').filter({ hasText: initial.id })
  await row.getByRole('button', { name: '退回', exact: true }).first().click()
  const dialog = page.getByRole('dialog', { name: '退回收款登记' })
  await dialog.locator('textarea').fill('请核实汇款人')
  const review = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/department-review'))
  await dialog.getByRole('button', { name: '确认退回' }).click()
  expect((await review).postDataJSON()).toMatchObject({ approved: false, reason: '请核实汇款人' })
  await expect(row).toContainText('退回补充')
})

// 旧events-only台账的三个用例由brand-system-ledger.spec.ts按公共聚合契约完整替代。

test('品牌主体核验失败时不查询财务业务接口', async ({ page }) => {
  const requests: string[] = []
  await baseFixture(page, { contextStatus: 403, requests })
  await page.goto(`${brandBase}/#/finance/income-registrations`)
  await expect(page.getByRole('alert')).toHaveText('当前账号未绑定有效品牌公司，请联系管理员。')
  expect(requests).toEqual([])
})

test('品牌真实页面收到401后重核会话并退出，原主体数据不再展示', async ({ page }) => {
  const initial = record('PAYMENT', 'payment-expired-session', 200)
  await workflowFixture(page, initial)
  await page.goto(`${brandBase}/#/finance/payment-requests`)
  const row = page.locator('.el-table__body tbody tr').filter({ hasText: initial.id })
  await expect(row).toBeVisible()
  await page.route('**/api/internal/auth/me', route => route.fulfill({ status: 401, json: { message: '当前会话已失效。' } }))
  await page.route(`**/api/internal/finance/payment-requests/${initial.id}`, route => route.fulfill({ status: 401, json: { message: '当前会话已失效。' } }))
  await row.getByRole('button', { name: '查看', exact: true }).click()
  await expect(page).toHaveURL(/\/login\.html$/)
  await expect(page.getByText(initial.id, { exact: true })).toHaveCount(0)
})

test('请款登记菜单默认展示记录列表，新增按钮打开整页表单', async ({ page }) => {
  await baseFixture(page)
  await page.route('**/api/internal/finance/payment-requests', route => route.fulfill({ json: [] }))
  await page.goto(`${brandBase}/#/finance/payment-requests`)
  await expect(page).toHaveURL(/#\/finance\/payment-requests$/)
  await expect(page.getByRole('heading', { name: '请款记录', exact: true })).toHaveCount(0)
  await expect(page.getByRole('region', { name: '财务登记筛选' }).getByRole('button', { name: '新增请款' })).toBeVisible()
  await page.getByRole('button', { name: '新增请款' }).click()
  await expect(page).toHaveURL(/#\/finance\/payment-requests\/new$/)
  const form = page.getByTestId('shared-payment-request-form')
  const summary = form.getByLabel('申请信息', { exact: true })
  const fees = form.getByTestId('shared-payment-fee-editor')
  const delegation = form.getByText('是否委托', { exact: true })
  await expect(summary).toBeVisible()
  await expect(fees).toBeVisible()
  await expect(delegation).toBeVisible()
  const [summaryBox, feesBox, delegationBox] = await Promise.all([summary.boundingBox(), fees.boundingBox(), delegation.boundingBox()])
  expect(summaryBox!.y + summaryBox!.height).toBeLessThan(feesBox!.y)
  expect(feesBox!.y + feesBox!.height).toBeLessThanOrEqual(delegationBox!.y)
  await expect(form.getByRole('radio', { name: '否', exact: true })).toBeChecked()
  const feeHeaders = fees.getByRole('columnheader')
  await expect(feeHeaders).toHaveText(['序号', '一级任务', '二级任务', '说明备注（选填）', '项目名称', '款项金额（元）', '操作'])
  const selectTask = form.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true })
  const dailyExpense = fees.getByRole('switch', { name: '部门日常费用（不关联项目）' })
  await expect(selectTask).toBeEnabled()
  await dailyExpense.press('Space')
  await expect(feeHeaders).toHaveText(['序号', '说明备注（选填）', '款项金额（元）', '操作'])
  await expect(selectTask).toHaveCount(0)
  await dailyExpense.press('Space')
  await expect(selectTask).toBeEnabled()
  await page.screenshot({ path: 'test-results/ui-review/brand-fee-detail-columns.png', fullPage: true, animations: 'disabled' })
  await form.locator('label.el-radio').filter({ hasText: /^是$/ }).click()
  await expect(form.getByText('委托方', { exact: true })).toBeVisible()
  await expect(form.getByText('受托方', { exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/ui-review/brand-payment-form-aligned.png', fullPage: true, animations: 'disabled' })
  await expect(summary).toContainText('品牌操作员')
  await expect(summary).toContainText('测试品牌')
  await expect(summary.locator('input')).toHaveCount(0)
  await expect(summary).not.toContainText('提交后生成')
  await expect(page.locator('.el-dialog')).toHaveCount(0)
})

test('单位收款目录加载失败时，品牌请款表单显示服务端错误', async ({ page }) => {
  await workflowFixture(page, record('PAYMENT', 'payment-unit-directory-error', 100))
  await page.route(url => url.pathname === '/api/internal/finance/counterparty-options'
    && new URL(url.href).searchParams.get('category') === 'AGENT', route =>
    route.fulfill({ status: 503, json: { message: '品牌单位目录暂不可用' } }))
  await page.goto(`${brandBase}/#/finance/payment-requests`)
  await page.getByRole('button', { name: '新增请款' }).click()
  const selector = page.getByTestId('finance-payee-selector')
  await selector.getByText('单位', { exact: true }).click()
  await expect(selector.getByText('品牌单位目录暂不可用')).toBeVisible()
})

test('个人收款档案目录返回503时仍可手填本笔账户', async ({ page }) => {
  await workflowFixture(page, record('PAYMENT', 'payment-person-directory-error', 100))
  await page.route(url => url.pathname === '/api/internal/finance/payee-persons', route =>
    route.fulfill({ status: 503, json: { message: '个人收款档案目录暂不可用' } }))
  await page.goto(`${brandBase}/#/finance/payment-requests`)
  await page.getByRole('button', { name: '新增请款' }).click()

  const selector = page.getByTestId('finance-payee-selector')
  await selector.getByText('其他个人', { exact: true }).click()
  await expect(selector.getByText('个人收款档案目录暂不可用', { exact: true })).toBeVisible()
  await expect(page.getByLabel('收款账户户名', { exact: true })).toBeEditable()
  await expectInvalidSubmission(page, 'payeeAccountName')
})

test('个人银行卡目录返回503时仍可手填本笔账户', async ({ page }) => {
  await workflowFixture(page, record('PAYMENT', 'payment-person-account-error', 100))
  await page.route(url => url.pathname === '/api/internal/finance/payee-persons', route =>
    route.fulfill({ json: [{ payeeId: 'payee-external', personId: 'person-external', displayName: '外部收款人', status: 'ACTIVE', version: 0 }] }))
  await page.route(url => url.pathname === '/api/internal/finance/payee-persons/payee-external/bank-accounts', route =>
    route.fulfill({ status: 503, json: { message: '个人银行卡目录暂不可用' } }))
  await page.goto(`${brandBase}/#/finance/payment-requests`)
  await page.getByRole('button', { name: '新增请款' }).click()

  const selector = page.getByTestId('finance-payee-selector')
  await selector.getByText('其他个人', { exact: true }).click()
  const payeeField = selector.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: /^个人收款档案$/ }) })
  await payeeField.locator('.el-select').click()
  await page.locator('.el-select-dropdown:visible').getByText('外部收款人', { exact: true }).click()
  await expect(selector.getByText('个人银行卡目录暂不可用', { exact: true })).toBeVisible()
  await expect(page.getByLabel('收款账户户名', { exact: true })).toBeEditable()
  await expectInvalidSubmission(page, 'payeeAccountName')
})

test('列表操作按记录授权显示，查看使用只读抽屉，审核使用独立居中弹窗', async ({ page }) => {
  const initial = record('PAYMENT', 'payment-actions-1', 200, 'SUPERVISOR_REVIEW')
  initial.allowedActions = ['READ', 'APPROVE', 'RETURN']
  await workflowFixture(page, initial)
  await page.goto(`${brandBase}/#/finance/payment-requests`)
  const row = page.locator('.el-table__body tbody tr').filter({ hasText: 'payment-actions-1' })
  await expect(row.getByRole('button', { name: '查看' })).toBeVisible()
  await expect(row.getByRole('button', { name: '审核' })).toBeVisible()
  await expect(row.getByRole('button', { name: '退回' })).toBeVisible()
  await expect(row.getByRole('button', { name: '修改' })).toHaveCount(0)
  await expect(row.getByRole('button', { name: '删除' })).toHaveCount(0)
  await row.getByRole('button', { name: '审核' }).click()
  await expect(page.locator('.brand-finance-action-dialog')).toBeVisible()
  await expect(page.locator('.brand-finance-record-drawer')).toBeHidden()
  await page.locator('.brand-finance-action-dialog').getByRole('button', { name: '取消' }).click()
  await row.getByRole('button', { name: '查看' }).click()
  await expect(page).toHaveURL(/#\/finance\/payment-requests$/)
  await expect(page.locator('.brand-finance-record-drawer')).toBeVisible()
  await expect(page.locator('.brand-finance-record-drawer input')).toHaveCount(0)
})

test('空allowedActions记录不暴露列表办理入口', async ({ page }) => {
  const initial = record('PAYMENT', 'payment-no-actions', 200)
  initial.allowedActions = []
  await workflowFixture(page, initial)
  await page.goto(`${brandBase}/#/finance/payment-requests`)
  await expect(page.getByRole('region', { name: '财务登记筛选' })).toBeVisible()
  await expect(page.getByText('payment-no-actions', { exact: true })).toHaveCount(0)
  await expect(page.locator('.el-table__body tbody tr').getByRole('button')).toHaveCount(0)
})

for (const conflict of ['revoked-action', 'stale-version'] as const) {
  test(`品牌真实页面共享编排拒绝${conflict === 'revoked-action' ? '刚被撤销的审核动作' : '过期审核版本'}`, async ({ page }) => {
    const initial = record('PAYMENT', 'payment-fresh-authorization', 200, 'SUPERVISOR_REVIEW')
    initial.allowedActions = ['READ', 'APPROVE']
    const current = await workflowFixture(page, initial)
    let approvals = 0
    page.on('request', request => { if (new URL(request.url()).pathname.endsWith('/approve')) approvals++ })
    await page.goto(`${brandBase}/#/finance/payment-requests`)
    await page.locator('.el-table__body tbody tr').filter({ hasText: initial.id }).getByRole('button', { name: '审核', exact: true }).click()
    await expect(page.locator('.brand-finance-action-dialog')).toBeVisible()
    if (conflict === 'revoked-action') current().allowedActions = ['READ']
    else current().version = 2
    await page.locator('.brand-finance-action-dialog').getByRole('button', { name: '审核通过' }).click()
    await expect(page.getByText(conflict === 'revoked-action' ? '当前记录没有此操作权限，请刷新后重试。' : '记录已被其他人更新，请刷新后重试。', { exact: true })).toBeVisible()
    expect(approvals).toBe(0)
    expect(current().status).toBe('SUPERVISOR_REVIEW')
  })
}

for (const editable of [true, false]) {
  test(`共享附件操作可下载，${editable ? '可编辑记录提供移除' : '只读记录禁止移除'}`, async ({ page }) => {
    const initial = record('INCOME', 'attachment-actions-1', 100, editable ? 'RETURNED' : 'FINANCE_PENDING')
    initial.attachmentIds = ['receipt-1']
    initial.allowedActions = editable ? ['READ', 'EDIT', 'ATTACH'] : ['READ']
    await workflowFixture(page, initial, editable ? { 'receipt-1': ['REMOVE'] } : {})
    await page.goto(`${brandBase}/#/finance/income-registrations/attachment-actions-1`)
    const actions = page.getByTestId('shared-finance-record-detail').locator('.business-attachment-rows__actions')
    await expect(actions.getByRole('button', { name: '预览', exact: true })).toBeVisible()
    await expect(actions.getByRole('button', { name: '移除', exact: true })).toHaveCount(editable ? 1 : 0)
    await actions.getByRole('button', { name: '预览', exact: true }).click()
    const preview = page.getByRole('dialog', { name: '文件预览', exact: true })
    await expect(preview.locator('iframe')).toHaveAttribute('src', `/api/internal/document-versions/version-receipt-1/content?preview=true&businessDepartmentId=${brandDepartmentId}`)
    await preview.getByRole('button', { name: '关闭预览', exact: true }).click()
    await expectDocumentDownload(page, () => actions.getByRole('link', { name: /^下载/ }).click(), {
      versionId: 'version-receipt-1', filename: '到账凭证.pdf', bytes: Buffer.from('attachment'),
    })
  })
}

test('品牌退回收款编辑页回显固定回单，并按现有授权移除', async ({ page }) => {
  const initial = record('INCOME', 'receipt-edit-rows', 100, 'RETURNED')
  initial.attachmentIds = ['edit-receipt']
  await workflowFixture(page, initial, { 'edit-receipt': ['REMOVE', 'REPLACE'] })
  await page.goto(`${brandBase}/#/finance/income-registrations/${initial.id}/edit`)
  const attachments = page.getByTestId('shared-finance-registration-attachments')
  await expect(attachments.getByRole('listitem')).toContainText(/到账凭证\.pdf[\s\S]*10 B[\s\S]*2026/)
  await expect(attachments.getByRole('link', { name: '下载到账凭证.pdf' })).toHaveAttribute(
    'href', `/api/internal/document-versions/version-edit-receipt/content?businessDepartmentId=${brandDepartmentId}`,
  )
  const removed = page.waitForRequest(request => request.method() === 'DELETE'
    && new URL(request.url()).pathname.endsWith(`${initial.id}/document-evidence/edit-receipt`))
  await attachments.getByRole('button', { name: '移除', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '移除附件', exact: true })
  await expect(dialog.getByText('到账凭证.pdf', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: '确认移除', exact: true }).click()
  expect((await removed).postDataJSON()).toEqual({ expectedVersion: initial.version })
  await expect(attachments.getByRole('listitem')).toHaveCount(0)
})

test('品牌待补票只能更正待审核票据，原付款凭证保持只读', async ({ page }) => {
  const initial = record('PAYMENT', 'paid-correct-invoice', 100, 'TICKET_PENDING')
  initial.actualAmount = 100
  initial.invoiceMode = 'PAID_BEFORE_INVOICE'
  initial.allowedActions = ['READ', 'ATTACH', 'INVOICE_REVIEW']
  initial.attachmentIds = ['payment-proof-1', 'old-invoice-1']
  const current = await workflowFixture(page, initial, { 'old-invoice-1': ['REMOVE', 'REPLACE'] })
  const { uploads } = await installBrandUpload(page, current, 'INVOICE')
  await page.goto(`${brandBase}/#/finance/payment-requests/${initial.id}`)
  const detail = page.getByTestId('shared-finance-record-detail')
  const proof = detail.getByRole('listitem').filter({ hasText: '支付凭证.pdf' })
  await expect(proof).toBeVisible()
  await expect(proof.getByRole('button', { name: '替换附件' })).toHaveCount(0)
  await expect(proof.getByRole('button', { name: '移除' })).toHaveCount(0)
  await detail.getByRole('listitem').filter({ hasText: '申请票据.pdf' }).getByRole('button', { name: '替换附件' }).click()
  const dialog = page.getByRole('dialog', { name: '替换附件', exact: true })
  const picker = page.waitForEvent('filechooser')
  await dialog.getByRole('button', { name: '选择替换文件' }).click()
  await (await picker).setFiles({ name: '更正票据.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 synthetic invoice') })
  await dialog.getByRole('button', { name: '确认替换' }).click()
  await expect(dialog).toBeHidden()
  await expect(detail.getByText('更正票据.pdf', { exact: true })).toBeVisible()
  await expect(proof).toBeVisible()
  expect(uploads[0]?.metadata.businessLink).toMatchObject({ replaceAttachmentId: 'old-invoice-1', usageType: 'INVOICE', expectedBusinessVersion: initial.version })
  expect(current()).toMatchObject({ actualAmount: 100, status: 'TICKET_PENDING', attachmentIds: ['payment-proof-1', uploads[0]!.attachmentId] })
})

test('品牌更正待确认付款凭证后保留原转账行，不把第二笔回单挂到第一笔', async ({ page }) => {
  const initial = record('PAYMENT', 'correct-proof-by-bank-line', 100, 'AWAITING_PAYMENT')
  initial.details = { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer', accountReferenceId: 'brand-account-1' }
  initial.attachmentIds = ['fixed-first-proof', 'wrong-second-proof']
  initial.attachmentNames = { 'fixed-first-proof': '首笔回单.pdf', 'wrong-second-proof': '次笔旧回单.pdf' }
  initial.allowedActions = ['READ', 'PAYMENT_CONFIRM']
  const current = await workflowFixture(page, initial, { 'wrong-second-proof': ['REPLACE'] })
  const { uploads } = await installBrandUpload(page, current, 'PAYMENT_PROOF')
  await page.goto(`${brandBase}/#/finance/payment-requests/${initial.id}`)
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '付款确认', exact: true }).click()
  const payment = page.getByRole('dialog', { name: '确认实际付款' })
  const component = payment.getByTestId('shared-payment-confirmation')
  await component.getByRole('button', { name: '分多笔付款', exact: true }).click()
  const line = component.locator('.finance-confirmation-bank-line')
  await component.getByRole('spinbutton').first().fill('40')
  await line.getByRole('spinbutton').fill('60')
  await line.locator('.el-select').first().click()
  await page.getByRole('option', { name: '测试品牌 · ****1234 · 测试银行 · 基本户', exact: true }).click()
  const firstEvidence = component.locator('[data-validation-field="bankTransactions.0.evidenceAttachmentIds"]').getByRole('combobox')
  const secondEvidence = line.locator('[data-validation-field="bankTransactions.1.evidenceAttachmentIds"]').getByRole('combobox')
  for (const selector of [firstEvidence, secondEvidence]) {
    await selector.press('ArrowDown')
    const dropdown = await selector.getAttribute('aria-controls')
    await page.locator(`[id="${dropdown}"]`).getByRole('option', { name: '次笔旧回单.pdf', exact: true }).click()
    await selector.press('Escape')
  }
  await component.getByRole('listitem').filter({ hasText: '次笔旧回单.pdf' }).getByRole('button', { name: '替换附件' }).click()
  const correction = page.getByRole('dialog', { name: '替换附件', exact: true })
  const picker = page.waitForEvent('filechooser')
  await correction.getByRole('button', { name: '选择替换文件' }).click()
  await (await picker).setFiles({ name: '次笔新回单.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 second proof') })
  await correction.getByRole('button', { name: '确认替换' }).click()
  await expect(correction).toBeHidden()
  const posted = page.waitForRequest(request => request.url().endsWith(`/${initial.id}/confirm`) && request.method() === 'POST')
  await payment.getByRole('button', { name: '确认付款', exact: true }).click()
  expect((await posted).postDataJSON()).toMatchObject({ version: 1, bankTransactions: [
    { amount: 40, evidenceAttachmentIds: ['fixed-first-proof'] },
    { amount: 60, evidenceAttachmentIds: [uploads[0]!.attachmentId] },
  ] })
})

test('收款可在填表页直接上传回单并提交，列表查看打开只读右侧详情栏', async ({ page }) => {
  const getRecord = await workflowFixture(page, record('INCOME', 'income-flow-1', 100))
  await completePaymentAccountFixture(page)
  const uploads = await installBrandUpload(page, getRecord, 'EVIDENCE')
  const writes: Array<{ path: string; body: Record<string, unknown> }> = []
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().includes('/finance/income-records')) {
      writes.push({ path: new URL(request.url()).pathname, body: request.postDataJSON() })
    }
  })
  await page.goto(`${brandBase}/#/finance/income-registrations`)
  await page.getByRole('button', { name: '新增收款' }).click()
  await expect(page).toHaveURL(/#\/finance\/income-registrations\/new$/)
  await expect(page.getByTestId('shared-income-registration-form').getByLabel('申请信息', { exact: true })).toBeVisible()
  await page.getByRole('spinbutton').nth(0).fill('100')
  await chooseCounterparty(page)
  await page.getByLabel('汇款账户户名').fill('测试付款方')
  await chooseBrandAccount(page)
  await selectFinanceReceiptFile(page, [
    { name: '到账凭证.pdf', mimeType: 'application/pdf', buffer: Buffer.from('receipt') },
    { name: '到账凭证补充.pdf', mimeType: 'application/pdf', buffer: Buffer.from('receipt-extra') },
  ])
  const receipts = page.getByTestId('shared-finance-registration-attachments')
  await expect(receipts).toContainText('到账凭证.pdf')
  await expect(receipts).toContainText('到账凭证补充.pdf')
  await page.getByRole('button', { name: '提交收款登记' }).click()
  await expect.poll(() => uploads.uploads.length).toBe(2)
  const first = uploads.uploads[0]!
  const second = uploads.uploads[1]!
  for (const { upload, filename, fileContent, expectedBusinessVersion } of [
    { upload: first, filename: '到账凭证.pdf', fileContent: 'receipt', expectedBusinessVersion: 0 },
    { upload: second, filename: '到账凭证补充.pdf', fileContent: 'receipt-extra', expectedBusinessVersion: 1 },
  ]) {
    expectFinanceDocumentUpload(upload, {
      businessType: 'FINANCE_INCOME_RECORD', businessId: 'income-flow-1', usageType: 'EVIDENCE',
      filename, fileContent, expectedBusinessVersion,
    })
  }
  await expect(page).toHaveURL(/#\/finance\/income-registrations\/income-flow-1$/)
  await expect(page.locator('.brand-finance-record-drawer')).toBeVisible()
  await expect(page.locator('.brand-finance-record-drawer input')).toHaveCount(0)
  await expect(page.getByText('到账凭证.pdf', { exact: true })).toBeVisible()
  await expect(page.getByText('到账凭证补充.pdf', { exact: true })).toBeVisible()
  expect(getRecord().status).toBe('SUBMITTED')
  expect(getRecord().attachmentIds).toHaveLength(2)
  expect(writes.map(item => item.path.split('/').pop())).toEqual(['income-records', 'submit'])
  expect(writes.find(item => item.path.endsWith('/submit'))!.body.version).toBe(2)
  const firstAttachment = page.getByTestId('shared-finance-record-detail').getByRole('listitem').filter({ hasText: '到账凭证.pdf' })
  await expectDocumentDownload(page, () => firstAttachment.getByRole('link', { name: /^下载/ }).click(), {
    versionId: first.uploadedVersionId, filename: '到账凭证.pdf', bytes: Buffer.from('receipt'),
  })
  const secondAttachment = page.getByTestId('shared-finance-record-detail').getByRole('listitem').filter({ hasText: '到账凭证补充.pdf' })
  await expectDocumentDownload(page, () => secondAttachment.getByRole('link', { name: /^下载/ }).click(), {
    versionId: second.uploadedVersionId, filename: '到账凭证补充.pdf', bytes: Buffer.from('receipt-extra'),
  })
  await page.locator('.brand-finance-record-drawer .el-drawer__close-btn').click()
  await expect(page).toHaveURL(/#\/finance\/income-registrations\/records$/)
  await page.getByRole('button', { name: 'income-flow-1' }).click()
  await expect(page).toHaveURL(/#\/finance\/income-registrations\/records$/)
  await expect(page.locator('.brand-finance-record-drawer')).toBeVisible()
})

test('品牌重新打开补充回单弹窗可用已关联的回单送审', async ({ page }) => {
  const initial = record('INCOME', 'income-saved-receipt-submit', 1000)
  initial.typeCode = 'BID_BOND_RETURN'
  initial.version = 3
  initial.attachmentIds = ['saved-receipt']
  initial.attachmentNames = { 'saved-receipt': '已上传的保证金回单.pdf' }
  await workflowFixture(page, initial)
  const uploads: string[] = []
  const versions: number[] = []
  page.on('request', request => {
    if (request.method() !== 'POST') return
    const path = new URL(request.url()).pathname
    if (/\/documents(?:$|\/.*\/business-links$)|\/attachments$/.test(path)) uploads.push(path)
    if (path.endsWith(`/${initial.id}/submit`)) versions.push(request.postDataJSON().version)
  })

  await page.goto(`${brandBase}/#/finance/income-registrations`)
  const row = page.getByRole('row').filter({ hasText: initial.id })
  const supplement = row.getByRole('button', { name: '补充回单', exact: true })
  const dialog = page.getByRole('dialog', { name: '补充到账回单', exact: true })
  await supplement.click()
  await expect(dialog.getByRole('group', { name: '已关联回单' })).toContainText('已上传的保证金回单.pdf')
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await supplement.click()
  await expect(dialog.getByRole('group', { name: '已关联回单' })).toContainText('已上传的保证金回单.pdf')
  await dialog.getByRole('button', { name: '提交', exact: true }).click()
  await expect(row).toContainText('待部门审核')
  expect(versions).toEqual([3])
  expect(uploads).toEqual([])
})

test('历史品牌保证金退款在品牌业务范围关联回单，提交失败后只重试送审', async ({ page }) => {
  const initial = {
    ...record('INCOME', 'income-receipt-dialog-submit', 123, 'RETURNED'),
    typeCode: 'BID_BOND_RETURN', sourceType: 'BID_BOND_PAYMENT_EVENT', departmentId: 'original-bid-department',
  }
  const current = await workflowFixture(page, initial)
  const { uploads } = await installBrandUpload(page, current, 'EVIDENCE')
  const versions: number[] = []
  await page.route(`**/api/internal/finance/income-records/${initial.id}/submit`, async route => {
    versions.push(route.request().postDataJSON().version)
    if (versions.length === 1) return route.fulfill({ status: 409, json: { message: '请重试送审' } })
    return route.fallback()
  })

  await page.goto(`${brandBase}/#/finance/income-registrations`)
  const row = page.getByRole('row').filter({ hasText: initial.id })
  await row.getByRole('button', { name: '补充回单', exact: true }).click()
  const upload = page.getByRole('dialog', { name: '补充到账回单', exact: true })
  const filename = '保证金回收回单.pdf'
  await selectFinanceReceiptFile(page, { name: filename, mimeType: 'application/pdf', buffer: Buffer.from('receipt') }, upload)
  expect(versions).toEqual([])
  await upload.getByRole('button', { name: '提交', exact: true }).click()
  await finishBrandUpload(page, uploads, 'EVIDENCE', {
    businessId: initial.id, filename, fileContent: 'receipt', expectedBusinessVersion: 0,
  })
  const retry = page.getByRole('dialog', { name: '提交收款登记', exact: true })
  await expect(retry.getByText('回单已关联，提交失败。请重试送审')).toBeVisible()
  expect(versions).toEqual([1])
  expect(current().status).toBe('RETURNED')
  await retry.getByRole('button', { name: '确认提交', exact: true }).click()
  await expect(row).toContainText('待部门审核')
  await expect(retry).toBeHidden()
  expect(versions).toEqual([1, 1])
  expect(uploads).toHaveLength(1)
})

test('共享请收款办理流程在附件上传失败后停止提交', async ({ page }) => {
  const getRecord = await workflowFixture(page, record('INCOME', 'income-upload-failed', 100))
  await completePaymentAccountFixture(page)
  const uploads = await installBrandUpload(page, getRecord, 'EVIDENCE', {
    failure: { status: 409, message: '回单上传失败，请重试' },
  })
  let submitted = false
  page.on('request', request => { if (request.url().endsWith('/income-upload-failed/submit')) submitted = true })
  await page.goto(`${brandBase}/#/finance/income-registrations/new`)
  await page.getByRole('spinbutton').first().fill('100')
  await chooseCounterparty(page)
  await page.getByLabel('汇款账户户名').fill('测试付款方')
  await chooseBrandAccount(page)
  await selectFinanceReceiptFile(page, { name: '回单.pdf', mimeType: 'application/pdf', buffer: Buffer.from('receipt') })
  await page.getByRole('button', { name: '提交收款登记' }).click()
  await expect(page.getByRole('alert').filter({ hasText: '回单上传失败，请重试' })).toBeVisible()
  await expect(page.getByText('回单.pdf', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog', { name: '上传银行回单' })).toHaveCount(0)
  expect(uploads.uploads).toHaveLength(0)
  await expect(page).toHaveURL(/income-registrations\/new$/)
  expect(getRecord().status).toBe('DRAFT')
  expect(submitted).toBeFalsy()
})

test('品牌收款详情页可审核、选择实际账户并确认到账', async ({ page }) => {
  const serverTime = new Date('2026-11-30T05:44:11.000Z')
  await page.clock.setFixedTime(new Date(serverTime.getTime() + 8 * 3_600_000))
  const initial = record('INCOME', 'income-confirm-1', 100, 'FINANCE_PENDING')
  Object.assign(initial, { taskId: '5bf7e57b-e5c7-48a8-96ef-861590f55eb7' })
  initial.details = { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer', remitterName: '测试付款方', accountReferenceId: 'planned-account', accountName: '登记收款户', bankName: '登记开户行', maskedAccountNumber: '****8899', interestAmount: '0.00', remark: '服务款' }
  initial.attachmentIds = ['receipt-1']
  initial.allowedActions = ['READ', 'INCOME_CONFIRM', 'ATTACH']
  const getRecord = await workflowFixture(page, initial)
  await page.route('**/api/internal/finance/income-records/income-confirm-1', route => route.fulfill({
    headers: { Date: new Date(serverTime.getTime() + 3 * 3_600_000).toUTCString(), 'X-Jindian-Server-Time': serverTime.toISOString() },
    json: getRecord(),
  }))
  await page.route('**/api/internal/finance/income-records/income-confirm-1/confirm', route => {
    const body = route.request().postDataJSON()
    Object.assign(getRecord(), { accountName: body.accountName, bankName: body.bankName, maskedAccountNumber: body.maskedAccountNumber })
    return route.fallback()
  })
  await page.goto(`${brandBase}/#/finance/income-registrations/income-confirm-1`)
  const drawer = page.locator('.brand-finance-record-drawer')
  const detailValue = (label: string) => drawer.locator('.finance-record-detail__field').filter({ has: page.locator('dt', { hasText: new RegExp(`^${label}$`) }) }).locator('dd')
  await expect(detailValue('一级任务')).toHaveText('一级任务名称未记录')
  await expect(detailValue('二级任务')).toHaveText('二级任务名称未记录')
  await expect(detailValue('登记收款账户')).toHaveText('登记收款户 · ****8899 · 登记开户行')
  await expect(detailValue('实际收款账户')).toHaveText('尚未确认')
  await expect(drawer.getByRole('button', { name: '到账确认' })).toBeVisible()
  await drawer.getByRole('button', { name: '到账确认' }).click()
  await expect(page.getByLabel('实际到账时间')).toBeVisible()
  const confirmation = page.getByRole('dialog', { name: '确认实际到账' })
  const actualAccount = confirmation.getByRole('combobox', { name: '实际收款账户', exact: true })
  await actualAccount.press('ArrowDown')
  const accountPopup = await actualAccount.getAttribute('aria-controls')
  await page.locator(`[id="${accountPopup}"]`).getByRole('option', { name: '测试品牌 · ****1234 · 测试银行 · 基本户', exact: true }).click()
  const snapshot = confirmation.getByLabel('实际收付账户资料')
  await expect(snapshot).toContainText('测试品牌')
  await expect(snapshot).toContainText('测试银行')
  await expect(snapshot).toContainText('****1234')
  await page.screenshot({ path: 'test-results/ui-review/brand-confirm-account-snapshot.png', fullPage: true, animations: 'disabled' })
  await page.getByRole('button', { name: '确认到账', exact: true }).click()
  await expect(page.locator('.brand-finance-record-drawer .el-tag').getByText('已完成')).toBeVisible()
  await expect(detailValue('登记收款账户')).toHaveText('登记收款户 · ****8899 · 登记开户行')
  await expect(detailValue('实际收款账户')).toHaveText('测试品牌 · ****1234 · 测试银行')
  await expect(detailValue('实际收款账户')).not.toContainText('登记收款户')
  expect(getRecord().status).toBe('COMPLETED')
  expect(getRecord().bankTransactions).toHaveLength(1)
  expect(getRecord().bankTransactions?.[0]).toMatchObject({ amount: 100, accountReferenceId: 'brand-account-1', accountName: '测试品牌', bankName: '测试银行', maskedAccountNumber: '****1234', accountSource: 'OWN', evidenceAttachmentIds: ['receipt-1'] })
  expect(getRecord().bankTransactions?.[0]?.occurredAt).toBe('2026-11-30T05:44:00.000Z')
  await drawer.getByRole('button', { name: '关闭此对话框', exact: true }).click()
  await expect(page.getByRole('row').filter({ hasText: 'income-confirm-1' })).toContainText('一级任务名称未记录')
})

test('品牌确认无往来对象的手填收款账户请款时不提供往来核销', async ({ page }) => {
  const initial = record('PAYMENT', 'brand-standalone-payee-payment', 100, 'AWAITING_PAYMENT')
  initial.typeCode = 'BRAND_PAYMENT'
  initial.details = {
    accountReferenceId: 'brand-account-1', linkedTask: false, entrusted: false, recipientAccountSchemaVersion: 1,
    payeeType: 'UNIT', payeeName: '一次性收款户', payeeAccountName: '一次性收款户', payeeBankCard: '****2468', payeeBankName: '测试支行',
  }
  initial.attachmentIds = ['payment-proof-1']
  initial.allowedActions = ['READ', 'PAYMENT_CONFIRM']
  const current = await workflowFixture(page, initial)
  await page.goto(`${brandBase}/#/finance/payment-requests/${initial.id}`)
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '付款确认', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认实际付款', exact: true })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: '添加往来责任' })).toHaveCount(0)
  const sent = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith(`/${initial.id}/confirm`))
  await dialog.getByRole('button', { name: '确认付款', exact: true }).click()
  expect((await sent).postDataJSON().obligationAllocations).toEqual([])
  await expect.poll(() => current().status).toBe('COMPLETED')
})

test('品牌补传后文件柜凭证重读失败会清除旧选择，重试保留填写内容', async ({ page }) => {
  const initial = record('PAYMENT', 'document-reload-failed', 100, 'AWAITING_PAYMENT')
  initial.details = { accountReferenceId: 'brand-account-1', counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer' }
  initial.attachmentIds = ['legacy-proof']
  initial.allowedActions = ['READ', 'ATTACH', 'PAYMENT_CONFIRM']
  const current = await workflowFixture(page, initial)
  const uploads = await installBrandUpload(page, current, 'PAYMENT_PROOF')
  let fail = false
  await page.route(`**/api/internal/finance/payment-requests/${initial.id}/document-evidence`, route => fail
    ? route.fulfill({ status: 503, json: { message: '文件柜凭证读取失败，请重试。' } })
    : route.fulfill({ json: [{ attachmentId: 'document-proof', documentId: 'document-1', documentVersionId: 'version-locked', originalFilename: '待重读凭证.pdf', attachmentType: 'PAYMENT_PROOF', contentUrl: '/api/internal/document-versions/version-locked/content' }] }))
  await page.goto(`${brandBase}/#/finance/payment-requests/${initial.id}`)
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '付款确认', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认实际付款', exact: true })
  await expect(dialog.getByRole('link', { name: '下载待重读凭证.pdf', exact: true })).toBeVisible()
  if (!await dialog.getByLabel('对方户名', {exact:true}).isVisible()) await dialog.getByText('补充银行流水信息（选填）', { exact: true }).click()
  await dialog.getByLabel('银行流水号', { exact: true }).fill('重试保留-20261113')
  fail = true
  const expectedVersion = current().version
  const reread = page.waitForResponse(response => response.url().endsWith(`/${initial.id}/document-evidence`) && response.status() === 503)
  await selectFinanceReceiptFile(page, { name: '补充付款依据.pdf', mimeType: 'application/pdf', buffer: Buffer.from('proof') }, dialog)
  await finishBrandUpload(page, uploads.uploads, 'PAYMENT_PROOF', {
    businessId: 'document-reload-failed', filename: '补充付款依据.pdf', fileContent: 'proof', expectedBusinessVersion: expectedVersion,
  })
  await reread
  await expect(dialog.getByRole('button', { name: '确认付款', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('link', { name: '下载待重读凭证.pdf', exact: true })).toHaveCount(0)
  fail = false
  await dialog.getByRole('button', { name: '重新读取凭证', exact: true }).click()
  await expect(dialog.getByLabel('银行流水号', { exact: true })).toHaveValue('重试保留-20261113')
  await expect(dialog.getByRole('link', { name: '下载待重读凭证.pdf', exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: '确认付款', exact: true }).click()
  await expect.poll(() => current().status).toBe('COMPLETED')
})

for (const kind of ['INCOME', 'PAYMENT'] as const) {
  test(`品牌${kind}确认合并旧回单与文档版本证据并保留精确下载地址`, async ({ page }) => {
    const initial = record(kind, `document-evidence-${kind.toLowerCase()}`, 100, kind === 'INCOME' ? 'FINANCE_PENDING' : 'AWAITING_PAYMENT')
    initial.details = { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer', accountReferenceId: 'brand-account-1' }
    initial.attachmentIds = ['legacy-proof']
    initial.allowedActions = ['READ', kind === 'INCOME' ? 'INCOME_CONFIRM' : 'PAYMENT_CONFIRM']
    const current = await workflowFixture(page, initial)
    const resource = kind === 'INCOME' ? 'income-records' : 'payment-requests'
    const attachmentType = kind === 'INCOME' ? 'EVIDENCE' : 'PAYMENT_PROOF'
    await page.route(`**/api/internal/finance/${resource}/${initial.id}/document-evidence`, route => route.fulfill({ json: [
      { attachmentId: 'legacy-proof', documentId: 'document-legacy', documentVersionId: 'version-legacy', originalFilename: '旧回单.pdf', attachmentType, contentUrl: '/api/internal/document-versions/version-legacy/content' },
      { attachmentId: 'document-proof', documentId: 'document-1', documentVersionId: 'version-locked', originalFilename: '品牌版本凭证.pdf', attachmentType, contentUrl: '/api/internal/document-versions/version-locked/content' },
    ] }))
    await page.goto(`${brandBase}/#/finance/${kind === 'INCOME' ? 'income-registrations' : 'payment-requests'}/${initial.id}`)
    await page.locator('.brand-finance-record-drawer').getByRole('button', { name: kind === 'INCOME' ? '到账确认' : '付款确认', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: kind === 'INCOME' ? '确认实际到账' : '确认实际付款', exact: true })
    await expect(dialog.getByRole('link', { name: '下载品牌版本凭证.pdf', exact: true })).toHaveAttribute('href', `/api/internal/document-versions/version-locked/content?businessDepartmentId=${brandDepartmentId}`)
    await expect(dialog.getByRole('link', { name: '下载品牌版本凭证.pdf', exact: true })).toHaveAttribute('download', '品牌版本凭证.pdf')
    await dialog.getByRole('button', { name: kind === 'INCOME' ? '确认到账' : '确认付款', exact: true }).click()
    await expect.poll(() => current().status).toBe('COMPLETED')
    expect(current().bankTransactions?.[0].evidenceAttachmentIds).toEqual(['legacy-proof', 'document-proof'])
  })

  test(`品牌${kind}文档版本证据读取失败时不打开可提交的确认表单`, async ({ page }) => {
    const initial = record(kind, `document-unavailable-${kind.toLowerCase()}`, 100, kind === 'INCOME' ? 'FINANCE_PENDING' : 'AWAITING_PAYMENT')
    initial.details = { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer', accountReferenceId: 'brand-account-1' }
    initial.attachmentIds = ['legacy-proof']
    initial.allowedActions = ['READ', kind === 'INCOME' ? 'INCOME_CONFIRM' : 'PAYMENT_CONFIRM']
    const current = await workflowFixture(page, initial)
    const resource = kind === 'INCOME' ? 'income-records' : 'payment-requests'
    await page.route(`**/api/internal/finance/${resource}/${initial.id}/document-evidence`, route => route.fulfill({ status: 503, json: { message: '文件柜凭证读取失败，请重试。' } }))
    await page.goto(`${brandBase}/#/finance/${kind === 'INCOME' ? 'income-registrations' : 'payment-requests'}/${initial.id}`)
    await page.locator('.brand-finance-record-drawer').getByRole('button', { name: kind === 'INCOME' ? '到账确认' : '付款确认', exact: true }).click()
    // 记录详情与确认区可能同时展示同一条读取错误；两者任一可见都说明未打开可提交表单。
    await expect(page.getByText('文件柜凭证读取失败，请重试。', { exact: true }).first()).toBeVisible()
    await expect(page.getByTestId('shared-payment-confirmation')).toHaveCount(0)
    expect(current().status).toBe(initial.status)
  })
}

test('退回的收款记录通过详情页进入填表页重新编辑', async ({ page }) => {
  const initial = record('INCOME', 'income-returned-1', 100, 'RETURNED')
  initial.details = { ...initial.details, remitterName: '测试付款方', accountReferenceId: 'brand-account-1', interestAmount: '0.00', remark: '服务款' }
  initial.returnReason = '请补充到账说明'
  initial.allowedActions = ['READ', 'EDIT', 'SUBMIT', 'ATTACH']
  await workflowFixture(page, initial)
  await page.goto(`${brandBase}/#/finance/income-registrations/income-returned-1`)
  await expect(page.getByTestId('shared-finance-record-detail').locator('.finance-record-detail__return')).toContainText('请补充到账说明')
  await page.getByRole('button', { name: '修改登记' }).click()
  await expect(page).toHaveURL(/#\/finance\/income-registrations\/income-returned-1\/edit$/)
  await expect(page.getByRole('navigation', { name: '当前位置', exact: true })).toContainText('编辑收款登记')
  const form = page.getByTestId('shared-income-registration-form')
  await expect(form.getByLabel('汇款账户户名', { exact: true })).toHaveValue('测试付款方')
  await expect(form.getByLabel('收款说明', { exact: true })).toHaveValue('服务款')
  await expect(form.getByRole('button', { name: '保存修改', exact: true })).toBeEnabled()
  await expect(page.locator('.el-dialog')).toHaveCount(0)
})

for (const kind of ['INCOME', 'PAYMENT'] as const) {
  const route = kind === 'INCOME' ? 'income-registrations' : 'payment-requests'
  const businessDetails = kind === 'INCOME'
    ? { remitterName: '历史汇款户', accountReferenceId: 'brand-account-1', accountName: '测试品牌', bankName: '测试银行', maskedAccountNumber: '****1234', interestAmount: '1.00', remark: '历史收款说明', linkedTask: false }
    : { paymentSchemaVersion: 2, applicationDate: '2026-10-06', linkedTask: false, businessRemark: '历史请款说明', payeeName: '历史收款方', payeeAccountName: '历史收款户', payeeBankCard: '****5678', payeeBankName: '历史开户行', feeLines: [{ remark: '历史服务费用', amount: '100.00' }] }

  for (const marked of [true, false]) {
    test(`Mock：${kind}历史详情${marked ? '含' : '不含'}旧品牌标记均保留金额、业务字段和审核记录`, async ({ page }) => {
      const initial = record(kind, `historical-${kind}-${marked}`, 100, 'COMPLETED')
      initial.actualAmount = 100
      initial.counterpartyName = '测试客户'
      initial.allowedActions = ['READ']
      initial.partyDisplay = workflowPartyFixture([partyDisplayFixture('CUSTOMER', 'brand-customer', '测试客户')],
        partyDisplayFixture('PERSON', 'historical-cash-party', kind === 'PAYMENT' ? '历史收款方' : '历史实际付款方'))
      initial.details = { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer', ...businessDetails, ...(marked ? { brandFinance: true } : {}) }
      const current = await workflowFixture(page, initial)
      let writes = 0
      page.on('request', request => { if (request.url().includes('/api/internal/finance/') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method())) writes++ })
      await page.goto(`${brandBase}/#/finance/${route}/${initial.id}`)
      const drawer = page.locator('.brand-finance-record-drawer')
      await expect(drawer).toContainText(kind === 'INCOME' ? '历史收款说明' : '历史请款说明')
      await expect(drawer).toContainText(kind === 'INCOME' ? '历史汇款户' : '历史收款方')
      await expect(drawer).toContainText('100.00')
      await expect(drawer).toContainText('品牌操作员')
      if (kind === 'INCOME') await expect(drawer).toContainText('99.00')
      else await expect(drawer).toContainText('历史服务费用')
      await expect(drawer.getByRole('button', { name: '修改登记', exact: true })).toHaveCount(0)
      await expect(drawer.locator('input')).toHaveCount(0)
      expect(current().details).toEqual(initial.details)
      if (marked) expect(current().details).toHaveProperty('brandFinance', true)
      else expect(current().details).not.toHaveProperty('brandFinance')
      expect(writes).toBe(0)
    })
  }

  test(`Mock：${kind}旧标记记录可编辑，PATCH省略标记并保留原业务数据与版本`, async ({ page }) => {
    const initial = record(kind, `legacy-edit-${kind}`, 100, 'RETURNED')
    initial.version = 3
    initial.counterpartyName = '测试客户'
    initial.allowedActions = ['READ', 'EDIT']
    initial.details = { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer', counterpartyObjectName: '测试客户', ...businessDetails, ...(kind === 'INCOME' ? { maskedAccountNumber: '6222000000001234' } : {}), brandFinance: true }
    const current = await workflowFixture(page, initial)
    if (kind === 'INCOME') await completePaymentAccountFixture(page)
    await page.goto(`${brandBase}/#/finance/${route}/${initial.id}`)
    await page.getByRole('button', { name: '修改登记', exact: true }).click()
    const form = page.locator('.brand-registration-page')
    if (kind === 'INCOME') { await expect(form.getByLabel('汇款账户户名', { exact: true })).toHaveValue('历史汇款户'); await chooseFinanceSubjects(page, '主营收入', '盖章收入') }
    else await expect(form.getByTestId('finance-payee-selector')).toBeVisible()
    await form.getByLabel(kind === 'INCOME' ? '收款说明' : '请款说明', { exact: true }).fill('已核对历史记录')
    const collection = kind === 'INCOME' ? 'income-records' : 'payment-requests'
    const [request] = await Promise.all([
      page.waitForRequest(request => new URL(request.url()).pathname === `/api/internal/finance/${collection}/${initial.id}` && request.method() === 'PATCH'),
      page.getByRole('button', { name: '保存修改', exact: true }).click(),
    ])
    expect(request.postDataJSON()).toMatchObject({ version: 3, record: { amount: 100, invoiceMode: 'NO_INVOICE', counterpartyName: '测试客户', details: { [kind === 'INCOME' ? 'remark' : 'businessRemark']: '已核对历史记录' } } })
    expect(request.postDataJSON().record.details).not.toHaveProperty('brandFinance')
    if (kind === 'PAYMENT') expect(request.postDataJSON().record.details).toMatchObject({ payeeType: 'UNIT', payeeName: '测试客户', payeeCounterpartyCategory: 'CUSTOMER', payeeCounterpartyObjectId: 'brand-customer' })
    await expect(page.locator('.brand-finance-record-drawer')).toContainText('已核对历史记录')
    expect(current().version).toBe(4)
    expect(current().requestedAmount).toBe(100)
  })
}

test('无票请款可从整页表单提交，经主管审核、上传支付凭证并确认付款', async ({ page }) => {
  const getRecord = await workflowFixture(page, record('PAYMENT', 'payment-flow-1', 200))
  await completePaymentAccountFixture(page)
  const uploads = await installBrandUpload(page, getRecord, 'PAYMENT_PROOF')
  await page.goto(`${brandBase}/#/finance/payment-requests`)
  await page.getByRole('button', { name: '新增请款' }).click()
  await expect(page).toHaveURL(/#\/finance\/payment-requests\/new$/)
  const sharedForm = page.getByTestId('shared-payment-request-form')
  await expect(sharedForm).toBeVisible()
  await expect(sharedForm.getByTestId('shared-payment-fee-editor').getByTestId('brand-task-binding')).toBeVisible()
  await expect(page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true })).toBeEnabled()
  await chooseUnitPayee(page)
  await choosePaymentAccount(page)
  await page.getByPlaceholder('填写费用内容和用途').fill('品牌服务费用')
  await page.getByRole('spinbutton').fill('200')
  await expect(sharedForm.locator('.prototype-total')).toContainText('200.00')
  await page.screenshot({ path: 'test-results/ui-review/brand-shared-payment-form.png', fullPage: true })
  await page.getByRole('button', { name: '提交请款' }).click()
  await expect(page).toHaveURL(/#\/finance\/payment-requests\/payment-flow-1$/)
  await expect(page.locator('.brand-finance-record-drawer')).toBeVisible()
  await expect(page.getByText('品牌服务费用')).toBeVisible()
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '审核' }).click()
  await expect(page.locator('.brand-finance-action-dialog')).toBeVisible()
  await page.locator('.brand-finance-action-dialog').getByRole('button', { name: '审核通过' }).click()
  await expect(page.locator('.brand-finance-record-drawer .el-tag').getByText('待实际付款')).toBeVisible()
  await expect(page.locator('.brand-finance-record-drawer').getByRole('button', { name: '上传付款凭证' })).toHaveCount(0)
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '付款确认' }).click()
  const dialog = page.getByRole('dialog', { name: '确认实际付款' })
  const expectedVersion = getRecord().version
  await selectFinanceReceiptFile(page, { name: '支付凭证.pdf', mimeType: 'application/pdf', buffer: Buffer.from('payment') }, dialog)
  await finishBrandUpload(page, uploads.uploads, 'PAYMENT_PROOF', {
    businessId: 'payment-flow-1', filename: '支付凭证.pdf', fileContent: 'payment', expectedBusinessVersion: expectedVersion,
  })
  await expect(dialog.getByText('支付凭证.pdf', { exact: true }).filter({visible:true}).first()).toBeVisible()
  await expect(dialog.getByRole('button', { name: '确认付款', exact: true })).toBeEnabled()
  await expect(dialog.getByText('补充银行流水信息（选填）', { exact: true })).toBeVisible()
  const actualAccount = dialog.getByRole('combobox', { name: '实际付款账户', exact: true })
  await actualAccount.press('ArrowDown')
  const accountPopup = await actualAccount.getAttribute('aria-controls')
  await page.locator(`[id="${accountPopup}"]`).getByRole('option', { name: '测试品牌 · ****1234 · 测试银行 · 基本户', exact: true }).click()
  await expect(dialog.getByLabel('实际收付账户资料')).toContainText('测试品牌')
  await expect(dialog.getByLabel('实际收付账户资料')).toContainText('****1234')
  const referenceInput = dialog.locator('.el-form-item').filter({ has: page.getByText('银行流水号', { exact: true }) }).locator('input')
  await expect(referenceInput).toBeVisible()
  if (!await dialog.getByLabel('对方户名', {exact:true}).isVisible()) await dialog.getByText('补充银行流水信息（选填）', { exact: true }).click()
  await referenceInput.fill('流水-20261103-001')
  await page.getByRole('button', { name: '确认付款', exact: true }).click()
  await expect(page.locator('.brand-finance-record-drawer .el-tag').getByText('已完成')).toBeVisible()
  expect(getRecord().status).toBe('COMPLETED')
})

function confirmationRecord() {
  const row = record('INCOME', 'income-candidate-check', 100, 'FINANCE_PENDING')
  row.details = { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer', accountReferenceId: 'brand-account-1' }
  row.attachmentIds = ['receipt-1']
  row.allowedActions = ['READ', 'INCOME_CONFIRM']
  return row
}

for (const kind of ['INCOME', 'PAYMENT'] as const) {
  test(`品牌${kind}确认账户失败可重试，凭证用途与节点保持一致`, async ({ page }) => {
    const initial = record(kind, `confirmation-retry-${kind}`, 100, kind === 'INCOME' ? 'FINANCE_PENDING' : 'AWAITING_PAYMENT')
    const staleId = 'b0d4f7c9-5f0a-4fb6-8d65-4eddd0f34838'
    initial.details = { accountReferenceId: staleId, counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer' }
    initial.allowedActions = ['READ', 'ATTACH', kind === 'INCOME' ? 'INCOME_CONFIRM' : 'PAYMENT_CONFIRM']
    if (kind === 'INCOME') initial.attachmentIds = ['receipt-1']
    const getRecord = await workflowFixture(page, initial)
    const uploads = kind === 'PAYMENT' ? await installBrandUpload(page, getRecord, 'PAYMENT_PROOF') : null
    let failAccounts = true
    await page.route('**/confirmation-bank-accounts', route => failAccounts
      ? route.fulfill({ status: 403, json: { code: 'PORTAL_CAPABILITY_NOT_AVAILABLE', message: '当前门户尚未开放此业务能力' } })
      : route.fulfill({ json: [{ accountReferenceId: 'brand-account-1', accountName: '测试品牌', bankName: '测试银行', maskedAccountNumber: '****1234', status: 'ACTIVE', accountAttribute: 'BASIC' }] }))
    const resource = kind === 'INCOME' ? 'income-registrations' : 'payment-requests'
    await page.goto(`${brandBase}/#/finance/${resource}/${initial.id}`)
    await page.locator('.brand-finance-record-drawer').getByRole('button', { name: kind === 'INCOME' ? '到账确认' : '付款确认', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: kind === 'INCOME' ? '确认实际到账' : '确认实际付款', exact: true })
    const submit = dialog.getByRole('button', { name: kind === 'INCOME' ? '确认到账' : '确认付款', exact: true })
    const component = dialog.getByTestId('shared-payment-confirmation')
    await expect(component.getByText('无法读取实际收付账户', { exact: true })).toBeVisible()
    await expect(component.getByRole('spinbutton')).toHaveCount(0)
    await expect(component).not.toContainText(staleId)
    await expect(submit).toBeDisabled()
    failAccounts = false
    await component.getByRole('button', { name: '重新读取账户', exact: true }).click()
    await expect(component.getByText('原账户已不可用，请重新选择有效账户。', { exact: true })).toBeVisible()
    await expect(component).not.toContainText(staleId)
    await component.locator('.el-select').first().click()
    await page.getByRole('option', { name: '测试品牌 · ****1234 · 测试银行 · 基本户', exact: true }).click()
    const time = await component.locator('.el-date-editor input').inputValue()
    if (!await component.getByLabel('对方户名', {exact:true}).isVisible()) await component.getByText('补充银行流水信息（选填）', { exact: true }).click()
    await component.getByLabel('银行流水号', { exact: true }).fill('保留-流水号')
    if (kind === 'PAYMENT') {
      failAccounts = true
      const expectedVersion = getRecord().version
      await selectFinanceReceiptFile(page, { name: '实际回单.pdf', mimeType: 'application/pdf', buffer: Buffer.from('proof') }, component)
      await finishBrandUpload(page, uploads!.uploads, 'PAYMENT_PROOF', {
        businessId: `confirmation-retry-${kind}`, filename: '实际回单.pdf', fileContent: 'proof', expectedBusinessVersion: expectedVersion,
      })

      await expect(submit).not.toHaveClass(/is-loading/)
      await expect(component.getByText('无法读取实际收付账户', { exact: true })).toBeVisible()
      await expect(submit).toBeDisabled()
      failAccounts = false
      await component.getByRole('button', { name: '重新读取账户', exact: true }).click()
    } else {
      await expect(component.getByRole('button', { name: /^\+ 上传/ })).toHaveCount(0)
      await expect(component.getByRole('button', { name: '上传凭证', exact: true })).toHaveCount(0)
    }
    await expect(component.getByLabel('银行流水号', { exact: true })).toHaveValue('保留-流水号')
    await expect(component.locator('.el-date-editor input')).toHaveValue(time)
    await expect(component.getByLabel('实际收付账户资料')).toContainText('测试品牌')
    await expect(submit).toBeEnabled()
    const [request] = await Promise.all([
      page.waitForRequest(request => request.url().endsWith(`/${initial.id}/confirm`) && request.method() === 'POST'), submit.click(),
    ])
    expect(request.postDataJSON()).toMatchObject({ version: kind === 'INCOME' ? 0 : 1, amount: 100, bankTransactions: [{ accountReferenceId: 'brand-account-1', bankTransactionReference: '保留-流水号', evidenceAttachmentIds: [kind === 'INCOME' ? 'receipt-1' : 'payment-proof-1'] }] })
  })
}

for (const kind of ['INCOME', 'PAYMENT'] as const) {
  test(`Mock：${kind}资金确认发送通用责任分配字段并保留原明细`, async ({ page }) => {
    const initial = record(kind, `allocation-${kind.toLowerCase()}`, 100, kind === 'INCOME' ? 'FINANCE_PENDING' : 'AWAITING_PAYMENT')
    initial.details = { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer', accountReferenceId: 'brand-account-1' }
    initial.attachmentIds = [kind === 'INCOME' ? 'receipt-1' : 'payment-proof-1']
    initial.allowedActions = ['READ', kind === 'INCOME' ? 'INCOME_CONFIRM' : 'PAYMENT_CONFIRM']
    await workflowFixture(page, initial)
    const resource = kind === 'INCOME' ? 'income-records' : 'payment-requests'
    const route = kind === 'INCOME' ? 'income-registrations' : 'payment-requests'
    await page.goto(`${brandBase}/#/finance/${route}/${initial.id}`)
    await page.locator('.brand-finance-record-drawer').getByRole('button', { name: kind === 'INCOME' ? '到账确认' : '付款确认', exact: true }).click()
    const confirmation = page.getByRole('dialog', { name: kind === 'INCOME' ? '确认实际到账' : '确认实际付款', exact: true })
    const allocationAmount = confirmation.locator('.brand-allocation-line').getByRole('spinbutton')
    await allocationAmount.fill('99')
    const confirmButton = confirmation.getByRole('button', { name: kind === 'INCOME' ? '确认到账' : '确认付款', exact: true })
    await expect(confirmButton).toBeEnabled()
    const invalidWrites: string[] = []
    const captureInvalid = (request: import('@playwright/test').Request) => { if (request.method() === 'POST' && request.url().endsWith('/confirm')) invalidWrites.push(request.url()) }
    page.on('request', captureInvalid)
    await confirmButton.click()
    await expect(confirmation.locator('[data-validation-field="allocationTotal"]')).toHaveClass(/is-error/)
    expect(invalidWrites).toEqual([])
    page.off('request', captureInvalid)
    await allocationAmount.fill('100')
    const [request] = await Promise.all([
      page.waitForRequest(request => new URL(request.url()).pathname === `/api/internal/finance/${resource}/${initial.id}/confirm` && request.method() === 'POST'),
      page.getByRole('button', { name: kind === 'INCOME' ? '确认到账' : '确认付款', exact: true }).click(),
    ])
    expect(request.postDataJSON()).toMatchObject({ amount: 100, version: 0, obligationAllocations: [{ obligationId: `${initial.id}-obligation`, amount: 100 }] })
    expect(request.postDataJSON()).not.toHaveProperty('brandObligationAllocations')
    await expect(page.locator('.brand-finance-record-drawer .el-tag').getByText('已完成')).toBeVisible()
  })
}
function candidateRow(id: string, sourceRecordId: string) {
  return { id, obligationNo: `WL20261113${String(Number(id.match(/\d+$/)?.[0] || 0) + 1).padStart(4, '0')}`, subjectId: 'brand-subject', subjectName: '测试品牌', counterpartyKind: 'CUSTOMER', counterpartyId: 'brand-customer', counterpartyName: '测试客户', direction: 'INCOME', amount: 100, remainingAmount: 100, state: 'OPEN', sourceRecordId, createdAt: '2026-10-06T10:00:00Z' }
}

test('Mock：品牌资金确认读完101条通用往来，第101条来源仍能默认选中', async ({ page }) => {
  const initial = confirmationRecord()
  await workflowFixture(page, initial)
  const pages: number[] = []
  await page.route('**/api/internal/finance/obligations**', route => {
    const requested = Number(new URL(route.request().url()).searchParams.get('page'))
    pages.push(requested)
    const items = requested === 1
      ? Array.from({ length: 100 }, (_, index) => candidateRow(`obligation-${index}`, 'another-record'))
      : [candidateRow('obligation-101', initial.id)]
    const data = obligationLedger(items)
    data.page = { ...data.page, page: requested, pageSize: 100, total: 101 }
    return route.fulfill({ json: data })
  })
  await page.goto(`${brandBase}/#/finance/income-registrations/income-candidate-check`)
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '到账确认' }).click()
  await expect(page.locator('.brand-allocation-line')).toContainText('WL202611130102')
  await expect(page.locator('.brand-allocation-line')).toContainText('测试客户')
  await expect(page.getByRole('button', { name: '确认到账', exact: true })).toBeEnabled()
  expect(pages).toEqual([1, 2])
})

for (const failure of ['duplicate-page', 'backend-error'] as const) {
  test(`Mock：品牌确认往来${failure === 'duplicate-page' ? '重复页' : '接口失败'}时明确报错并禁止资金写入`, async ({ page }) => {
    const initial = confirmationRecord()
    await workflowFixture(page, initial)
    const pages: number[] = [], writes: string[] = []
    page.on('request', request => { if (new URL(request.url()).pathname.endsWith('/confirm')) writes.push(request.url()) })
    await page.route('**/api/internal/finance/obligations**', route => {
      const requested = Number(new URL(route.request().url()).searchParams.get('page'))
      pages.push(requested)
      if (failure === 'backend-error') return route.fulfill({ status: 500, json: { message: '往来数据暂时无法读取，请重试。' } })
      const data = obligationLedger([candidateRow('repeated-obligation', initial.id)])
      data.page = { ...data.page, page: requested, pageSize: 1, total: 3 }
      return route.fulfill({ json: data })
    })
    await page.goto(`${brandBase}/#/finance/income-registrations/income-candidate-check`)
    await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '到账确认' }).click()
    await expect(page.getByText(failure === 'backend-error' ? '往来数据暂时无法读取，请重试。' : '往来候选已变化或分页响应异常，请刷新后重试。', { exact: true })).toBeVisible()
    await expect(page.locator('.brand-finance-action-dialog')).toBeHidden()
    expect(pages).toEqual(failure === 'backend-error' ? [1] : [1, 2])
    expect(writes).toEqual([])
  })
}

test('Mock：关闭品牌记录后延迟返回的往来候选不能重新打开资金确认', async ({ page }) => {
  await workflowFixture(page, confirmationRecord())
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/internal/finance/obligations**', async route => {
    await gate
    await route.fulfill({ json: obligationLedger([candidateRow('delayed-obligation', 'income-candidate-check')]) })
  })
  await page.goto(`${brandBase}/#/finance/income-registrations/income-candidate-check`)
  const requested = page.waitForRequest('**/api/internal/finance/obligations?*')
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '到账确认' }).click()
  await requested
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '关闭', exact: true }).click()
  const responded = page.waitForResponse('**/api/internal/finance/obligations?*')
  release()
  await (await responded).finished()
  await expect(page.locator('.brand-finance-action-dialog')).toBeHidden()
  await expect(page.locator('.brand-finance-record-drawer')).toBeHidden()
})

for (const accountState of ['missing', 'inactive', 'error'] as const) {
  test(`Mock：品牌确认账户${accountState}时显示错误且禁用确认`, async ({ page }) => {
    await workflowFixture(page, confirmationRecord())
    await page.route('**/confirmation-bank-accounts', route => accountState === 'error'
      ? route.fulfill({ status: 500, json: { message: '账户目录暂时无法加载。' } })
      : route.fulfill({ json: accountState === 'missing' ? [] : [{ accountReferenceId: 'brand-account-1', status: 'INACTIVE' }] }))
    await page.goto(`${brandBase}/#/finance/income-registrations/income-candidate-check`)
    await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '到账确认' }).click()
    await expect(page.getByText(accountState === 'error' ? '账户目录暂时无法加载。' : accountState === 'missing' ? '当前单据暂无可用账户' : '原账户已不可用，请重新选择有效账户。', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '确认到账', exact: true })).toBeDisabled()
  })
}

for (const conflict of ['revoked-action', 'stale-version'] as const) {
  test(`Mock：品牌确认候选加载期间${conflict}时不打开过期操作`, async ({ page }) => {
    const current = await workflowFixture(page, confirmationRecord())
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    await page.route('**/api/internal/finance/obligations**', async route => {
      await gate
      await route.fulfill({ json: obligationLedger([candidateRow('delayed-obligation', 'income-candidate-check')]) })
    })
    await page.goto(`${brandBase}/#/finance/income-registrations/income-candidate-check`)
    const requested = page.waitForRequest('**/api/internal/finance/obligations?*')
    await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '到账确认' }).click()
    await requested
    if (conflict === 'revoked-action') current().allowedActions = ['READ']
    else current().version += 1
    release()
    await expect(page.getByText(conflict === 'revoked-action' ? '当前记录没有此操作权限，请刷新后重试。' : '记录已被其他人更新，请刷新后重试。', { exact: true })).toBeVisible()
    await expect(page.locator('.brand-finance-action-dialog')).toBeHidden()
  })
}

test('Mock：切换品牌记录后旧候选不能覆盖新记录的审核弹窗', async ({ page }) => {
  const initial = confirmationRecord()
  await workflowFixture(page, initial)
  const second = record('INCOME', 'income-review-next', 80, 'SUBMITTED')
  second.allowedActions = ['READ', 'INCOME_APPROVE']
  await page.route('**/api/internal/finance/income-records', route => route.fulfill({ json: [initial, second] }))
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/internal/finance/obligations**', async route => {
    await gate
    await route.fulfill({ json: obligationLedger([candidateRow('delayed-obligation', initial.id)]) })
  })
  await page.goto(`${brandBase}/#/finance/income-registrations`)
  const requested = page.waitForRequest('**/api/internal/finance/obligations?*')
  await page.getByRole('row').filter({ hasText: initial.id }).getByRole('button', { name: '到账确认', exact: true }).click()
  await requested
  await page.getByRole('row').filter({ hasText: second.id }).getByRole('button', { name: '审核', exact: true }).click()
  await expect(page.locator('.brand-finance-action-dialog')).toContainText('收款审核')
  const responded = page.waitForResponse('**/api/internal/finance/obligations?*')
  release()
  await (await responded).finished()
  await expect(page.locator('.brand-finance-action-dialog')).toContainText('收款审核')
  await expect(page.getByRole('button', { name: '确认到账', exact: true })).toHaveCount(0)
})

test('Mock：切换可信品牌后旧主体候选不能恢复旧资金确认', async ({ page }) => {
  await workflowFixture(page, confirmationRecord())
  let switched = false, release!: () => void
  await page.route('**/api/internal/auth/me', route => route.fulfill({ json: switched ? brandIdentity({ accountId: 'brand-next', personId: 'person-next' }) : brandIdentity() }))
  await page.route('**/api/internal/auth/me/business-contexts', route => route.fulfill({ json: [switched
    ? brandContext({ departmentId: brandDepartmentId, departmentName: '测试品牌部', subjectId: 'subject-next', subjectName: '切换后的品牌' })
    : context] }))
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/internal/finance/obligations**', async route => {
    await gate
    await route.fulfill({ json: obligationLedger([candidateRow('old-brand-obligation', 'income-candidate-check')]) }).catch(() => {})
  })
  await page.goto(`${brandBase}/#/finance/income-registrations/income-candidate-check`)
  const requested = page.waitForRequest('**/api/internal/finance/obligations?*')
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '到账确认' }).click()
  await requested
  switched = true
  await page.evaluate(() => window.dispatchEvent(new Event('jindian:internal-session-invalidated')))
  await expect(page.getByText('当前品牌：切换后的品牌', { exact: true })).toBeVisible()
  release()
  await expect(page.locator('.brand-finance-action-dialog')).toBeHidden()
  await expect(page.locator('.brand-allocation-line')).toHaveCount(0)
})


test('共享品牌请款多行金额与基础校验正确，窄屏保留字段和表格', async ({ page }) => {
  await workflowFixture(page, record('PAYMENT', 'payment-multi-line', 0))
  await page.goto(`${brandBase}/#/finance/payment-requests/new`)
  const form = page.getByTestId('shared-payment-request-form')
  await expect(form).toBeVisible()
  await expect(form.getByRole('button', { name: '保存草稿', exact: true })).toBeDisabled()
  await form.getByPlaceholder('填写费用内容和用途').fill('第一项费用')
  await form.getByRole('spinbutton').fill('0.1')
  await form.getByRole('button', { name: '＋ 新增款项明细', exact: true }).click()
  await form.getByRole('spinbutton').nth(1).fill('0.2')
  await expect(form.getByRole('button', { name: '保存草稿', exact: true })).toBeDisabled()
  await form.getByPlaceholder('填写费用内容和用途').nth(1).fill('第二项费用')
  await expect(form.locator('.prototype-total')).toContainText('0.30')
  await expect(form.getByRole('button', { name: '保存草稿', exact: true })).toBeEnabled()
  await expectInvalidSubmission(page, 'accountReferenceId')
  await expect(form.getByTestId('finance-form-readiness')).toHaveCount(0)
  await expect(form.locator('[data-validation-field="payeeCounterpartyObjectId"]')).not.toHaveClass(/is-error/)
  await expect(form.locator('[data-validation-field="payeeAccountName"]')).toHaveClass(/is-error/)
  await page.setViewportSize({ width: 768, height: 1024 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/ui-review/brand-shared-payment-narrow.png', fullPage: true, animations: 'disabled' })
  await form.getByRole('button', { name: '移除明细', exact: true }).nth(1).click()
  await expect(form.getByRole('spinbutton')).toHaveCount(1)
  await expect(form.getByPlaceholder('填写费用内容和用途')).toHaveValue('第一项费用')
  await expect(form.locator('.prototype-total')).toContainText('0.10')
})


test('品牌收款整块共享表单和列表，桌面与窄屏保持可操作', async ({ page }) => {
  await workflowFixture(page, record('INCOME', 'income-layout', 100))
  await page.goto(`${brandBase}/#/finance/income-registrations`)
  await expect(page.getByTestId('shared-finance-workspace')).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '一级任务', exact: true })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '收款业务类型', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '新增收款' }).click()
  const form = page.getByTestId('shared-income-registration-form')
  await expect(form).toBeVisible()
  await expect(form.getByTestId('shared-finance-registration-attachments')).toBeVisible()
  const summary = form.getByLabel('申请信息', { exact: true })
  await expect(summary).toContainText('保存时系统记录')
  await expect(summary).toContainText('品牌操作员')
  await expect(summary).toContainText('测试品牌')
  await expect(summary.locator('input')).toHaveCount(0)
  const binding = form.getByTestId('brand-task-binding')
  await expect(binding.getByRole('columnheader', { name: '一级任务', exact: true })).toBeVisible()
  await expect(binding.getByRole('columnheader', { name: '二级任务', exact: true })).toBeVisible()
  await expect(binding.getByRole('columnheader', { name: '项目名称', exact: true })).toBeVisible()
  await expect(binding.getByRole('textbox', { name: '项目名称', exact: true })).toBeDisabled()
  await expect(binding.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true })).toBeEnabled()
  await expect(form.locator('.income-form-context [data-testid="brand-task-binding"]')).toHaveCount(0)
  await expect(form.locator('.income-form-related [data-testid="brand-task-binding"]')).toBeVisible()
  await page.screenshot({ path: 'test-results/ui-review/brand-shared-income-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(form.getByLabel('汇款账户户名')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/ui-review/brand-shared-income-narrow.png', fullPage: true, animations: 'disabled' })
})


test('品牌外部代收由财务直接确认完成，不提交银行到账', async ({ page }) => {
  const initial = { ...record('INCOME', 'brand-external-income', 280, 'FINANCE_PENDING'), actualAmount: null, allowedActions: ['READ', 'EXTERNAL_INCOME_COMPLETE', 'INCOME_RETURN'], details: { entrusted: true, ownAccount: false, relationshipCashEventCreation: 'EXTERNAL_LEDGER_ONLY' } }
  const state = await workflowFixture(page, initial)
  const completions: unknown[] = []
  page.on('request', request => { if (new URL(request.url()).pathname.endsWith('/income-records/brand-external-income/external-complete')) completions.push(request.postDataJSON()) })
  await page.goto(`${brandBase}/#/finance/income-registrations`)
  const row = page.getByRole('row').filter({ hasText: initial.id })
  await row.getByRole('button', { name: '确认委托收款完成', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认委托收款完成', exact: true })
  await expect(dialog.getByText('本方不登记银行收入。', { exact: false })).toBeVisible()
  await expect(dialog.getByText('完成依据与说明', { exact: false })).toHaveCount(0)
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await dialog.getByRole('button', { name: '确认', exact: true }).click()
  await expect(dialog).toBeHidden()
  expect(completions).toEqual([{ version: initial.version }])
  expect(state().status).toBe('COMPLETED')
  expect(state().actualAmount).toBeNull()
})

test('品牌委托完成状态筛选区分本方付款并保留授权，完成后移出待办', async ({ page }) => {
  const initial = { ...record('PAYMENT', 'brand-delegated-filter', 280, 'AWAITING_PAYMENT'), executionRole: 'DELEGATED_PAYMENT', allowedActions: ['READ', 'EXTERNAL_PAYMENT_COMPLETE'], details: { entrusted: true } }
  const state = await workflowFixture(page, initial)
  const otherRows = [
    { ...record('PAYMENT', 'brand-own-filter', 100, 'AWAITING_PAYMENT'), executionRole: 'OWN_PAYMENT', allowedActions: ['READ'], details: { entrusted: false } },
    { ...record('PAYMENT', 'brand-entrusted-filter', 200, 'AWAITING_PAYMENT'), executionRole: 'ENTRUSTED_PAYMENT', allowedActions: ['READ'], details: { entrusted: true } },
    { ...initial, id: 'brand-delegated-readonly', allowedActions: ['READ'] },
  ]
  await page.route('**/api/internal/finance/payment-requests', route => route.fulfill({ json: [state(), ...otherRows] }))
  await page.goto(`${brandBase}/#/finance/payment-requests`)
  const workspace = page.getByTestId('shared-finance-workspace')
  const selectStatus = async (label: string) => {
    await workspace.getByRole('combobox', { name: '办理状态筛选' }).press('Enter')
    await page.locator('.el-select-dropdown:visible').getByRole('option', { name: label, exact: true }).click()
    await workspace.getByRole('button', { name: '查询', exact: true }).click()
  }
  const row = workspace.getByRole('row').filter({ hasText: initial.id })
  const readonlyRow = workspace.getByRole('row').filter({ hasText: 'brand-delegated-readonly' })
  await expect(workspace.getByText('4 条记录', { exact: true })).toBeVisible()
  await selectStatus('待确认委托完成')
  await expect(workspace.getByText('2 条记录', { exact: true })).toBeVisible()
  await expect(row).toBeVisible()
  await expect(readonlyRow).toBeVisible()
  await expect(readonlyRow.getByRole('button', { name: '确认委托完成', exact: true })).toHaveCount(0)
  await expect(workspace.getByText('brand-own-filter', { exact: true })).toHaveCount(0)
  await expect(workspace.getByText('brand-entrusted-filter', { exact: true })).toHaveCount(0)
  await selectStatus('待实际付款')
  await expect(workspace.getByText('2 条记录', { exact: true })).toBeVisible()
  await expect(workspace.getByText('brand-own-filter', { exact: true })).toBeVisible()
  await expect(workspace.getByText('brand-entrusted-filter', { exact: true })).toBeVisible()
  await expect(row).toHaveCount(0)
  await workspace.getByRole('button', { name: '重置', exact: true }).click()
  await expect(workspace.getByText('4 条记录', { exact: true })).toBeVisible()
  await selectStatus('待确认委托完成')
  await page.screenshot({ path: 'test-results/ui-review/brand-delegated-status-filter.png', fullPage: true, animations: 'disabled' })
  await row.getByRole('button', { name: '确认委托完成', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认委托完成' })
  await dialog.getByRole('button', { name: '确认', exact: true }).click()
  await expect(row).toHaveCount(0)
  await expect(readonlyRow).toBeVisible()
  await expect(workspace.getByText('1 条记录', { exact: true })).toBeVisible()
  await page.goto(`${brandBase}/#/finance/income-registrations`)
  await workspace.getByRole('combobox', { name: '办理状态筛选' }).press('Enter')
  await expect(page.locator('.el-select-dropdown:visible').getByRole('option', { name: '待确认委托完成', exact: true })).toHaveCount(0)
})

test('品牌委托完成使用公共动作直接确认，不填写本方银行流水', async ({ page }) => {
  const initial = { ...record('PAYMENT', 'delegated-brand', 280, 'AWAITING_PAYMENT'), executionRole: 'DELEGATED_PAYMENT', actualAmount: null, allowedActions: ['READ', 'EXTERNAL_PAYMENT_COMPLETE'] }
  const state = await workflowFixture(page, initial)
  const completions: unknown[] = []
  page.on('request', request => { if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/external-complete')) completions.push(request.postDataJSON()) })
  await page.goto(`${brandBase}/#/finance/payment-requests/records`)
  const row = page.getByRole('row').filter({ hasText: '280.00' })
  await expect(row).toContainText('待确认委托完成')
  await expect(row.getByRole('button', { name: '付款确认', exact: true })).toHaveCount(0)
  await row.getByRole('button', { name: '确认委托完成', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认委托完成' })
  await expect(dialog).toContainText('待确认委托完成')
  const completeButton = dialog.getByRole('button', { name: '确认', exact: true })
  await expect(completeButton).toBeEnabled()
  await expect(dialog.getByText('完成依据与说明', { exact: false })).toHaveCount(0)
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await expect(dialog.getByLabel('账户来源', { exact: true })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/ui-review/brand-delegated-completion.png', fullPage: true, animations: 'disabled' })
  await dialog.getByRole('button', { name: '确认', exact: true }).click()
  await expect.poll(() => completions.length).toBe(1)
  expect(completions[0]).toEqual({ version: 0, completionKey: 'delegated:delegated-brand:0' })
  expect(state().actualAmount).toBeNull()
  await expect(row.getByRole('button', { name: '确认委托完成', exact: true })).toHaveCount(0)
})

test('品牌历史待审核收款直接显示到账确认', async ({ page }) => {
  const initial = record('INCOME', 'legacy-receipt', 100, 'SUBMITTED')
  initial.allowedActions = ['READ', 'INCOME_CONFIRM']
  initial.attachmentIds = ['receipt-1']
  await workflowFixture(page, initial)
  await page.goto(`${brandBase}/#/finance/income-registrations/legacy-receipt`)
  const drawer = page.locator('.brand-finance-record-drawer')
  await expect(drawer.getByText('待到账确认')).toBeVisible()
  await expect(drawer.getByRole('button', { name: '到账确认' })).toBeVisible()
  await expect(drawer.getByRole('button', { name: '审核', exact: true })).toHaveCount(0)
})

test('账户资料不完整时下拉选项说明原因并禁选', async ({ page }) => {
  await baseFixture(page)
  await page.route('**/api/internal/finance/bank-accounts**', route => route.fulfill({ json: [{ accountReferenceId: 'incomplete-account', accountName: '测试品牌', bankName: '测试银行', maskedAccountNumber: '****1234', departmentId: null, status: 'ACTIVE' }] }))
  await page.goto(`${brandBase}/#/finance/income-registrations/new`)
  await page.getByRole('combobox', { name: '品牌主体收款账户', exact: true }).click()
  const option = page.getByRole('option').filter({ hasText: '账户资料待补齐' })
  await expect(option).toBeVisible()
  await expect(option).toHaveAttribute('aria-disabled', 'true')
})

test('品牌收款表单可直接新增本品牌银行卡，保存后按选定账号提交草稿', async ({ page }) => {
  const current = await workflowFixture(page, record('INCOME', 'brand-inline-receipt-account', 100))
  const account = {
    accountReferenceId: 'brand-inline-account', subjectId: context.subjectId, departmentId: null,
    accountName: '新建品牌到账户', maskedAccountNumber: '****3456', bankName: '合成银行',
    accountAttribute: 'GENERAL', status: 'ACTIVE', version: 0,
  }
  const cardWrites: unknown[] = []
  await page.route(url => url.pathname === '/api/internal/finance/bank-accounts', route => {
    if (route.request().method() === 'POST') {
      cardWrites.push(route.request().postDataJSON())
      return route.fulfill({ status: 201, json: account })
    }
    return route.fulfill({ json: cardWrites.length ? [account] : [] })
  })
  await page.goto(`${brandBase}/#/finance/income-registrations/new`)
  await chooseCounterparty(page, 'DEPARTMENT')
  await chooseFinanceSubjects(page, '主营收入', '盖章收入')
  await page.getByLabel('汇款账户户名').fill('外部付款人')
  await page.getByRole('spinbutton').first().fill('100')
  await expect(page.getByLabel('收款银行卡号', { exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '新增收款银行卡' }).click()
  const dialog = page.getByRole('dialog', { name: '新增收款银行卡' })
  await dialog.getByLabel('账户名称').fill(account.accountName)
  await dialog.getByLabel('银行账号').fill('000000003456')
  await dialog.getByLabel('开户银行').fill(account.bankName)
  await dialog.locator('[data-validation-field="accountAttribute"] .el-select').click()
  await page.getByRole('option', { name: '一般户', exact: true }).click()
  expect(cardWrites).toHaveLength(0)
  await dialog.getByRole('button', { name: '保存银行卡' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByLabel('收款银行卡号', { exact: true })).toHaveValue(account.maskedAccountNumber)
  expect(cardWrites).toEqual([{
    accountName: account.accountName, maskedAccountNumber: '000000003456', bankName: account.bankName, accountAttribute: 'GENERAL',
  }])
  await page.getByRole('button', { name: '保存草稿' }).click()
  await expect.poll(() => current().details?.accountReferenceId).toBe(account.accountReferenceId)
})

test('品牌收款按表单输入提交后等待主管审核，不提前提供到账确认', async ({ page }) => {
  const current = await workflowFixture(page, record('INCOME', 'brand-input-contract', 100))
  await completePaymentAccountFixture(page)
  const uploads = await installBrandUpload(page, current, 'EVIDENCE')
  const writes: Array<{ path: string; body: Record<string, any> }> = []
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().includes('/finance/income-records')) writes.push({ path: new URL(request.url()).pathname, body: request.postDataJSON() })
  })
  await page.goto(`${brandBase}/#/finance/income-registrations/new`)
  await chooseCounterparty(page, 'DEPARTMENT')
  await page.getByLabel('汇款账户户名').fill('实际汇款人')
  await page.getByRole('spinbutton').first().fill('2312')
  await page.getByRole('combobox', { name: '品牌主体收款账户', exact: true }).click()
  await page.getByRole('option', { name: '测试品牌 · 测试银行 · ****1234 · 基本户', exact: true }).click()
  await selectFinanceReceiptFile(page, { name: '到账回单.pdf', mimeType: 'application/pdf', buffer: Buffer.from('receipt') })
  await page.getByRole('button', { name: '提交收款登记' }).click()
  await finishBrandUpload(page, uploads.uploads, 'EVIDENCE', {
    businessId: 'brand-input-contract', filename: '到账回单.pdf', fileContent: 'receipt', expectedBusinessVersion: 0,
  })
  await expect(page.locator('.brand-finance-record-drawer').getByRole('button', { name: '审核', exact: true })).toBeVisible()
  await expect(page.locator('.brand-finance-record-drawer').getByRole('button', { name: '到账确认' })).toHaveCount(0)
  expect(current().status).toBe('SUBMITTED')
  expect(writes.map(item => item.path.split('/').pop())).toEqual(['income-records', 'submit'])
  expect(writes[0].body).toMatchObject({ typeCode: 'OTHER_INCOME', pendingClaim: false, amount: 2312, details: { counterpartyCategory: 'DEPARTMENT', remitterName: '实际汇款人', accountReferenceId: 'brand-account-1' } })
  expect(writes[0].body.details.counterpartyObjectId).toBeTruthy()
  expect(writes.find(item => item.path.endsWith('/submit'))!.body).toEqual({ version: 1 })
  expect(uploads.uploads[0]!.metadata.businessLink).toMatchObject({ usageType: 'EVIDENCE', expectedBusinessVersion: 0 })
})

const accountShareRevokedMessage = '账户共享已撤销或范围已变化，请刷新账户列表并重新选择银行卡'
const revokedBrandOldAccount = { accountReferenceId: 'brand-account-1', accountName: '测试品牌', bankName: '测试银行', maskedAccountNumber: '****1234', departmentId: null, status: 'ACTIVE', accountAttribute: 'BASIC', accountHolder: '' }
const revokedBrandNewAccount = { ...revokedBrandOldAccount, accountReferenceId: 'brand-account-2', accountName: '刷新后品牌账户', maskedAccountNumber: '****5678' }

test('Mock：品牌请款保存收到账户共享撤销特定403后刷新本方账户并清空旧选择', async ({ page }) => {
  await workflowFixture(page, record('PAYMENT', 'brand-account-revoked-create', 100))
  let revoked = false
  let posts = 0
  let reads = 0
  await page.route('**/api/internal/finance/bank-accounts**', route => {
    reads += 1
    return route.fulfill({ json: revoked ? [revokedBrandNewAccount] : [revokedBrandOldAccount, revokedBrandNewAccount] })
  })
  await page.route('**/api/internal/finance/payment-requests', route => {
    if (route.request().method() === 'GET') return route.fallback()
    posts += 1
    revoked = true
    return route.fulfill({ status: 403, json: { message: accountShareRevokedMessage } })
  })
  await page.goto(`${brandBase}/#/finance/payment-requests/new`)
  await chooseUnitPayee(page)
  await choosePaymentAccount(page)
  await page.getByPlaceholder('填写费用内容和用途').fill('保留的费用说明')
  await page.getByRole('spinbutton').fill('100')
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.getByText(accountShareRevokedMessage, { exact: true })).toBeVisible()
  await expect.poll(() => reads).toBeGreaterThanOrEqual(2)
  const ownAccountField = page.locator('.el-form-item').filter({ has: page.getByRole('combobox', { name: '品牌主体付款账户', exact: true }) })
  await expect(ownAccountField.locator('.el-select')).toContainText('请选择有效的本方账户')
  await expect(page.getByPlaceholder('填写费用内容和用途')).toHaveValue('保留的费用说明')
  await expect(page.getByRole('spinbutton')).toHaveValue('100.00')
  await ownAccountField.locator('.el-select').click()
  await expect(page.getByRole('option', { name: /刷新后品牌账户/ })).toBeVisible()
  expect(posts).toBe(1)
})

test('Mock：品牌到账确认收到账户共享撤销特定403后刷新账户并清空旧快照', async ({ page }) => {
  const initial = confirmationRecord()
  await workflowFixture(page, initial)
  let revoked = false
  let posts = 0
  let reads = 0
  await page.route(`**/api/internal/finance/income-records/${initial.id}/confirmation-bank-accounts`, route => {
    reads += 1
    return route.fulfill({ json: revoked ? [revokedBrandNewAccount] : [revokedBrandOldAccount, revokedBrandNewAccount] })
  })
  await page.route(`**/api/internal/finance/income-records/${initial.id}/confirm`, route => {
    posts += 1
    revoked = true
    return route.fulfill({ status: 403, json: { message: accountShareRevokedMessage } })
  })
  await page.goto(`${brandBase}/#/finance/income-registrations/${initial.id}`)
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '到账确认' }).click()
  const dialog = page.getByRole('dialog', { name: '确认实际到账' })
  await expect(dialog.getByLabel('实际收付账户资料')).toContainText('测试品牌')
  if (!await dialog.getByLabel('对方户名', {exact:true}).isVisible()) await dialog.getByText('补充银行流水信息（选填）', { exact: true }).click()
  await dialog.getByLabel('银行流水号').fill('流水-撤销-品牌')
  await page.getByRole('button', { name: '确认到账', exact: true }).click()
  await expect(page.getByText(accountShareRevokedMessage, { exact: false })).toBeVisible()
  await expect.poll(() => reads).toBeGreaterThanOrEqual(2)
  await expect(dialog.getByLabel('实际收付账户资料')).toHaveCount(0)
  await expect(dialog.getByLabel('银行流水号')).toHaveValue('流水-撤销-品牌')
  const accountField = dialog.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '实际收款账户', exact: true }) })
  await expect(accountField).toContainText('选择当前单据可用账户')
  await accountField.click()
  await expect(page.getByRole('option', { name: /刷新后品牌账户/ })).toBeVisible()
  expect(posts).toBe(1)
})


test('Mock：品牌旧路由保存请求迟到403不能污染新草稿或触发额外恢复', async ({ page }) => {
  await workflowFixture(page, record('PAYMENT', 'brand-delayed-share', 100))
  let release!: () => void
  const delayed = new Promise<void>(resolve => { release = resolve })
  let started = false
  let posts = 0
  let reads = 0
  await page.route('**/api/internal/finance/bank-accounts**', route => {
    reads += 1
    return route.fulfill({ json: [revokedBrandOldAccount, revokedBrandNewAccount] })
  })
  await page.route('**/api/internal/finance/payment-requests', async route => {
    if (route.request().method() === 'GET') return route.fallback()
    posts += 1
    started = true
    await delayed
    return route.fulfill({ status: 403, json: { message: accountShareRevokedMessage } })
  })
  await page.goto(`${brandBase}/#/finance/payment-requests/new`)
  await chooseUnitPayee(page)
  await choosePaymentAccount(page)
  await page.getByPlaceholder('填写费用内容和用途').fill('旧草稿说明')
  await page.getByRole('spinbutton').fill('100')
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect.poll(() => started).toBe(true)
  await page.evaluate(() => { window.location.hash = '/finance/payment-requests/new?draft=next' })
  await expect(page).toHaveURL(/draft=next/)
  await page.getByPlaceholder('填写费用内容和用途').fill('新路由保留说明')
  const readsBefore = reads
  release()
  await expect(page.getByRole('button', { name: '保存草稿', exact: true })).toBeEnabled()
  await expect(page.getByText(accountShareRevokedMessage, { exact: false })).toHaveCount(0)
  await expect(page.getByPlaceholder('填写费用内容和用途')).toHaveValue('新路由保留说明')
  // 既有共享命令结束时统一失效一次查询，迟到错误不能再触发撤权恢复。
  expect(reads).toBe(readsBefore + 1)
  expect(posts).toBe(1)
})

test('Mock：品牌共享刷新期间改选仍有效账户不会被清空', async ({ page }) => {
  await workflowFixture(page, record('PAYMENT', 'brand-recovery-keeps-new-card', 100))
  let release!: () => void
  const delayed = new Promise<void>(resolve => { release = resolve })
  let revoked = false
  let refreshing = false
  await page.route('**/api/internal/finance/bank-accounts**', async route => {
    if (revoked) { refreshing = true; await delayed }
    return route.fulfill({ json: revoked ? [revokedBrandNewAccount] : [revokedBrandOldAccount, revokedBrandNewAccount] })
  })
  await page.route('**/api/internal/finance/payment-requests', route => {
    if (route.request().method() === 'GET') return route.fallback()
    revoked = true
    return route.fulfill({ status: 403, json: { message: accountShareRevokedMessage } })
  })
  await page.goto(`${brandBase}/#/finance/payment-requests/new`)
  await chooseUnitPayee(page)
  await choosePaymentAccount(page)
  await page.getByPlaceholder('填写费用内容和用途').fill('改选仍保留的费用')
  await page.getByRole('spinbutton').fill('100')
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect.poll(() => refreshing).toBe(true)
  const accountField = page.locator('.el-form-item').filter({ has: page.getByRole('combobox', { name: '品牌主体付款账户', exact: true }) })
  await accountField.locator('.el-select').click()
  await page.getByRole('option', { name: /刷新后品牌账户/ }).click()
  await expect(accountField.locator('.el-select')).toContainText('刷新后品牌账户')
  release()
  await expect(page.getByText(accountShareRevokedMessage, { exact: true })).toBeVisible()
  await expect(accountField.locator('.el-select')).toContainText('刷新后品牌账户')
  await expect(page.getByPlaceholder('填写费用内容和用途')).toHaveValue('改选仍保留的费用')
})

for (const role of ['DELEGATED_PAYMENT', 'ENTRUSTED_PAYMENT'] as const) {
  test(`品牌普通${role === 'DELEGATED_PAYMENT' ? '委托他方' : '本方受托'}付款独立记录责任双方和最终收款人，按服务端动作办理`, async ({ page }) => {
    const current = await workflowFixture(page, record('PAYMENT', `ordinary-${role}`, 100))
    const uploads = await installBrandUpload(page, current, 'PAYMENT_PROOF')
    const writes: Array<{ path: string; body: any }> = []
    let obligationReads = 0
    await page.route('**/api/internal/finance/obligations**', route => {
      obligationReads += 1
      return route.fulfill({ json: obligationLedger([{ id: 'old-payable-to-delegator', subjectId: context.subjectId, subjectName: context.subjectName,
        counterpartyKind: 'DEPARTMENT', counterpartyId: 'dept-bid', counterpartyName: '投标一部', direction: 'OUTFLOW', amount: 100, remainingAmount: 100, state: 'OPEN', createdAt: '2026-11-01T10:00:00Z' }]) })
    })
    page.on('request', request => {
      if (request.method() === 'POST' && request.url().includes('/finance/payment-requests')) writes.push({ path: new URL(request.url()).pathname, body: request.postDataJSON() })
    })
    await page.route(url => url.pathname === '/api/internal/finance/counterparty-options', route => {
      const category = new URL(route.request().url()).searchParams.get('category')
      return route.fulfill({ json: category === 'AGENT'
        ? [{ category, objectId: 'another-brand', subjectId: 'another-brand', name: '其他有效品牌', mapped: true }]
        : category === 'DEPARTMENT'
          ? [{ category, objectId: 'dept-bid', subjectId: 'bid-subject', name: '投标一部', mapped: true }]
          : [{ category: 'CUSTOMER', objectId: 'brand-customer', subjectId: 'customer-subject', name: '测试客户', mapped: true }] })
    })
    await page.goto(`${brandBase}/#/finance/payment-requests/new`)
    await page.getByPlaceholder('填写费用内容和用途').fill('独立财务责任')
    await page.getByRole('spinbutton').fill('100')
    await chooseUnitPayee(page)
    await page.locator('label.el-radio').filter({ hasText: /^是$/ }).click()
    await page.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '付款责任方式', exact: true }) }).click()
    await page.getByRole('option', { name: role === 'DELEGATED_PAYMENT' ? '委托他方付款' : '本方受托付款', exact: true }).click()
    const otherLabel = role === 'DELEGATED_PAYMENT' ? '受托方' : '委托方'
    await page.locator('.el-form-item').filter({ has: page.locator('label', { hasText: new RegExp(`^${otherLabel}$`) }) }).locator('.el-select').click()
    await page.getByRole('option', { name: role === 'DELEGATED_PAYMENT' ? '其他有效品牌' : '投标一部', exact: true }).click()
    if (role === 'DELEGATED_PAYMENT') await expect(page.getByRole('combobox', { name: '品牌主体付款账户', exact: true })).toHaveCount(0)
    else await choosePaymentAccount(page)
    await page.getByRole('button', { name: '提交请款', exact: true }).click()
    const drawer = page.locator('.brand-finance-record-drawer')
    await expect(drawer.getByRole('button', { name: '审核', exact: true })).toBeVisible()
    expect(writes[0].body.details).toMatchObject({
      entrusted: true,
      principalSubjectId: role === 'DELEGATED_PAYMENT' ? context.subjectId : 'bid-subject',
      agentSubjectId: role === 'DELEGATED_PAYMENT' ? 'another-brand' : context.subjectId,
      counterpartyCategory: role === 'DELEGATED_PAYMENT' ? 'AGENT' : 'DEPARTMENT',
      counterpartyObjectId: role === 'DELEGATED_PAYMENT' ? 'another-brand' : 'dept-bid',
      accountReferenceId: role === 'DELEGATED_PAYMENT' ? '' : 'brand-account-1',
      payeeCounterpartyCategory: 'CUSTOMER', payeeCounterpartyObjectId: 'brand-customer', payeeAccountReferenceId: 'brand-unit-account',
    })
    await drawer.getByRole('button', { name: '审核', exact: true }).click()
    const review = page.getByRole('dialog', { name: '请款审核' })
    await expect(review).toContainText('主管审核仅确认业务与往来计划')
    await review.getByRole('button', { name: '审核通过', exact: true }).click()
    await expect(review).toBeHidden()
    if (role === 'DELEGATED_PAYMENT') {
      await expect(drawer.getByRole('button', { name: '付款确认', exact: true })).toHaveCount(0)
      await drawer.getByRole('button', { name: '确认委托完成', exact: true }).click()
      const completion = page.getByRole('dialog', { name: '确认委托完成' })
      await expect(completion.getByRole('checkbox')).toHaveCount(0)
      await completion.getByRole('button', { name: '确认', exact: true }).click()
      await expect(completion).toBeHidden()
      expect(writes.some(write => write.path.endsWith('/confirm'))).toBe(false)
      expect(current().actualAmount).toBeUndefined()
      expect(current().status).toBe('COMPLETED')
    } else {
      await expect(drawer.getByRole('button', { name: '付款确认', exact: true })).toBeVisible()
      await expect(drawer.getByRole('button', { name: '确认委托完成', exact: true })).toHaveCount(0)
      await expect(drawer.getByRole('button', { name: '上传付款凭证', exact: true })).toHaveCount(0)
      await drawer.getByRole('button', { name: '付款确认', exact: true }).click()
      const confirmation = page.getByRole('dialog', { name: '确认实际付款', exact: true })
      const expectedVersion = current().version
      await selectFinanceReceiptFile(page, { name: '实际付款凭证.pdf', mimeType: 'application/pdf', buffer: Buffer.from('payment') }, confirmation)
      await finishBrandUpload(page, uploads.uploads, 'PAYMENT_PROOF', {
        businessId: `ordinary-${role}`, filename: '实际付款凭证.pdf', fileContent: 'payment', expectedBusinessVersion: expectedVersion,
      })
      await expect(confirmation.getByText('实际付款凭证.pdf', { exact: true }).filter({visible:true}).first()).toBeVisible()
      await expect(confirmation).toContainText('确认实际支出后建立对委托方的应收往来')
      await expect(confirmation.getByRole('button', { name: '添加往来责任', exact: true })).toHaveCount(0)
      await expect(confirmation.getByText('系统流水核销的往来', { exact: true })).toHaveCount(0)
      await expect(confirmation.getByLabel('对方户名', {exact:true})).not.toHaveValue('')
      await expect(confirmation.getByRole('button', { name: '确认付款', exact: true })).toBeInViewport()
      await page.screenshot({ path: 'test-results/ui-review/brand-entrusted-payment-confirmation.png', fullPage: true, animations: 'disabled' })
      await confirmation.getByRole('button', { name: '确认付款', exact: true }).click()
      await expect(confirmation).toBeHidden()
      expect(writes.find(write => write.path.endsWith('/confirm'))!.body.obligationAllocations).toEqual([])
      expect(obligationReads).toBe(0)
      expect(current().actualAmount).toBe(100)
      expect(current().status).toBe('COMPLETED')
    }
  })
}

test('品牌普通先票后款复用票据上传序列，个人和单位银行卡显示公共分类', async ({ page }) => {
  const getRecord = await workflowFixture(page, record('PAYMENT', 'ordinary-invoice-first', 100))
  const uploads = await installBrandUpload(page, getRecord, 'INVOICE')
  await page.goto(`${brandBase}/#/finance/payment-requests/new`)
  await chooseFinanceSubjects(page, '主营成本', '税金支出（定核公司、灵工、个体）')
  await page.getByPlaceholder('填写费用内容和用途').fill('需审核票据的日常费用')
  await page.getByRole('spinbutton').fill('100')
  await choosePaymentAccount(page)
  const selector = page.getByTestId('finance-payee-selector')
  const unitObjectField = selector.locator('[data-validation-field="payeeCounterpartyObjectId"]')
  const unitAccountField = selector.locator('[data-validation-field="payeeAccountReferenceId"]')
  await unitObjectField.locator('.el-select').click()
  await page.locator('.el-select-dropdown:visible').getByRole('option', { name: /测试客户.*客户/ }).click()
  await expect(unitObjectField.locator('.el-select')).toContainText('测试客户')
  await expect(unitAccountField.getByRole('combobox')).toBeEnabled()
  await unitAccountField.locator('.el-select').click()
  await expect(page.locator('.el-select-dropdown:visible .el-select-group__title')).toHaveText('一般户')
  await page.locator('.el-select-dropdown:visible').getByRole('option', { name: '测试客户 · 测试银行 · ****8899', exact: true }).click()
  await page.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '票据办理方式', exact: true }) }).click()
  await page.getByRole('option', { name: '先票后款', exact: true }).click()
  await expectInvalidSubmission(page, 'invoiceAttachments')
  await selectFinanceReceiptFile(page, { name: '申请票据.pdf', mimeType: 'application/pdf', buffer: Buffer.from('invoice') })
  await page.getByRole('button', { name: '提交请款', exact: true }).click()
  await finishBrandUpload(page, uploads.uploads, 'INVOICE', {
    businessId: 'ordinary-invoice-first', filename: '申请票据.pdf', fileContent: 'invoice', expectedBusinessVersion: 0,
  })
  await expect(page.locator('.brand-finance-record-drawer').getByRole('button', { name: '审核', exact: true })).toBeVisible()
  expect(uploads.uploads).toHaveLength(1)
  expect(uploads.uploads[0]!.metadata.businessLink).toMatchObject({ usageType: 'INVOICE', expectedBusinessVersion: 0 })
})

test('品牌先票后款编辑只读到付款凭证时仍需票据，委托信息未齐可保存草稿', async ({ page }) => {
  const initial = record('PAYMENT', 'invoice-proof-only', 100, 'RETURNED')
  initial.invoiceMode = 'INVOICE_FIRST'
  initial.attachmentIds = ['payment-proof-1']
  initial.details = { feeLines: [{ remark: '费用内容', amount: '100.00' }] }
  const current = await workflowFixture(page, initial)
  await page.goto(`${brandBase}/#/finance/payment-requests/${initial.id}/edit`)
  await choosePaymentAccount(page)
  await chooseUnitPayee(page)
  await expectInvalidSubmission(page, 'invoiceAttachments')
  await expect(page.locator('[data-validation-field="invoiceAttachments"]')).toContainText('付款凭证不能代替票据')
  await page.locator('label.el-radio').filter({ hasText: /^是$/ }).click()
  await page.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '付款责任方式', exact: true }) }).click()
  await page.getByRole('option', { name: '委托他方付款', exact: true }).click()
  await expect(page.getByRole('button', { name: '保存修改', exact: true })).toBeEnabled()
  await expectInvalidSubmission(page, 'agentId')
  await page.getByRole('button', { name: '保存修改', exact: true }).click()
  await expect(page.locator('.brand-finance-record-drawer')).toBeVisible()
  expect(current().details).toMatchObject({ entrusted: true, principalSubjectId: context.subjectId, agentSubjectId: '', accountReferenceId: '' })
})

test('品牌先款后票实际付款后可在同一详情补票，票据审核不重复确认现金', async ({ page }) => {
  const initial = record('PAYMENT', 'invoice-after-payment', 100, 'AWAITING_PAYMENT')
  initial.invoiceMode = 'PAID_BEFORE_INVOICE'
  initial.attachmentIds = ['payment-proof-1']
  initial.allowedActions = ['READ', 'ATTACH', 'PAYMENT_CONFIRM']
  initial.details = { accountReferenceId: 'brand-account-1', counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer' }
  const current = await workflowFixture(page, initial)
  const uploads = await installBrandUpload(page, current, 'INVOICE')
  const writes: Array<{ path: string; body: any }> = []
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().includes('/api/internal/finance/')) writes.push({ path: new URL(request.url()).pathname, body: request.postDataJSON() })
  })
  await page.goto(`${brandBase}/#/finance/payment-requests/${initial.id}`)
  const drawer = page.locator('.brand-finance-record-drawer')
  await drawer.getByRole('button', { name: '付款确认', exact: true }).click()
  await page.getByRole('dialog', { name: '确认实际付款' }).getByRole('button', { name: '确认付款', exact: true }).click()
  await expect(drawer.getByRole('button', { name: '补票', exact: true })).toBeVisible()
  await expect(drawer.getByRole('button', { name: '付款确认', exact: true })).toHaveCount(0)
  await drawer.getByRole('button', { name: '票据审核', exact: true }).click()
  let review = page.getByRole('dialog', { name: '票据审核', exact: true })
  await expect(review.getByText('尚无可审核的发票/票据，请先补充票据；付款凭证不能代替票据。')).toBeVisible()
  await expect(review.getByRole('button', { name: '审核通过', exact: true })).toBeDisabled()
  await review.getByRole('button', { name: '取消', exact: true }).click()
  await drawer.getByRole('button', { name: '补票', exact: true }).click()
  const upload = page.getByRole('dialog', { name: '补充申请票据', exact: true })
  const expectedVersion = current().version
  await selectFinanceReceiptFile(page, { name: '补充票据.pdf', mimeType: 'application/pdf', buffer: Buffer.from('invoice') }, upload)
  await upload.getByRole('button', { name: '确认上传', exact: true }).click()
  await finishBrandUpload(page, uploads.uploads, 'INVOICE', {
    businessId: 'invoice-after-payment', filename: '补充票据.pdf', fileContent: 'invoice', expectedBusinessVersion: expectedVersion,
  })
  await expect(upload).toBeHidden()
  await drawer.getByRole('button', { name: '票据审核', exact: true }).click()
  review = page.getByRole('dialog', { name: '票据审核', exact: true })
  await expect(review.getByText('补充票据.pdf', { exact: true })).toBeVisible()
  await expect(review.getByText('支付凭证.pdf', { exact: true })).toHaveCount(0)
  await review.getByRole('button', { name: '审核通过', exact: true }).click()
  await expect(review).toBeHidden()
  expect(current().status).toBe('COMPLETED')
  expect(current().actualAmount).toBe(100)
  expect(writes.filter(write => write.path.endsWith('/confirm'))).toHaveLength(1)
  expect(uploads.uploads[0]!.metadata.businessLink.usageType).toBe('INVOICE')
})


test('品牌付款复用公共确认组件，逐笔凭证和合计校验保持有效', async ({ page }) => {
  const initial = record('PAYMENT', 'shared-confirmation-multiple', 100, 'AWAITING_PAYMENT')
  initial.details = { counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer', accountReferenceId: 'brand-account-1' }
  initial.attachmentIds = ['payment-proof-1']
  initial.allowedActions = ['READ', 'PAYMENT_CONFIRM']
  await workflowFixture(page, initial)
  await page.goto(`${brandBase}/#/finance/payment-requests/${initial.id}`)
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '付款确认', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认实际付款' })
  const component = dialog.getByTestId('shared-payment-confirmation')
  await expect(component).toBeVisible()
  await expect(component.getByText('主体：测试品牌', { exact: true })).toBeVisible()
  await expect(component.getByLabel('实际账户户名', { exact: true })).toHaveCount(0)
  await component.getByRole('button', { name: '分多笔付款', exact: true }).click()
  const line = component.locator('.finance-confirmation-bank-line')
  await expect(line).toContainText('银行流水 2')
  await expect(dialog.getByRole('button', { name: '确认付款', exact: true })).toBeEnabled()
  await dialog.getByRole('button', { name: '确认付款', exact: true }).click()
  await expect(line.locator('.is-error')).not.toHaveCount(0)
  await component.getByRole('spinbutton').first().fill('40')
  await line.getByRole('spinbutton').fill('60')
  await line.locator('.el-select').first().click()
  await page.getByRole('option', { name: '测试品牌 · ****1234 · 测试银行 · 基本户', exact: true }).click()
  await expect(line.getByLabel('本笔实际收付账户资料')).toContainText('****1234')
  await expect(dialog.getByRole('button', { name: '确认付款', exact: true })).toBeEnabled()
  await dialog.getByRole('button', { name: '确认付款', exact: true }).click()
  await expect(line.locator('.is-error')).not.toHaveCount(0)
  await line.locator('.el-select').last().click()
  await page.getByRole('option', { name: '支付凭证.pdf', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(dialog.getByRole('button', { name: '确认付款', exact: true })).toBeEnabled()
  await expect(component.locator('.el-date-editor input').first()).not.toHaveValue('')
  await expect(line.locator('.el-date-editor input')).not.toHaveValue('')
  await component.getByLabel('实际付款金额（元）').first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/ui-review/brand-shared-payment-confirmation.png', fullPage: true, animations: 'disabled' })
  await page.setViewportSize({ width: 390, height: 844 })
  await component.getByLabel('实际付款金额（元）').first().scrollIntoViewIfNeeded()
  const fields = component.locator('.finance-confirmation-fields').first()
  await expect(fields).toHaveCSS('grid-template-columns', /^(?!.*px .*px).*px$/)
  await page.screenshot({ path: 'test-results/ui-review/brand-shared-payment-confirmation-narrow.png', fullPage: true, animations: 'disabled' })
  await page.setViewportSize({ width: 1366, height: 900 })
  const [request] = await Promise.all([
    page.waitForRequest(request => request.url().endsWith(`/payment-requests/${initial.id}/confirm`) && request.method() === 'POST'),
    dialog.getByRole('button', { name: '确认付款', exact: true }).click(),
  ])
  expect(request.postDataJSON()).toMatchObject({ version: 0, amount: 100, accountSource: 'OWN', bankTransactions: [
    { amount: 40, accountReferenceId: 'brand-account-1', evidenceAttachmentIds: ['payment-proof-1'] },
    { amount: 60, accountReferenceId: 'brand-account-1', evidenceAttachmentIds: ['payment-proof-1'] },
  ] })
})

for (const sample of [
  { name: '未分类', attribute: '', holder: '', reason: '账户类型待补齐' },
  { name: '私户缺持有人', attribute: 'PRIVATE_RESERVE', holder: '', reason: '私人账户持有人待补齐' },
  { name: '已停用', attribute: 'BASIC', holder: '', reason: '账户已停用或当前单据不可用', status: 'INACTIVE' },
]) {
  test(`品牌确认拒绝${sample.name}，不发送资金确认请求`, async ({ page }) => {
    const initial = record('PAYMENT', `classification-${sample.name}`, 100, 'AWAITING_PAYMENT')
    initial.details = { accountReferenceId: 'brand-account-1' }
    initial.attachmentIds = ['proof-1']
    initial.allowedActions = ['READ', 'PAYMENT_CONFIRM']
    await workflowFixture(page, initial)
    let writes = 0
    page.on('request', request => { if (request.method() === 'POST' && request.url().endsWith('/confirm')) writes++ })
    await page.route('**/confirmation-bank-accounts', route => route.fulfill({ json: [{
      accountReferenceId: 'brand-account-1', accountName: '无效账户', bankName: '测试银行',
      maskedAccountNumber: '****1234', status: sample.status || 'ACTIVE', accountAttribute: sample.attribute, accountHolder: sample.holder,
    }] }))
    await page.goto(`${brandBase}/#/finance/payment-requests/${initial.id}`)
    await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '付款确认', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '确认实际付款' })
    await expect(dialog.getByRole('button', { name: '确认付款', exact: true })).toBeDisabled()
    await dialog.getByTestId('shared-payment-confirmation').locator('.el-select').first().click()
    await expect(page.locator('.el-select-dropdown:visible').getByRole('option').filter({ hasText: sample.reason })).toHaveAttribute('aria-disabled', 'true')
    expect(writes).toBe(0)
  })
}

test('品牌确认仅使用单据候选，目录中的私户不能绕过后端公卡限制', async ({ page }) => {
  const initial = record('PAYMENT', 'classification-owner', 100, 'AWAITING_PAYMENT')
  initial.details = { accountReferenceId: 'brand-account-1' }
  initial.attachmentIds = ['proof-1']
  initial.allowedActions = ['READ', 'PAYMENT_CONFIRM']
  await workflowFixture(page, initial)
  await page.route('**/confirmation-bank-accounts', route => route.fulfill({ json: [{
    accountReferenceId: 'brand-account-1', accountName: '业主公卡', bankName: '测试银行', maskedAccountNumber: '****1234', status: 'ACTIVE', accountAttribute: 'GENERAL',
  }] }))
  await page.route('**/finance/bank-accounts**', route => route.fulfill({ json: [{
    accountReferenceId: 'private-only', accountName: '目录私卡', bankName: '测试银行', maskedAccountNumber: '****9999', status: 'ACTIVE', accountAttribute: 'PRIVATE_RESERVE', accountHolder: '实际持有人',
  }] }))
  await page.goto(`${brandBase}/#/finance/payment-requests/${initial.id}`)
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '付款确认', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认实际付款' })
  await dialog.getByTestId('shared-payment-confirmation').locator('.el-select').first().click()
  await expect(page.locator('.el-select-dropdown:visible').getByRole('option').filter({ hasText: '业主公卡' })).toContainText('一般户')
  await expect(page.locator('.el-select-dropdown:visible').getByRole('option').filter({ hasText: '目录私卡' })).toHaveCount(0)
})


for (const kind of ['payment-requests', 'income-registrations']) test(`财务科目：品牌${kind}提供独立两级选择及原位必填校验`, async ({ page }) => {
  await baseFixture(page)
  const writes: string[] = []
  page.on('request', request => { if (request.method() !== 'GET' && request.url().includes('/finance/')) writes.push(request.url()) })
  await page.goto(`${brandBase}/#/finance/${kind}/new`)
  await expect(page.getByRole('combobox', { name: '一级财务科目', exact: true })).toBeVisible()
  await expect(page.getByRole('combobox', { name: '二级财务科目', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: kind === 'payment-requests' ? '提交请款' : '提交收款登记', exact: true }).click()
  await expect(page.locator('[data-validation-field="financeCategory"] .el-form-item__error')).toHaveText('请选择一级财务科目')
  await expect(page.locator('[data-validation-field="financeSubcategory"] .el-form-item__error')).toHaveText('请选择二级财务科目')
  expect(writes).toEqual([])
  await page.getByRole('combobox', { name: '一级财务科目', exact: true }).click()
  await page.getByRole('option', { name: '往来', exact: true }).click()
  await page.getByRole('combobox', { name: '二级财务科目', exact: true }).click()
  await expect(page.getByRole('option', { name: '投标保证金', exact: true })).toHaveCount(0)
  await expect(page.getByRole('option', { name: '履约保证金', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await chooseFinanceSubjects(page, kind === 'payment-requests' ? '主营成本' : '主营收入', kind === 'payment-requests' ? '税金支出（定核公司、灵工、个体）' : '盖章收入')
  await expect(page.locator('[data-validation-field="financeCategory"] .el-form-item__error')).toHaveCount(0)
  await expect(page.locator('[data-validation-field="financeSubcategory"] .el-form-item__error')).toHaveCount(0)
})

test('财务科目：品牌请款待摊费用使用服务端叶子元数据，二级为空可校验通过', async ({ page }) => {
  await baseFixture(page)
  await page.goto(`${brandBase}/#/finance/payment-requests/new`)
  await page.getByRole('combobox', { name: '一级财务科目', exact: true }).click()
  await page.getByRole('option', { name: '待摊费用', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '二级财务科目', exact: true })).toHaveValue('无二级科目')
  await page.getByRole('button', { name: '提交请款', exact: true }).click()
  await expect(page.locator('[data-validation-field="financeCategory"] .el-form-item__error')).toHaveCount(0)
  await expect(page.locator('[data-validation-field="financeSubcategory"] .el-form-item__error')).toHaveCount(0)
})


test('部门费用草稿二级科目：品牌延迟字典回填刷新保存提交及主动切换不串科目', async ({ page }) => {
  const initial = record('PAYMENT', 'department-subject-retention', 100)
  initial.invoiceMode = 'PAID_BEFORE_INVOICE'
  initial.details = {
    financeRegistrationScope: 'DEPARTMENT', linkedTask: false,
    financeCategoryCode: 'ADMIN_EXPENSE', financeCategory: '管理费用',
    financeSubcategoryCode: 'ADMIN_EXPENSE_04', financeSubcategory: '办公费（含电脑租赁）',
    accountReferenceId: 'brand-account-1', counterpartyCategory: 'CUSTOMER', counterpartyObjectId: 'brand-customer',
    payeeType: 'UNIT', payeeCounterpartyCategory: 'CUSTOMER', payeeCounterpartyObjectId: 'brand-customer',
    payeeCounterpartySubjectId: 'brand-customer', payeeAccountReferenceId: 'brand-unit-account',
    payeeAccountVersion: 2, payeeAccountAttribute: 'GENERAL', payeeName: '测试客户',
    payeeAccountName: '测试客户', payeeBankName: '测试银行', payeeBankCard: '****8899',
    feeLines: [{ remark: '部门费用科目回填验收', amount: '100.00' }],
  }
  const current = await workflowFixture(page, initial)
  await completePaymentAccountFixture(page)
  let releaseDictionary!: () => void
  const dictionaryGate = new Promise<void>(resolve => { releaseDictionary = resolve })
  await page.route('**/api/internal/finance/reference-data?*', async route => {
    await dictionaryGate
    await route.fulfill({ json: { dictionaries: financeSubjectDictionaries, paymentRequestCategories: financeSubjectDictionaries.filter(row => row.type === 'FIN_PAYMENT_CATEGORY') } })
  })
  const editUrl = `${brandBase}/#/finance/payment-requests/${initial.id}/edit`
  await page.goto(editUrl)
  await expect(page.getByRole('button', { name: '保存修改', exact: true })).toBeVisible()
  releaseDictionary()
  const secondary = page.locator('[data-validation-field="financeSubcategory"]')
  await expect(secondary).toContainText('办公费（含电脑租赁）')
  await page.getByRole('button', { name: '保存修改', exact: true }).click()
  await expect.poll(() => current().version).toBe(1)
  expect(current().details).toMatchObject({ financeCategoryCode: 'ADMIN_EXPENSE', financeSubcategoryCode: 'ADMIN_EXPENSE_04' })
  await expect(page.locator('.brand-finance-record-drawer')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: '修改登记', exact: true }).click()
  await expect(secondary).toContainText('办公费（含电脑租赁）')
  await page.getByRole('combobox', { name: '一级财务科目', exact: true }).click()
  await page.getByRole('option', { name: '主营成本', exact: true }).click()
  await expect(secondary).not.toContainText('办公费（含电脑租赁）')
  await chooseFinanceSubjects(page, '管理费用', '办公费（含电脑租赁）')
  await page.getByRole('button', { name: '提交请款', exact: true }).click()
  await expect.poll(() => current().status).toBe('SUPERVISOR_REVIEW')
  expect(current().details).toMatchObject({ financeCategoryCode: 'ADMIN_EXPENSE', financeSubcategoryCode: 'ADMIN_EXPENSE_04' })
  expect(current().version).toBe(3)
})

for (const interest of [false, true]) {
  test(`普通收款改造：品牌无任务${interest ? '银行利息' : '盖章收入'}保存明确科目和归属`, async ({ page }) => {
    const initial = record('INCOME', `ordinary-brand-${interest}`, 100)
    const current = await workflowFixture(page, initial)
    await page.goto(`${brandBase}/#/finance/income-registrations/new`)
    await chooseCounterparty(page)
    await page.getByLabel('汇款账户户名').fill('普通收款汇款户')
    await chooseBrandAccount(page)
    if (interest) await chooseFinanceSubjects(page, '财务费用', '利息（含利息收入）')
    await page.getByRole('spinbutton').first().fill('100')
    await page.getByRole('spinbutton').first().blur()
    const [request] = await Promise.all([
      page.waitForRequest(request => new URL(request.url()).pathname === '/api/internal/finance/income-records' && request.method() === 'POST'),
      page.getByRole('button', { name: '保存草稿', exact: true }).click(),
    ])
    expect(request.postDataJSON()).toMatchObject({ typeCode: 'OTHER_INCOME', pendingClaim: false, amount: 100,
      details: { linkedTask: false, financeSubcategoryCode: interest ? 'FINANCE_EXPENSE_02' : 'MAIN_REVENUE_09', interestAmount: interest ? '100.00' : '0.00' } })
    expect(request.postDataJSON()).not.toHaveProperty('taskId')
    expect(current().status).toBe('DRAFT')
  })
}


test('普通收款改造：品牌历史待认领仅可查询下载，旧动作投影不能恢复办理', async ({ page }) => {
  const initial = record('INCOME', 'brand-retired-income', 100, 'PENDING_CLAIM')
  initial.typeCode = 'UNCLAIMED'
  initial.invoiceMode = 'PENDING_CLAIM'
  initial.details = { ...initial.details, arrivalType: 'UNCLAIMED', linkedTask: false }
  initial.attachmentIds = ['receipt-1']
  initial.allowedActions = ['READ', 'EDIT', 'SUBMIT', 'ATTACH', 'INCOME_CONFIRM', 'DELETE', 'REPAIR_APPLICANT']
  const current = await workflowFixture(page, initial)
  const before = JSON.stringify(current())
  const writes: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/internal/finance/') && ['POST', 'PATCH', 'DELETE'].includes(request.method())) writes.push(request.url())
  })
  await page.goto(`${brandBase}/#/finance/income-registrations/${initial.id}`)
  const drawer = page.locator('.brand-finance-record-drawer')
  await expect(drawer.getByRole('alert')).toContainText('历史待认领业务已停用')
  await expect(drawer.getByRole('button', { name: /修改登记|提交|到账确认|删除|修复申请人|移除/ })).toHaveCount(0)
  await expectDocumentDownload(page, () => drawer.getByRole('link', { name: /^下载/ }).click(), {
    versionId: 'version-receipt-1', filename: '到账凭证.pdf', bytes: Buffer.from('attachment'),
  })
  expect(JSON.stringify(current())).toBe(before)
  expect(writes).toEqual([])
})
