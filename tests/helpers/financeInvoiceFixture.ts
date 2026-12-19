import { partyDisplayFixture, workflowPartyFixture } from './financePartyFixture'
import { expect, type Page } from '@playwright/test'
import { brandContext, brandIdentity } from './brandBusinessContextFixture'
import { bidContext, bidIdentity } from './bidBusinessContextFixture'
import { bidWorkspaceCapabilitiesFor } from './workspaceCapabilitiesFixture'
import { installFinanceDocumentUpload, type CapturedFinanceDocumentUpload } from './financeDocumentUploadFixture'

/** UI 契约夹具；真实角色隔离、资金事实与往来由后端 HTTP 回归证明。 */
export async function financeInvoiceFixture(page: Page, portal: 'brand' | 'bid', invoiceMode: 'NO_INVOICE' | 'INVOICE_FIRST' | 'PAID_BEFORE_INVOICE', delegated: boolean, status = 'SUPERVISOR_REVIEW', missingInvoice = false) {
  const context = (portal === 'brand' ? brandContext : bidContext)({ duties: ['BID_STAFF', 'BID_SUPERVISOR', 'FINANCE'] })
  const identity = (portal === 'brand' ? brandIdentity : bidIdentity)()
  const base = (portal === 'brand' ? process.env.BRAND_E2E_URL : process.env.BID_E2E_URL) || `http://127.0.0.1:${portal === 'brand' ? 5182 : 5180}`
  const id = `invoice-${portal}-${invoiceMode}-${delegated ? 'delegated' : 'own'}`
  const attachments: Array<{ attachmentId: string; filename: string; attachmentType: string }> = []
  const uploadedEvidence = new Map<string, CapturedFinanceDocumentUpload>()
  if (invoiceMode === 'INVOICE_FIRST' && !missingInvoice) attachments.push({ attachmentId: 'invoice-original', filename: '原申请发票.pdf', attachmentType: 'INVOICE' })
  if (status === 'TICKET_PENDING' && !delegated) attachments.push({ attachmentId: 'proof-original', filename: '原付款回单.pdf', attachmentType: 'PAYMENT_PROOF' })
  let attachmentFailure = false
  const actions = (value: string) => {
    if (value === 'SUPERVISOR_REVIEW') return ['READ', 'APPROVE', 'RETURN']
    if (value === 'INVOICE_REVIEW') return ['READ', 'INVOICE_REVIEW']
    if (value === 'AWAITING_PAYMENT') return delegated ? ['READ', 'EXTERNAL_PAYMENT_COMPLETE'] : ['READ', 'PAYMENT_CONFIRM', 'ATTACH']
    if (value === 'TICKET_PENDING') return ['READ', 'ATTACH', 'INVOICE_REVIEW']
    if (value === 'RETURNED') return ['READ', 'EDIT', 'SUBMIT', 'ATTACH']
    return ['READ']
  }
  let record = {
    id, kind: 'PAYMENT', status, version: 0, invoiceMode, executionRole: delegated ? 'DELEGATED_PAYMENT' : 'OWN_PAYMENT',
    subjectId: context.subjectId, subjectName: context.subjectName, departmentId: context.departmentId,
    applicantAccountId: identity.accountId, applicantName: identity.displayName, applicantAccountExists: true,
    typeCode: 'PAYMENT_REQUEST', requestedAmount: 100, actualAmount: status === 'TICKET_PENDING' && !delegated ? 100 : null as number | null,
    partyDisplay: workflowPartyFixture([partyDisplayFixture('SUBJECT', 'supplier-fixture', '测试供应单位')], partyDisplayFixture('SUBJECT', 'supplier-fixture', '测试供应单位')),
    currencyCode: 'CNY', counterpartyName: '测试供应单位', attachmentIds: attachments.map(item => item.attachmentId), allowedActions: actions(status),
    details: { applicationNumber: id, accountReferenceId: 'own-account', linkedTask: false, entrusted: delegated,
      principalSubjectId: delegated ? context.subjectId : '', agentSubjectId: delegated ? 'other-subject' : '',
      payeeName: '测试供应单位', payeeAccountName: '供应单位户名', payeeBankCard: '****5678', payeeBankName: '供应单位银行',
      feeLines: [{ remark: '合同服务费', amount: '100.00' }] },
  }
  const commands: Array<{ path: string; body: any }> = []
  const transition = (next: string) => { record = { ...record, status: next, version: record.version + 1, allowedActions: actions(next) } }
  await page.context().addCookies([{ name: 'XSRF-TOKEN', value: 'invoice-fixture', url: base }])
  await page.route('**/api/internal/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (path === '/api/internal/auth/me') return route.fulfill({ json: identity })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: bidWorkspaceCapabilitiesFor(identity) })
    if (path.endsWith('/auth/me/business-contexts')) return route.fulfill({ json: [context] })
    if (path.endsWith('/auth/csrf')) return route.fulfill({ json: { headerName: 'X-XSRF-TOKEN', cookieName: 'XSRF-TOKEN' } })
    if (path.endsWith('/auth/me/entrustment-defaults')) return route.fulfill({ json: { departments: [] } })
    if (path.endsWith('/finance/context')) return route.fulfill({ json: context })
    if (path.endsWith('/finance/reference-data')) return route.fulfill({ json: { dictionaries: [], paymentRequestCategories: [] } })
    if (path.endsWith('/finance/subjects')) return route.fulfill({ json: [{ ...context, status: 'ACTIVE' }] })
    if (path.endsWith('/finance/bank-accounts') || path.endsWith('/confirmation-bank-accounts')) return route.fulfill({ json: [{ accountReferenceId: 'own-account', accountName: context.subjectName, bankName: '本方银行', maskedAccountNumber: '****1234', status: 'ACTIVE', accountAttribute: 'BASIC' }] })
    if (path.endsWith('/finance/audit-events')) return route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 100 } })
    if (path.endsWith('/finance/obligations')) return route.fulfill({ json: { page: { items: [], total: 0, page: 1, pageSize: 100 }, summary: { total: 0, receivable: 0, payable: 0, openAmount: 0 } } })
    const resource = '/api/internal/finance/payment-requests'
    if (path === resource) return route.fulfill({ json: [record] })
    if (path === `${resource}/${id}`) return route.fulfill({ json: record })
    if (path.startsWith(`${resource}/${id}/`)) {
      if (request.method() === 'GET') {
        if (path.endsWith('/document-evidence')) {
          if (attachmentFailure) return route.fulfill({ status: 503, json: { message: '测试票据读取失败' } })
          return route.fulfill({ json: attachments.map(({ attachmentId, filename, attachmentType }) => {
            const uploaded = uploadedEvidence.get(attachmentId)
            const documentVersionId = uploaded?.uploadedVersionId ?? `version-${attachmentId}`
            return {
              attachmentId, originalFilename: filename, attachmentType, documentVersionId,
              documentId: uploaded?.documentId ?? `document-${attachmentId}`,
              contentUrl: `/api/internal/document-versions/${documentVersionId}/content`,
              byteLength: uploaded?.fileBytes.length ?? 100, mediaType: 'application/pdf',
              uploadedAt: '2026-11-13T00:00:00Z',
            }
          }) })
        }
        if (path.endsWith('/history')) return route.fulfill({ json: [] })
      }
      const body = request.postDataJSON()
      commands.push({ path, body })
      expect(body.version).toBe(record.version)
      if (path.endsWith('/approve')) {
        expect(record.status).toBe('SUPERVISOR_REVIEW')
        transition(body.approved ? invoiceMode === 'INVOICE_FIRST' && !delegated ? 'INVOICE_REVIEW' : 'AWAITING_PAYMENT' : 'RETURNED')
      } else if (path.endsWith('/invoice-review')) {
        expect(['INVOICE_REVIEW', 'TICKET_PENDING']).toContain(record.status)
        expect(attachments.some(item => item.attachmentType === 'INVOICE')).toBe(true)
        const paid = record.status === 'TICKET_PENDING'
        transition(body.approved ? paid ? 'COMPLETED' : 'AWAITING_PAYMENT' : paid ? 'TICKET_PENDING' : 'RETURNED')
      } else if (path.endsWith('/confirm')) {
        expect(delegated).toBe(false)
        expect(record.status).toBe('AWAITING_PAYMENT')
        expect(body.evidenceAttachmentIds).toEqual(attachments.filter(item => item.attachmentType === 'PAYMENT_PROOF').map(item => item.attachmentId))
        record = { ...record, actualAmount: 100 }
        transition(invoiceMode === 'PAID_BEFORE_INVOICE' ? 'TICKET_PENDING' : 'COMPLETED')
      } else if (path.endsWith('/external-complete')) {
        expect(delegated).toBe(true)
        expect(record.status).toBe('AWAITING_PAYMENT')
        expect(body).not.toHaveProperty('bankTransactions')
        transition(invoiceMode === 'PAID_BEFORE_INVOICE' ? 'TICKET_PENDING' : 'COMPLETED')
      } else return route.fulfill({ status: 404, json: { message: '测试未配置此操作' } })
      return route.fulfill({ json: record })
    }
    if (/\/(payee-persons|recipient-accounts|counterparty-options|income-records|events)$/.test(path)) return route.fulfill({ json: [] })
    return route.fulfill({ status: 404, json: { message: '测试未配置此查询' } })
  })
  const { uploads } = await installFinanceDocumentUpload(page, {
    attachmentIdPrefix: 'upload',
    onUploaded: ({ businessLink }, result) => {
      const attachmentType = record.status === 'AWAITING_PAYMENT' && !delegated ? 'PAYMENT_PROOF' : 'INVOICE'
      expect(businessLink).toMatchObject({
        businessType: 'FINANCE_PAYMENT_REQUEST', businessId: id, expectedBusinessVersion: record.version,
      })
      expect(businessLink.usageType).toBe(attachmentType)
      uploadedEvidence.set(result.attachmentId, result)
      attachments.push({ attachmentId: result.attachmentId, filename: result.filename, attachmentType })
      record = { ...record, version: result.businessVersion, attachmentIds: attachments.map(item => item.attachmentId) }
    },
  })
  return { id, base, current: () => record, commands, attachments, uploads, failAttachments: (value: boolean) => { attachmentFailure = value } }
}
