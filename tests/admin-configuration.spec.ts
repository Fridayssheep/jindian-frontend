import { expect, test } from '@playwright/test'
import { adminWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'
test('本机诊断不可用时管理端仍可维护且不请求诊断接口', async ({ page }) => {
  let environmentRequests = 0
  await page.route('**/api/internal/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: admin })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities(true) })
    if (path.endsWith('/environment')) {
      environmentRequests++
      return route.fulfill({ status: 404, json: { message: '本机诊断未启用' } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto(root + '/#/organization/departments')
  await expect(page.getByRole('status', { name: '管理员授权' })).toContainText('管理员授权已核验')
  await page.getByRole('button', { name: '新建部门', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '新部门名称' })).toBeEnabled()
  expect(environmentRequests).toBe(0)
})

const root = 'http://127.0.0.1:5191'
const admin = { accountId: 'synthetic-admin', displayName: '合成管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] }
const item = { id: 'item-1', type: 'BUSINESS_CATEGORY', code: 'SYNTHETIC', name: '合成业务选项', status: 'ACTIVE', sortOrder: 10, version: 7, baseline: false, source: '合成测试', referenceRows: 0, recommendationStatus: 'CUSTOM', recommendationVersion: '' }

test('统一会话中维护字典，保留版本和CSRF，冲突保留输入', async ({ page }) => {
  let payload: unknown, writes = 0
  await page.context().addCookies([{ name: 'XSRF-TOKEN', value: 'synthetic-csrf', url: root }])
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: admin })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities(true) })
    if (path.endsWith('/environment')) return route.fulfill({ json: { database: '合成环境', mode: 'LOCAL' } })
    if (path.endsWith('/dictionary-types')) return route.fulfill({ json: [{ code: 'BUSINESS_CATEGORY', name: '业务大类', group: '业务', manageable: true }] })
    if (request.method() === 'PATCH') {
      payload = request.postDataJSON(); writes++
      expect(request.headers()['x-xsrf-token']).toBe('synthetic-csrf')
      return route.fulfill({ status: 409, json: { message: '版本冲突，请核对最新记录' } })
    }
    if (path.endsWith('/dictionary-items')) return route.fulfill({ json: [item] })
    return route.fulfill({ json: [] })
  })
  await page.goto(root + '/#/system/configuration/dictionary')
  await expect(page.getByRole('heading', { name: '业务大类', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '管理账号' })).toBeVisible()
  await expect(page.getByLabel('密码')).toHaveCount(0)
  await page.getByRole('button', { name: '编辑', exact: true }).click()
  await page.getByRole('textbox', { name: '名称', exact: true }).fill('合成修改')
  await page.getByRole('textbox', { name: '变更原因' }).fill('模拟冲突验证')
  await page.getByRole('button', { name: '保存变更' }).click()
  await expect(page.getByRole('dialog')).toContainText('版本冲突，请核对最新记录')
  await expect(page.getByRole('textbox', { name: '名称', exact: true })).toHaveValue('合成修改')
  expect(payload).toEqual({ expectedVersion: 7, name: '合成修改', sortOrder: 10, status: 'ACTIVE', reason: '模拟冲突验证' })
  expect(writes).toBe(1)
  await page.getByRole('button', { name: '关闭此对话框', exact: true }).click()
  await page.screenshot({ path: 'test-results/admin-configuration-integrated.png', fullPage: true })
  await page.reload()
  await expect(page.getByRole('heading', { name: '业务大类', exact: true })).toBeVisible()
})

test('非管理员不能触发配置查询或写入', async ({ page }) => {
  const facts: string[] = []
  await page.route('**/api/internal/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { ...admin, grants: [] } })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities(false) })
    facts.push(path); return route.fulfill({ status: 403 })
  })
  await page.goto(root + '/#/system/configuration/accounts')
  await expect(page.getByRole('alert')).toContainText('当前账号无法维护配置')
  expect(facts).toEqual([])
})

test('账号及基础数据在同一个管理端路由内可直达', async ({ page }) => {
  const requests: string[] = []
  await page.route('**/api/internal/**', route => {
    const path = new URL(route.request().url()).pathname; requests.push(path)
    if (path.endsWith('/auth/me')) return route.fulfill({ json: admin })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities(true) })
    if (path.endsWith('/environment')) return route.fulfill({ json: { database: '合成环境' } })
    return route.fulfill({ json: [] })
  })
  await page.goto(root + '/#/system/configuration/accounts')
  await expect(page.getByRole('heading', { name: '账号与身份', exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '业务基础资料' }).click()
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '业主单位', exact: true }).click()
  await expect(page).toHaveURL(/#\/master-data\/owners$/)
  await expect(page.getByRole('heading', { name: '业主单位', exact: true }).last()).toBeVisible()
  expect(requests.some(path => path.endsWith('/account-identities/departments'))).toBe(true)
  expect(requests.filter(path => path.endsWith('/auth/login'))).toEqual([])
})

for (const workspace of ['finance', 'accounting', 'customers']) {
  test(`维护入口 ${workspace} 可直接刷新且不另行登录`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/api/internal/**', route => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('/auth/me')) return route.fulfill({ json: admin })
      if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities(true) })
      if (path.endsWith('/environment')) return route.fulfill({ json: { database: '合成环境' } })
      if (path.endsWith('/finance/dictionaries')) return route.fulfill({ json: { types: [], items: [] } })
      if (path.endsWith('/finance/audit-events')) return route.fulfill({ json: { items: [], total: 0, pageSize: 100 } })
      return route.fulfill({ json: [] })
    })
    await page.goto(root + '/#/system/configuration/' + workspace)
    await expect(page.getByRole('heading').first()).toBeVisible()
    await expect(page.getByLabel('密码', { exact: true })).toHaveCount(0)
    if (workspace === 'accounting') {
      await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '账号与权限' }).click()
      await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '账号与身份', exact: true }).click()
      await expect(page).toHaveURL(/#\/access\/accounts$/)
    }
    expect(errors).toEqual([])
  })
}
