import { chooseAdminOption, expectAdminSelection } from './helpers/adminControls'
import { expect, test } from '@playwright/test'
import { adminWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'

const root = 'http://127.0.0.1:5191'
const admin = { accountId: 'admin', displayName: '合成管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] }
const brandSubject = { financeSubjectId: 'agent-existing', code: 'AGENT_A', name: '合成品牌公司', type: 'AGENT', status: 'ACTIVE', version: 1, source: '合成验证档案' }

test('部门列表可搜索和筛选，新建抽屉关闭后不保留已取消输入', async ({ page }) => {
  const departments = [
    { departmentId: 'd1', departmentCode: 'BID_ONE', departmentName: '合成投标一部', departmentType: 'BID', financeSubjectId: 's1', version: 1 },
    { departmentId: 'd2', departmentCode: 'OPS_ONE', departmentName: '合成运营中心', departmentType: 'OPERATIONS_CENTER', financeSubjectId: 's2', version: 1 },
  ]
  const writes: string[] = []
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (request.method() !== 'GET') writes.push(path)
    if (path.endsWith('/auth/me')) return route.fulfill({ json: admin })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities() })
    if (path.endsWith('/environment')) return route.fulfill({ json: { database: '合成隔离环境' } })
    if (path.endsWith('/departments')) return route.fulfill({ json: departments })
    return route.fulfill({ json: [] })
  })
  await page.goto(root + '/#/organization/departments')
  await expect(page.getByLabel('新部门名称')).toHaveCount(0)
  await page.getByRole('textbox', { name: '搜索部门', exact: true }).fill('投标一部')
  await expect(page.getByRole('cell').filter({ hasText: '合成投标一部' })).toBeVisible()
  await expect(page.getByRole('cell').filter({ hasText: '合成运营中心' })).toHaveCount(0)
  await page.getByRole('textbox', { name: '搜索部门', exact: true }).fill('')
  await chooseAdminOption(page.getByRole('combobox', { name: '筛选部门类型', exact: true }), '运营中心')
  await expect(page.getByRole('cell').filter({ hasText: '合成运营中心' })).toBeVisible()
  await expect(page.getByRole('cell').filter({ hasText: '合成投标一部' })).toHaveCount(0)
  await page.getByRole('button', { name: '新建部门', exact: true }).click()
  await page.getByLabel('新部门名称').fill('已取消的部门')
  await page.getByRole('dialog', { name: '新建部门', exact: true }).press('Escape')
  await expect(page.getByRole('dialog', { name: '新建部门', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '新建部门', exact: true }).click()
  await expect(page.getByLabel('新部门名称')).toHaveValue('')
  expect(writes).toEqual([])
})

test('品牌部可显式采用已有品牌公司主体并单独修改部门名称', async ({ page }) => {
  let department: Record<string, unknown> | undefined
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: admin })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities() })
    if (path.endsWith('/environment')) return route.fulfill({ json: { database: '合成隔离环境' } })
    if (path.endsWith('/accounting-configuration/subjects')) return route.fulfill({ json: [brandSubject] })
    if (path.endsWith('/departments') && request.method() === 'POST') {
      expect(request.postDataJSON()).toMatchObject({ name: '合成品牌部', departmentType: 'BRAND', financeSubjectId: 'agent-existing' })
      department = { departmentId: 'brand', departmentCode: 'BM_BRAND', departmentName: '合成品牌部', departmentType: 'BRAND', version: 0, financeSubjectId: 'agent-existing' }
      return route.fulfill({ status: 201, json: department })
    }
    if (path.endsWith('/departments/brand') && request.method() === 'PATCH') {
      expect(request.postDataJSON()).toEqual({ name: '合成品牌二部', departmentType: 'BRAND', expectedVersion: 0 })
      department = { ...department, departmentName: '合成品牌二部', version: 1 }
      return route.fulfill({ json: department })
    }
    if (path.endsWith('/departments')) return route.fulfill({ json: department ? [department] : [] })
    return route.fulfill({ json: [] })
  })
  await page.goto(root + '/#/organization/departments')
  await expect(page.getByLabel('新部门名称')).toHaveCount(0)
  await page.getByRole('button', { name: '新建部门', exact: true }).click()
  await page.getByLabel('新部门名称').fill('合成品牌部')
  await chooseAdminOption(page.getByRole('combobox', { name: '部门类型', exact: true }), '品牌部')
  await expect(page.getByRole('combobox', { name: '采用已有品牌公司主体', exact: true })).toBeVisible()
  await chooseAdminOption(page.getByRole('combobox', { name: '采用已有品牌公司主体', exact: true }), /合成品牌公司/)
  await page.getByRole('button', { name: '建立部门', exact: true }).click()
  await expect(page.getByRole('cell', { name: /合成品牌公司/ })).toBeVisible()
  await expect(page.getByRole('cell').filter({ hasText: '品牌公司主体' })).toBeVisible()
  await page.getByRole('button', { name: '编辑部门', exact: true }).click()
  await expectAdminSelection(page.getByRole('combobox', { name: '修改部门类型', exact: true }), '品牌部')
  await page.getByLabel('部门名称', { exact: true }).fill('合成品牌二部')
  await page.getByRole('button', { name: '保存部门资料', exact: true }).click()
  await expect(page.getByRole('cell').filter({ hasText: '合成品牌二部' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: '部门资料已保存' })).toBeVisible()
})

