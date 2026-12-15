import { expect, test, type Page } from '@playwright/test'
import { expectCompactActionButton } from './helpers/tableRowActionsAppearance'
import type { operationsDirectoryAdapter } from '../src/portals/operations/services/accountSetManagement'
import { operationsWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'

// HTTP 契约夹具只验证真实入口的请求/页面边界，不冒充 MySQL 或目标环境联调。
const operator = { accountId: 'operations-owner', displayName: '运营负责人', roles: ['BID_STAFF'], grants: [{ roleCode: 'BID_STAFF', dataScope: 'DEPARTMENT', departmentId: 'operations-center', departmentType: 'OPERATIONS_CENTER' }] }
const task = {
  task: { id: 'real-task', code: 'YJ-20261101-001', projectId: 'project', responsibleAccountId: operator.accountId, status: 'OPEN', financeCloseStatus: 'OPEN', version: 3 },
  name: '后端返回的工程监理', project: { id: 'project', name: '接口工程', ready: true, parties: [{ projectPartyId: 'party', role: 'BRAND_COMPANY', sourceId: 'brand', name: '接口品牌' }] },
  nodes: [{ id: 'bond-task', code: 'YJ-001-01', primaryTaskId: 'real-task', type: 'SUPERVISION_PERFORMANCE_BOND_PAYMENT', name: '委托品牌付履约保证金', status: 'IN_PROGRESS', version: 2 }],
  agreementStatus: 'NOT_CONFIGURED', allowedActions: ['READ', 'READ_PAYMENT_REQUESTS'],
}
const initialPayment = {
  id: 'payment', kind: 'PAYMENT', taskId: 'bond-task', projectId: 'project', status: 'AWAITING_PAYMENT', executionRole: 'DELEGATED_PAYMENT',
  requestedAmount: 12345.67, actualAmount: null, counterpartyName: '接口品牌', applicantName: '原投标主管', accountName: null, bankName: null, maskedAccountNumber: null,
  details: { supervisionScenarioCode: 'SUPERVISION_PERFORMANCE_BOND_DELEGATED_V1' }, version: 5, allowedActions: ['EXTERNAL_PAYMENT_COMPLETE'],
}
async function setup(page: Page, options: { anonymous?: boolean; otherOwner?: boolean; readPaymentRequests?: boolean; noAction?: boolean; forbidden?: boolean; documentStatus?: number; documents?: unknown[] } = {}) {
  let authenticated = !options.anonymous
  let payment = structuredClone(initialPayment)
  if (options.noAction) payment.allowedActions = []
  const snapshot = structuredClone(task)
  if (options.otherOwner) snapshot.task.responsibleAccountId = 'someone-else'
  const canReadPaymentRequests = options.readPaymentRequests ?? !options.otherOwner
  snapshot.allowedActions = canReadPaymentRequests ? ['READ', 'READ_PAYMENT_REQUESTS'] : ['READ']
  const requests: Array<{ method: string; path: string; search: string; body: unknown }> = []
  const completionBodies: Array<{ version: number; completionKey: string }> = []
  await page.context().addCookies([{ name: 'XSRF-TOKEN', value: 'contract-csrf', url: 'http://127.0.0.1' }])
  await page.route('**/api/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname
    requests.push({ method: request.method(), path, search: url.search, body: request.postData() ? request.postDataJSON() : null })
    if (path.endsWith('/auth/csrf')) return route.fulfill({ json: { cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' } })
    if (path.endsWith('/auth/login')) {
      expect(request.headers()['x-xsrf-token']).toBe('contract-csrf')
      authenticated = true
      return route.fulfill({ json: operator })
    }
    if (path.endsWith('/auth/logout')) { authenticated = false; return route.fulfill({ status: 204 }) }
    if (!authenticated) return route.fulfill({ status: 401, json: { code: 'AUTHENTICATION_REQUIRED', message: '请重新登录。' } })
    if (path === '/api/internal/foundation/projects/project/owner') return route.fulfill({ json: { resolutionStatus: 'UNLINKED', source: { projectId: 'project', primaryTaskId: 'source-primary', submissionId: null, directoryId: null, contactId: null, nameSnapshot: '历史业主', contactNameSnapshot: '来源联系人', contactDetailSnapshot: '13800000000' }, currentUnit: null, currentContacts: [] } })
    if (path.endsWith('/auth/me')) return route.fulfill({ json: operator })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: operationsWorkspaceCapabilities(true) })
    if (path === '/api/internal/supervision/tasks') {
      if (options.forbidden) return route.fulfill({ status: 403, json: { code: 'FORBIDDEN', message: '当前账号不能读取监理任务。' } })
      return route.fulfill({ json: { items: [snapshot], page: Number(url.searchParams.get('page')), pageSize: 20, total: 41 } })
    }
    if (path === '/api/internal/supervision/tasks/real-task') return route.fulfill({ json: snapshot })
    if (path.endsWith('/participants')) return route.fulfill({ json: { projectVersion: 3, primaryTaskVersion: 3, items: [{ roleCode: 'BRAND_COMPANY', roleName: '品牌公司', name: '接口品牌', resolutionStatus: 'RESOLVED', allowedActions: [], unavailableReason: '当前角色只读' }] } })
    if (path === '/api/internal/finance/task-context/bond-task') return route.fulfill({ json: { taskId: 'bond-task', records: [payment], ledger: { obligations: payment.status === 'COMPLETED' ? [{ id: 'obligation', counterpartyId: 'brand', direction: 'OUTFLOW', amount: 12345.67, remainingAmount: 12345.67, state: 'OPEN' }] : [] } } })
    if (path === '/api/internal/finance/payment-requests/payment') return route.fulfill({ json: payment })
    if (path.endsWith('/payment/document-evidence')) return route.fulfill({ status: options.documentStatus ?? 200, json: options.documentStatus ? { message: '文件柜凭证读取失败，请重试。' } : options.documents ?? [] })
    if (path.endsWith('/document-versions/verified-payment-proof/content')) return route.fulfill({ body: 'synthetic file', contentType: 'application/pdf' })
    if (path.endsWith('/payment/external-complete')) {
      expect(request.headers()['x-xsrf-token']).toBe('contract-csrf')
      completionBodies.push(request.postDataJSON())
      payment = { ...payment, status: 'COMPLETED', version: 6, allowedActions: [] }
      snapshot.nodes[0].status = 'COMPLETED'
      return route.fulfill({ json: payment })
    }
    return route.fulfill({ status: 404, json: { message: '契约未覆盖的接口。' } })
  })
  return { requests, completionBodies, setPayment: (next: typeof payment) => { payment = next }, setAnonymous: () => { authenticated = false } }
}
async function openPayment(page: Page) {
  await page.goto('/#/supervision/real-task')
  await expect(page.getByRole('heading', { name: task.name })).toBeVisible()
  const manageOwner = page.getByRole('link', { name: '管理本任务公共业主资料（新标签页）', exact: true })
  await expectCompactActionButton(manageOwner)
  await expect(manageOwner).toHaveAttribute('target', '_blank')
  await expect(manageOwner).toHaveAttribute('href', '#/account-sets?section=OWNER&taskId=real-task')
  await expectCompactActionButton(page.getByRole('button', { name: '查看代付申请', exact: true }))
  await page.getByRole('button', { name: '查看代付申请' }).click()
  await expect(page.getByRole('dialog')).toContainText('12,345.67')
}

test('运营代付申请只读取授权的精确文档版本，凭证使用原生下载地址', async ({ page }) => {
  const filename = '运营版本凭证.pdf'
  const contentUrl = '/api/internal/document-versions/version-locked/content'
  const state = await setup(page, { documents: [{ attachmentId: 'document-proof', documentId: 'document-1', documentVersionId: 'version-locked', originalFilename: filename, attachmentType: 'PAYMENT_PROOF', contentUrl }] })
  await openPayment(page)
  const dialog = page.getByRole('dialog')
  const evidence = dialog.getByRole('list', { name: '文件柜版本凭证' })
  const link = evidence.getByRole('link', { name: filename, exact: true })
  await expect(link).toHaveAttribute('href', contentUrl)
  await expect(link).toHaveAttribute('download', filename)
  await expect(evidence.getByRole('link')).toHaveCount(1)
  expect(state.requests).toContainEqual({ method: 'GET', path: '/api/internal/finance/payment-requests/payment/document-evidence', search: '', body: null })
  expect(state.requests.some(request => request.path.includes('/attachments'))).toBe(false)
  expect(state.completionBodies).toEqual([])
})

test('运营文档证据读取失败时显示真实错误并阻断代付确认', async ({ page }) => {
  const state = await setup(page, { documentStatus: 503 })
  await openPayment(page)
  await expect(page.getByText('文件柜凭证读取失败，请重试。', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '确认品牌代付完成', exact: true })).toBeDisabled()
  expect(state.completionBodies).toEqual([])
})

