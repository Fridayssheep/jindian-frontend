import { expect, test, type Page, type Route } from '@playwright/test'
import { brandContext, brandDepartmentId, brandIdentity } from './helpers/brandBusinessContextFixture'
import { brandLedgerBase, installBrandLedgerFixture } from './helpers/brandSystemLedgerFixture'
import { dictionaryItem, eventDetail, flowRow, obligationRow } from './helpers/systemLedgerData'

// 真实门户上的受控 Mock 反例；不作为后端对象授权或目标 MySQL 验收证据。
const errors = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const current: string[] = []
  errors.set(page, current)
  page.on('pageerror', error => current.push(error.message))
})
test.afterEach(async ({ page }) => { expect(errors.get(page)).toEqual([]) })

function gate() {
  let release!: () => void
  const promise = new Promise<void>(resolve => { release = resolve })
  return { promise, release }
}
async function renderFrame(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
}
async function closeDrawer(page: Page) {
  await page.locator('.el-drawer__close-btn:visible').click()
  await expect(page.locator('.el-drawer:visible')).toHaveCount(0)
}
function obligationDetailFixture(row: ReturnType<typeof obligationRow>, taskIds: string[] = []) {
  const { obligation, obligationNo, subjectDisplay, counterpartyDisplay, successorObligationNo } = row
  return { obligation: { ...obligation, departmentId: null }, obligationNo, subjectDisplay, counterpartyDisplay, successorObligationNo, taskIds, history: [], dispositions: [], requests: [] }
}
function viewObligation(page: Page, obligationNo: string) {
  return page.getByRole('row').filter({ has: page.getByRole('cell', { name: obligationNo, exact: true }) })
    .getByRole('button', { name: '查看往来', exact: true }).click()
}

for (const view of ['flows', 'obligations']) {
  test(`Mock：品牌${view}直达URL不能将伪主体或部门变成请求范围`, async ({ page }) => {
    const { requests, denied } = await installBrandLedgerFixture(page)
    const query = new URLSearchParams({ subjectId: 'foreign-subject', departmentId: 'bid-private-department' })
    if (view === 'obligations') query.set('view', view)
    await page.goto(`${brandLedgerBase}/#/finance/ledger?${query}`)
    await expect(page.getByRole('heading', { name: view === 'flows' ? /系统流水/ : /主体账户往来/ })).toBeVisible()
    await expect(page.locator('.finance-ledger-view .el-table__body tbody tr')).not.toHaveCount(0)
    const financial = requests.filter(url => /\/(system-ledger|obligations)$/.test(url.pathname))
    expect(financial.length).toBeGreaterThan(0)
    for (const url of financial) {
      expect(url.searchParams.has('subjectId')).toBe(false)
      expect(url.searchParams.has('departmentId')).toBe(false)
      expect(url.toString()).not.toContain('foreign-subject')
      expect(url.toString()).not.toContain('bid-private-department')
    }
    expect(denied).toEqual([])
  })
}

for (const scenario of ['flow-page', 'flow-summary', 'obligation-summary'] as const) {
  test(`Mock：品牌${scenario}响应区块畸形时明确报错并隐藏结果`, async ({ page }) => {
    await installBrandLedgerFixture(page)
    const target = scenario === 'obligation-summary' ? 'obligations' : 'system-ledger'
    await page.route(`**/api/internal/finance/${target}?*`, async route => {
      const response = scenario === 'flow-page'
        ? { page: [], summary: {}, options: {} }
        : scenario === 'flow-summary'
          ? { page: { items: [flowRow('invalid-summary')], page: 1, pageSize: 10, total: 1 }, summary: null, options: {} }
          : { page: { items: [obligationRow('invalid-summary')], page: 1, pageSize: 10, total: 1 }, summary: { total: 1, openReceivable: 100 }, counterparties: [] }
      await route.fulfill({ json: response })
    })
    await page.goto(`${brandLedgerBase}/#/finance/ledger${scenario === 'obligation-summary' ? '?view=obligations' : ''}`)
    const message = scenario === 'flow-page' ? '系统流水响应格式无效，请刷新后重试。'
      : scenario === 'flow-summary' ? '系统流水汇总响应格式无效，请刷新后重试。'
        : '主体账户往来暂时无法完整读取，请刷新后重试。'
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible()
    await expect(page.locator('.finance-ledger-view .el-table__body tbody tr')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'APP-invalid-summary', exact: true })).toHaveCount(0)
    await expect(page.locator('.ledger-summary-cards, .ledger-records')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '重试', exact: true })).toBeVisible()
  })
}