test('品牌部留空时由后端同事务建立品牌公司主体，不另调内部主体入口', async ({ page }) => {
  const writes: string[] = []
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (request.method() !== 'GET') writes.push(path)
    if (path.endsWith('/auth/me')) return route.fulfill({ json: admin })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities() })
    if (path.endsWith('/environment')) return route.fulfill({ json: { database: '合成隔离环境' } })
    if (path.endsWith('/accounting-configuration/subjects')) return route.fulfill({ json: [brandSubject] })
    if (path.endsWith('/departments') && request.method() === 'POST') {
      const input = request.postDataJSON()
      expect(input).toMatchObject({ name: '全新品牌部', departmentType: 'BRAND' })
      expect(input.financeSubjectId).toBeUndefined()
      return route.fulfill({ status: 201, json: { departmentId: 'brand-new', departmentCode: 'BRAND_NEW', departmentName: '全新品牌部', departmentType: 'BRAND', version: 0, financeSubjectId: 'agent-created' } })
    }
    if (path.endsWith('/departments')) return route.fulfill({ json: [] })
    return route.fulfill({ json: [] })
  })
  await page.goto(root + '/#/organization/departments')
  await page.getByRole('button', { name: '新建部门', exact: true }).click()
  await page.getByLabel('新部门名称').fill('全新品牌部')
  await chooseAdminOption(page.getByRole('combobox', { name: '部门类型', exact: true }), '品牌部')
  await page.getByRole('button', { name: '建立部门', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '品牌部门及品牌公司核算主体已建立' })).toBeVisible()
  expect(writes).toEqual(['/api/internal/admin/departments'])
})

test('部门与独立核算一次建立，丢失响应使用相同请求键恢复', async ({ page }) => {
  const requests: Array<Record<string, unknown>> = []
  let department: Record<string, unknown> | undefined
  await page.route('**/api/internal/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: admin })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities() })
    if (path.endsWith('/environment')) return route.fulfill({ json: { database: '合成隔离环境' } })
    if (path.endsWith('/departments') && request.method() === 'POST') {
      const input = request.postDataJSON()
      expect(input).toMatchObject({ name: '合成第三投标部', departmentType: 'BID' })
      expect(input.requestKey).toMatch(/^[a-f0-9-]{36}$/)
      requests.push(input)
      department = { departmentId: 'new', departmentCode: 'BM3', departmentName: input.name, departmentType: input.departmentType, version: 0, financeSubjectId: 'independent' }
      if (requests.length === 1) return route.abort('failed')
      return route.fulfill({ status: 201, json: department })
    }
    if (path.endsWith('/departments')) return route.fulfill({ json: department ? [department] : [] })
    if (path.endsWith('/placement') || path.endsWith('/organization-subjects')) throw new Error('不得调用旧组织配置入口')
    return route.fulfill({ json: [] })
  })
  await page.goto(root + '/#/organization/departments')
  await page.getByRole('button', { name: '新建部门', exact: true }).click()
  await page.getByLabel('新部门名称').fill('合成第三投标部')
  await page.getByRole('button', { name: '建立部门', exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByRole('button', { name: '建立部门', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '独立核算主体已建立' })).toBeVisible()
  expect(requests).toHaveLength(2)
  expect(requests[0]).toEqual(requests[1])
  await expect(page.getByRole('cell', { name: /本部门独立核算/ })).toBeVisible()
  await expect(page.getByLabel('经营组织')).toHaveCount(0)
  await expect(page.getByLabel('上级部门')).toHaveCount(0)
})