test('真实工作区匿名只核验会话，回到可登录的独立登录壳', async ({ page }) => {
  const state = await setup(page, { anonymous: true })
  await page.goto('/#/supervision')
  await expect(page).toHaveURL(/\/login.html$/)
  await expect(page.getByLabel('内部账号')).toBeEnabled()
  expect(state.requests.every(row => row.path === '/api/internal/auth/me')).toBe(true)
})

test('真实运营登录与退出复用会话和CSRF，不提交门户或组织选择', async ({ page }) => {
  const state = await setup(page, { anonymous: true })
  await page.goto('/login.html')
  await page.getByLabel('内部账号').fill('synthetic-operations')
  await page.getByLabel('密码', { exact: true }).fill('synthetic-password')
  await page.getByRole('button', { name: '登录并进入运营中心门户' }).click()
  await expect(page.getByText(task.name, { exact: true })).toBeVisible()
  expect(state.requests.find(row => row.path.endsWith('/auth/login'))?.body).toEqual({ username: 'synthetic-operations', password: 'synthetic-password' })
  await page.getByRole('button', { name: '管理账号' }).click()
  await page.getByRole('menuitem', { name: '退出登录' }).click()
  await expect(page).toHaveURL(/\/login.html$/)
})

test('真实任务列表请求后端筛选分页，详情不显示Mock创建或开票动作', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/#/supervision')
  await expect(page.getByText(task.name, { exact: true })).toBeVisible()
  await expectCompactActionButton(page.getByRole('button', { name: '查看任务', exact: true }))
  await page.screenshot({ path: 'test-results/ui-review/button-operations-tasks.png', fullPage: true })
  await page.getByRole('textbox', { name: '关键词', exact: true }).fill('接口工程')
  await page.getByRole('button', { name: '查询', exact: true }).click()
  await expect.poll(() => state.requests.some(row => row.search.includes('keyword=%E6%8E%A5%E5%8F%A3%E5%B7%A5%E7%A8%8B'))).toBe(true)
  await page.getByRole('button', { name: '下一页' }).click()
  await expect.poll(() => state.requests.some(row => row.search.includes('page=2'))).toBe(true)
  await page.getByRole('button', { name: '查看任务', exact: true }).click()
  await expect(page.getByRole('heading', { name: task.name })).toBeVisible()
  await expect(page.getByRole('button', { name: /新建监理任务|模拟|新增开票/ })).toHaveCount(0)
  const owner = page.getByTestId('project-owner-details')
  await expect(owner.getByTestId('owner-current')).toContainText('尚未关联公共目录，可先查看来源业务快照。')
  await expect(owner.getByTestId('owner-source')).toContainText('历史业主')
  await expect(owner.getByTestId('owner-source')).toContainText('来源联系人')
  await expect(owner).toContainText('公共目录展示最新资料；来源快照保留当时信息，不随目录修改。')
  await expect(page.getByText('尚未配置', { exact: true })).toBeVisible()
  await expect(page.getByText('未结案', { exact: true })).toBeVisible()
  expect(state.requests.every(row => row.method === 'GET')).toBe(true)
})

