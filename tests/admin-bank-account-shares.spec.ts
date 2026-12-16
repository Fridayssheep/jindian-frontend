import { expect, test, type Page } from '@playwright/test'
import { chooseAdminOption } from './helpers/adminControls'
import { adminWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'

const root = 'http://127.0.0.1:5191'
const csrf = 'bank-account-shares-fixture'

type Card = {
  accountReferenceId: string
  subjectId: string
  subjectName: string
  sourceDepartmentId: string | null
  sourceDepartmentName: string | null
  accountName: string
  bankName: string
  maskedAccountNumber: string
  accountAttribute: string
  status: string
}
type Department = { departmentId: string; departmentName: string }
type Share = {
  shareId: string
  accountReferenceId: string
  subjectId: string
  targetDepartmentId: string
  targetDepartmentName: string
  status: 'ACTIVE' | 'INACTIVE'
  version: number
  reason: string
  updatedByAccountId: string
  updatedAt: string
}

const cardOne: Card = {
  accountReferenceId: 'card-one',
  subjectId: 'subject-one',
  subjectName: '合成核算主体',
  sourceDepartmentId: 'department-source',
  sourceDepartmentName: '来源部门甲',
  accountName: '合成基本户',
  bankName: '合成银行',
  maskedAccountNumber: '6222000012345678',
  accountAttribute: 'BASIC',
  status: 'ACTIVE',
}
const cardTwo: Card = {
  accountReferenceId: 'card-two',
  subjectId: 'subject-two',
  subjectName: '合成核算主体二',
  sourceDepartmentId: null,
  sourceDepartmentName: null,
  accountName: '合成一般户',
  bankName: '合成银行二',
  maskedAccountNumber: '6222000087654321',
  accountAttribute: 'GENERAL',
  status: 'ACTIVE',
}

type Fixture = {
  oldConfigurationFails: boolean
  cards: Card[]
  shares: Record<string, Share[]>
  candidates: Record<string, Department[]>
  allowedActions: Record<string, string[]>
  unavailableReasons: Record<string, string | null>
  detailFailures: Record<string, number>
  createConflict: boolean
  detailRequests: string[]
  creates: { cardId: string; body: Record<string, string>; csrf: string }[]
  updates: { cardId: string; shareId: string; body: Record<string, unknown> }[]
}

function shareFor(cardId: string, target: Department, reason: string): Share {
  return {
    shareId: 'share-' + cardId + '-' + target.departmentId,
    accountReferenceId: cardId,
    subjectId: cardId === 'card-one' ? 'subject-one' : 'subject-two',
    targetDepartmentId: target.departmentId,
    targetDepartmentName: target.departmentName,
    status: 'ACTIVE',
    version: 0,
    reason,
    updatedByAccountId: 'admin-bank-shares',
    updatedAt: '2026-11-08T08:30:00Z',
  }
}

async function installRoutes(page: Page, fixture: Fixture) {
  await page.context().addCookies([{ name: 'XSRF-TOKEN', value: csrf, url: root }])
  await page.route('**/api/internal/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const method = request.method()
    const send = (json: unknown, status = 200) => route.fulfill({ status, json })
    if (path.endsWith('/auth/me')) return send({ accountId: 'admin-bank-shares', displayName: '合成管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] })
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/auth/csrf')) return send({ headerName: 'X-XSRF-TOKEN', cookieName: 'XSRF-TOKEN' })
    if (path.endsWith('/accounting-configuration/subjects') && method === 'GET') {
      return fixture.oldConfigurationFails
        ? route.fulfill({ status: 500, json: { message: '旧核算主体接口暂不可用' } })
        : send([])
    }
    if (path.endsWith('/accounting-configuration/department-links') && method === 'GET') {
      return fixture.oldConfigurationFails
        ? route.fulfill({ status: 500, json: { message: '旧部门核算接口暂不可用' } })
        : send([])
    }
    if (path === '/api/internal/admin/finance/bank-accounts' && method === 'GET') return send(fixture.cards)
    const detail = path.match(/^\/api\/internal\/admin\/finance\/bank-accounts\/([^/]+)\/department-shares$/)
    if (detail && method === 'GET') {
      const cardId = decodeURIComponent(detail[1])
      fixture.detailRequests.push(cardId)
      const failure = fixture.detailFailures[cardId]
      if (failure) return route.fulfill({ status: failure, json: { message: failure === 403 ? '当前账号无权查看该银行卡的部门可见范围' : '读取部门可见范围失败' } })
      const card = fixture.cards.find(item => item.accountReferenceId === cardId)
      if (!card) return route.fulfill({ status: 404, json: { message: '银行卡不存在' } })
      return send({
        card,
        shares: fixture.shares[cardId] || [],
        candidates: fixture.candidates[cardId] || [],
        allowedActions: fixture.allowedActions[cardId] || [],
        unavailableReason: fixture.unavailableReasons[cardId] ?? null,
      })
    }
    if (detail && method === 'POST') {
      const cardId = decodeURIComponent(detail[1])
      const body = request.postDataJSON() as { targetDepartmentId: string; reason: string }
      fixture.creates.push({ cardId, body, csrf: request.headers()['x-xsrf-token'] || '' })
      if (fixture.createConflict) return route.fulfill({ status: 409, json: { message: '账户共享已撤销或范围已变化，请刷新账户列表并重新选择银行卡' } })
      const target = (fixture.candidates[cardId] || []).find(item => item.departmentId === body.targetDepartmentId)
      if (!target) return route.fulfill({ status: 422, json: { message: '目标部门不在可共享候选中' } })
      const share = shareFor(cardId, target, body.reason)
      fixture.shares[cardId] = [...(fixture.shares[cardId] || []), share]
      return send(share, 201)
    }
    const update = path.match(/^\/api\/internal\/admin\/finance\/bank-accounts\/([^/]+)\/department-shares\/([^/]+)$/)
    if (update && method === 'PUT') {
      const cardId = decodeURIComponent(update[1])
      const shareId = decodeURIComponent(update[2])
      const body = request.postDataJSON() as { active: boolean; expectedVersion: number; reason: string }
      fixture.updates.push({ cardId, shareId, body })
      const share = (fixture.shares[cardId] || []).find(item => item.shareId === shareId)
      if (!share) return route.fulfill({ status: 404, json: { message: '共享记录不存在' } })
      if (share.version !== body.expectedVersion) return route.fulfill({ status: 409, json: { message: '共享记录版本已变化，请刷新后重试' } })
      share.status = body.active ? 'ACTIVE' : 'INACTIVE'
      share.version = body.expectedVersion + 1
      share.reason = body.reason
      return send(share)
    }
    return send([])
  })
}

function fixture(overrides: Partial<Fixture> = {}): Fixture {
  return {
    oldConfigurationFails: false,
    cards: [cardOne, cardTwo],
    shares: {},
    candidates: {},
    allowedActions: {},
    unavailableReasons: {},
    detailFailures: {},
    createConflict: false,
    detailRequests: [],
    creates: [],
    updates: [],
    ...overrides,
  }
}

const drawer = (page: Page) => page.locator('.el-drawer:visible')

test('核算配置接口报错时仍读取银行卡列表和治理，无候选时禁用新增且不回退全部部门', async ({ page }) => {
  const state = fixture({
    oldConfigurationFails: true,
    unavailableReasons: { 'card-one': '当前核算主体没有可共享的其他关联部门' },
  })
  await installRoutes(page, state)
  await page.goto(root + '/#/master-data/banks')

  await expect(page.getByRole('heading', { name: '银行卡部门可见范围', exact: true })).toBeVisible()
  await expect(page.getByText('合成基本户', { exact: true })).toBeVisible()
  await expect(page.getByText('****5678', { exact: true })).toBeVisible()
  await expect(page.getByText('来源部门甲', { exact: true })).toBeVisible()
  await expect(page.locator('body')).not.toContainText('6222000012345678')
  await expect(page.getByText('旧核算主体接口暂不可用', { exact: true }).first()).toBeVisible()

  const row = page.getByRole('row', { name: /合成基本户/ })
  await row.getByRole('button', { name: '部门可见范围' }).click()
  await expect(drawer(page)).toBeVisible()
  await expect(drawer(page).getByText('当前核算主体没有可共享的其他关联部门', { exact: true })).toBeVisible()
  await expect(drawer(page).getByRole('button', { name: '新增部门可见范围' })).toBeDisabled()
  await expect(drawer(page).getByRole('combobox', { name: '目标部门' })).toBeDisabled()
  expect(state.creates).toEqual([])
})

test('Mock 数据：创建部门可见范围、停用与恢复共享，并携带版本和原因', async ({ page }) => {
  const target = { departmentId: 'department-two', departmentName: '投标二部' }
  const state = fixture({
    candidates: { 'card-one': [target] },
    allowedActions: { 'card-one': ['CREATE_SHARE', 'CHANGE_SHARE_STATUS'] },
    unavailableReasons: { 'card-one': null },
  })
  await installRoutes(page, state)
  await page.goto(root + '/#/master-data/banks')
  await page.getByRole('row', { name: /合成基本户/ }).getByRole('button', { name: '部门可见范围' }).click()

  const panel = drawer(page)
  await chooseAdminOption(panel.getByRole('combobox', { name: '目标部门' }), '投标二部')
  await panel.getByLabel('操作原因').fill('Mock 数据：共享给投标二部')
  await panel.getByRole('button', { name: '新增部门可见范围' }).click()
  await expect(panel.getByText('部门可见范围已新增', { exact: true })).toBeVisible()
  await expect(panel.getByRole('row', { name: /投标二部/ })).toBeVisible()
  expect(state.creates).toHaveLength(1)
  expect(state.creates[0]).toMatchObject({ cardId: 'card-one', body: { targetDepartmentId: 'department-two', reason: 'Mock 数据：共享给投标二部' }, csrf })
  expect(state.shares['card-one'][0].version).toBe(0)

  await panel.getByLabel('操作原因').fill('Mock 数据：停用共享')
  await panel.getByRole('row', { name: /投标二部/ }).getByRole('button', { name: '停用' }).click()
  await expect(panel.getByText('部门可见范围已停用', { exact: true })).toBeVisible()
  expect(state.updates).toHaveLength(1)
  expect(state.updates[0]).toMatchObject({ cardId: 'card-one', shareId: 'share-card-one-department-two', body: { active: false, expectedVersion: 0, reason: 'Mock 数据：停用共享' } })

  await panel.getByLabel('操作原因').fill('Mock 数据：恢复共享')
  await panel.getByRole('row', { name: /投标二部/ }).getByRole('button', { name: '启用' }).click()
  await expect(panel.getByText('部门可见范围已启用', { exact: true })).toBeVisible()
  expect(state.updates).toHaveLength(2)
  expect(state.updates[1]).toMatchObject({ cardId: 'card-one', shareId: 'share-card-one-department-two', body: { active: true, expectedVersion: 1, reason: 'Mock 数据：恢复共享' } })
})

test('共享写入冲突时刷新详情并保留错误提示', async ({ page }) => {
  const target = { departmentId: 'department-two', departmentName: '投标二部' }
  const state = fixture({
    candidates: { 'card-one': [target] },
    allowedActions: { 'card-one': ['CREATE_SHARE'] },
    createConflict: true,
  })
  await installRoutes(page, state)
  await page.goto(root + '/#/master-data/banks')
  await page.getByRole('row', { name: /合成基本户/ }).getByRole('button', { name: '部门可见范围' }).click()

  const panel = drawer(page)
  await chooseAdminOption(panel.getByRole('combobox', { name: '目标部门' }), '投标二部')
  await panel.getByLabel('操作原因').fill('冲突验证原因')
  await panel.getByRole('button', { name: '新增部门可见范围' }).click()
  await expect(panel.getByRole('alert')).toContainText('账户共享已撤销或范围已变化')
  await expect.poll(() => state.detailRequests.length).toBeGreaterThanOrEqual(2)
  await expect(panel.getByRole('alert')).toContainText('账户共享已撤销或范围已变化')
  await expect(panel.getByLabel('操作原因')).toHaveValue('冲突验证原因')
  expect(state.creates).toHaveLength(1)
})

test('切换银行卡遇到 403 时清空旧详情，遮罩关闭并清理编辑原因', async ({ page }) => {
  const target = { departmentId: 'department-one', departmentName: '共享目标一部' }
  const state = fixture({
    shares: { 'card-one': [shareFor('card-one', target, '仅用于第一张卡的详情')] },
    detailFailures: { 'card-two': 403 },
  })
  await installRoutes(page, state)
  await page.goto(root + '/#/master-data/banks')

  await page.getByRole('row', { name: /合成基本户/ }).getByRole('button', { name: '部门可见范围' }).click()
  await expect(drawer(page).getByText('共享目标一部', { exact: true })).toBeVisible()
  await drawer(page).getByLabel('操作原因').fill('切卡后不应保留的原因')
  await page.locator('.el-overlay:visible').click({ position: { x: 2, y: 2 } })
  await expect(page.locator('.el-drawer')).not.toBeVisible()

  await page.getByRole('row', { name: /合成一般户/ }).getByRole('button', { name: '部门可见范围' }).click()
  await expect(drawer(page).getByRole('alert')).toContainText('当前账号无权查看该银行卡的部门可见范围')
  await expect(drawer(page)).not.toContainText('共享目标一部')
  await expect(drawer(page)).not.toContainText('仅用于第一张卡的详情')
  await expect(drawer(page).getByLabel('操作原因')).toHaveCount(0)
  await expect(drawer(page).getByText('****4321', { exact: true })).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText('6222000087654321')
})
