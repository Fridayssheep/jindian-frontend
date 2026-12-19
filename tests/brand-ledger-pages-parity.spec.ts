import { expect, test, type Page } from '@playwright/test'
import { bidContext } from './helpers/bidBusinessContextFixture'
import { brandLedgerBase, installBrandLedgerFixture } from './helpers/brandSystemLedgerFixture'
import { dictionaryItem, flowRow, obligationRow } from './helpers/systemLedgerData'
import { bidWorkspaceCapabilitiesFor } from './helpers/workspaceCapabilitiesFixture'

// 本轮独立 Mock/UI 验收；不读取真实登录态，不替代后端对象授权或 MySQL 证据。
const bidBase = process.env.BID_E2E_URL || 'http://127.0.0.1:5190'
const paths = { flow: '/finance/ledger', obligations: '/finance/ledger/obligations' } as const
const zeroFlow = { paymentRequests: 0, confirmedPayments: 0, incomeRequests: 0, confirmedIncome: 0 }
const statuses = { ledgerKinds: [], statuses: [], statusesByLedgerKind: { PAYMENT: [], INCOME: [] } }
const summary = { total: 1, receivable: 1200, payable: 0, openAmount: 1000, settledAmount: 200, openReceivable: 1000, openPayable: 0, byCounterparty: [] as unknown[] }
const zeroObligations = { ...summary, total: 0, receivable: 0, openAmount: 0, settledAmount: 0, openReceivable: 0 }
const pageErrors = new WeakMap<Page, string[]>()

test.beforeEach(async ({ page }) => {
  const errors: string[] = []
  pageErrors.set(page, errors)
  page.on('pageerror', error => errors.push(error.message))
})
test.afterEach(async ({ page }) => { expect(pageErrors.get(page)).toEqual([]) })

function gate() {
  let release!: () => void
  const promise = new Promise<void>(resolve => { release = resolve })
  return { promise, release }
}
function ledgerResponse(view: keyof typeof paths, empty = false) {
  return view === 'flow'
    ? { page: { items: empty ? [] : [flowRow('parity')], page: 1, pageSize: 10, total: empty ? 0 : 1 }, summary: empty ? zeroFlow : { ...zeroFlow, paymentRequests: 1000, confirmedPayments: 975 }, options: statuses }
    : { page: { items: empty ? [] : [obligationRow()], page: 1, pageSize: 10, total: empty ? 0 : 1 }, summary: empty ? zeroObligations : summary, subjects: [], counterparties: [] }
}
async function assertOnlyActiveMenu(page: Page, path: string) {
  const active = page.locator('.portal-sidebar a[aria-current="page"]')
  await expect(active).toHaveCount(1)
  await expect(active).toHaveAttribute('href', `#${path}`)
}
async function assertNoSuccessfulResults(page: Page) {
  await expect(page.getByLabel('当前筛选结果汇总')).toHaveCount(0)
  await expect(page.locator('.ledger-counterparty-summary')).toHaveCount(0)
  await expect(page.locator('.finance-ledger-view .ledger-records')).toHaveCount(0)
  await expect(page.getByText(/· 共 0 条/)).toHaveCount(0)
  await expect(page.getByText('当前授权范围内暂无符合条件的财务申请或已确认资金事实。', { exact: true })).toHaveCount(0)
  await expect(page.getByText('当前授权范围内暂无主体往来责任。', { exact: true })).toHaveCount(0)
}
async function fields(page: Page) {
  const table = page.locator('.finance-ledger-view .ledger-records').last()
  const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').replace('关联投标任务', '关联任务').replace('一级投标任务', '一级任务')
  return {
    filters: (await page.locator('.list-search-form .list-search-field > label').allTextContents()).map(normalize),
    commonFilters: (await page.locator('.list-search-form .list-search-field:visible > label').allTextContents()).map(normalize),
    columns: (await table.locator('.el-table__header-wrapper').first().locator('th .cell').allTextContents()).map(normalize),
    cards: (await page.locator('.ledger-summary-cards .ledger-stat > span').allTextContents()).map(normalize),
  }
}
async function installBidFixture(page: Page) {
  const identity = {
    accountId: 'parity-finance', personId: 'person-1', displayName: '投标验收财务',
    grants: [{ roleCode: 'FINANCE', departmentId: 'dept-1', departmentType: 'BID', dataScope: 'DEPARTMENT' }],
  }
  const dictionaries = [dictionaryItem('FIN_PAYMENT_CATEGORY', 'SHARED', '保证金'), dictionaryItem('FIN_PAYMENT_SUBCATEGORY', 'BOND', '保证金代付', 'SHARED'), dictionaryItem('FIN_INCOME_ARRIVAL', 'SHARED', '其他到款'), dictionaryItem('FIN_INCOME_TYPE', 'RECEIPT', '协作收款', 'SHARED')]
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/internal/auth/me') return route.fulfill({ json: identity })
    if (url.pathname === '/api/internal/auth/me/workspace-capabilities') {
      return route.fulfill({ json: bidWorkspaceCapabilitiesFor(identity, url.searchParams.get('selectedDepartmentId')) })
    }
    if (url.pathname.endsWith('/business-contexts')) return route.fulfill({ json: [bidContext({ departmentId: 'dept-1', subjectId: 'subject-1', duties: ['FINANCE'] })] })
    if (url.pathname.endsWith('/reference-data')) return route.fulfill({ json: { dictionaries, paymentRequestCategories: [dictionaries[0]] } })
    if (url.pathname.endsWith('/system-ledger')) return route.fulfill({ json: ledgerResponse('flow') })
    if (url.pathname.endsWith('/obligations')) return route.fulfill({ json: ledgerResponse('obligations') })
    return route.fulfill({ json: [] })
  })
}