test('无权限和服务不可用都保持真实错误，不返回合成案例', async ({ page }) => {
  const state = await setup(page, { forbidden: true })
  await page.goto('/#/supervision')
  await expect(page.getByText('当前账号不能读取监理任务。')).toBeVisible()
  await expect(page.getByText('市政工程监理 · 阶段结算示例')).toHaveCount(0)
  await page.route('**/api/internal/supervision/tasks?*', route => route.fulfill({ status: 503, json: { message: '监理查询暂不可用。' } }))
  await page.getByRole('button', { name: '重试', exact: true }).click()
  await expect(page.getByText('监理查询暂不可用。')).toBeVisible()
  expect(state.completionBodies).toEqual([])
})

test('当前负责人按允许动作确认真实代付，刷新任务与往来，不自行结束一级任务', async ({ page }) => {
  const filename = '代付凭证.pdf'
  const contentUrl = '/api/internal/document-versions/verified-payment-proof/content'
  const state = await setup(page, { documents: [{
    attachmentId: 'confirmed-payment-proof',
    documentId: 'payment-document',
    documentVersionId: 'verified-payment-proof',
    originalFilename: filename,
    attachmentType: 'PAYMENT_PROOF',
    contentUrl,
  }] })
  await openPayment(page)
  const dialog = page.getByRole('dialog')
  const complete = dialog.getByRole('button', { name: '确认品牌代付完成' })
  await expect(complete).toBeEnabled()
  await expect(dialog.locator('.el-form-item.is-error')).toHaveCount(0)
  await expect(dialog.getByText('完成依据与说明', { exact: false })).toHaveCount(0)
  expect(state.completionBodies).toEqual([])
  const download = dialog.getByRole('link', { name: filename })
  await expect(download).toHaveAttribute('href', contentUrl)
  const downloaded = page.waitForEvent('download')
  await download.click()
  expect((await downloaded).suggestedFilename()).toBe(filename)
  await dialog.getByRole('button', { name: '确认品牌代付完成' }).click()
  await expect(dialog).toBeHidden()
  expect(state.completionBodies).toEqual([{ version: 5, completionKey: expect.any(String) }])
  await expect(page.getByRole('row').filter({ hasText: 'YJ-001-01' })).toContainText('已完成')
  await expect(page.getByRole('row').filter({ hasText: '应付' })).toContainText('12,345.67')
  await expect(page.getByText('进行中', { exact: true })).toBeVisible()
  await expect(page.getByText('未结案', { exact: true })).toBeVisible()
  const writes = state.requests.filter(row => row.method !== 'GET')
  expect(writes.map(row => row.path)).toEqual(['/api/internal/finance/payment-requests/payment/external-complete'])
})

