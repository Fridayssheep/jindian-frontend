import { expect, test, type Page } from '@playwright/test'
import { brandContext, brandIdentity } from './helpers/brandBusinessContextFixture'

const contextA = brandContext({
  departmentId: 'brand-a', departmentName: '品牌A部', subjectId: 'subject-a', subjectName: '品牌A',
  departmentVersion: 2, linkVersion: 3, subjectVersion: 4, duties: ['BID_STAFF'],
})
const contextB = brandContext({
  departmentId: 'brand-b', departmentName: '品牌B部', subjectId: 'subject-b', subjectName: '品牌B',
  departmentVersion: 5, linkVersion: 6, subjectVersion: 7, duties: ['BID_STAFF', 'BID_SUPERVISOR'],
})

function paymentRecord(id: string, number: string, extra: Record<string, unknown> = {}) {
  return {
    id, kind: 'PAYMENT', status: 'DRAFT', subjectName: '品牌', requestedAmount: 100, currencyCode: 'CNY',
    version: 1, allowedActions: ['READ'], attachmentIds: [], applicantAccountId: 'brand-user',
    invoiceMode: 'NO_INVOICE', details: { applicationNumber: number }, ...extra,
  }
}

async function installRoutes(page: Page, getContexts: () => ReturnType<typeof brandContext>[], rowsByDepartment: Record<string, ReturnType<typeof paymentRecord>[]> = {}) {
  const businessRequests: Array<{ path: string; departmentId: string | undefined }> = []
  await page.route('**/api/internal/**', route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace('/api/internal/', ''), method = request.method()
    if (path === 'auth/me') return route.fulfill({ json: brandIdentity() })
    if (path === 'auth/me/business-contexts') return route.fulfill({ json: getContexts() })
    const departmentId = request.headers()['x-jindian-business-department-id']
    if (!path.startsWith('auth/')) {
      businessRequests.push({ path, departmentId })
      expect(departmentId).toBeTruthy()
    }
    if (path === 'finance/payment-requests' && method === 'GET') return route.fulfill({ json: rowsByDepartment[departmentId || ''] || [] })
    if (path === 'finance/income-records' && method === 'GET') return route.fulfill({ json: [] })
    if (/^finance\/payment-requests\/[^/]+$/.test(path) && method === 'GET') {
      const id = decodeURIComponent(path.split('/')[2] || '')
      const row = Object.values(rowsByDepartment).flat().find(item => item.id === id)
      return row ? route.fulfill({ json: row }) : route.fulfill({ status: 404, json: { message: '当前单据不存在' } })
    }
    if (path.endsWith('/document-evidence') || path.endsWith('/attachments') || path.endsWith('/history')) return route.fulfill({ json: [] })
    if (path === 'finance/audit-events' || path.startsWith('finance/audit-events?')) return route.fulfill({ json: { items: [], page: 1, pageSize: 100, total: 0 } })
    if (path === 'finance/bank-accounts' || path.startsWith('finance/bank-accounts?')) return route.fulfill({ json: [] })
    if (path.startsWith('finance/counterparty-options')) return route.fulfill({ json: [] })
    return route.fulfill({ json: [] })
  })
  return businessRequests
}

test('多品牌候选必须显式选择，业务请求携带所选部门 header', async ({ page }) => {
  let contexts = [contextA, contextB]
  const requests = await installRoutes(page, () => contexts, {
    'brand-a': [paymentRecord('payment-a', 'A记录')],
    'brand-b': [paymentRecord('payment-b', 'B记录')],
  })
  await page.goto('/#/finance/payment-requests/records')
  await expect(page.getByText('请选择要办理的品牌部门。', { exact: true })).toBeVisible()
  expect(requests).toEqual([])

  await page.getByRole('combobox', { name: '业务部门' }).click()
  await page.getByRole('option').filter({ hasText: '品牌B部' }).click()
  await expect(page.getByText('当前品牌：品牌B', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'B记录', exact: true })).toBeVisible()
  expect(requests).toContainEqual({ path: 'finance/payment-requests', departmentId: 'brand-b' })

  await page.getByRole('combobox', { name: '业务部门' }).click()
  await page.getByRole('option').filter({ hasText: '品牌A部' }).click()
  await expect(page.getByText('当前品牌：品牌A', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'A记录', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'B记录', exact: true })).toHaveCount(0)
  expect(requests).toContainEqual({ path: 'finance/payment-requests', departmentId: 'brand-a' })
})