test('独立验收：品牌财务两菜单进入两个正式页面，刷新后唯一高亮且没有页内双视图切换', async ({ page }) => {
  await installBrandLedgerFixture(page)
  await page.goto(`${brandLedgerBase}/#${paths.flow}`)
  await expect(page.getByRole('heading', { name: /系统流水/ })).toBeVisible()
  const flowMenu = page.locator(`.portal-sidebar a[href="#${paths.flow}"]`)
  const obligationMenu = page.locator(`.portal-sidebar a[href="#${paths.obligations}"]`)
  await expect(flowMenu).toBeVisible()
  await expect(obligationMenu).toBeVisible()
  await expect(page.getByRole('navigation', { name: '财务功能切换' })).toHaveCount(0)
  await assertOnlyActiveMenu(page, paths.flow)
  await obligationMenu.click()
  await expect(page).toHaveURL(new RegExp(`#${paths.obligations}$`))
  await expect(page.getByRole('heading', { name: /主体账户往来/ })).toBeVisible()
  await assertOnlyActiveMenu(page, paths.obligations)
  await page.reload()
  await expect(page.getByRole('heading', { name: /主体账户往来/ })).toBeVisible()
  await assertOnlyActiveMenu(page, paths.obligations)
  await flowMenu.click()
  await expect(page).toHaveURL(new RegExp(`#${paths.flow}$`))
  await assertOnlyActiveMenu(page, paths.flow)
})

test('独立验收：旧query单向迁移至往来正式页，责任直达关闭回往来并保持唯一高亮', async ({ page }) => {
  await installBrandLedgerFixture(page)
  await page.goto(`${brandLedgerBase}/#/finance/ledger?view=obligations`)
  await expect(page).toHaveURL(new RegExp(`#${paths.obligations}$`))
  await assertOnlyActiveMenu(page, paths.obligations)
  await page.goto(`${brandLedgerBase}/#/finance/obligations/obligation-1`)
  await expect(page.getByTestId('obligation-detail-drawer')).toBeVisible()
  await assertOnlyActiveMenu(page, paths.obligations)
  await page.locator('.el-drawer__close-btn:visible').click()
  await expect(page.locator('.el-drawer:visible')).toHaveCount(0)
  await expect(page).toHaveURL(new RegExp(`#${paths.obligations}$`))
  await assertOnlyActiveMenu(page, paths.obligations)
})

