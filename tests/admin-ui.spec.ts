import { expect, test, type Page } from '@playwright/test'
import { adminMenus } from '../src/portals/admin/services/governanceCatalog'
import { chooseAdminOption } from './helpers/adminControls'
import { expectCompactActionButton } from './helpers/tableRowActionsAppearance'
import { adminWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'

const root = 'http://127.0.0.1:5191'
const department = { departmentId: 'd1', departmentCode: 'BID_ONE', departmentName: '合成投标一部', departmentType: 'BID', financeSubjectId: 's1', version: 1 }
const subject = { financeSubjectId: 's1', code: 'SUBJECT_ONE', name: '合成核算主体', type: 'INTERNAL_DEPARTMENT', status: 'ACTIVE', version: 1, source: '合成验证' }
const dictionary = { id: 'option1', type: 'BUSINESS_CATEGORY', code: 'SYNTHETIC', name: '合成业务选项', status: 'ACTIVE', sortOrder: 10, version: 1, baseline: false, referenceRows: 0, source: '合成验证', recommendationStatus: 'CUSTOM' }
const actorId = '8f1d55c1-70de-41d7-b948-5731cc0f8f5c'
const auditRecords = Array.from({ length: 45 }, (_, index) => ({
  audit_event_id: `audit-${index}`, event_type: index % 2 ? 'ACCOUNT_CREATED' : 'ROLE_GRANTED',
  entity_type: 'ACCOUNT', entity_id: `account-${index}`, actor_id: actorId,
  request_id: `request-${index}`, occurred_at: new Date(Date.UTC(2026, 10, 6, 4, 0, -index)).toISOString(),
  detail: index % 2 ? `staff.${index}` : 'BID_STAFF',
}))

async function stubWorkspace(page: Page) {
  const state = { accountId: 'admin-ui', identityFailed: false, environmentRequests: 0, writes: [] as string[] }
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    const send = (json: unknown) => route.fulfill({ json })
    if (request.method() !== 'GET') state.writes.push(path)
    if (path.endsWith('/auth/me')) {
      return state.identityFailed
        ? route.fulfill({ status: 503, json: { message: '授权核验暂时失败' } })
        : send({ accountId: state.accountId, displayName: state.accountId === 'admin-ui' ? '合成管理员' : '另一位管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] })
    }
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities(!state.identityFailed))
    if (path.endsWith('/environment')) {
      state.environmentRequests++
      return route.fulfill({ status: 404, json: { message: '本机诊断未启用' } })
    }
    if (path.endsWith('/departments')) return send([department])
    if (path.endsWith('/subjects')) return send([subject])
    if (path.endsWith('/accounting-configuration/accounts')) return send([{ accountId: actorId, username: 'manager', displayName: '张管理员' }, ...auditRecords.map((a, i) => ({ accountId: a.entity_id, username: `staff.${i}`, displayName: `合成人员${i}` }))])
    if (path.endsWith('/account-identities/audit')) return send(auditRecords)
    if (path.endsWith('/accounting-configuration/audit')) return send(auditRecords.map((a, i) => ({ audit_id: a.audit_event_id, action: i % 2 ? 'UPDATED' : 'CREATED', occurred_at: a.occurred_at, actor_account_id: actorId, request_id: a.request_id, before_json: JSON.stringify({ name: '原主体名称' }), after_json: JSON.stringify({ name: `合成主体${i}`, status: 'ACTIVE' }) })))
    if (path.endsWith('/dictionary-audit')) return send(auditRecords.map(a => ({ id: a.audit_event_id, itemId: 'option1', event: 'DICTIONARY_UPDATED', occurredAt: a.occurred_at, actorId, requestId: a.request_id, detail: JSON.stringify({ type: 'BUSINESS_CATEGORY', code: 'SYNTHETIC', reason: '调整业务选项名称', before: { name: '原业务选项', status: 'ACTIVE', sortOrder: 1 }, after: { name: '合成业务选项', status: 'ACTIVE', sortOrder: 2 } }) })))
    if (path.endsWith('/bank-account-departments')) return send([department])
    if (path.endsWith('/bank-accounts')) return send([{ account_reference_id: 'bank1', finance_subject_id: 's1', department_id: 'd1', department_name: department.departmentName, account_name_snapshot: '合成基本户', bank_name_snapshot: '合成银行', masked_account_no_snapshot: '**** 5678', status: 'ACTIVE' }])
    if (path.endsWith('/customers') || path.endsWith('/owner-units')) return send([{ id: 'customer1', name: path.endsWith('/customers') ? '合成建设公司' : '合成业主单位', status: 'ACTIVE', version: 1, departmentId: 'd1', departmentName: department.departmentName }])
    if (path.endsWith('/contacts')) return send([{ id: 'contact1', customerId: 'customer1', name: '李联系人', position: '项目经理', phone: '13800000000', email: 'contact@example.test', version: 1 }])
    if (path.endsWith('/brands')) return send([{ ...subject, financeSubjectId: 'brand1', name: '合成品牌公司' }])
    if (path.endsWith('/dictionary-types')) return send([{ code: 'BUSINESS_CATEGORY', name: '业务大类', group: '业务选项', manageable: true }])
    if (path.endsWith('/dictionary-items')) return send([dictionary])
    if (path.endsWith('/finance/dictionaries')) return send({ types: [{ code: 'FIN_PAYMENT_CATEGORY', name: '请款分类' }], items: [{ type: 'FIN_PAYMENT_CATEGORY', code: 'PAYMENT', name: '合成请款分类', status: 'ACTIVE', sortOrder: 1 }] })
    if (path.endsWith('/finance/audit-events')) return send({ items: [{ dictionary: { version: 'V42', type: 'FIN_PAYMENT_CATEGORY', code: 'PAYMENT', reason: '统一名称', before: JSON.stringify({ name: '原请款分类', status: 'ACTIVE', sortOrder: 1 }), after: JSON.stringify({ name: '合成请款分类', status: 'ACTIVE', sortOrder: 2 }), occurredAt: '2026-11-06T04:00:00Z' } }], total: 1, pageSize: 100 })
    if (path.endsWith('/department-persons') || path.endsWith('/brand-persons')) return send([{ personId: 'p1', personCode: 'PERSON_ONE', displayName: '合成人员', status: 'ACTIVE', version: 1, accounts: [{ accountId: 'staff1', personId: 'p1', username: 'synthetic.staff', displayName: '合成人员', status: 'ACTIVE', version: 1, roles: [{ roleCode: 'BID_STAFF', departmentId: 'd1', dataScope: 'DEPARTMENT', status: 'ACTIVE' }] }] }])
    if (path.endsWith('/persons/p1/role-grants')) return send({ personId: 'p1', accounts: [{ accountId: 'staff1', username: 'synthetic.staff', displayName: '合成人员', status: 'ACTIVE', grants: [{ grantId: 'g1', roleCode: 'BID_STAFF', departmentId: 'd1', dataScope: 'DEPARTMENT', status: 'ACTIVE', version: 1 }] }] })
    if (path.endsWith('/d1/persons')) return send({ results: { items: [{ personId: 'p1', personCode: 'PERSON_ONE', displayName: '合成人员', status: 'ACTIVE', positionName: '职员' }], total: 1, page: 1, pageSize: 100 } })
    return send([])
  })
  return state
}