test('未知类型显示待补充，类型变更冲突保留原表单', async ({ page }) => {
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: admin })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities() })
    if (path.endsWith('/environment')) return route.fulfill({ json: { database: '合成隔离环境', mode: 'LOCAL' } })
    if (path.endsWith('/departments/legacy') && request.method() === 'PATCH') {
      expect(request.postDataJSON()).toEqual({ name: '合成旧部门', departmentType: 'OPERATIONS_CENTER', expectedVersion: 3 })
      return route.fulfill({ status: 409, json: { message: '部门存在在途业务，不能变更部门类型' } })
    }
    if (path.endsWith('/departments')) return route.fulfill({ json: [{ departmentId: 'legacy', departmentCode: 'BM_OLD', departmentName: '合成旧部门', departmentType: null, financeSubjectId: 'existing', version: 3 }] })
    return route.fulfill({ json: [] })
  })
  await page.goto(root + '/#/organization/departments')
  await expect(page.getByRole('cell', { name: '类型待补充' })).toBeVisible()
  await page.getByRole('button', { name: '编辑部门' }).click()
  await chooseAdminOption(page.getByRole('combobox', { name: '修改部门类型', exact: true }), '运营中心')
  await page.getByRole('button', { name: '保存部门资料' }).click()
  await expect(page.getByRole('alert')).toContainText('在途业务')
  await expectAdminSelection(page.getByRole('combobox', { name: '修改部门类型', exact: true }), '运营中心')
})

test('新增兼职任职不结束原任职，结束只影响指定任职并保留版本冲突', async ({ page }) => {
  const paths: string[] = []
  const departments = [
    { departmentId: 'd1', departmentCode: 'BID_ONE', departmentName: '合成投标一部', departmentType: 'BID', financeSubjectId: 's1', version: 1 },
    { departmentId: 'd2', departmentCode: 'OPS_ONE', departmentName: '合成运营中心', departmentType: 'OPERATIONS_CENTER', financeSubjectId: 's2', version: 1 },
    { departmentId: 'd3', departmentCode: 'BRAND_ONE', departmentName: '合成品牌部', departmentType: 'BRAND', financeSubjectId: 's3', version: 1 },
  ]
  const appointments: Array<Record<string, unknown>> = [
    { appointmentId: 'a1', departmentType: 'BID', departmentId: 'd1', departmentCode: 'BID_ONE', departmentName: '合成投标一部', positionName: '职员', userType: 'INTERNAL', startedAt: '2026-11-01', endedAt: null, version: 2 },
    { appointmentId: 'a2', departmentType: 'OPERATIONS_CENTER', departmentId: 'd2', departmentCode: 'OPS_ONE', departmentName: '合成运营中心', positionName: '兼职', userType: 'INTERNAL', startedAt: '2026-11-02', endedAt: null, version: 5 },
  ]
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    const send = (json: unknown) => route.fulfill({ json })
    paths.push(path)
    if (path.endsWith('/auth/me')) return send(admin)
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/environment')) return send({ database: '合成隔离环境' })
    if (path.endsWith('/departments')) return send(departments)
    if (path.endsWith('/departments/d1/persons')) return send({ results: { items: [{ personId: 'p1', personCode: 'RY-1', displayName: '合成人员', status: 'ACTIVE', departmentType: 'BID', departmentId: 'd1', positionName: '职员', userType: 'INTERNAL', accountId: null, username: null, maskedPhone: null, version: 1 }], page: 1, pageSize: 100, total: 1 }, activeCount: 1, inactiveCount: 0 })
    if (path.endsWith('/persons/p1')) return send({ person: { personId: 'p1', personCode: 'RY-1', displayName: '合成人员', status: 'ACTIVE', departmentType: 'BID', departmentId: 'd1', positionName: '职员', userType: 'INTERNAL', accountId: null, username: null, maskedPhone: null, version: 1 }, contactPhone: null, appointments })
    if (path.endsWith('/persons/p1/role-grants')) return send({ personId: 'p1', accounts: [] })
    if (path.endsWith('/person-appointments') && request.method() === 'POST') {
      expect(request.postDataJSON()).toEqual({ personId: 'p1', departmentId: 'd3', positionName: '品牌兼职', userType: 'INTERNAL' })
      appointments.push({ appointmentId: 'a3', departmentType: 'BRAND', departmentId: 'd3', departmentCode: 'BRAND_ONE', departmentName: '合成品牌部', positionName: '品牌兼职', userType: 'INTERNAL', startedAt: '2026-11-03', endedAt: null, version: 0 })
      return route.fulfill({ status: 201 })
    }
    if (path.endsWith('/persons/p1/appointments/a1/end')) {
      expect(request.postDataJSON()).toEqual({ expectedVersion: 2 })
      const target = appointments.find(a => a.appointmentId === 'a1')
      if (target) target.endedAt = '2026-11-03'
      return route.fulfill({ status: 200 })
    }
    if (path.endsWith('/persons/p1/appointments/a2/end')) {
      expect(request.postDataJSON()).toEqual({ expectedVersion: 5 })
      return route.fulfill({ status: 409, json: { message: '任职版本已变化，请刷新后重试' } })
    }
    return send([])
  })
  await page.goto(root + '/#/organization/people')
  await chooseAdminOption(page.getByRole('combobox', { name: '办理部门', exact: true }), /合成杭运中心|合成部门|合成投标一部|投标一部/)
  await page.getByRole('button', { name: '查看任职' }).click()
  await expect(page.getByRole('row').filter({ hasText: '合成运营中心' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: '新增任职部门', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '添加任职', exact: true }).click()
  await chooseAdminOption(page.getByRole('combobox', { name: '新增任职部门', exact: true }), /合成品牌部/)
  await page.getByLabel('任职职位').fill('品牌兼职')
  await page.getByRole('button', { name: '新增任职', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '已新增任职' })).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: '合成品牌部' })).toBeVisible()
  const bidRow = page.getByRole('row').filter({ hasText: '合成投标一部' })
  await bidRow.getByRole('button', { name: '结束此任职' }).click()
  await expect(page.getByRole('dialog', { name: '结束任职', exact: true })).toContainText('合成人员在“合成投标一部”')
  await page.getByRole('button', { name: '确认结束', exact: true }).click()
  await expect(bidRow.getByText('已结束')).toBeVisible()
  const operationsRow = page.getByRole('row').filter({ hasText: '合成运营中心' })
  await operationsRow.getByRole('button', { name: '结束此任职' }).click()
  await page.getByRole('button', { name: '确认结束', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('任职版本已变化')
  await expect(operationsRow.getByRole('button', { name: '结束此任职' })).toBeVisible()
  await expect(page.getByRole('cell', { name: '当前任职', exact: true })).toHaveCount(2)
  await expect(page.getByRole('cell', { name: '已结束', exact: true })).toHaveCount(1)
  expect(paths.filter(path => path.includes('/transfer'))).toEqual([])
})