test('独立验收：当前BID与品牌两页逐项筛选、表头、汇总卡对照，仅任务用语按部门区分', async ({ page, context }) => {
  await installBrandLedgerFixture(page)
  const bid = await context.newPage()
  const errors: string[] = []
  bid.on('pageerror', error => errors.push(error.message))
  await installBidFixture(bid)
  try {
    for (const view of ['flow', 'obligations'] as const) {
      await bid.goto(`${bidBase}/#${paths[view]}`)
      await page.goto(`${brandLedgerBase}/#${paths[view]}`)
      await expect(bid.locator('.ledger-summary-cards')).toBeVisible()
      await expect(page.locator('.ledger-summary-cards')).toBeVisible()
      const bidFields = await fields(bid), brandFields = await fields(page)
      expect(brandFields).toEqual(bidFields)
      expect(brandFields.commonFilters).toEqual(view === 'flow'
        ? ['业务类型', '项目名称', '申请时间', '状态', '实际收付款账户']
        : ['往来编号', '往来主体', '收付方向', '是否结清', '项目名称', '往来创建时间'])
      expect(brandFields.filters).toHaveLength(view === 'flow' ? 10 : 8)
      expect(brandFields.filters.slice(-2)).toEqual(['款项类型 / 到款类型', '二级分类'])
      expect(brandFields.columns).toHaveLength(11)
      if (view === 'obligations') expect(brandFields.columns[6]).toBe('往来创建时间')
      expect(brandFields.cards).toEqual(view === 'flow' ? ['请款总金额', '已确认付款', '收款总金额', '已确认收款'] : ['未结清应收总额', '未结清应付总额', '待结算'])
    }
    expect(errors).toEqual([])
  } finally { await bid.close() }
})