for (const width of [1920, 1366, 820, 390]) {
  test(`全部管理入口在 ${width}px 下保持导航一致且没有整页横向溢出`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width, height: 900 })
    const state = await stubWorkspace(page)
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    for (const item of adminMenus) {
      await page.goto(root + '/#' + item.path)
      await expect(page.getByRole('heading', { name: item.label, exact: true, level: 1 })).toBeVisible()
      await expect(page.getByRole('navigation', { name: '当前位置' })).toContainText(item.label)
      const navigation = page.getByRole('navigation', { name: '主导航' })
      await expect(navigation.getByRole('button', { name: item.group, exact: true })).toHaveAttribute('aria-expanded', 'true')
      await expect(navigation.getByRole('link', { name: item.label, exact: true })).toHaveAttribute('aria-current', 'page')
      await expect(page.locator('.admin-maintenance')).toHaveJSProperty('disabled', false)
      if (item.path === '/organization/people') await chooseAdminOption(page.getByRole('combobox', { name: '办理部门' }), /合成投标一部/)
      if (item.path === '/organization/brand-people') await chooseAdminOption(page.getByRole('combobox', { name: '品牌公司', exact: true }), '合成品牌公司')
      if (item.path === '/access/accounts') {
        await chooseAdminOption(page.getByRole('combobox', { name: '办理部门', exact: true }), /合成投标一部/)
        await chooseAdminOption(page.getByRole('combobox', { name: '人员', exact: true }), '合成人员')
        await expect(page.locator('.identity-summary')).toContainText('synthetic.staff')
      }
      if (item.path === '/master-data/customers' || item.path === '/master-data/owners') {
        await chooseAdminOption(page.getByRole('combobox', { name: item.path.endsWith('customers') ? '客户所属部门' : '业主单位所属部门' }), /合成投标一部/)
        await page.getByRole('button', { name: '联系人', exact: true }).click()
        await expect(page.getByRole('cell', { name: '李联系人', exact: true })).toBeVisible()
      }
      if (item.path === '/master-data/banks') {
        await page.getByRole('button', { name: '查看账户', exact: true }).click()
        await expect(page.getByRole('cell', { name: '合成基本户', exact: true })).toBeVisible()
      }
      await page.waitForLoadState('networkidle')
      const diagnostics = page.locator('.finance-dictionary-more summary')
      if (await diagnostics.count()) await diagnostics.click()
      for (const link of await page.locator('main a.el-button').all()) {
        if (!(await link.isVisible())) continue
        if ((await link.getAttribute('class'))?.includes('action-button')) await expectCompactActionButton(link)
        else {
          await expect(link).toHaveCSS('height', '32px')
          await expect(link).toHaveCSS('font-size', '14px')
        }
      }
      await expect(page.locator('main .admin-source, main .environment')).toHaveCount(0)
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await page.mouse.move(width - 2, 898)
      await page.screenshot({ path: `test-results/admin-ui/${width}-${item.path.slice(1).replaceAll('/', '-')}.png`, fullPage: true, animations: 'disabled' })
    }
    if (width <= 820) {
      await page.getByRole('button', { name: '管理员授权已核验', exact: true }).click()
      await expect(page.locator('.admin-authorization-details')).toContainText('管理员授权已核验')
    } else {
      await expect(page.locator('header .admin-authorization-label')).toBeVisible()
      await expect(page.locator('header .admin-authorization-label')).toHaveAttribute('title', '管理员授权已核验')
    }
    expect(errors).toEqual([])
    expect(state.writes).toEqual([])
  })
}

