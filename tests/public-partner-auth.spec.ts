import { expect, test, type Page } from '@playwright/test'

const base = process.env.PLAYWRIGHT_PUBLIC_URL ?? 'http://127.0.0.1:14383/public/'
const login = `${base}login.html`
const token = 'jindian.public.access_token'
const session = '**/api/public/v1/session'
const search = '**/api/public/v1/projects/search'
const project = {
  publicId: 'public-1', projectCode: 'JDP**1426', name: '滨江智创产业园一期工程',
  location: '浙江省杭州市滨江区', type: '房屋建筑工程', publishedUpdatedAt: '2026-09-18T10:00:00+08:00',
  internalName: '内部字段不可展示',
}

async function setToken(page: Page) {
  await page.goto(login)
  await page.getByRole('button', { name: '使用合作方账号登录' }).waitFor()
  await page.evaluate(key => sessionStorage.setItem(key, 'mock-access-token'), token)
}

async function mockSession(page: Page, capabilities = ['PROJECT_SEARCH']) {
  await setToken(page)
  await page.route(session, route => {
    expect(route.request().method()).toBe('GET')
    expect(route.request().headers().authorization).toBe('Bearer mock-access-token')
    return route.fulfill({ json: { success: true, data: {
      displayName: '合作方测试账号', organizationName: '合作方测试组织', organizationCode: 'P3-MOCK', capabilities,
    } } })
  })
}

async function query(page: Page, name = '滨江', location = '') {
  await page.getByRole('textbox', { name: '项目名称' }).fill(name)
  await page.getByRole('textbox', { name: '所在地' }).fill(location)
  await page.getByRole('button', { name: '查询', exact: true }).click()
}

test('未登录的目录和合成演示都返回登录页，不向服务提交请求', async ({ page }) => {
  let calls = 0
  await page.route('**/api/public/**', route => { calls++; return route.abort() })
  for (const path of ['', 'projects/', '?mode=demo#/projects']) {
    await page.goto(`${base}${path}`)
    await expect(page).toHaveURL(login)
  }
  expect(calls).toBe(0)
})

test('查询门户支持根路径、hash 和直接项目链接，主动退出后不保留令牌', async ({ page }) => {
  await mockSession(page)
  for (const path of ['', '#/unknown', 'projects/']) {
    await page.goto(`${base}${path}`)
    await expect(page.getByText('合作方会话：合作方测试账号')).toBeVisible()
    await expect(page.getByRole('heading', { name: '项目公共目录' })).toBeVisible()
    await expect(page).toHaveURL(`${base}${path === 'projects/' ? path : '#/projects'}`)
  }
  await page.getByRole('button', { name: '退出登录' }).click()
  await expect(page).toHaveURL(login)
  expect(await page.evaluate(key => sessionStorage.getItem(key), token)).toBeNull()
})

test('会话验证未完成时不展示查询入口，401 后清空会话并返回登录', async ({ page }) => {
  await setToken(page)
  let release!: () => void
  const waiting = new Promise<void>(resolve => { release = resolve })
  await page.route(session, async route => {
    await waiting
    await route.fulfill({ status: 401, json: { message: '已过期' } })
  })
  await page.goto(`${base}#/projects`)
  await expect(page.getByRole('status')).toHaveText('正在验证合作方会话…')
  await expect(page.getByRole('textbox')).toHaveCount(0)
  release()
  await expect(page).toHaveURL(login)
  expect(await page.evaluate(key => sessionStorage.getItem(key), token)).toBeNull()
})

test('缺少 PROJECT_SEARCH 能力时不提供查询入口', async ({ page }) => {
  await mockSession(page, ['PROJECT_CORRECTION_SUBMIT'])
  await page.goto(base)
  await expect(page.getByRole('alert')).toHaveText('当前合作方没有项目查询权限。')
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '退出登录' })).toBeEnabled()
})

