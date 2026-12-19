import { obligationDisplayFixture } from './financePartyFixture'
import { expect, type Page, type Route } from '@playwright/test'
import { brandContext, brandDepartmentId, brandIdentity } from './brandBusinessContextFixture'
import { flowRow, eventDetail, obligationRow, dictionaryItem } from './systemLedgerData'
export const brandLedgerBase = process.env.BRAND_E2E_URL || 'http://127.0.0.1:5192'
export const brandActualLedgerAccount = '测试品牌 / ****1234 / 品牌银行'
export const brandReceiptLedgerAccount = '品牌收款人 / ****5678 / 对方银行'
export async function installBrandLedgerFixture(page: Page, options: { installSession?: boolean } = {}) {
  const requests: URL[] = [], denied: string[] = []
  const state = { fail: '', failDetail: false, failEvent: '', failTrace: false, failDictionary: false, empty: false }
  if (options.installSession !== false) {
    await page.route('**/api/internal/auth/me', route => route.fulfill({ json: brandIdentity() }))
    await page.route('**/api/internal/auth/me/business-contexts', route => route.fulfill({ json: [brandContext()] }))
  }
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api/internal/finance/')) {
      requests.push(url)
      expect(request.headers()['x-jindian-business-department-id']).toBe(brandDepartmentId)
      expect(url.searchParams.has('subjectId')).toBe(false)
      expect(url.searchParams.has('departmentId')).toBe(false)
    }
    if (/\/organization\/|\/tender\//.test(url.pathname)) denied.push(url.pathname)
  })
  const statuses = [{ code: 'DRAFT', label: '草稿' }, { code: 'COMPLETED', label: '已完成' }]
  const ledgerOptions = { ledgerKinds: [{ code: 'PAYMENT', label: '请款' }, { code: 'INCOME', label: '收款' }], statuses, statusesByLedgerKind: { PAYMENT: statuses, INCOME: [{ code: 'PENDING_CLAIM', label: '待认领' }, ...statuses] }, accounts: [brandActualLedgerAccount], receiptAccounts: [brandReceiptLedgerAccount] }
  const row = (id: string) => flowRow(id, { subjectName: '测试品牌', projectName: '品牌授权项目', taskName: '保证金协作', applicationNumber: id === 'first' ? 'event-1' : `BR-${id}`, workflowId: 'brand-payment-1', linkedEvents: [{ eventId: 'event-1', eventType: 'PAYMENT_REQUEST', eventAmount: 800, occurredAt: '2026-11-08T02:00:00Z', eventDirection: 'OUTFLOW', eventStatus: 'TRACKED', accountReferenceId: 'brand-account', accountName: '测试品牌', bankName: '品牌银行', maskedAccountNumber: '****1234' }, { eventId: 'event-2', eventType: 'PAYMENT_REQUEST', eventAmount: 175, occurredAt: '2026-11-08T02:01:00Z', eventDirection: 'OUTFLOW', eventStatus: 'TRACKED', accountReferenceId: 'brand-account', accountName: '测试品牌', bankName: '品牌银行', maskedAccountNumber: '****1234' }] })
  const obligation = () => ({ ...obligationRow(), ...obligationDisplayFixture('测试品牌', '测试客户'), subjectName: '测试品牌', counterpartyName: '测试客户', relatedTasks: [{ taskId: 'supervision-task-1', taskName: '品牌监理保证金', projectName: '授权监理项目' }] })
  const summary = () => ({ total: state.empty ? 0 : 2, receivable: state.empty ? 0 : 1200, payable: state.empty ? 0 : 300, openAmount: state.empty ? 0 : 900, settledAmount: state.empty ? 0 : 300, openReceivable: state.empty ? 0 : 1000, openPayable: state.empty ? 0 : 300, byCounterparty: state.empty ? [] : [{ counterpartyKind: 'SUBJECT', counterpartyId: 'subject-party', counterpartyName: '协作运营中心', counterpartyType: 'INTERNAL_DEPARTMENT', receivable: 1200, payable: 300, openAmount: 900, openReceivable: 1000, openPayable: 300 }] })
  const handle = async (route: Route) => {
    const url = new URL(route.request().url()), path = url.pathname, sections = url.searchParams.get('sections') || ''
    if (path === '/api/internal/finance/reference-data') {
      if (state.failDictionary) return route.fulfill({ status: 503, json: { message: '品牌分类暂时不可用。' } })
      return route.fulfill({ json: { dictionaries: [dictionaryItem('FIN_PAYMENT_CATEGORY', 'SHARED', '保证金'), dictionaryItem('FIN_PAYMENT_SUBCATEGORY', 'BOND', '保证金代付', 'SHARED'), dictionaryItem('FIN_INCOME_ARRIVAL', 'SHARED', '其他到款'), dictionaryItem('FIN_INCOME_TYPE', 'RECEIPT', '协作收款', 'SHARED')], paymentRequestCategories: [dictionaryItem('FIN_PAYMENT_CATEGORY', 'SHARED', '保证金')] } })
    }
    if (path === '/api/internal/finance/system-ledger') {
      if (state.fail === 'flow' || state.fail === 'page' && url.searchParams.get('page') === '2') return route.fulfill({ status: 503, json: { message: '品牌台账暂时不可用。' } })
      return route.fulfill({ json: { page: sections.includes('items') ? { items: state.empty ? [] : [row(url.searchParams.get('page') === '2' ? 'second' : 'first')], page: Number(url.searchParams.get('page') || 1), pageSize: Number(url.searchParams.get('pageSize') || 10), total: state.empty ? 0 : 21 } : null, summary: sections.includes('summary') ? { paymentRequests: state.empty ? 0 : 76543.21, confirmedPayments: state.empty ? 0 : 975, incomeRequests: state.empty ? 0 : 1200, confirmedIncome: state.empty ? 0 : 1100 } : null, options: sections.includes('options') ? ledgerOptions : null } })
    }
    if (path === '/api/internal/finance/obligations') {
      if (state.fail === 'obligations') return route.fulfill({ status: 503, json: { message: '品牌往来暂时不可用。' } })
      return route.fulfill({ json: { page: { items: state.empty ? [] : [obligation()], page: Number(url.searchParams.get('page') || 1), pageSize: Number(url.searchParams.get('pageSize') || 10), total: state.empty ? 0 : 1 }, summary: summary(), subjects: [{ subjectId: 'brand-subject', subjectName: '测试品牌' }], counterparties: [{ counterpartyKind: 'SUBJECT', counterpartyId: 'subject-party', counterpartyName: '协作运营中心', counterpartyType: 'INTERNAL_DEPARTMENT' }] } })
    }
    if (path.startsWith('/api/internal/finance/obligations/')) {
      if (state.failDetail) return route.fulfill({ status: 403, json: { message: '当前品牌没有这条责任的访问权限。' } })
      return route.fulfill({ json: { ...obligationDisplayFixture('测试品牌', '测试客户'), obligation: { ...obligation().obligation, departmentId: null, successorId: 'net-obligation' }, taskIds: ['supervision-task-1'], history: [{ id: 'op-1', action: 'CREATE_OBLIGATION', actorId: 'brand-user', reason: '品牌责任终点建账', occurredAt: '2026-11-08T02:00:00Z' }], dispositions: [], requests: [{ id: 'brand-payment-1', linkedAmount: 1200, requestedAmount: 1200, status: 'COMPLETED', occurredAt: '2026-11-08T01:00:00Z', version: 1 }] } })
    }
    if (path.startsWith('/api/internal/finance/events/')) {
      const id = path.split('/').at(-1) || ''
      if (state.failEvent === id) return route.fulfill({ status: 503, json: { message: '该笔银行流水暂时不可读取。' } })
      if (url.searchParams.get('include') === 'allocations') {
        if (state.failTrace) return route.fulfill({ status: 503, json: { message: '明确分配暂时不可读取。' } })
        return route.fulfill({ json: { eventId: id, allocations: [{ allocationId: `allocation-${id}`, obligationId: 'obligation-1', obligationNo: 'WL202611130001', counterpartyName: '测试客户', amount: id === 'event-2' ? 75 : 125, direction: 'INCOME', createdAt: '2026-11-08T02:02:00Z' }] } })
      }
      const event = eventDetail(id)
      const amount = id === 'event-2' ? 175 : 800
      const occurredAt = id === 'event-2' ? '2026-11-08T02:01:00Z' : '2026-11-08T02:00:00Z'
      return route.fulfill({ json: { ...event, amount, occurredAt, confirmedAt: '2026-11-08T02:02:00Z', subjectName: '测试品牌',
        bankTransactions: event.bankTransactions.map(line => ({ ...line, amount, occurredAt })),
      } })
    }
    if (path === '/api/internal/finance/audit-events') return route.fulfill({ json: { items: [{ event: { auditEventId: 'audit-1', eventType: 'FUNDS_CONFIRMED', occurredAt: '2026-11-08T02:02:00Z', detail: '已确认付款事实' } }], pageSize: 100, total: 1 } })
    return route.fulfill({ json: [] })
  }
  await page.route('**/api/internal/finance/**', handle)
  await page.route('**/api/internal/task-assistance/tasks/supervision-task-1', route => route.fulfill({ json: { sourceIdentity: { taskId: 'supervision-task-1', primaryTaskId: 'primary-1', projectId: 'project-1', primaryTaskTypeCode: 'SUPERVISION', taskTypeCode: 'SUPERVISION_PERFORMANCE_BOND_PAYMENT' }, taskName: '品牌监理保证金', projectName: '授权监理项目', allowedActions: [], fundsResults: [] } }))
  return { requests, state, denied }
}