test('Mock：品牌责任详情切行后，先前慢响应不能覆盖新责任', async ({ page }) => {
  await installBrandLedgerFixture(page)
  const pending = gate(), started = gate(), fulfilled = gate()
  const slow = { ...obligationRow('slow-obligation'), obligationNo: 'WL202611130011' }
  const current = { ...obligationRow('current-obligation'), obligationNo: 'WL202611130012' }
  const rows = [slow, current]
  await page.route('**/api/internal/finance/obligations?*', route => route.fulfill({ json: {
    page: { items: rows, page: 1, pageSize: 10, total: 2 },
    summary: { total: 2, receivable: 2400, payable: 0, openAmount: 2000, settledAmount: 400, openReceivable: 2000, openPayable: 0, byCounterparty: [] },
    subjects: [], counterparties: [],
  } }))
  await page.route('**/api/internal/finance/obligations/*', async route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1)
    const row = rows.find(candidate => candidate.obligation.id === id)
    if (!row) return route.fallback()
    if (row === slow) { started.release(); await pending.promise }
    await route.fulfill({ json: obligationDetailFixture(row) }).catch(() => {})
    if (row === slow) fulfilled.release()
  })
  try {
    await page.goto(`${brandLedgerBase}/#/finance/ledger?view=obligations`)
    await viewObligation(page, slow.obligationNo)
    await started.promise
    await closeDrawer(page)
    await viewObligation(page, current.obligationNo)
    const detail = page.getByTestId('obligation-detail-drawer')
    await expect(detail.getByText(current.obligationNo, { exact: true })).toBeVisible()
    pending.release(); await fulfilled.promise; await renderFrame(page)
    await expect(detail.getByText(current.obligationNo, { exact: true })).toBeVisible()
    await expect(detail.getByText(slow.obligationNo, { exact: true })).toHaveCount(0)
  } finally { pending.release() }
})

test('Mock：品牌切换流水详情后，旧银行事实慢响应不能串入新事件', async ({ page }) => {
  await installBrandLedgerFixture(page)
  const pending = gate(), started = gate(), fulfilled = gate()
  await page.route('**/api/internal/finance/system-ledger?*', route => route.fulfill({ json: {
    page: { items: [flowRow('slow'), flowRow('current')], page: 1, pageSize: 10, total: 2 },
    summary: { paymentRequests: 2000, confirmedPayments: 1950, incomeRequests: 0, confirmedIncome: 0 },
    options: { ledgerKinds: [], statuses: [], statusesByLedgerKind: { PAYMENT: [], INCOME: [] } },
  } }))
  await page.route('**/api/internal/finance/events/event-slow', async route => {
    started.release(); await pending.promise
    await route.fulfill({ json: eventDetail('event-slow') }).catch(() => {})
    fulfilled.release()
  })
  try {
    await page.goto(`${brandLedgerBase}/#/finance/ledger`)
    await page.getByRole('button', { name: 'APP-slow', exact: true }).click()
    await started.promise
    await closeDrawer(page)
    await page.getByRole('button', { name: 'APP-current', exact: true }).click()
    const detail = page.getByTestId('system-ledger-detail-drawer')
    await expect(detail.getByText('银行对方-event-current', { exact: true })).toBeVisible()
    pending.release(); await fulfilled.promise; await renderFrame(page)
    await expect(detail.getByText('银行对方-event-current', { exact: true })).toBeVisible()
    await expect(detail.getByText('银行对方-event-slow', { exact: true })).toHaveCount(0)
    await expect(detail.getByText('APP-current', { exact: true })).toBeVisible()
  } finally { pending.release() }
})