test('查询校验、请求正文、授权字段白名单与已生效筛选独立于草稿', async ({ page }) => {
  await mockSession(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const requests: unknown[] = []
  await page.route(search, route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().headers().authorization).toBe('Bearer mock-access-token')
    requests.push(route.request().postDataJSON())
    return route.fulfill({ json: { success: true, data: { items: [project, { ...project, name: '其他项目', projectCode: 'JDPXX1426' }] } } })
  })
  await page.goto(`${base}projects/`)
  await query(page, '  ')
  await expect(page.getByRole('alert')).toHaveText('请输入项目名称或所在地条件后再查询。')
  await query(page, '𠮷', '浙江')
  await expect(page.getByRole('alert')).toHaveText('每个已填写的条件至少输入 2 个字符。')
  expect(requests).toHaveLength(0)
  await query(page, '  滨江 ', ' 浙江 ')
  const table = page.getByRole('table', { name: '合作方项目查询结果' })
  await expect(table.getByRole('columnheader')).toHaveText(['项目标准名称', '脱敏项目编号', '项目所在地', '项目类型', '公开信息更新时间'])
  await expect(table.getByRole('row').nth(1).getByRole('cell')).toHaveText([project.name, project.projectCode, project.location, project.type, project.publishedUpdatedAt])
  await expect(table).toContainText('****')
  expect(await page.locator('body').innerHTML()).not.toMatch(/public-1|内部字段不可展示|JDPXX1426/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.getByRole('textbox', { name: '项目名称' }).fill('未提交的新条件')
  await page.getByRole('button', { name: '清除所在地' }).click()
  await expect(table).toBeVisible()
  expect(requests).toEqual([{ name: '滨江', location: '浙江', page: 1 }, { name: '滨江', page: 1 }])
  await page.getByRole('button', { name: '清除项目名称' }).click()
  await expect(page.getByText('请输入项目名称或所在地开始查询。')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '项目名称' })).toHaveValue('')
  await expect(table).toBeHidden()
  expect(await page.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage)])).toEqual([[], [token]])
})

test('查询期间显示忙碌状态，重置后迟到的结果不会覆盖下一次空结果', async ({ page }) => {
  await mockSession(page)
  let release!: () => void
  const waiting = new Promise<void>(resolve => { release = resolve })
  const started = page.waitForRequest(search)
  const aborted = page.waitForEvent('requestfailed', req => req.url().endsWith('/v1/projects/search'))
  await page.route(search, async route => {
    if (route.request().postDataJSON().name === '滨江') {
      await waiting
      return route.fulfill({ json: { success: true, data: { items: [project] } } })
    }
    expect(route.request().postDataJSON()).toEqual({ page: 1, location: '江苏' })
    return route.fulfill({ json: { success: true, data: { items: [] } } })
  })
  await page.goto(base)
  await query(page)
  await started
  await expect(page.getByRole('status')).toHaveText('正在查询授权范围内的项目…')
  await expect(page.getByRole('button', { name: '查询', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '重置' }).click()
  await expect(page.getByText('请输入项目名称或所在地开始查询。')).toBeVisible()
  await query(page, '', '江苏')
  await expect(page.getByText('没有找到当前合作方可见的已发布项目。')).toBeVisible()
  release()
  await aborted
  await expect(page.getByText(project.name)).toHaveCount(0)
})

test('服务拒绝、业务失败和网络失败均可重试，查询返回 401 时清理令牌', async ({ page }) => {
  await mockSession(page)
  const replies = [403, 200, 0, 401]
  await page.route(search, route => {
    const status = replies.shift()
    return status ? route.fulfill({ status, json: { success: false, message: `查询被拒绝 ${status}`, data: { items: [project] } } }) : route.abort()
  })
  await page.goto(base)
  for (const message of ['查询被拒绝 403', '查询被拒绝 200', '项目查询服务暂时不可用，请稍后重试。']) {
    await query(page)
    await expect(page.getByRole('alert')).toHaveText(message)
    await expect(page.getByText(project.name)).toHaveCount(0)
  }
  await query(page)
  await expect(page).toHaveURL(login)
  expect(await page.evaluate(key => sessionStorage.getItem(key), token)).toBeNull()
})