test('切换品牌与单据后迟到的旧文档凭证不能回填新的确认表单', async ({ page }) => {
  const contexts = [contextA, contextB].map(item => ({ ...item, duties: ['FINANCE' as const] }))
  const rows = {
    'brand-a': [paymentRecord('evidence-a', 'A凭证记录', { status: 'AWAITING_PAYMENT', allowedActions: ['READ', 'PAYMENT_CONFIRM'] })],
    'brand-b': [paymentRecord('evidence-b', 'B凭证记录', { status: 'AWAITING_PAYMENT', allowedActions: ['READ', 'PAYMENT_CONFIRM'] })],
  }
  await installRoutes(page, () => contexts, rows)
  await page.route('**/confirmation-bank-accounts', route => route.fulfill({ json: [{ accountReferenceId: 'scope-account', accountName: '当前品牌公户', bankName: '测试银行', maskedAccountNumber: '****1234', accountAttribute: 'BASIC', status: 'ACTIVE' }] }))
  await page.route('**/api/internal/finance/obligations**', route => route.fulfill({ json: { page: { items: [], total: 0, page: 1, pageSize: 100 }, summary: null } }))
  let release!: () => void, started!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const pending = new Promise<void>(resolve => { started = resolve })
  await page.route('**/api/internal/finance/payment-requests/*/document-evidence', async route => {
    const old = route.request().url().includes('/evidence-a/')
    expect(route.request().headers()['x-jindian-business-department-id']).toBe(old ? 'brand-a' : 'brand-b')
    if (old) { started(); await gate }
    const suffix = old ? 'a' : 'b'
    await route.fulfill({ json: [{ attachmentId: `proof-${suffix}`, documentId: `document-${suffix}`, documentVersionId: `version-${suffix}`, originalFilename: `${suffix}部门回单.pdf`, attachmentType: 'PAYMENT_PROOF', contentUrl: `/api/internal/document-versions/version-${suffix}/content` }] }).catch(() => {})
  })
  await page.goto('/#/finance/payment-requests/records')
  await page.getByRole('combobox', { name: '业务部门' }).click()
  await page.getByRole('option').filter({ hasText: '品牌A部' }).click()
  await page.getByRole('button', { name: 'A凭证记录', exact: true }).click()
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '付款确认', exact: true }).click()
  await pending
  await page.locator('.brand-finance-record-drawer .el-drawer__close-btn').click()
  await page.getByRole('combobox', { name: '业务部门' }).click()
  await page.getByRole('option').filter({ hasText: '品牌B部' }).click()
  await page.evaluate(() => { location.hash = '#/finance/payment-requests/evidence-b' })
  await expect(page.locator('.brand-finance-record-drawer')).toContainText('B凭证记录')
  await page.locator('.brand-finance-record-drawer').getByRole('button', { name: '付款确认', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '确认实际付款', exact: true })
  await expect(dialog.getByRole('link', { name: '下载b部门回单.pdf', exact: true })).toBeVisible()
  const oldResponse = page.waitForResponse(response => response.url().includes('/evidence-a/document-evidence'))
  release(); await oldResponse
  await expect(dialog.getByRole('link', { name: '下载b部门回单.pdf', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: '下载a部门回单.pdf', exact: true })).toHaveCount(0)
})