test('Mock：品牌任务摘要读取503时保留责任详情并给出中文导航错误', async ({ page }) => {
  const { denied } = await installBrandLedgerFixture(page)
  await page.route('**/api/internal/task-assistance/tasks/supervision-task-1', route => route.fulfill({ status: 503, json: { message: '协作摘要暂时不可用。' } }))
  await page.goto(`${brandLedgerBase}/#/finance/ledger?view=obligations`)
  await page.getByRole('button', { name: '查看往来', exact: true }).click()
  const detail = page.getByTestId('obligation-detail-drawer')
  await detail.getByRole('button', { name: '查看任务登记', exact: true }).click()
  await expect(page.getByText('关联任务暂时无法打开，请刷新后重试。', { exact: true })).toBeVisible()
  await expect(detail).toBeVisible()
  await expect(page).toHaveURL(/#\/finance\/ledger\/obligations$/)
  expect(denied).toEqual([])
})

for (const result of ['failure', 'success'] as const) {
  test(`Mock：关闭旧责任并切行后，慢任务导航${result}不能污染当前详情`, async ({ page }) => {
    await installBrandLedgerFixture(page)
    const pending = gate(), started = gate()
    const old = { ...obligationRow('navigation-old'), obligationNo: 'WL202611130013' }
    const current = { ...obligationRow('navigation-current'), obligationNo: 'WL202611130014' }
    const rows = [old, current]
    await page.route('**/api/internal/finance/obligations?*', route => route.fulfill({ json: {
      page: { items: rows, page: 1, pageSize: 10, total: 2 },
      summary: { total: 2, receivable: 2400, payable: 0, openAmount: 2000, settledAmount: 400, openReceivable: 2000, openPayable: 0, byCounterparty: [] },
      subjects: [], counterparties: [],
    } }))
    await page.route('**/api/internal/finance/obligations/*', route => {
      const id = new URL(route.request().url()).pathname.split('/').at(-1)
      const row = rows.find(candidate => candidate.obligation.id === id)
      return row ? route.fulfill({ json: obligationDetailFixture(row, ['supervision-task-1']) }) : route.fallback()
    })
    await page.route('**/api/internal/task-assistance/tasks/supervision-task-1', async route => {
      started.release(); await pending.promise
      await route.fulfill(result === 'failure'
        ? { status: 503, json: { message: '旧责任的协作摘要读取失败。' } }
        : { json: { sourceIdentity: { taskId: 'supervision-task-1', primaryTaskTypeCode: 'SUPERVISION', taskTypeCode: 'SUPERVISION_PERFORMANCE_BOND_PAYMENT' } } })
    })
    try {
      await page.goto(`${brandLedgerBase}/#/finance/ledger?view=obligations`)
      await viewObligation(page, old.obligationNo)
      await page.getByTestId('obligation-detail-drawer').getByRole('button', { name: '查看任务登记', exact: true }).click()
      await started.promise
      await closeDrawer(page)
      await viewObligation(page, current.obligationNo)
      const detail = page.getByTestId('obligation-detail-drawer')
      await expect(detail.getByText(current.obligationNo, { exact: true })).toBeVisible()
      const response = page.waitForResponse(value => new URL(value.url()).pathname.endsWith('/task-assistance/tasks/supervision-task-1'))
      pending.release(); await (await response).finished(); await renderFrame(page)
      await expect(page).toHaveURL(/#\/finance\/ledger\/obligations$/)
      await expect(detail.getByText(current.obligationNo, { exact: true })).toBeVisible()
      await expect(page.getByText('关联任务暂时无法打开，请刷新后重试。', { exact: true })).toHaveCount(0)
    } finally { pending.release() }
  })
}

const secondDepartment = 'brand-department-B'
const ledgerOptions = { ledgerKinds: [{ code: 'PAYMENT', label: '请款' }, { code: 'INCOME', label: '收款' }], statuses: [], statusesByLedgerKind: { PAYMENT: [], INCOME: [] } }
function scopedView(suffix: string, sections: string) {
  return {
    page: sections.includes('items') ? { items: [flowRow(suffix, { applicationNumber: `品牌${suffix}单据`, subjectId: `brand-subject-${suffix}`, subjectName: `品牌${suffix}`, taskId: null, taskName: null, projectName: null })], total: 1, page: 1, pageSize: 10 } : null,
    summary: sections.includes('summary') ? { paymentRequests: suffix === 'A' ? 111 : 222, confirmedPayments: 0, incomeRequests: 0, confirmedIncome: 0 } : null,
    options: sections.includes('options') ? ledgerOptions : null,
  }
}
async function installScopeFixture(page: Page, multiple: boolean, holdContextRecheck = false) {
  const pending = gate(), started = gate(), fulfilled = gate()
  const contextRecheck = { started: gate(), pending: gate() }
  const state = { valid: true, contextsRead: 0, departments: [] as string[], unexpected: [] as string[] }
  await page.route('**/api/internal/auth/me', route => route.fulfill({ json: brandIdentity({ roles: ['SYSTEM_ADMIN'], grants: [] }) }))
  await page.route('**/api/internal/auth/me/business-contexts', async route => {
    state.contextsRead++
    const rows = state.valid ? [brandContext({ subjectId: 'brand-subject-A', subjectName: '品牌A' }), ...(multiple ? [brandContext({ departmentId: secondDepartment, departmentName: '品牌部B', subjectId: 'brand-subject-B', subjectName: '品牌B' })] : [])] : []
    if (holdContextRecheck && state.valid && state.contextsRead === 2) {
      contextRecheck.started.release()
      await contextRecheck.pending.promise
      await route.fulfill({ json: rows }).catch(() => {})
      return
    }
    await route.fulfill({ json: rows })
  })
  await page.route('**/api/internal/finance/**', async (route: Route) => {
    const url = new URL(route.request().url())
    const department = route.request().headers()['x-jindian-business-department-id']
    expect([brandDepartmentId, secondDepartment]).toContain(department)
    expect(url.searchParams.has('subjectId')).toBe(false)
    expect(url.searchParams.has('departmentId')).toBe(false)
    if (url.pathname.endsWith('/reference-data')) return route.fulfill({ json: { dictionaries: [dictionaryItem('FIN_PAYMENT_SUBCATEGORY', 'BOND', '保证金', 'SHARED')], paymentRequestCategories: [dictionaryItem('FIN_PAYMENT_CATEGORY', 'SHARED', '保证金')] } })
    if (url.pathname.endsWith('/system-ledger')) {
      state.departments.push(department)
      if (department === brandDepartmentId) { started.release(); await pending.promise }
      await route.fulfill({ json: scopedView(department === brandDepartmentId ? 'A' : 'B', url.searchParams.get('sections') || '') }).catch(() => {})
      if (department === brandDepartmentId) fulfilled.release()
      return
    }
    state.unexpected.push(url.pathname)
    await route.fulfill({ status: 404, json: { message: '测试未声明此财务资源。' } })
  })
  return { pending, started, fulfilled, contextRecheck, state }
}
async function chooseDepartment(page: Page, label: string) {
  await page.locator('.business-context-selector').click()
  await page.locator('.el-select-dropdown:visible').last().getByRole('option').filter({ hasText: label }).click()
}

test('Mock：同一管理员切换可信品牌，延迟旧台账不能回填新账簿', async ({ page }) => {
  const { pending, started, fulfilled, state } = await installScopeFixture(page, true)
  try {
    await page.goto(`${brandLedgerBase}/#/finance/ledger`)
    await chooseDepartment(page, '测试品牌部 · 品牌A')
    await started.promise
    await chooseDepartment(page, '品牌部B · 品牌B')
    await expect(page.getByRole('button', { name: '品牌B单据', exact: true })).toBeVisible()
    await expect(page.locator('.ledger-stat').filter({ hasText: '请款总金额' })).toContainText('222.00')
    pending.release(); await fulfilled.promise; await renderFrame(page)
    await expect(page.getByRole('button', { name: '品牌B单据', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '品牌A单据', exact: true })).toHaveCount(0)
    await expect(page.locator('.ledger-stat').filter({ hasText: '请款总金额' })).toContainText('222.00')
    expect(state.departments).toContain(brandDepartmentId)
    expect(state.departments).toContain(secondDepartment)
    expect(state.unexpected).toEqual([])
  } finally { pending.release() }
})

test('Mock：唯一品牌授权在台账pending时失效，旧响应不能恢复准入', async ({ page }) => {
  const { pending, started, contextRecheck, state } = await installScopeFixture(page, false, true)
  const focus = () => page.evaluate(() => window.dispatchEvent(new FocusEvent('focus')))
  const unavailable = page.getByText('当前账号没有可用品牌业务部门，或品牌部门/核算主体尚未配置。', { exact: true })
  try {
    await page.goto(`${brandLedgerBase}/#/finance/ledger`)
    await started.promise
    await page.bringToFront()
    await expect.poll(() => page.evaluate(() => document.visibilityState)).toBe('visible')
    if (state.contextsRead === 1) await focus()
    await contextRecheck.started.promise
    state.valid = false
    const [revokedContexts] = await Promise.all([
      page.waitForResponse(response => response.ok() && new URL(response.url()).pathname === '/api/internal/auth/me/business-contexts', { timeout: 10_000 }),
      focus(),
    ])
    expect(await revokedContexts.json()).toEqual([])
    await expect(unavailable).toBeVisible()
    const oldLedger = page.waitForResponse(response => response.ok()
      && new URL(response.url()).pathname === '/api/internal/finance/system-ledger')
    contextRecheck.pending.release()
    pending.release()
    expect(await (await oldLedger).json()).toMatchObject({ page: { items: [{ applicationNumber: '品牌A单据' }] } })
    await renderFrame(page)
    await expect(unavailable).toBeVisible()
    await expect(page.getByText('当前品牌：品牌A', { exact: true })).toHaveCount(0)
    await expect(page.locator('.finance-ledger-view')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '品牌A单据', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: '系统台账', exact: true })).toHaveCount(0)
    expect(state.departments).toEqual([brandDepartmentId])
    expect(state.unexpected).toEqual([])
  } finally {
    contextRecheck.pending.release()
    pending.release()
  }
})