for (const view of ['flow', 'obligations'] as const) {
  const endpoint = view === 'flow' ? 'system-ledger' : 'obligations'
  test(`独立验收：品牌${view}首次合法空结果精确显示零额并结束加载`, async ({ page }) => {
    await installBrandLedgerFixture(page)
    await page.route(`**/api/internal/finance/${endpoint}?*`, route => route.fulfill({ json: ledgerResponse(view, true) }))
    await page.goto(`${brandLedgerBase}/#${paths[view]}`)
    await expect(page.getByText(view === 'flow' ? '当前授权范围内暂无符合条件的财务申请或已确认资金事实。' : '当前授权范围内暂无主体往来责任。', { exact: true })).toBeVisible()
    await expect(page.locator('.finance-ledger-loading')).toHaveCount(0)
    const values = page.locator('.ledger-summary-cards .ledger-stat strong')
    await expect(values).toHaveText(view === 'flow' ? ['0.00', '0.00', '0.00', '0.00'] : ['0.00', '0.00', '—'])
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page.screenshot({ path: `test-results/brand-ledger-pages-parity/${view}-empty.png`, fullPage: true, animations: 'disabled' })
  })

  test(`独立验收：品牌${view}首次慢响应期间不伪称零条或成功空结果`, async ({ page }) => {
    await installBrandLedgerFixture(page)
    const pending = gate(), started = gate()
    await page.route(`**/api/internal/finance/${endpoint}?*`, async route => {
      started.release()
      await pending.promise
      await route.fulfill({ json: ledgerResponse(view) }).catch(() => {})
    })
    try {
      await page.goto(`${brandLedgerBase}/#${paths[view]}`)
      await started.promise
      await expect(page.getByRole('status').filter({ hasText: '正在加载台账数据' })).toBeVisible()
      await assertNoSuccessfulResults(page)
      if (view === 'flow') await page.screenshot({ path: 'test-results/brand-ledger-pages-parity/flow-loading.png', fullPage: true, animations: 'disabled' })
      pending.release()
      await expect(page.locator('.ledger-summary-cards')).toBeVisible()
      await expect(page.locator('.finance-ledger-view .el-table__body tbody tr')).not.toHaveCount(0)
      await expect(page.locator('.finance-ledger-loading')).toHaveCount(0)
    } finally { pending.release() }
  })

  test(`独立验收：品牌${view}筛选后的慢响应隐藏上一结果，不把未完成查询当作空数据`, async ({ page }) => {
    await installBrandLedgerFixture(page)
    const pending = gate(), started = gate()
    let captured: URL | undefined
    await page.route(`**/api/internal/finance/${endpoint}?*`, async route => {
      const url = new URL(route.request().url())
      if (url.searchParams.get('projectName') !== '延迟查询项目') return route.fallback()
      captured = url
      started.release()
      await pending.promise
      await route.fulfill({ json: ledgerResponse(view) }).catch(() => {})
    })
    try {
      await page.goto(`${brandLedgerBase}/#${paths[view]}`)
      await expect(page.locator('.ledger-summary-cards')).toBeVisible()
      const field = page.locator('.list-search-form .list-search-field').filter({ has: page.locator('label').filter({ hasText: /^项目名称$/ }) })
      await field.getByRole('textbox').fill('延迟查询项目')
      await page.getByRole('button', { name: '查询', exact: true }).click()
      await started.promise
      expect(captured?.searchParams.get('projectName')).toBe('延迟查询项目')
      if (view === 'obligations') {
        expect(captured?.searchParams.has('caseName')).toBe(false)
        expect(captured?.searchParams.has('taskName')).toBe(false)
      }
      await expect(page.getByRole('status').filter({ hasText: '正在加载台账数据' })).toBeVisible()
      await assertNoSuccessfulResults(page)
      await expect(page.locator('.finance-ledger-view .el-table__body tbody tr')).toHaveCount(0)
      pending.release()
      await expect(page.locator('.ledger-summary-cards')).toBeVisible()
      await expect(page.locator('.finance-ledger-view .el-table__body tbody tr')).not.toHaveCount(0)
      await expect(page.locator('.finance-ledger-loading')).toHaveCount(0)
    } finally { pending.release() }
  })

  test(`独立验收：品牌${view}刷新失败与成功空态互斥，重试成功才恢复完整结果`, async ({ page }) => {
    const { state } = await installBrandLedgerFixture(page)
    await page.goto(`${brandLedgerBase}/#${paths[view]}`)
    await expect(page.locator('.ledger-summary-cards')).toBeVisible()
    state.fail = view === 'flow' ? 'flow' : 'obligations'
    await page.getByRole('button', { name: '刷新', exact: true }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await assertNoSuccessfulResults(page)
    await page.screenshot({ path: `test-results/brand-ledger-pages-parity/${view}-error.png`, fullPage: true, animations: 'disabled' })
    state.fail = ''
    await page.getByRole('button', { name: '重试', exact: true }).click()
    await expect(page.locator('.ledger-summary-cards')).toBeVisible()
    await expect(page.locator('.finance-ledger-view .el-table__body tbody tr')).not.toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveCount(0)
  })
}

test('独立验收：往来分组金额为null时报错，不把缺失应收伪造为零或负净额', async ({ page }) => {
  await installBrandLedgerFixture(page)
  const response = ledgerResponse('obligations')
  await page.route('**/api/internal/finance/obligations?*', route => route.fulfill({ json: {
    ...response, summary: { ...summary, byCounterparty: [{ counterpartyKind: 'SUBJECT', counterpartyId: 'group-null', counterpartyName: '缺失金额主体', counterpartyType: 'CUSTOMER', receivable: 1200, payable: 200, openAmount: 1000, openReceivable: null, openPayable: 200 }] },
  } }))
  await page.goto(`${brandLedgerBase}/#${paths.obligations}`)
  await expect(page.getByRole('alert')).toBeVisible()
  await assertNoSuccessfulResults(page)
  await expect(page.getByText('-200.00', { exact: true })).toHaveCount(0)
})

test('独立验收：责任详情金额为null时明确报错，不以¥0.00冒充责任事实', async ({ page }) => {
  await installBrandLedgerFixture(page)
  await page.route('**/api/internal/finance/obligations/obligation-1', route => route.fulfill({ json: {
    obligation: { ...obligationRow().obligation, amount: null, departmentId: null }, taskIds: [], history: [], dispositions: [], requests: [],
  } }))
  await page.goto(`${brandLedgerBase}/#${paths.obligations}`)
  await page.getByRole('button', { name: '查看往来', exact: true }).click()
  const drawer = page.locator('.el-drawer:visible')
  await expect(drawer.getByRole('alert')).toBeVisible()
  await expect(page.getByTestId('obligation-detail-drawer')).toHaveCount(0)
  await expect(drawer.getByText('¥0.00', { exact: true })).toHaveCount(0)
})

test('独立验收：责任详情缺失必需区块时报错，不把缺块当无历史或使页面崩溃', async ({ page }) => {
  await installBrandLedgerFixture(page)
  await page.route('**/api/internal/finance/obligations/obligation-1', route => route.fulfill({ json: {
    obligation: { ...obligationRow().obligation, departmentId: null }, taskIds: [], dispositions: [],
  } }))
  await page.goto(`${brandLedgerBase}/#${paths.obligations}`)
  await page.getByRole('button', { name: '查看往来', exact: true }).click()
  const drawer = page.locator('.el-drawer:visible')
  await expect(drawer.getByRole('alert')).toContainText('往来详情响应资料不完整，请刷新后重试。')
  await expect(page.getByTestId('obligation-detail-drawer')).toHaveCount(0)
  await expect(drawer.getByText('暂无往来操作记录。', { exact: true })).toHaveCount(0)
})

test('独立验收：流水保留第二页并带新任务回页时，列表先返不能先展示缺汇总的成功结果', async ({ page }) => {
  await installBrandLedgerFixture(page)
  const pending = gate(), summaryStarted = gate(), itemsReturned = gate()
  const initial = ledgerResponse('flow')
  const response = { ...initial, page: { ...initial.page, total: 21 } }
  await page.route('**/api/internal/finance/system-ledger?*', async route => {
    const url = new URL(route.request().url())
    if (url.searchParams.get('taskId') !== 'fresh-task') return route.fallback()
    if (url.searchParams.get('sections')?.includes('summary')) {
      summaryStarted.release()
      await pending.promise
      return route.fulfill({ json: response }).catch(() => {})
    }
    expect(url.searchParams.get('sections')).toBe('items')
    expect(url.searchParams.get('page')).toBe('2')
    await route.fulfill({ json: { page: { items: [flowRow('fresh-task-page2')], page: 2, pageSize: 10, total: 21 } } }).catch(() => {})
    itemsReturned.release()
  })
  try {
    await page.goto(`${brandLedgerBase}/#${paths.flow}`)
    await expect(page.locator('.ledger-summary-cards')).toBeVisible()
    await page.getByRole('button', { name: '下一页' }).click()
    await expect(page.getByRole('button', { name: 'BR-second', exact: true })).toBeVisible()
    await page.getByRole('link', { name: '请款登记', exact: true }).click()
    await expect(page).toHaveURL(/#\/finance\/payment-requests$/)
    // 同SPA的新来源链接；page.goto会重建Pinia，不能证明保留第二页的真实链。
    await page.evaluate(() => { window.location.hash = '/finance/ledger?taskId=fresh-task' })
    await summaryStarted.promise
    await itemsReturned.promise
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    await page.screenshot({ path: 'test-results/brand-ledger-pages-parity/flow-page2-partial.png', fullPage: true, animations: 'disabled' })
    await assertNoSuccessfulResults(page)
    await expect(page.getByRole('status').filter({ hasText: '正在加载台账数据' })).toBeVisible()
    pending.release()
    await expect(page.getByRole('button', { name: 'APP-fresh-task-page2', exact: true })).toBeVisible()
    await expect(page.locator('.ledger-summary-cards')).toBeVisible()
    await expect(page.locator('.el-pager .is-active')).toHaveText('2')
  } finally { pending.release() }
})