test('切换品牌部门后旧请求迟到响应不能回填新页面', async ({ page }) => {
  let releaseOld!: () => void
  const oldGate = new Promise<void>(resolve => { releaseOld = resolve })
  let notifyOld!: () => void
  const oldStarted = new Promise<void>(resolve => { notifyOld = resolve })
  const contexts = [contextA, contextB]
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace('/api/internal/', '')
    if (path === 'auth/me') return route.fulfill({ json: brandIdentity() })
    if (path === 'auth/me/business-contexts') return route.fulfill({ json: contexts })
    const departmentId = request.headers()['x-jindian-business-department-id']
    if (path === 'finance/payment-requests' && request.method() === 'GET') {
      if (departmentId === 'brand-a') {
        notifyOld()
        return oldGate.then(() => route.fulfill({ json: [paymentRecord('payment-old', '旧品牌A记录')] })).catch(() => undefined)
      }
      return route.fulfill({ json: [paymentRecord('payment-new', '新品牌B记录')] })
    }
    if (path === 'finance/income-records' || path === 'finance/bank-accounts' || path.startsWith('finance/audit-events')) return route.fulfill({ json: [] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/#/finance/payment-requests/records')
  await page.getByRole('combobox', { name: '业务部门' }).click()
  await page.getByRole('option').filter({ hasText: '品牌A部' }).click()
  await oldStarted
  await page.getByRole('combobox', { name: '业务部门' }).click()
  await page.getByRole('option').filter({ hasText: '品牌B部' }).click()
  await expect(page.getByRole('button', { name: '新品牌B记录', exact: true })).toBeVisible()
  releaseOld()
  await expect(page.getByRole('button', { name: '新品牌B记录', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '旧品牌A记录', exact: true })).toHaveCount(0)
})

test('品牌部门撤权后清空旧选择与缓存，不再保留旧品牌页面', async ({ page }) => {
  let contexts = [contextA, contextB]
  await installRoutes(page, () => contexts, {
    'brand-a': [paymentRecord('payment-a', 'A记录')],
    'brand-b': [paymentRecord('payment-b', 'B记录')],
  })
  await page.goto('/#/finance/payment-requests/records')
  await page.getByRole('combobox', { name: '业务部门' }).click()
  await page.getByRole('option').filter({ hasText: '品牌B部' }).click()
  await expect(page.getByRole('button', { name: 'B记录', exact: true })).toBeVisible()

  contexts = [contextA]
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('原品牌部门授权已失效，请重新选择品牌部门。', { exact: true })).toBeVisible()
  await expect(page.locator('.side-nav').getByRole('link', { name: '请款登记', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'A记录', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'B记录', exact: true })).toHaveCount(0)

  // 只剩一个候选也不能自动切换；必须由用户显式重选。
  await page.getByRole('combobox', { name: '业务部门' }).click()
  await page.getByRole('option').filter({ hasText: '品牌A部' }).click()
  await expect(page.getByText('当前品牌：品牌A', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'A记录', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'B记录', exact: true })).toHaveCount(0)

  contexts = []
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('当前账号没有可用品牌业务部门，或品牌部门/核算主体尚未配置。', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'A记录', exact: true })).toHaveCount(0)
  await expect(page.locator('.side-nav').getByRole('link', { name: '请款登记', exact: true })).toHaveCount(0)
})

test('品牌准入只依赖后端 common duties，不回退旧 BRAND_OPERATOR', async ({ page }) => {
  await page.route('**/api/internal/auth/me', route => route.fulfill({ json: brandIdentity({ roles: ['BRAND_OPERATOR'], grants: [] }) }))
  await page.route('**/api/internal/auth/me/business-contexts', route => route.fulfill({ json: [brandContext({ duties: ['BID_STAFF', 'BID_SUPERVISOR', 'FINANCE'] })] }))
  await page.route('**/api/internal/task-assistance/**', route => route.fulfill({ json: { items: [], page: 1, pageSize: 20, total: 0 } }))
  await page.goto('/#/finance/payment-requests')
  await expect(page.getByText('当前品牌：测试品牌', { exact: true })).toBeVisible()

  await page.route('**/api/internal/auth/me/business-contexts', route => route.fulfill({ json: [] }))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('当前账号没有可用品牌业务部门，或品牌部门/核算主体尚未配置。', { exact: true })).toBeVisible()
})

