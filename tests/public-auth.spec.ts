import { createHash } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const base = process.env.PLAYWRIGHT_PUBLIC_URL ?? 'http://127.0.0.1:14383/public/'
const login = `${base}login.html`
const issuer = (process.env.VITE_PUBLIC_OIDC_ISSUER ?? 'https://catalog-auth-test.zheyi.in:31627/realms/jindian-partners').replace(/\/$/, '')
const clientId = process.env.VITE_PUBLIC_OIDC_CLIENT_ID ?? 'jindian-partner-portal'
const mfa = process.env.VITE_PUBLIC_REQUIRE_MFA !== 'false'
const token = 'jindian.public.access_token'
const verifier = 'jindian.public.pkce_verifier'
const state = 'jindian.public.oauth_state'

async function seedCallback(page: Page, pkce = 'mock-verifier') {
  await page.goto(login)
  await page.getByRole('button', { name: '使用合作方账号登录' }).waitFor()
  await page.evaluate(({ token, state, verifier, pkce }) => {
    sessionStorage.setItem(token, 'previous')
    sessionStorage.setItem(state, 'mock-state')
    sessionStorage.setItem(verifier, pkce)
  }, { token, state, verifier, pkce })
}

async function readSession(page: Page) {
  return page.evaluate(keys => keys.map(key => sessionStorage.getItem(key)), [token, state, verifier])
}

test('合作方独立登录页不收集内部账号、密码和动态验证码', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(login)
  await expect(page).toHaveTitle('合作方登录 · 项目公共目录')
  await expect(page).toHaveURL(login)
  await expect(page.getByRole('heading', { name: '项目公共目录' })).toBeVisible()
  await expect(page.locator('input')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '使用合作方账号登录' })).toBeEnabled()
  expect((await page.locator('body').innerText()).includes('动态验证码')).toBe(mfa)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect(await readSession(page)).toEqual([null, null, null])
})

test('S256 授权请求、回调和令牌交换使用相同 state、verifier 和登录地址', async ({ page }) => {
  const redirectUri = process.env.VITE_PUBLIC_OIDC_REDIRECT_URI ?? login
  const protocol = `${issuer}/protocol/openid-connect`
  await page.route(`${protocol}/auth**`, route => route.fulfill({ contentType: 'text/html', body: '<title>mock-keycloak</title>' }))
  await page.goto(login)
  await page.getByRole('button', { name: '使用合作方账号登录' }).click()
  await expect(page).toHaveTitle('mock-keycloak')
  const auth = new URL(page.url()).searchParams
  expect(auth.get('client_id')).toBe(clientId)
  expect(auth.get('redirect_uri')).toBe(redirectUri)
  expect(auth.get('response_type')).toBe('code')
  expect(auth.get('scope')).toBe('openid profile roles')
  expect(auth.get('code_challenge_method')).toBe('S256')
  expect(auth.get('state')).toMatch(/^[A-Za-z0-9_-]{43}$/)
  expect(auth.get('acr_values')).toBe(mfa ? '2' : null)

  let exchange: URLSearchParams | undefined
  await page.route(`${protocol}/token`, async route => {
    expect(route.request().method()).toBe('POST')
    exchange = new URLSearchParams(route.request().postData()!)
    await route.fulfill({ json: { access_token: 'mock-access-token' } })
  })
  await page.route('**/api/public/v1/session', route => {
    expect(route.request().headers().authorization).toBe('Bearer mock-access-token')
    return route.fulfill({ json: { success: true, data: { displayName: '登录测试账号', capabilities: ['PROJECT_SEARCH'] } } })
  })
  await page.goto(`${login}?code=one-use&state=${auth.get('state')}`)
  await expect(page).toHaveURL(`${base}#/projects`)
  await expect(page.getByText('合作方会话：登录测试账号')).toBeVisible()
  expect(exchange?.get('client_id')).toBe(clientId)
  expect(exchange?.get('grant_type')).toBe('authorization_code')
  expect(exchange?.get('code')).toBe('one-use')
  expect(exchange?.get('redirect_uri')).toBe(redirectUri)
  const verifierValue = exchange?.get('code_verifier') ?? ''
  expect(verifierValue).toMatch(/^[A-Za-z0-9_-]{43}$/)
  expect(createHash('sha256').update(verifierValue).digest('base64url')).toBe(auth.get('code_challenge'))
  expect(await readSession(page)).toEqual(['mock-access-token', null, null])
  expect(await page.evaluate(key => localStorage.getItem(key), token)).toBeNull()
})

for (const [query, pkce, message] of [
  ['error=access_denied', 'valid', '合作方登录已取消。'],
  ['error=invalid_request&error_description=redirect_uri', 'valid', '登录回调地址未被允许，请联系管理员检查 Keycloak 配置。'],
  ['code=mock-code&state=wrong-state', 'valid', '登录状态校验失败，请重新登录。'],
  ['code=mock-code&state=mock-state', '', '登录校验信息已过期，请重新登录。'],
] as const) {
  test(`拒绝回调且不请求令牌，显示「${message}」`, async ({ page }) => {
    let requests = 0
    await page.route('**/protocol/openid-connect/token', route => { requests++; return route.abort() })
    await seedCallback(page, pkce)
    await page.goto(`${login}?${query}`)
    await expect(page.getByRole('alert')).toHaveText(message)
    await expect(page.getByRole('button', { name: '使用合作方账号登录' })).toBeEnabled()
    expect(requests).toBe(0)
    expect(await readSession(page)).toEqual([null, null, null])
  })
}

for (const [status, body, message] of [
  [400, '{"error":"invalid_grant"}', '登录授权已失效，请重新登录。'],
  [200, '<html>', '登录响应无法读取，请重新登录。'],
  [200, '{}', '登录响应缺少访问令牌。'],
  [0, '', '登录服务暂时无法连接，请检查网络后重试。'],
] as const) {
  test(`换取令牌失败，显示「${message}」并清空会话`, async ({ page }) => {
    await seedCallback(page)
    await page.route('**/protocol/openid-connect/token', route => status ? route.fulfill({ status, body }) : route.abort())
    await page.goto(`${login}?code=mock-code&state=mock-state`)
    await expect(page.getByRole('alert')).toHaveText(message)
    expect(await readSession(page)).toEqual([null, null, null])
  })
}