test('没有服务端允许动作时不显示确认按钮', async ({ page }) => {
  await setup(page, { noAction: true })
  await openPayment(page)
  await expect(page.getByRole('button', { name: '确认品牌代付完成' })).toHaveCount(0)
})

test('仅有品牌授权的会话不渲染运营业务或请求任务', async ({ page }) => {
  const state = await setup(page)
  await page.route('**/api/internal/auth/me', route => route.fulfill({ json: {
    ...operator,
    roles: ['BID_STAFF'],
    grants: [{ roleCode: 'BID_STAFF', dataScope: 'DEPARTMENT', departmentId: 'brand-center', departmentType: 'BRAND' }],
  } }))
  await page.route('**/api/internal/auth/me/workspace-capabilities', route => route.fulfill({ json: operationsWorkspaceCapabilities(false) }))
  await page.goto('/#/supervision')
  await expect(page.getByText('当前账号没有有效的运营中心授权，请退出后使用对应账号登录。')).toBeVisible()
  expect(state.requests.some(row => row.path.includes('/supervision/'))).toBe(false)
})

test('退役角色码不再阻断有效的运营中心授权', async ({ page }) => {
  await setup(page)
  await page.route('**/api/internal/auth/me', route => route.fulfill({ json: { ...operator, roles: [...operator.roles, 'BRAND_OPERATOR'] } }))
  await page.goto('/#/supervision')
  await expect(page.getByText(task.name, { exact: true })).toBeVisible()
  await expect(page.getByText('当前账号没有有效的运营中心授权，请退出后使用对应账号登录。')).toHaveCount(0)
})