test('品牌旧内部空账重关联先预检，引用阻断与版本失效不假成功', async ({ page }) => {
  let previewCount = 0, applyCount = 0, linkVersion = 1
  const department = { departmentId: 'brand-old', departmentCode: 'BRAND_OLD', departmentName: '旧品牌部', departmentType: 'BRAND', financeSubjectId: 'old-internal', version: 5 }
  const subjects = [
    { financeSubjectId: 'old-internal', code: 'OLD_INTERNAL', name: '旧内部空账', type: 'INTERNAL_DEPARTMENT', status: 'ACTIVE', version: 1, source: '历史迁移' },
    { financeSubjectId: 'agent-new', code: 'AGENT_NEW', name: '目标品牌公司', type: 'AGENT', status: 'ACTIVE', version: 3, source: '合成验证档案' },
  ]
  await page.route('**/api/internal/**', route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname
    const send = (json: unknown) => route.fulfill({ json })
    if (path.endsWith('/auth/me')) return send(admin)
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/environment')) return send({ database: '合成隔离环境' })
    if (path.endsWith('/accounting-configuration/subjects')) return send(subjects)
    if (path.endsWith('/departments')) return send([department])
    if (path.endsWith('/brand-old/brand-accounting/preview')) {
      previewCount++
      expect(url.searchParams.get('targetSubjectId')).toBe('agent-new')
      const blockingReferences = previewCount === 1 ? { 'finance_subject_bank_account.subject_id': 1 } : {}
      if (previewCount === 3) linkVersion = 2
      return send({ departmentId: 'brand-old', currentSubjectId: 'old-internal', targetSubjectId: 'agent-new', departmentVersion: 5, linkVersion, targetSubjectVersion: 3, blockingReferences, sourceFingerprint: 'fp-' + previewCount })
    }
    if (path.endsWith('/brand-old/brand-accounting/apply')) {
      applyCount++
      const body = request.postDataJSON()
      if (applyCount === 1) {
        expect(body).toEqual({ targetSubjectId: 'agent-new', expectedDepartmentVersion: 5, expectedLinkVersion: 1, expectedSubjectVersion: 3, sourceFingerprint: 'fp-2', reason: '已核实旧内部空账无业务引用' })
        return route.fulfill({ status: 409, json: { message: '部门主体或引用已变化，请重新预检' } })
      }
      expect(body).toEqual({ targetSubjectId: 'agent-new', expectedDepartmentVersion: 5, expectedLinkVersion: 2, expectedSubjectVersion: 3, sourceFingerprint: 'fp-3', reason: '已核实旧内部空账无业务引用' })
      return send({ departmentId: 'brand-old', currentSubjectId: 'agent-new', targetSubjectId: 'agent-new', departmentVersion: 5, linkVersion: 3, targetSubjectVersion: 3, blockingReferences: {}, sourceFingerprint: 'fp-after' })
    }
    return send([])
  })
  await page.goto(root + '/#/organization/departments')
  await page.getByRole('button', { name: '编辑部门' }).click()
  await expect(page.getByRole('combobox', { name: '目标品牌公司主体', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '修复核算关联', exact: true }).click()
  await expect(page.getByRole('heading', { name: '品牌部门核算主体重关联' })).toBeVisible()
  await chooseAdminOption(page.getByRole('combobox', { name: '目标品牌公司主体', exact: true }), /目标品牌公司/)
  await page.getByRole('button', { name: '预检重关联' }).click()
  await expect(page.getByText('银行账户 · 核算主体：1 条')).toBeVisible()
  await expect(page.getByRole('button', { name: '确认重关联' })).toBeDisabled()
  await page.getByRole('button', { name: '重新预检' }).click()
  await expect(page.getByRole('status').filter({ hasText: '预检通过' })).toBeVisible()
  await expect(page.getByRole('button', { name: '确认重关联' })).toBeDisabled()
  await page.getByLabel('重关联原因').fill('已核实旧内部空账无业务引用')
  await page.getByRole('button', { name: '确认重关联' }).click()
  await expect(page.getByRole('alert')).toContainText('预检已失效，请重新预检')
  await expect(page.getByText('品牌核算关联已更新')).toHaveCount(0)
  await page.getByRole('button', { name: '预检重关联' }).click()
  await page.getByRole('button', { name: '确认重关联' }).click()
  await expect(page.getByRole('status').filter({ hasText: '品牌核算关联已更新' })).toBeVisible()
  expect(applyCount).toBe(2)
})

