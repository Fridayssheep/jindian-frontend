import { expect, test, type Page } from '@playwright/test'
import { brandContext, brandIdentity } from './helpers/brandBusinessContextFixture'

// These are controlled Mock latency/error tests; they are not real API acceptance.
const identity = (suffix: string) => brandIdentity({
  accountId: `brand-${suffix}`, personId: `person-${suffix}`, displayName: `品牌人员${suffix}`,
  grants: [{ departmentId: `brand-dept-${suffix}`, departmentType: 'BRAND', roleCode: 'BID_STAFF', dataScope: 'DEPARTMENT' }],
})
const context = (suffix: string) => brandContext({
  departmentId: `brand-dept-${suffix}`, departmentName: `品牌部${suffix}`,
  subjectId: `subject-${suffix}`, subjectName: `品牌${suffix}`,
})

async function setup(page: Page) {
  const state = { identity: identity('A'), subject: 'A', identityStatus: 200, contextStatus: 200, contextReads: 0 }
  await page.route('**/api/internal/auth/me', route => route.fulfill({ status: state.identityStatus,
    json: state.identityStatus === 200 ? state.identity : { message: '当前身份核验失败。' } }))
  await page.route('**/api/internal/auth/me/business-contexts', route => {
    state.contextReads++
    return route.fulfill({ status: state.contextStatus, json: state.contextStatus === 200 ? [context(state.subject)] : { message: '当前品牌上下文不可用。' } })
  })
  return state
}
async function switchIdentity(page: Page, suffix: string) {
  await page.evaluate(value => (window as any).brandScopeFixture.setIdentity(value), identity(suffix))
}
async function selectContext(page: Page, suffix: string) {
  await page.evaluate(value => (window as any).brandScopeFixture.selectContext(value), `brand-dept-${suffix}`)
}
async function assertSelectionInvalid(page: Page) {
  await expect(page.getByTestId('brand-selection-invalid')).toHaveText('true')
  await expect(page.getByTestId('brand-admitted')).toHaveText('false')
}
async function assertScope(page: Page, suffix: string) {
  await expect(page.getByTestId('brand-admitted')).toHaveText('true')
  await expect(page.getByTestId('brand-scope')).toHaveText(JSON.stringify([`brand-${suffix}`, `brand-dept-${suffix}`, `subject-${suffix}`, 1, 1, 1]))
  await expect(page.getByTestId('brand-name')).toHaveText(`品牌${suffix}`)
  await expect(page.getByTestId('brand-enabled')).toHaveText('true')
}

test('Mock：同一QueryClient切品牌不会复用Infinity旧主体缓存', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/?scenario=brand-scope'); await assertScope(page, 'A')
  state.subject = 'B'
  await switchIdentity(page, 'B'); await assertSelectionInvalid(page)
  await selectContext(page, 'B'); await assertScope(page, 'B')
  expect(state.contextReads).toBeGreaterThanOrEqual(2)
  const snapshot = await page.evaluate(() => (window as any).brandScopeFixture.snapshot())
  expect(JSON.stringify(snapshot.queryData)).not.toContain('subject-A')
})

test('Mock：延迟旧context不能回填新品牌或残留旧主体缓存', async ({ page }) => {
  await setup(page)
  let release!: () => void, notify!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const started = new Promise<void>(resolve => { notify = resolve })
  let first = true
  await page.route('**/api/internal/auth/me/business-contexts', async route => {
    if (!first) return route.fulfill({ json: [context('B')] })
    first = false; notify(); await gate
    return route.fulfill({ json: [context('A')] }).catch(() => {})
  })
  await page.goto('/?scenario=brand-scope'); await started
  // 初始 A 尚未返回，因此切到 B 时仍是首次单候选自动选择；旧 A 响应不得覆盖 B。
  await switchIdentity(page, 'B'); await assertScope(page, 'B')
  const response = page.waitForResponse(value => new URL(value.url()).pathname === '/api/internal/auth/me/business-contexts')
  release(); await (await response).finished()
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())))
  await assertScope(page, 'B')
  const snapshot = await page.evaluate(() => (window as any).brandScopeFixture.snapshot())
  expect(JSON.stringify(snapshot.queryData)).not.toContain('subject-A')
})

for (const source of ['identity', 'context'] as const) {
  test(`Mock：${source}重新核验失败时即使有旧data也禁用品牌范围`, async ({ page }) => {
    const state = await setup(page)
    await page.goto('/?scenario=brand-scope'); await assertScope(page, 'A')
    if (source === 'identity') state.identityStatus = 403
    else state.contextStatus = 403
    await page.evaluate(value => (window as any).brandScopeFixture[value === 'identity' ? 'refetchIdentity' : 'refetchContext'](), source)
    await expect(page.getByTestId('brand-admitted')).toHaveText('false')
    await expect(page.getByTestId('brand-scope')).toHaveCount(0)
  })
}

test('Mock：logout之后延迟context不得恢复品牌准入或旧缓存', async ({ page }) => {
  await setup(page)
  let release!: () => void, notify!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const started = new Promise<void>(resolve => { notify = resolve })
  await page.route('**/api/internal/auth/me/business-contexts', async route => {
    notify(); await gate
    return route.fulfill({ json: [context('A')] }).catch(() => {})
  })
  await page.goto('/?scenario=brand-scope'); await started
  await page.evaluate(() => window.dispatchEvent(new Event('jindian:internal-session-ended')))
  const response = page.waitForResponse(value => new URL(value.url()).pathname === '/api/internal/auth/me/business-contexts')
  release(); await (await response).finished()
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())))
  await expect(page.getByTestId('brand-admitted')).toHaveText('false')
  await expect(page.getByTestId('brand-scope')).toHaveCount(0)
  expect(JSON.stringify((await page.evaluate(() => (window as any).brandScopeFixture.snapshot())).queryData)).not.toContain('subject-A')
})