test('其他运营人员只读任务，不尝试读取负责人财务', async ({ page }) => {
  const state = await setup(page, { otherOwner: true })
  await page.goto('/#/supervision/real-task')
  await expect(page.getByText('代付财务记录仅向当前监理任务负责人开放。')).toBeVisible()
  expect(state.requests.some(row => row.path.includes('/finance/'))).toBe(false)
})

test('提交前重新读取权限及版本，过期窗口不发完成命令', async ({ page }) => {
  const state = await setup(page)
  await openPayment(page)
  state.setPayment({ ...initialPayment, version: 6 })
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '确认品牌代付完成' }).click()
  await expect(dialog).toContainText('申请版本已变化')
  expect(state.completionBodies).toEqual([])
})

test('提交前权限被收回则拒绝写入', async ({ page }) => {
  const state = await setup(page)
  await openPayment(page)
  state.setPayment({ ...initialPayment, allowedActions: [] })
  await page.getByRole('button', { name: '确认品牌代付完成' }).click()
  await expect(page.getByRole('dialog')).toContainText('当前申请不允许确认代付')
  expect(state.completionBodies).toEqual([])
})

test('完成命令失败保留请求键，手动重试不覆盖金额账户', async ({ page }) => {
  await setup(page)
  const attempts: unknown[] = []
  await page.route('**/payment/external-complete', route => {
    attempts.push(route.request().postDataJSON())
    return route.fulfill({ status: 409, json: { message: '负责人信息已更新，请重新核对。' } })
  })
  await openPayment(page)
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '确认品牌代付完成' }).click()
  await expect(dialog).toContainText('负责人信息已更新')
  await expect(dialog.getByRole('button', { name: '确认品牌代付完成' })).toBeEnabled()
  await dialog.getByRole('button', { name: '确认品牌代付完成' }).click()
  await expect.poll(() => attempts.length).toBe(2)
  expect(attempts[0]).toEqual(attempts[1])
  expect(Object.keys(attempts[0] as object).sort()).toEqual(['completionKey', 'version'])
})

test('会话失效清除受保护工作区并返回登录，不继续展示旧数据', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/#/supervision/real-task')
  await expect(page.getByRole('heading', { name: task.name })).toBeVisible()
  state.setAnonymous()
  await page.getByRole('button', { name: '刷新详情' }).click()
  await expect(page).toHaveURL(/\/login.html$/)
  await expect(page.getByText(task.name, { exact: true })).toHaveCount(0)
})