test('config-tool关闭时人员详情仍通过常开授权接口撤销单条角色授权', async ({ page }) => {
  const departments = [
    { departmentId: 'd1', departmentCode: 'BID_ONE', departmentName: '合成投标一部', departmentType: 'BID', financeSubjectId: 's1', version: 1 },
  ]
  const person = { personId: 'p1', personCode: 'RY-1', displayName: '合成人员', status: 'ACTIVE', departmentType: 'BID', departmentId: 'd1', positionName: '职员', userType: 'INTERNAL', accountId: null, username: null, maskedPhone: null, version: 1 }
  const appointments = [{ appointmentId: 'a1', departmentType: 'BID', departmentId: 'd1', departmentCode: 'BID_ONE', departmentName: '合成投标一部', positionName: '职员', userType: 'INTERNAL', startedAt: '2026-11-01', endedAt: null, version: 2 }]
  const firstGrant = { grantId: 'g1', roleCode: 'BID_STAFF', departmentId: 'd1', dataScope: 'DEPARTMENT', status: 'ACTIVE', version: 3 }
  const secondGrant = { grantId: 'g2', roleCode: 'BID_SUPERVISOR', departmentId: 'd1', dataScope: 'DEPARTMENT', status: 'ACTIVE', version: 9 }
  const accounts = [
    { accountId: 'a1', username: 'alpha.user', displayName: '合成人员', status: 'ACTIVE', grants: [firstGrant] },
    { accountId: 'a2', username: 'beta.user', displayName: '合成人员', status: 'ACTIVE', grants: [secondGrant] },
  ]
  const paths: string[] = []
  const revocations: Array<{ path: string; body: unknown }> = []
  let grantReads = 0
  let legacyIdentityReads = 0
  let personReads = 0
  let revokeAttempts = 0
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    const send = (json: unknown) => route.fulfill({ json })
    paths.push(path)
    if (path.endsWith('/auth/me')) return send(admin)
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/environment')) return send({ database: '合成隔离环境', mode: 'LOCAL' })
    if (path.endsWith('/departments')) return send(departments)
    if (path.endsWith('/departments/d1/persons')) return send({ results: { items: [person], page: 1, pageSize: 100, total: 1 }, activeCount: 1, inactiveCount: 0 })
    if (path.endsWith('/persons/p1')) { personReads++; return send({ person, contactPhone: null, appointments }) }
    if (path.endsWith('/persons/p1/role-grants')) { grantReads++; return send({ personId: 'p1', accounts }) }
    if (path.endsWith('/account-identities/department-persons')) { legacyIdentityReads++; return route.fulfill({ status: 404, json: { message: 'config tool disabled' } }) }
    if (path.endsWith('/persons/p1/role-grants/g2/revoke')) {
      revocations.push({ path, body: request.postDataJSON() })
      revokeAttempts++
      if (revokeAttempts === 1) return route.fulfill({ status: 409, json: { message: 'grant already revoked or version expired' } })
      secondGrant.status = 'INACTIVE'
      return route.fulfill({ status: 204 })
    }
    return send([])
  })
  await page.goto(root + '/#/organization/people')
  await chooseAdminOption(page.getByRole('combobox', { name: '办理部门', exact: true }), /合成投标一部/)
  await page.getByRole('button', { name: '查看任职', exact: true }).click()
  const grants = page.getByRole('region', { name: '角色授权撤销', exact: true })
  await expect(grants).toBeVisible()
  const alpha = grants.getByRole('article', { name: '账号 alpha.user', exact: true })
  const beta = grants.getByRole('article', { name: '账号 beta.user', exact: true })
  await expect(alpha).toContainText('部门职员')
  await expect(beta).toContainText('部门主管')
  await expect(beta).toContainText('本部门')
  await expect(beta.getByText('撤销授权', { exact: true })).toBeVisible()
  expect(legacyIdentityReads).toBe(0)
  await beta.getByRole('button', { name: '撤销 beta.user 的部门主管授权', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '撤销授权', exact: true })
  await expect(dialog).toContainText('账号')
  await expect(dialog).toContainText('beta.user（合成人员）')
  await expect(dialog).toContainText('部门')
  await expect(dialog).toContainText('合成投标一部')
  await expect(dialog).toContainText('岗位')
  await expect(dialog).toContainText('部门主管')
  await dialog.getByRole('button', { name: '确认撤销', exact: true }).click()
  await expect.poll(() => revocations.length).toBe(1)
  await expect(page.getByRole('alert').filter({ hasText: '该授权已被撤销或版本已过期，请刷新后核对。' })).toBeVisible()
  await expect(page.getByText('该条角色授权已撤销，任职关系未变更')).toHaveCount(0)
  await expect.poll(() => personReads).toBeGreaterThan(1)
  await expect.poll(() => grantReads).toBeGreaterThan(1)
  await beta.getByRole('button', { name: '撤销 beta.user 的部门主管授权', exact: true }).click()
  await page.getByRole('dialog', { name: '撤销授权', exact: true }).getByRole('button', { name: '确认撤销', exact: true }).click()
  await expect.poll(() => revocations.length).toBe(2)
  expect(revocations[0]).toEqual({ path: '/api/internal/admin/persons/p1/role-grants/g2/revoke', body: { expectedVersion: 9 } })
  expect(revocations[1]).toEqual({ path: '/api/internal/admin/persons/p1/role-grants/g2/revoke', body: { expectedVersion: 9 } })
  await expect(page.getByRole('status').filter({ hasText: '该条角色授权已撤销，任职关系未变更' })).toBeVisible()
  await expect.poll(() => personReads).toBeGreaterThan(2)
  await expect.poll(() => grantReads).toBeGreaterThan(2)
  await expect(beta.getByText('已撤销', { exact: true })).toBeVisible()
  await expect(beta.getByRole('button', { name: /撤销 beta\.user/ })).toHaveCount(0)
  await expect(alpha.getByRole('button', { name: '撤销 alpha.user 的部门职员授权', exact: true })).toBeVisible()
  expect(legacyIdentityReads).toBe(0)
  expect(paths.filter(path => path.endsWith('/account-identities/department-persons'))).toEqual([])
  expect(paths.filter(path => path.includes('/appointments/') && path.endsWith('/end'))).toEqual([])
  expect(paths.filter(path => path.endsWith('/transfer'))).toEqual([])
})
