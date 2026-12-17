import { expect, test, type Page } from '@playwright/test'
import { brandContext, brandIdentity } from './helpers/brandBusinessContextFixture'
import { adminWorkspaceCapabilities, operationsWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'

test.use({ baseURL: process.env.LOGIN_TEST_URL || 'http://127.0.0.1:14381' })

const standalone = process.env.JINDIAN_PORTAL
const departments = [
  { key: 'admin', name: '管理控制台', path: '/organization/departments', heading: '部门管理' },
  { key: 'brand', name: '品牌公司门户', path: '/finance/payment-requests', heading: '请款记录' },
  { key: 'operations', name: '运营中心门户', path: '/supervision', heading: '监理任务' },
] as const
type Department = (typeof departments)[number]['key']
const account = { accountId: 'auth-test', displayName: '内部评审人员' }
const identities = {
  admin: { ...account, roles: ['SYSTEM_ADMIN'], grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] },
  brand: brandIdentity(account),
  operations: {
    ...account, roles: ['BID_STAFF'],
    grants: [{ roleCode: 'BID_STAFF', dataScope: 'DEPARTMENT', departmentId: 'operations-center', departmentType: 'OPERATIONS_CENTER' }],
  },
}
const api = '/api/internal/'
const auth = `${api}auth/`
const csrf = 'synthetic-csrf'
const pageOfTasks = { items: [], total: 0, page: 1, pageSize: 20 }
const anonymous = { status: 401, json: { message: '当前尚未登录。' } }

/** 使用真实 Astro 文档和工作区。只有后端 HTTP 响应由测试提供。 */
async function session(page: Page, key: Department, authenticated = false) {
  const requests: string[] = []
  const unexpected: string[] = []
  const passwords: unknown[] = []
  await page.route('**/api/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()
    const action = `${method} ${path}`
    requests.push(action)
    if (method !== 'GET') expect(request.headers()['x-xsrf-token']).toBe(csrf)
    if (action === `GET ${auth}csrf`) return route.fulfill({
      json: { headerName: 'X-XSRF-TOKEN', cookieName: 'XSRF-TOKEN' },
      headers: { 'set-cookie': `XSRF-TOKEN=${csrf}; Path=/; SameSite=Lax` },
    })
    if (action === `POST ${auth}login`) {
      expect(request.postDataJSON()).toEqual({ username: account.accountId, password: 'synthetic-password' })
      authenticated = true
      return route.fulfill({ status: 204 })
    }
    if (action === `GET ${auth}me`) return route.fulfill(authenticated ? { json: identities[key] } : anonymous)
    if (!authenticated) {
      unexpected.push(action)
      return route.fulfill(anonymous)
    }
    if (action === `POST ${auth}logout`) {
      authenticated = false
      return route.fulfill({ status: 204 })
    }
    if (action === `PUT ${auth}me/password`) {
      const body = request.postDataJSON()
      passwords.push(body)
      return route.fulfill(body.currentPassword === 'synthetic-password'
        ? { status: 204 }
        : { status: 400, json: { code: 'VALIDATION_FAILED', message: '原密码不正确' } })
    }
    if (method === 'GET' && key === 'admin') {
      if (path === `${auth}me/workspace-capabilities`) return route.fulfill({ json: adminWorkspaceCapabilities() })
      if (path === `${api}admin/departments` || path === `${api}admin/accounting-configuration/subjects`) return route.fulfill({ json: [] })
    }
    if (method === 'GET' && key === 'operations') {
      if (path === `${auth}me/workspace-capabilities`) return route.fulfill({ json: operationsWorkspaceCapabilities() })
      if (path === `${api}supervision/tasks`) return route.fulfill({ json: pageOfTasks })
    }
    if (method === 'GET' && key === 'brand') {
      if (path === `${auth}me/business-contexts`) {
        expect(url.search).toBe('')
        return route.fulfill({ json: [brandContext({ subjectName: '浙江宏正' })] })
      }
      if (path.startsWith(`${api}finance/`)) return route.fulfill({ json: [] })
    }
    unexpected.push(action)
    return route.fulfill({ status: 404 })
  })
  return { requests, unexpected, passwords }
}