test('详情按实际关联排除其他项目请款，窄屏可查看真实工作区', async ({ page }) => {
  const state = await setup(page)
  state.setPayment({ ...initialPayment, projectId: 'another-project' })
  await page.goto('/#/supervision/real-task')
  await expect(page.getByText('该任务暂无可查看的品牌代付申请，请由原投标主管核对请款进度。')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/operations/real-detail-mobile.png', fullPage: true })
})


test('唯一超级管理员角色可读取他人负责的监理财务，办理按钮仍取服务端允许动作', async ({ page }) => {
  const state = await setup(page, { otherOwner: true, readPaymentRequests: true })
  await page.route('**/api/internal/auth/me', route => route.fulfill({ json: {
    accountId: 'administrator', displayName: '超级管理员', roles: ['SYSTEM_ADMIN'],
    grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL', departmentId: null }],
  } }))
  await openPayment(page)
  await expect(page.getByRole('button', { name: '确认品牌代付完成' })).toBeVisible()
  expect(state.requests.some(row => row.path.includes('/finance/'))).toBe(true)
})

test('监理详情代付列表加载严格以服务端 READ_PAYMENT_REQUESTS 动作为准，不以客户端超管或负责人字段猜测', async ({ page }) => {
  const deniedState = await setup(page, { otherOwner: false, readPaymentRequests: false })
  await page.route('**/api/internal/auth/me', route => route.fulfill({ json: {
    ...operator,
    roles: ['SYSTEM_ADMIN'],
    grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL', departmentId: null }],
  } }))
  await page.goto('/#/supervision/real-task')
  await expect(page.getByRole('heading', { name: task.name })).toBeVisible()
  await expect(page.getByText('代付财务记录仅向当前监理任务负责人开放。')).toBeVisible()
  expect(deniedState.requests.some(row => row.path.includes('/finance/'))).toBe(false)

  const allowedState = await setup(page, { otherOwner: true, readPaymentRequests: true })
  await page.route('**/api/internal/auth/me', route => route.fulfill({ json: operator }))
  await page.reload()
  await expect(page.getByRole('button', { name: '查看代付申请', exact: true })).toBeVisible()
  expect(allowedState.requests.some(row => row.path === '/api/internal/finance/task-context/bond-task')).toBe(true)
})

test('运营业主银行卡按已授权任务部门发送完整维护请求，品牌卡使用品牌路由', { tag: '@source' }, async ({ page }) => {
  await setup(page)
  await page.route('**/supervision/tasks/real-task', route => route.fulfill({
    json: { ...task, task: { ...task.task, departmentId: 'task-department' } },
  }))
  const returnedCard = { accountReferenceId: 'card/1', subjectId: 'owner-subject', departmentId: 'task-department', accountName: '业主账户', bankName: '开户行', maskedAccountNumber: '****5678', accountAttribute: 'BASIC', accountHolder: null, status: 'ACTIVE', version: 7 }
  const directory = { partyKind: 'OWNER', partyId: 'owner/1', financeSubjectId: 'owner-subject', financeSubjectMapped: true, accounts: [returnedCard] }
  const requests: Array<{ method: string; path: string; query: Record<string, string>; body: unknown }> = []
  await page.route('**/finance/counterparty-bank-accounts/**', route => {
    const request = route.request(), url = new URL(request.url())
    requests.push({ method: request.method(), path: url.pathname, query: Object.fromEntries(url.searchParams), body: request.postDataJSON() })
    if (/\/(?:status|delete)$/.test(url.pathname)) return route.fulfill({ status: 204 })
    if (url.pathname.includes('/AGENT/')) return route.fulfill({ json: { accounts: [] } })
    return route.fulfill({ json: request.method() === 'GET' ? directory : { ...returnedCard, version: request.method() === 'POST' ? 0 : 8 } })
  })
  await page.goto('/#/supervision')
  const results = await page.evaluate(async () => {
    const path = '/src/portals/operations/services/accountSetManagement.ts'
    const module: { operationsDirectoryAdapter: typeof operationsDirectoryAdapter } = await import(path)
    const adapter = module.operationsDirectoryAdapter('real-task')
    const { scope } = await adapter.resolveScope()
    const departmentId = scope?.departmentId || ''
    const fields = { departmentId, accountName: '业主账户', bankName: '开户行', maskedAccountNumber: '12345678', accountAttribute: 'BASIC' }
    const card = { ...fields, departmentId: 'old-card-department', accountReferenceId: 'card/1', status: 'ACTIVE', version: 7 }
    const listed = await adapter.listPartyBankAccounts('OWNER', 'owner/1', departmentId, 'ALL')
    const created = await adapter.savePartyBankAccount('OWNER', 'owner/1', fields, null)
    const updated = await adapter.savePartyBankAccount('OWNER', 'owner/1', { ...fields, maskedAccountNumber: '' }, card)
    await adapter.setPartyBankAccountStatus('OWNER', 'owner/1', card, false, departmentId)
    await adapter.setPartyBankAccountStatus('OWNER', 'owner/1', { ...card, status: 'INACTIVE', version: 8 }, true, departmentId)
    await adapter.deletePartyBankAccount('OWNER', 'owner/1', { ...card, version: 9 }, '资料录入重复', departmentId)
    await adapter.listPartyBankAccounts('AGENT', 'brand/2', departmentId, 'ACTIVE')
    return { listed, created, updated }
  })
  const owner = '/api/internal/finance/counterparty-bank-accounts/OWNER/owner%2F1'
  const card = `${owner}/card%2F1`
  const fields = { departmentId: 'task-department', accountName: '业主账户', bankName: '开户行', maskedAccountNumber: '12345678' }
  expect(requests).toEqual([
    { method: 'GET', path: owner, query: { departmentId: 'task-department', status: 'ALL' }, body: null },
    { method: 'POST', path: owner, query: {}, body: { account: fields } },
    { method: 'PUT', path: card, query: {}, body: { account: { ...fields, maskedAccountNumber: '' }, expectedVersion: 7 } },
    { method: 'PUT', path: `${card}/status`, query: {}, body: { departmentId: 'task-department', expectedVersion: 7, active: false } },
    { method: 'PUT', path: `${card}/status`, query: {}, body: { departmentId: 'task-department', expectedVersion: 8, active: true } },
    { method: 'POST', path: `${card}/delete`, query: {}, body: { departmentId: 'task-department', expectedVersion: 9, reason: '资料录入重复' } },
    { method: 'GET', path: '/api/internal/finance/counterparty-bank-accounts/AGENT/brand%2F2', query: { status: 'ACTIVE' }, body: null },
  ])
  expect(results).toEqual({ listed: directory, created: { ...returnedCard, version: 0 }, updated: { ...returnedCard, version: 8 } })
})

test('运营业主银行卡保留服务端拒绝，多部门无任务时不能借银行卡来源办理', { tag: '@source' }, async ({ page }) => {
  await setup(page)
  const paths: string[] = []
  await page.route('**/finance/counterparty-bank-accounts/**', route => {
    const url = new URL(route.request().url())
    paths.push(url.pathname)
    return url.pathname.includes('/OWNER/')
      ? route.fulfill({ status: 403, json: { message: '当前运营身份不能维护业主银行卡' } })
      : route.fulfill({ json: { accounts: [] } })
  })
  await page.goto('/#/supervision')
  const error = await page.evaluate(async () => {
    const path = '/src/portals/operations/services/accountSetManagement.ts'
    const module: { operationsDirectoryAdapter: typeof operationsDirectoryAdapter } = await import(path)
    const adapter = module.operationsDirectoryAdapter('')
    const { scope } = await adapter.resolveScope()
    try { await adapter.listPartyBankAccounts('OWNER', 'owner-1', scope?.departmentId || '', 'ALL') }
    catch (failure) { return { status: (failure as { status: number }).status, message: (failure as Error).message } }
    return null
  })
  expect(error).toEqual({ status: 403, message: '当前运营身份不能维护业主银行卡' })
  await page.route('**/auth/me', route => route.fulfill({ json: {
    ...operator, grants: [...operator.grants, { ...operator.grants[0], departmentId: 'second-department' }],
  } }))
  const result = await page.evaluate(async () => {
    const path = '/src/portals/operations/services/accountSetManagement.ts'
    const module: { operationsDirectoryAdapter: typeof operationsDirectoryAdapter } = await import(path)
    const adapter = module.operationsDirectoryAdapter('')
    const card = { departmentId: 'operations-center', accountReferenceId: 'stale-card', accountName: '', maskedAccountNumber: '', bankName: '', status: 'ACTIVE', version: 2 }
    const { scope } = await adapter.resolveScope()
    try { await adapter.deletePartyBankAccount('OWNER', 'owner-1', card, '重复', scope?.departmentId || '') }
    catch (failure) { return (failure as Error).message }
    return ''
  })
  expect(result).toContain('部门')
  expect(paths).toEqual(['/api/internal/finance/counterparty-bank-accounts/OWNER/owner-1'])
})