test('跨品牌单据拒绝时显示后端错误，不沿用当前品牌旧数据', async ({ page }) => {
  const requests = await installRoutes(page, () => [contextA], { 'brand-a': [paymentRecord('payment-a', 'A记录')] })
  let foreignHeader: string | undefined
  await page.route('**/api/internal/finance/payment-requests/foreign-record', route => {
    foreignHeader = route.request().headers()['x-jindian-business-department-id']
    return route.fulfill({ status: 403, json: { message: '目标品牌部门、核算主体或岗位授权已失效' } })
  })
  await page.goto('/#/finance/payment-requests/foreign-record')
  await expect(page.getByText('目标品牌部门、核算主体或岗位授权已失效', { exact: true })).toBeVisible()
  await expect(page.getByText('foreign-record', { exact: true })).toHaveCount(0)
  expect(foreignHeader).toBe('brand-a')
  expect(requests.filter(item => item.path === 'finance/payment-requests').every(item => item.departmentId === 'brand-a')).toBe(true)
})

test('付款资金节点按 PAYMENT_RETURN 退回，缺真实审核不直接确认', async ({ page }) => {
  let returnedBody: unknown
  const awaiting = paymentRecord('payment-return', '待付款请款', { status: 'AWAITING_PAYMENT', allowedActions: ['READ', 'PAYMENT_RETURN'] })
  const unreviewed = paymentRecord('payment-unreviewed', '未审核请款', { status: 'SUPERVISOR_REVIEW', allowedActions: ['READ', 'PAYMENT_CONFIRM'] })
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace('/api/internal/', '')
    if (path === 'auth/me') return route.fulfill({ json: brandIdentity() })
    if (path === 'auth/me/business-contexts') return route.fulfill({ json: [brandContext({ duties: ['FINANCE'] })] })
    expect(request.headers()['x-jindian-business-department-id']).toBe('brand-department')
    if (path === 'finance/payment-requests' && request.method() === 'GET') return route.fulfill({ json: [awaiting, unreviewed] })
    if (path === 'finance/payment-requests/payment-return' && request.method() === 'GET') return route.fulfill({ json: awaiting })
    if (path === 'finance/payment-requests/payment-unreviewed' && request.method() === 'GET') return route.fulfill({ json: unreviewed })
    if (path === 'finance/payment-requests/payment-return/return' && request.method() === 'POST') {
      returnedBody = request.postDataJSON()
      return route.fulfill({ json: { ...awaiting, status: 'RETURNED', version: 2, allowedActions: ['READ'] } })
    }
    if (path.startsWith('finance/payment-requests/payment-return/')) return route.fulfill({ json: awaiting })
    if (path.startsWith('finance/payment-requests/payment-unreviewed/')) return route.fulfill({ json: unreviewed })
    if (path.endsWith('/document-evidence') || path.endsWith('/attachments') || path.endsWith('/history')) return route.fulfill({ json: [] })
    if (path === 'finance/income-records' || path === 'finance/bank-accounts' || path.startsWith('finance/audit-events')) return route.fulfill({ json: [] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/#/finance/payment-requests')
  const awaitingRow = page.getByRole('row').filter({ hasText: '待付款请款' })
  await expect(awaitingRow.getByRole('button', { name: '退回', exact: true })).toBeVisible()
  await awaitingRow.getByRole('button', { name: '退回', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '退回请款' })
  await dialog.getByRole('textbox').fill('付款节点退回补充')
  await dialog.getByRole('button', { name: '确认退回', exact: true }).click()
  await expect.poll(() => returnedBody).toEqual({ version: 1, reason: '付款节点退回补充' })

  const unreviewedRow = page.getByRole('row').filter({ hasText: '未审核请款' })
  await expect(unreviewedRow.getByRole('button', { name: '付款确认', exact: true })).toHaveCount(0)
  await expect(unreviewedRow.locator('.el-tag')).toHaveText('主管审核')
  await expect(unreviewedRow.locator('.el-tag')).not.toHaveText('待付款确认')
})
