import { expect, test } from '@playwright/test'
import { operationsWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'

for (const roleCode of ['BID_STAFF', 'BID_SUPERVISOR', 'FINANCE']) {
  test(`运营部门的${roleCode}按服务端工作区能力进入实际工作区`, async ({ page }) => {
    const requests: string[] = []
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname
      requests.push(path)
      if (path.endsWith('/auth/me')) return route.fulfill({ json: {
        accountId: 'department-account', displayName: '合成运营人员', roles: [roleCode],
        grants: [{ departmentId: 'center-a', departmentType: 'OPERATIONS_CENTER', roleCode, dataScope: 'DEPARTMENT' }],
      } })
      if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: operationsWorkspaceCapabilities(true) })
      if (path === '/api/internal/supervision/tasks') return route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } })
      return route.fulfill({ status: 404, json: { message: '合成契约未覆盖此请求' } })
    })
    await page.goto('/#/supervision')
    await expect.poll(() => requests.includes('/api/internal/supervision/tasks')).toBe(true)
    await expect(page.getByText('当前账号没有有效的运营中心授权，请退出后使用对应账号登录。')).toHaveCount(0)
    await expect(page.getByRole('link', { name: '监理任务' })).toBeVisible()
  })
}

for (const departmentType of ['BID', null]) {
  test(`其他或未知部门类型${departmentType}缺少服务端运营能力时不显示运营工作区`, async ({ page }) => {
    let businessQueries = 0
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('/auth/me')) return route.fulfill({ json: {
        accountId: 'wrong-department', displayName: '类型不匹配人员', roles: ['BID_STAFF'],
        grants: [{ departmentId: 'department-a', departmentType, roleCode: 'BID_STAFF', dataScope: 'DEPARTMENT' }],
      } })
      if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: operationsWorkspaceCapabilities(false) })
      businessQueries += 1
      return route.fulfill({ status: 403, json: { message: '当前门户不能读取此业务' } })
    })
    await page.goto('/#/supervision')
    await expect(page.getByText('当前账号没有有效的运营中心授权，请退出后使用对应账号登录。')).toBeVisible()
    expect(businessQueries).toBe(0)
  })
}

test('客户端带运营授权但服务端未下发 OPEN_OPERATIONS_WORKSPACE 时以服务端为准拒绝进入', async ({ page }) => {
  let businessQueries = 0
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: {
      accountId: 'ops-revoked', displayName: '撤权运营人员', roles: ['BID_SUPERVISOR'],
      grants: [{ departmentId: 'center-a', departmentType: 'OPERATIONS_CENTER', roleCode: 'BID_SUPERVISOR', dataScope: 'DEPARTMENT' }],
    } })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: operationsWorkspaceCapabilities(false) })
    businessQueries += 1
    return route.fulfill({ status: 403, json: { message: 'forbidden' } })
  })
  await page.goto('/#/supervision')
  await expect(page.getByText('当前账号没有有效的运营中心授权，请退出后使用对应账号登录。')).toBeVisible()
  expect(businessQueries).toBe(0)
})
