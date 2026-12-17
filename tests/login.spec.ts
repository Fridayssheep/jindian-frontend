import { expect, test, type Page } from '@playwright/test'

const origin = process.env.LOGIN_TEST_URL || 'http://127.0.0.1:14381'
const standalone = process.env.JINDIAN_PORTAL
const dev = process.env.LOGIN_DEV === 'true'
const bidEnabled = dev || process.env.VITE_BID_INTERNAL_API_ENABLED === 'true'
const departments = [
  { key: 'bid', name: '投标部门', port: 5180, title: '投标部门系统', action: '登录并进入投标门户', landing: '/entrustments/data', color: 'rgb(40, 104, 178)' },
  { key: 'admin', name: '管理控制台', port: 5181, title: '管理控制台', action: '登录并进入管理控制台', landing: '/organization/departments', color: 'rgb(118, 84, 164)' },
  { key: 'brand', name: '品牌公司', port: 5182, title: '品牌公司门户', action: '登录并进入品牌公司门户', landing: '/finance/payment-requests', color: 'rgb(155, 100, 23)' },
  { key: 'operations', name: '运营中心', port: 5185, title: '运营中心门户', action: '登录并进入运营中心门户', landing: '/supervision', color: 'rgb(20, 125, 115)' },
]
const portals = departments.filter(({ key }) => (!standalone || key === standalone) && (key !== 'bid' || bidEnabled))
const identity = { accountId: 'test-account', displayName: '登录验收人员', grants: [] }
const me = '/api/internal/auth/me'
const csrf = '/api/internal/auth/csrf'
const login = '/api/internal/auth/login'
const csrfResponse = {
  json: { headerName: 'X-XSRF-TOKEN', cookieName: 'XSRF-TOKEN' },
  headers: { 'set-cookie': 'XSRF-TOKEN=synthetic-csrf; Path=/; SameSite=Lax' },
}
const anonymous = { status: 401, json: { message: '当前尚未登录。' } }

test.use({ baseURL: origin })

function pendingResponse() {
  let release = () => {}
  const response = new Promise<void>(resolve => { release = resolve })
  return { response, release }
}

async function observeRequests(page: Page) {
  const requests: string[] = []
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api/')) requests.push(`${request.method()} ${url.pathname}${url.search}`)
  })
  await page.route('**/api/**', route => route.fulfill(anonymous))
  return requests
}

if (!standalone) {
  test('聚合入口只展示部门选择，不预先发送身份请求', async ({ page }) => {
    const requests = await observeRequests(page)
    await page.goto('/login/')
    const nav = page.getByRole('navigation', { name: '选择登录部门' })
    await expect(nav.getByRole('link')).toHaveCount(4)
    await expect(page.getByRole('textbox')).toHaveCount(0)
    for (const department of departments) {
      await expect(nav.getByRole('link', { name: new RegExp(department.name) })).toHaveAttribute('href', `/${department.key}/login/`)
    }
    expect(requests).toEqual([])
  })

  if (dev) test('本地投标与品牌往返，不带入账号、密码或查询参数', async ({ page }) => {
    const requests = await observeRequests(page)
    await page.goto('/bid/login/?from=test#/old')
    await page.getByLabel('内部账号').fill('synthetic-account')
    await page.getByLabel('密码').fill('synthetic-password')
    await page.getByRole('link', { name: /品牌公司/ }).click()
    await expect(page).toHaveURL('/brand/login/')
    await expect(page.getByLabel('内部账号')).toHaveValue('')
    await expect(page.getByLabel('密码')).toHaveValue('')
    await page.getByRole('link', { name: /投标部门/ }).click()
    await expect(page).toHaveURL('/bid/login/')
    await expect(page.getByRole('button', { name: '登录并进入投标门户' })).toBeEnabled()
    expect(requests).toEqual([`GET ${me}`, `GET ${me}`, `GET ${me}`])
  })
}

if (!bidEnabled && (!standalone || standalone === 'bid')) {
  test('生产投标未显式启用时没有登录表单或认证请求', async ({ page }) => {
    const requests = await observeRequests(page)
    if (standalone) {
      for (const path of ['/login/', '/login.html']) expect((await page.goto(path))?.status()).toBe(404)
    } else {
      await page.goto('/bid/login/')
      await expect(page.getByRole('status')).toHaveText('当前投标门户未启用内部 API，请使用真实联调配置启动。')
    }
    await expect(page.getByLabel('内部账号')).toHaveCount(0)
    expect(requests).toEqual([])
  })
}

