import { expect, test } from '@playwright/test'
import { adminWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'
const root = 'http://127.0.0.1:5191'
test('管理工作台已移除，默认入口和旧首页进入部门管理，面包屑返回部门管理', async ({ page }) => {
  const writes: string[] = []
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (request.method() !== 'GET') writes.push(path)
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { accountId: 'test-admin', displayName: '合成管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] } })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities(true) })
    if (path.endsWith('/environment')) return route.fulfill({ json: { database: '合成环境' } })
    return route.fulfill({ json: [] })
  })
  for (const path of ['/', '/#/dashboard', '/#/unknown-page', '/#/system/configuration/projects']) {
    await page.goto(root + path)
    await expect(page).toHaveURL(`${root}/#/organization/departments`)
    await expect(page.getByRole('heading', { name: '部门管理', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: '管理工作台', exact: true })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: '管理工作台', exact: true })).toHaveCount(0)
  }
  await page.goto(root + '/#/access/menus')
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '管理控制台', exact: true }).click()
  await expect(page).toHaveURL(`${root}/#/organization/departments`)
  expect(writes).toEqual([])
})

test('管理控制台不再提供品牌财务代办，旧链接返回部门管理且不请求品牌业务', async ({ page }) => {
  const calls: string[] = []
  await page.route('**/api/internal/**', route => {
    const path = new URL(route.request().url()).pathname
    calls.push(path)
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { accountId: 'test-admin', displayName: '合成管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] } })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities(true) })
    if (path.endsWith('/environment')) return route.fulfill({ json: { database: '合成环境' } })
    if (path.endsWith('/admin/departments') || path.endsWith('/accounting-configuration/subjects')) return route.fulfill({ json: [] })
    return route.fulfill({ status: 403 })
  })
  const paths = [
    ...['payment-requests', 'income-registrations'].flatMap(kind => [
      `/brand-finance/${kind}`, `/brand-finance/${kind}/records`, `/brand-finance/${kind}/new`,
      `/brand-finance/${kind}/old-record`, `/brand-finance/${kind}/old-record/edit`,
    ]),
    '/brand-finance/ledger',
  ]
  for (const path of paths) {
    await page.goto(`${root}/#${path}`)
    await expect(page).toHaveURL(`${root}/#/organization/departments`)
    await expect(page.getByRole('heading', { name: '部门管理', exact: true })).toBeVisible()
    await expect(page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '业务代办', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: '品牌财务代办', exact: true })).toHaveCount(0)
  }
  expect(calls.length).toBeGreaterThan(0)
  const allowedReads = new Set(['/api/internal/auth/me', '/api/internal/auth/me/workspace-capabilities', '/api/internal/admin/departments', '/api/internal/admin/accounting-configuration/subjects'])
  expect(calls.every(path => allowedReads.has(path))).toBe(true)
})

test('无服务端管理能力时不请求管理事实（即使客户端带有超管角色字段）', async ({ page }) => {
  const facts: string[] = []
  await page.route('**/api/internal/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { accountId: 'demo', displayName: '客户端假超管', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] } })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities(false) })
    facts.push(path); return route.fulfill({ status: 403 })
  })
  await page.goto(root + '/#/organization/people')
  await expect(page.getByRole('alert')).toContainText('需要具有全局范围的超级管理员授权')
  expect(facts).toEqual([])
})
test('菜单和角色目录不查询人员，字典菜单不承载账号和基础资料', async ({ page }) => {
  const calls: string[] = []
  await page.route('**/api/internal/**', route => {
    const path = new URL(route.request().url()).pathname; calls.push(path)
    if (path.endsWith('/environment')) return route.fulfill({ json: { database: '合成隔离环境', mode: 'LOCAL' } })
    if (path.endsWith('/auth/me')) return route.fulfill({ json:{ accountId:'test-admin', displayName:'合成管理员', grants:[{roleCode:'SYSTEM_ADMIN',dataScope:'ALL'}] } })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities(true) })
    return route.fulfill({ status:404 })
  })
  await page.goto(root + '/#/access/menus')
  await expect(page.locator('.governance-workspace .el-table')).toHaveCount(1)
  await expect(page.getByRole('columnheader', { name: '菜单名称', exact: true })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '页面路径', exact: true })).toHaveCount(0)
  await expect(page.getByText('自定义角色、逐项菜单授权和权限编辑尚无后端保存接口，当前仅供查阅。')).toHaveCount(0)
  await page.getByRole('textbox', { name: '搜索菜单', exact: true }).fill('品牌人员')
  await expect(page.getByRole('cell', { name: '品牌人员', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: '部门管理', exact: true })).toHaveCount(0)
  await page.goto(root + '/#/access/roles')
  await expect(page.locator('.governance-workspace .el-table')).toHaveCount(1)
  await expect(page.getByRole('link', { name: '配置账号权限', exact: true })).toHaveAttribute('href', '#/access/accounts')
  await expect(page.getByRole('link', { name: '配置账号权限', exact: true })).toHaveCSS('height', '32px')
  await expect(page.getByRole('cell', { name: '超级管理员', exact: true })).toBeVisible()
  expect(calls.filter(path => path.includes('/admin/'))).toEqual([])
  for (const name of ['组织与人员','账号与权限','业务基础资料','字典管理','审计日志']) await expect(page.getByRole('navigation', {name:'主导航'}).getByRole('button', {name,exact:true})).toBeVisible()
  await page.getByRole('navigation', {name:'主导航'}).getByRole('button', {name:'字典管理',exact:true}).click()
  await expect(page.getByRole('navigation', {name:'主导航'}).getByRole('link', {name:'业务字典',exact:true})).toBeVisible()
  await expect(page.getByRole('navigation', {name:'主导航'}).getByRole('link', {name:'账号与身份',exact:true})).not.toBeVisible()
})