test('管理页面切换不请求本机环境诊断，审计子页刷新后仍选中正确入口', async ({ page }) => {
  const state = await stubWorkspace(page)
  await page.goto(root + '/#/organization/people')
  await expect(page.locator('.admin-maintenance')).toHaveJSProperty('disabled', false)
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '字典管理', exact: true }).click()
  await page.getByRole('link', { name: '业务字典', exact: true }).click()
  await expect(page.getByRole('heading', { name: '业务大类', exact: true })).toBeVisible()
  expect(state.environmentRequests).toBe(0)
  await page.goto(root + '/#/audit/accounting')
  await page.reload()
  await expect(page.getByRole('heading', { name: '核算账户审计', exact: true })).toBeVisible()
  await expect(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '核算账户审计', exact: true })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('button', { name: '收起侧栏' }).click()
  await expect(page.getByRole('button', { name: '展开侧栏' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '核算账户审计', exact: true })).toHaveAttribute('title', '核算账户审计')
})

test('会话账号变化后重新核验授权并清除上一账号的维护输入', async ({ page }) => {
  const state = await stubWorkspace(page)
  await page.goto(root + '/#/organization/departments')
  await page.getByRole('button', { name: '新建部门', exact: true }).click()
  await page.getByRole('textbox', { name: '新部门名称' }).fill('上一账号的未提交内容')
  state.accountId = 'another-admin'
  await page.evaluate(() => window.dispatchEvent(new Event('jindian:internal-session-invalidated')))
  await expect(page.locator('.portal-session-name')).toHaveText('另一位管理员')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await page.getByRole('button', { name: '新建部门', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '新部门名称' })).toHaveValue('')
  await expect(page.locator('.admin-maintenance')).toHaveJSProperty('disabled', false)
  expect(state.writes).toEqual([])
})