for (const portal of portals) {
  const home = standalone ? '/' : `/${portal.key}/`
  const path = `${home}login/`
  const destination = `${home}#${portal.landing}`

  test(`${portal.name}登录兼容地址保留原路径、查询参数与片段`, async ({ page }) => {
    await observeRequests(page)
    const url = `${home}login.html?from=old#/keep`
    await page.goto(url)
    await expect(page.getByRole('button', { name: portal.action })).toBeEnabled()
    await expect(page).toHaveURL(url)
  })

  test(`${portal.name}登录卡片、部门导航、桌面与手机布局`, async ({ page }) => {
    const issues: string[] = []
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (request.resourceType() === 'script' && /\/(?:Workspace\.|router\.|src\/portals\/(?:bid|brand|admin|operations)\/)/.test(path)) {
        issues.push(`登录页提前加载了工作区 ${path}`)
      }
    })
    page.on('pageerror', error => issues.push(error.message))
    page.on('console', message => {
      if (['warning', 'error'].includes(message.type()) && !message.location().url.endsWith(me)) issues.push(message.text())
    })
    const requests = await observeRequests(page)
    await page.goto(path)
    await expect(page).toHaveURL(path)
    await expect(page).toHaveTitle(`内部账号登录 · ${portal.title}`)
    await expect(page.getByRole('heading', { name: portal.title, exact: true })).toBeVisible()
    await expect(page.getByLabel('内部账号')).toHaveAttribute('autocomplete', 'username')
    await expect(page.getByLabel('密码')).toHaveAttribute('type', 'password')
    await expect(page.getByLabel('密码')).toHaveAttribute('autocomplete', 'current-password')
    const submit = page.getByRole('button', { name: portal.action, exact: true })
    await expect(submit).toBeEnabled()
    await expect(submit).toHaveCSS('background-color', portal.color)
    await expect(page.locator('.login-mark')).toHaveCSS('background-color', portal.color)
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.locator('vite-error-overlay,astro-error-overlay')).toHaveCount(0)
    await expect(page.getByRole('link', { name: /免登录|本地测试|本地预览/ })).toHaveCount(0)
    await expect(page.locator('a[href*="local-preview"]')).toHaveCount(0)
    const nav = page.getByRole('navigation', { name: '其他部门登录' })
    if (dev) {
      await expect(nav.getByRole('link')).toHaveCount(3)
      for (const other of departments) {
        const link = nav.getByRole('link', { name: new RegExp(other.name) })
        const href = standalone ? `http://127.0.0.1:${other.port}/login.html` : `/${other.key}/login/`
        if (other === portal) await expect(link).toHaveCount(0)
        else await expect(link).toHaveAttribute('href', href)
      }
    } else await expect(nav).toHaveCount(0)
    await expect(page.getByText('使用已授权的运营账号查看监理任务；当前负责人可确认品牌代付完成。')).toHaveCount(portal.key === 'operations' ? 1 : 0)
    for (const width of [1366, 390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      await expect(submit).toBeInViewport()
      const layout = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
        fields: Array.from(document.querySelectorAll('.login-form input, .login-form button'), field => {
          const { x, width } = field.getBoundingClientRect()
          return { x, width }
        }),
      }))
      expect(layout.width).toBe(width)
      expect(layout.height).toBe(844)
      expect(layout.fields).toHaveLength(3)
      const [account, password, action] = layout.fields
      expect(account).toEqual(action)
      expect(password).toEqual(action)
      if (process.env.LOGIN_SCREENSHOTS) await page.screenshot({ path: `${process.env.LOGIN_SCREENSHOTS}/${portal.key}-${width}.png` })
    }
    expect(requests).toEqual([`GET ${me}`])
    expect(issues).toEqual([])
  })

  test(`${portal.name}已有会话进入本门户，忽略查询参数中的其他目的地`, async ({ page }) => {
    const requests = await observeRequests(page)
    await page.route(`**${me}`, route => route.fulfill({ json: identity }))
    await page.route(url => url.pathname === home, route => route.fulfill({ contentType: 'text/html', body: '<main>工作区入口</main>' }))
    await page.goto(`${path}?redirect=/other/#/old`)
    await expect(page).toHaveURL(destination)
    expect(requests).toEqual([`GET ${me}`])
  })

  test(`${portal.name}会话检查、重复提交拦截、CSRF 与登录后二次确认`, async ({ page }) => {
    const requests = await observeRequests(page)
    const initial = pendingResponse()
    const submitting = pendingResponse()
    const bodies: unknown[] = []
    const headers: string[] = []
    await page.route(`**${me}`, async route => {
      await initial.response
      await route.fulfill(bodies.length ? { json: identity } : anonymous)
    })
    await page.route(`**${csrf}`, route => route.fulfill(csrfResponse))
    await page.route(`**${login}`, async route => {
      headers.push(route.request().headers()['x-xsrf-token'])
      bodies.push(route.request().postDataJSON())
      await submitting.response
      await route.fulfill({ status: 204 })
    })
    await page.route(url => url.pathname === home, route => route.fulfill({ contentType: 'text/html', body: '<main>工作区入口</main>' }))
    await page.goto(path)
    const submit = page.locator('form button')
    await expect(page.getByRole('status')).toHaveText('正在检查当前会话…')
    await expect(submit).toBeDisabled()
    await page.getByLabel('内部账号').fill('   ')
    await page.getByLabel('密码').fill('  synthetic-password  ')
    await page.locator('form').dispatchEvent('submit')
    initial.release()
    await expect(submit).toBeEnabled()
    await submit.click()
    expect(requests).toEqual([`GET ${me}`])
    await page.getByLabel('内部账号').fill(' account ')
    await page.getByLabel('密码').press('Enter')
    await expect(submit).toHaveText('正在连接…')
    await expect(submit).toBeDisabled()
    await expect(page.getByLabel('内部账号')).toBeDisabled()
    await expect(page.getByLabel('密码')).toBeDisabled()
    await page.locator('form').dispatchEvent('submit')
    // Playwright 的定位器会等到导航完成，在离开文档时记录两个布尔值以核对旧表单状态。
    await page.evaluate(() => window.addEventListener('pagehide', () => {
      sessionStorage.setItem('login-test-state', JSON.stringify({
        cleared: document.querySelector<HTMLInputElement>('#internal-password')?.value === '',
        locked: document.querySelector<HTMLButtonElement>('form button')?.disabled,
      }))
    }, { once: true }))
    submitting.release()
    await expect(page).toHaveURL(destination)
    expect(await page.evaluate(() => sessionStorage.getItem('login-test-state'))).toBe(JSON.stringify({ cleared: true, locked: true }))
    expect(requests).toEqual([`GET ${me}`, `GET ${csrf}`, `POST ${login}`, `GET ${me}`])
    expect(headers).toEqual(['synthetic-csrf'])
    expect(bodies).toEqual([{ username: 'account', password: '  synthetic-password  ' }])
  })
}