for (const { key, name, path, heading } of departments) {
  if (standalone && standalone !== key) continue
  const home = standalone ? '/' : `/${key}/`
  const login = `${home}login.html`
  const landing = `${home}#${path}`

  test(`${name}匿名进入工作区只能核验会话，旧本地预览入口不可用`, async ({ page }) => {
    const { requests } = await session(page, key)
    await page.goto(landing)
    await expect(page).toHaveURL(login)
    await expect(page.getByRole('button', { name: `登录并进入${name}` })).toBeEnabled()
    const response = await page.goto(`${home}local-preview.html#${path}`)
    if (response?.status() !== 404) await expect(page).toHaveURL(login)
    await expect(page.getByText('本地合成数据', { exact: true })).toHaveCount(0)
    expect(requests).toContain(`GET ${auth}me`)
    expect(requests.every(action => action === `GET ${auth}me`)).toBe(true)
  })

  test(`${name}完成登录和身份核验，从账号菜单退出后回到本部门`, async ({ page }) => {
    const { requests, unexpected } = await session(page, key)
    await page.goto(login)
    await page.getByLabel('内部账号').fill(account.accountId)
    await page.getByLabel('密码').fill('synthetic-password')
    await page.getByRole('button', { name: `登录并进入${name}` }).click()
    await expect(page).toHaveURL(landing)
    await expect(page.locator('.portal-topbar .portal-session-name')).toHaveText(account.displayName)
    if (key === 'brand') {
      await expect(page.getByRole('navigation', { name: '当前位置' })).toContainText(heading)
      await expect(page.getByText('当前品牌：浙江宏正', { exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: '新增请款', exact: true })).toBeVisible()
      await expect(page.getByRole('link', { name: /投标协作|监理协作/ })).toHaveCount(0)
      await expect.poll(() => requests).toContain(`GET ${api}finance/payment-requests`)
    } else {
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
      await expect.poll(() => requests).toContain(`GET ${auth}me/workspace-capabilities`)
      const business = key === 'admin' ? ['admin/departments', 'admin/accounting-configuration/subjects'] : ['supervision/tasks']
      for (const endpoint of business) await expect.poll(() => requests).toContain(`GET ${api}${endpoint}`)
    }
    await page.getByRole('button', { name: '管理账号' }).click()
    await expect(page.getByRole('menuitem', { name: '修改密码' })).toBeVisible()
    await page.getByRole('menuitem', { name: '退出登录' }).click()
    await expect(page).toHaveURL(login)
    await expect(page.getByRole('button', { name: `登录并进入${name}` })).toBeEnabled()
    await expect(page.getByLabel('密码')).toHaveValue('')
    expect(requests.slice(0, 4)).toEqual([`GET ${auth}me`, `GET ${auth}csrf`, `POST ${auth}login`, `GET ${auth}me`])
    const logout = requests.indexOf(`POST ${auth}logout`)
    expect(requests[logout - 1]).toBe(`GET ${auth}csrf`)
    // 退出时原工作区可能再次核验身份。返回登录页前后均不允许再读取业务数据。
    const afterLogout = requests.slice(logout + 1)
    expect(afterLogout.length).toBeGreaterThan(0)
    expect(afterLogout.every(action => action === `GET ${auth}me`)).toBe(true)
    expect(unexpected).toEqual([])
  })

  test(`${name}修改密码校验、失败重试、成功提示与手机账号菜单`, async ({ page }) => {
    const { passwords, unexpected } = await session(page, key, true)
    await page.goto(landing)
    await page.getByRole('button', { name: '管理账号' }).click()
    await page.getByRole('menuitem', { name: '修改密码' }).click()
    const dialog = page.getByRole('dialog', { name: '修改密码' })
    const current = dialog.getByLabel('原密码')
    const password = dialog.getByLabel('新密码', { exact: true })
    const confirmation = dialog.getByLabel('确认新密码', { exact: true })
    const submit = dialog.getByRole('button', { name: '确认修改' })
    await submit.click()
    await expect(dialog.getByText('请输入原密码。')).toBeVisible()
    await current.fill('wrong-password')
    for (const invalid of ['     ', 'short', '密'.repeat(25)]) {
      await password.fill(invalid)
      await submit.click()
      await expect(dialog.getByText('新密码至少 6 位，不能全为空白，且不能超过 72 字节。')).toBeVisible()
    }
    await password.fill('wrong-password')
    await submit.click()
    await expect(dialog.getByText('请再次输入新密码。')).toBeVisible()
    await confirmation.fill('wrong-password')
    await submit.click()
    await expect(dialog.getByText('新密码不能与原密码相同。')).toBeVisible()
    await password.fill('portal-new-123')
    await confirmation.fill('does-not-match')
    await submit.click()
    await expect(dialog.getByText('两次输入的新密码不一致。')).toBeVisible()
    expect(passwords).toHaveLength(0)
    await confirmation.fill('portal-new-123')
    await submit.click()
    await expect(dialog.getByText('原密码不正确')).toBeVisible()
    await current.fill('synthetic-password')
    await submit.click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('密码修改成功')).toBeVisible()
    expect(passwords).toEqual(['wrong-password', 'synthetic-password'].map(currentPassword => ({
      currentPassword, newPassword: 'portal-new-123', confirmPassword: 'portal-new-123',
    })))
    await page.setViewportSize({ width: 390, height: 844 })
    const accountMenu = page.getByRole('button', { name: `账号菜单：${account.displayName}` })
    await accountMenu.click()
    await page.getByRole('menuitem', { name: '修改密码' }).click()
    for (const field of [current, password, confirmation]) await expect(field).toHaveValue('')
    // role=dialog 位于全屏遮罩上，检查可见面板才能检出窄屏裁切。
    const panel = dialog.locator('.el-dialog')
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      if (process.env.LOGIN_SCREENSHOTS) {
        await page.screenshot({ path: `${process.env.LOGIN_SCREENSHOTS}/${key}-password-${width}.png`, animations: 'disabled' })
      }
      const bounds = await panel.boundingBox()
      expect(bounds).not.toBeNull()
      expect(bounds!.x).toBeGreaterThanOrEqual(0)
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
      await expect(submit).toBeInViewport({ ratio: 1 })
    }
    await dialog.getByRole('button', { name: '取消' }).click()
    await accountMenu.click()
    await page.getByRole('menuitem', { name: '退出登录' }).click()
    await expect(page).toHaveURL(login)
    expect(unexpected).toEqual([])
  })

  if (key !== 'brand') continue
  test('品牌绑定核验失败，隐藏品牌和业务入口', async ({ page }) => {
    const { requests } = await session(page, key, true)
    const message = '当前账号未绑定有效品牌公司，请联系管理员。'
    await page.route(`**${auth}me/business-contexts`, route => route.fulfill({ status: 403, json: { message } }))
    await page.goto(landing)
    await expect(page.getByRole('alert')).toHaveText(message)
    await expect(page.getByText('当前品牌：浙江宏正', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '新增请款' })).toHaveCount(0)
    expect(requests.some(action => action.includes(`${api}finance/`))).toBe(false)
  })

  test('品牌部门由会话确定，忽略地址中额外的主体参数', async ({ page }) => {
    const { requests } = await session(page, key, true)
    await page.goto(`${home}?financeSubjectId=other#${path}?brandId=other`)
    await expect(page.getByText('当前品牌：浙江宏正', { exact: true })).toBeVisible()
    expect(requests).toContain(`GET ${auth}me/business-contexts`)
  })
}