for (const scene of [
  { path: '/master-data/accounting', open: '新增核算主体' },
  { path: '/dictionaries/business', open: '＋ 新增字典项' },
]) {
  test(`${scene.path} 授权核验失败时返回登录并清除未提交输入`, async ({ page }) => {
    const state = await stubWorkspace(page)
    await page.goto(root + '/#' + scene.path)
    await page.getByRole('button', { name: scene.open, exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('textbox', { name: '名称', exact: true }).fill('保留未提交的名称')
    state.identityFailed = true
    const failedIdentityCheck = page.waitForResponse(response =>
      new URL(response.url()).pathname === '/api/internal/auth/me' && response.status() === 503)
    await page.evaluate(() => window.dispatchEvent(new Event('jindian:internal-session-invalidated')))
    await failedIdentityCheck
    await expect(page).toHaveURL(/\/login\.html$/)
    expect(state.writes).toEqual([])
    state.identityFailed = false
    await page.goto(root + '/#' + scene.path)
    await expect(page.locator('.admin-maintenance')).toHaveJSProperty('disabled', false)
    await page.getByRole('button', { name: scene.open, exact: true }).click()
    await expect(dialog.getByRole('textbox', { name: '名称', exact: true })).toHaveValue('')
  })
}

test('人员选择和银行账户表单保留选择约束与浏览器校验', async ({ page }) => {
  const state = await stubWorkspace(page)
  await page.goto(root + '/#/organization/people')
  await chooseAdminOption(page.getByRole('combobox', { name: '办理部门' }), /合成投标一部/)
  await expect(page.getByRole('cell', { name: '合成人员', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '新建人员', exact: true }).click()
  await page.getByRole('textbox', { name: '人员姓名', exact: true }).fill('')
  await page.getByRole('button', { name: '在本部门建立人员' }).click()
  expect(state.writes).toEqual([])
  await page.goto(root + '/#/master-data/banks')
  await page.getByRole('button', { name: '查看账户' }).click()
  await page.getByRole('button', { name: '新增银行账户', exact: true }).click()
  await expect(page.getByRole('button', { name: '保存账户', exact: true })).toBeDisabled()
  await page.locator('.el-overlay-dialog:visible').click({ position: { x: 2, y: 2 } })
  await expect(page.getByRole('dialog')).not.toBeVisible()
})

test('审计列表显示可读姓名与时间，筛选分页并在详情中保留追溯编号', async ({ page }) => {
  const state = await stubWorkspace(page)
  await page.goto(root + '/#/audit/identity')
  const table = page.locator('.audit-workspace .el-table')
  await expect(table.locator('.el-table__body tbody tr')).toHaveCount(20)
  await expect(table).toContainText('张管理员')
  await expect(table).toContainText('2026-11-06 12:00:00')
  await expect(table).not.toContainText(actorId)
  await expect(page.getByRole('navigation', { name: '审计领域' })).toHaveCount(0)
  await page.locator('.el-pagination .el-pager li').filter({ hasText: /^3$/ }).click()
  await expect(table.locator('.el-table__body tbody tr')).toHaveCount(5)
  await chooseAdminOption(page.getByRole('combobox', { name: '操作类型', exact: true }), '创建账号')
  await expect(page.locator('.el-pagination .is-active')).toHaveText('1')
  await page.getByRole('textbox', { name: '搜索审计记录', exact: true }).fill('staff.1')
  await expect(table.locator('.el-table__body tbody tr')).toHaveCount(6)
  await table.getByRole('button', { name: '查看详情' }).first().click()
  const drawer = page.getByRole('dialog', { name: '审计详情' })
  await expect(drawer).toContainText('登录名')
  await expect(drawer.locator('pre')).not.toBeVisible()
  await drawer.getByRole('button', { name: '记录编号与原始数据' }).click()
  await expect(drawer.locator('pre')).toContainText(actorId)
  await page.locator('.el-overlay:visible').click({ position: { x: 2, y: 2 } })
  await expect(drawer).not.toBeVisible()
  expect(state.writes).toEqual([])
})

test('审计按真实字典嵌套和银行标量格式呈现变化，财务记录不伪造关联号', async ({ page }) => {
  await stubWorkspace(page)
  await page.goto(root + '/#/audit/business')
  await expect(page.locator('.audit-list-table')).toContainText('合成业务选项')
  await page.locator('.audit-list-table').getByRole('button', { name: '查看详情' }).first().click()
  const drawer = page.getByRole('dialog', { name: '审计详情' })
  await expect(drawer).toContainText('调整业务选项名称')
  await expect(drawer.locator('.el-table')).toContainText('原业务选项')
  await expect(drawer.locator('.el-table')).toContainText('合成业务选项')
  await page.goto(root + '/#/audit/finance')
  await page.locator('.audit-list-table').getByRole('button', { name: '查看详情' }).click()
  await expect(drawer.locator('.el-table')).toContainText('原请款分类')
  await drawer.getByRole('button', { name: '记录编号与原始数据' }).click()
  await expect(drawer.locator('dl')).toContainText('记录编号未提供')
  await expect(drawer.locator('dl')).toContainText('请求关联号未记录')
  await page.route('**/accounting-configuration/audit', route => route.fulfill({ json: [{ audit_id: 'bank-change', action: 'BANK_ACCOUNT_DEACTIVATED', occurred_at: '2026-11-06T04:00:00Z', actor_account_id: actorId, request_id: 'request-bank', before_json: '"ACTIVE"', after_json: '"INACTIVE"' }] }))
  await page.goto(root + '/#/audit/accounting')
  await expect(page.locator('.audit-list-table')).toContainText('银行账户：有效 → 停用')
  await page.locator('.audit-list-table').getByRole('button', { name: '查看详情' }).click()
  await expect(drawer.locator('.el-table')).toContainText('状态')
  await expect(drawer.locator('.el-table')).toContainText('有效')
  await expect(drawer.locator('.el-table')).toContainText('停用')
})