const active = portals[0]
if (active) {
  const path = standalone ? '/login/' : `/${active.key}/login/`
  const rejection = { status: 403, json: { code: 'PORTAL_IDENTITY_REJECTED', message: '当前账号身份不能进入此门户，请使用对应业务账号' } }

  test('会话检查对门户拒绝展示服务端原因，其他服务异常展示统一提示', async ({ page }) => {
    await observeRequests(page)
    await page.route(`**${me}`, route => route.fulfill(rejection), { times: 1 })
    await page.goto(path)
    await expect(page.getByRole('alert')).toHaveText(rejection.json.message)
    await page.route(`**${me}`, route => route.fulfill({ status: 503, json: { message: 'Server error' } }))
    await page.reload()
    await expect(page.getByRole('alert')).toHaveText('无法验证内部会话，请检查认证服务后重试。')
    await expect(page.getByRole('button', { name: active.action })).toBeEnabled()
  })

  test('缺少 CSRF、普通账号错误与门户拒绝可以原地重试，保持原按钮文案', async ({ page }) => {
    const requests = await observeRequests(page)
    await page.route(`**${csrf}`, route => route.fulfill(csrfResponse))
    await page.route(`**${csrf}`, route => route.fulfill({ json: csrfResponse.json }), { times: 1 })
    await page.route(`**${login}`, route => route.fulfill(rejection))
    await page.route(`**${login}`, route => route.fulfill(anonymous), { times: 1 })
    await page.goto(path)
    await page.getByLabel('内部账号').fill('test-account')
    await page.getByLabel('密码').fill('synthetic-password')
    for (const message of ['无法取得安全校验信息，请刷新页面后重试。', '账号或密码错误。', rejection.json.message]) {
      await page.getByRole('button', { name: active.action }).click()
      await expect(page.getByRole('alert')).toHaveText(message)
      await expect(page.getByRole('button', { name: active.action })).toBeEnabled()
      await expect(page.getByLabel('密码')).toHaveValue('synthetic-password')
      await expect(page).toHaveURL(path)
    }
    expect(requests).toEqual([`GET ${me}`, `GET ${csrf}`, `GET ${csrf}`, `POST ${login}`, `GET ${csrf}`, `POST ${login}`])
  })
}

if (portals.some(({ key }) => key === 'bid')) {
  test('投标退出失败提示只显示一次，浏览器禁用存储时仍能登录', async ({ page }) => {
    const path = standalone ? '/login/' : '/bid/login/'
    await observeRequests(page)
    await page.goto(path)
    await page.evaluate(() => sessionStorage.setItem('bid-logout-error', '退出登录未完成：模拟退出接口故障。'))
    await page.reload()
    await expect(page.getByTestId('logout-error')).toHaveText('退出登录未完成：模拟退出接口故障。')
    expect(await page.evaluate(() => sessionStorage.getItem('bid-logout-error'))).toBeNull()
    await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('访问受限') } }))
    await page.reload()
    await expect(page.getByRole('button', { name: '登录并进入投标门户' })).toBeEnabled()
    await expect(page.getByTestId('logout-error')).toBeHidden()
  })
}
