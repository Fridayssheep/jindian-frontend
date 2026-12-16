import { chooseAdminOption, expectAdminSelection } from './helpers/adminControls'
import { test, expect } from '@playwright/test'
import { adminWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'
const root = 'http://127.0.0.1:5191'
const admin = { accountId: 'admin', displayName: '合成管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] }
const brandDepartment = { departmentId: 'd-brand', departmentCode: 'BRAND_ONE', departmentName: '合成品牌部', departmentType: 'BRAND', financeSubjectId: 'b1', version: 1 }

for (const lane of ['内部部门账号', '品牌公司账号', '超级管理员账号'] as const) {
  test(`${lane}可直接修改登录名和密码`, async ({ page }) => {
    const account = { accountId: 'a1', personId: 'p1', username: 'fixture-account', displayName: '合成人员', status: 'ACTIVE', version: 7, roles: [] }
    const writes: unknown[] = []
    await page.context().addCookies([{ name: 'XSRF-TOKEN', value: 'synthetic-csrf', url: root }])
    await page.route('**/api/internal/**', route => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      const send = (json: unknown) => route.fulfill({ json })
      if (path.endsWith('/auth/me')) return send(admin)
      if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
      if (path.endsWith('/account-identities/departments')) return send([brandDepartment])
      if (path.endsWith('/account-identities/brands')) return send([{ financeSubjectId: 'b1', name: '合成品牌公司' }])
      if (path.endsWith('/department-persons') || path.endsWith('/brand-persons')) {
        return send([{ personId: 'p1', displayName: '合成人员', status: 'ACTIVE', accounts: [account] }])
      }
      if (path.endsWith('/administrator-accounts')) return send([account])
      if (path.endsWith('/role-grants')) return send({ personId: 'p1', accounts: [] })
      if (path.endsWith('/accounts/a1/credentials')) {
        expect(request.method()).toBe('PUT')
        expect(request.headers()['x-xsrf-token']).toBe('synthetic-csrf')
        const input = request.postDataJSON()
        writes.push(input)
        account.username = input.username
        account.version++
        return route.fulfill({ status: 204 })
      }
      return send([])
    })

    await page.goto(root + '/#/access/accounts')
    await page.getByRole('tab', { name: lane }).click()
    if (lane !== '超级管理员账号') {
      if (lane === '内部部门账号') {
        await chooseAdminOption(page.getByRole('combobox', { name: '办理部门' }), '合成品牌部')
      } else {
        await chooseAdminOption(page.getByRole('combobox', { name: '品牌公司' }), '合成品牌公司')
      }
      await chooseAdminOption(page.getByRole('combobox', { name: '人员', exact: true }), '合成人员')
    }
    const edit = page.getByRole('button', { name: '修改账号密码' })
    await edit.click()
    const dialog = page.getByRole('dialog', { name: '修改账号密码' })
    const username = dialog.getByRole('textbox', { name: '登录名' })
    const password = dialog.getByLabel('新密码', { exact: true })
    const confirmation = dialog.getByLabel('确认新密码')
    const save = dialog.getByRole('button', { name: '保存' })
    await expect(username).toHaveValue('fixture-account')
    await expect(dialog.getByLabel('旧密码')).toHaveCount(0)
    await expect(save).toBeDisabled()
    await password.fill('fixture-password-new')
    await confirmation.fill('fixture-password-mismatch')
    await save.click()
    await expect(dialog.getByRole('alert')).toHaveText('两次输入的新密码不一致')
    expect(writes).toHaveLength(0)
    await dialog.getByRole('button', { name: '取消' }).click()

    await edit.click()
    await expect(password).toBeEmpty()
    await expect(confirmation).toBeEmpty()
    await username.fill('fixture-account-renamed')
    await save.click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('status').filter({ hasText: '账号登录信息已保存' })).toBeVisible()
    await edit.click()
    await expect(username).toHaveValue('fixture-account-renamed')
    await password.fill('fixture-password-new')
    await confirmation.fill('fixture-password-new')
    await save.click()
    await expect(dialog).toBeHidden()
    expect(writes).toEqual([
      { username: 'fixture-account-renamed', expectedVersion: 7 },
      { username: 'fixture-account-renamed', newPassword: 'fixture-password-new', expectedVersion: 8 },
    ])
  })
}

test('运营类型部门复用部门职责并始终携带所选部门', async ({ page }) => {
  const writes: unknown[] = []
  const account = { accountId: 'a1', personId: 'p1', username: 'internal.staff', status: 'ACTIVE', version: 0, roles: [] }
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    const send = (json: unknown) => route.fulfill({ json })
    if (path.endsWith('/auth/me')) return send(admin)
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/environment')) return send({ database: '合成隔离环境' })
    if (path.endsWith('/account-identities/departments')) return send([{ departmentId: 'd1', departmentCode: 'SYNTHETIC_OPS', departmentName: '合成杭运中心', departmentType: 'OPERATIONS_CENTER' }])
    if (path.endsWith('/department-persons')) return send([{ personId: 'p1', personCode: 'RY-DEMO', displayName: '合成人员', status: 'ACTIVE', version: 0, accounts: [account] }])
    if (path.endsWith('/persons/p1/role-grants')) return send({ personId: 'p1', accounts: [{ accountId: 'a1', username: 'internal.staff', displayName: '合成人员', status: 'ACTIVE', grants: [] }] })
    if (path.endsWith('/a1/roles')) { writes.push(request.postDataJSON()); return send(account) }
    return send([])
  })
  await page.goto(root + '/#/access/accounts')
  await chooseAdminOption(page.getByRole('combobox', { name: '办理部门', exact: true }), /合成杭运中心|合成部门|合成投标一部|投标一部/)
  await chooseAdminOption(page.getByRole('combobox', { name: '人员', exact: true }), /合成人员|旧品牌人员|品牌职员/)
  await expectAdminSelection(page.getByRole('combobox', { name: '已有账号', exact: true }), 'internal.staff')
  await expect(page.getByLabel('新账号登录名')).toHaveCount(0)
  await expect(page.getByText('当前身份：尚未配置身份', { exact: true })).toBeVisible()
  await page.getByRole('combobox', { name: '授予角色', exact: true }).click(); await expect(page.getByRole('option', { name: '部门主管', exact: true })).toBeVisible(); await page.keyboard.press('Escape')
  await chooseAdminOption(page.getByRole('combobox', { name: '授予角色', exact: true }), '部门主管')
  await page.getByRole('button', { name: '授予部门角色' }).click()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]).toEqual({ departmentId: 'd1', roleCode: 'BID_SUPERVISOR', expectedVersion: 0 })
  await expect(page.getByRole('option', { name: /运营联调/ })).toHaveCount(0)
})

test('品牌人员及账号在权限模块使用统一部门职责，不写旧品牌角色', async ({ page }) => {
  const account = { accountId: 'a1', personId: 'p1', username: 'brand.user', displayName: '合成人员', status: 'ACTIVE', version: 0, roles: [{ grantId: 'g0', roleCode: 'BID_STAFF', departmentId: 'd-brand', dataScope: 'DEPARTMENT', status: 'ACTIVE', version: 0 }], financeSubjectId: null, brandStatus: null, bindingVersion: 0 }
  const roleWrites: unknown[] = []
  let people: Array<Record<string, unknown>> = []
  let created = false
  await page.context().addCookies([{ name: 'XSRF-TOKEN', value: 'synthetic-csrf', url: root }])
  await page.route('**/api/internal/**', route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname
    const send = (json: unknown) => route.fulfill({ json })
    if (path.endsWith('/environment')) return send({ database: '合成隔离环境', mode: 'LOCAL' })
    if (path.endsWith('/auth/me')) return send(admin)
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/account-identities/departments')) return send([brandDepartment])
    if (path.endsWith('/brands')) return send([{ financeSubjectId: 'b1', name: '合成品牌一' }, { financeSubjectId: 'b2', name: '合成品牌二' }])
    if (request.method() !== 'GET') expect(request.headers()['x-xsrf-token']).toBe('synthetic-csrf')
    if (path.endsWith('/brand-persons') && request.method() === 'POST') {
      expect(request.postDataJSON()).toMatchObject({ financeSubjectId: 'b1', displayName: '合成人员' })
      people = [{ personId: 'p1', personCode: '合成人员编号', displayName: '合成人员', status: 'ACTIVE', version: 4, accounts: [] }]
      return send({ personId: 'p1', outcome: 'CREATED' })
    }
    if (path.endsWith('/brand-persons')) return send(url.searchParams.get('financeSubjectId') === 'b1' ? people : [])
    if (path.endsWith('/persons/p1/role-grants')) return send({ personId: 'p1', accounts: created ? [{ accountId: 'a1', username: 'brand.user', displayName: '合成人员', status: 'ACTIVE', grants: account.roles }] : [] })
    if (path.endsWith('/brand-accounts')) {
      const input = request.postDataJSON()
      expect(input).toMatchObject({ personId: 'p1', financeSubjectId: 'b1', username: 'brand.user', expectedPersonVersion: 4, password: 'synthetic-password' })
      expect(input.departmentId).toBeUndefined()
      created = true
      people[0].accounts = [account]
      return send({ personId: 'p1', accountId: 'a1', outcome: 'CREATED' })
    }
    if (path.endsWith('/a1/roles')) {
      const payload = request.postDataJSON()
      roleWrites.push(payload)
      expect(payload).toEqual({ departmentId: 'd-brand', roleCode: roleWrites.length === 1 ? 'BID_SUPERVISOR' : 'FINANCE', expectedVersion: roleWrites.length - 1 })
      account.roles.push({ grantId: 'g' + roleWrites.length, roleCode: payload.roleCode, departmentId: 'd-brand', dataScope: 'DEPARTMENT', status: 'ACTIVE', version: 0 })
      account.version++
      return send(account)
    }
    return send([])
  })
  await page.goto(root + '/#/organization/brand-people')
  await chooseAdminOption(page.getByRole('combobox', { name: '品牌公司', exact: true }), /^合成品牌(?:一|$)/)
  await page.getByRole('button', { name: '新建品牌人员', exact: true }).click()
  await page.getByLabel('新建品牌人员姓名').fill('合成人员')
  await page.getByRole('button', { name: '建立品牌人员档案' }).click()
  await expect(page.getByRole('cell', { name: '合成人员', exact: true })).toBeVisible()
  await page.getByRole('link', { name: '前往账号与身份' }).click()
  await page.getByRole('tab', { name: '品牌公司账号' }).click()
  await chooseAdminOption(page.getByRole('combobox', { name: '品牌公司', exact: true }), /^合成品牌(?:一|$)/)
  await chooseAdminOption(page.getByRole('combobox', { name: '人员', exact: true }), /合成人员|旧品牌人员|品牌职员/)
  await expect(page.getByLabel('新账号登录名')).toHaveCount(0)
  await page.getByRole('button', { name: '新建账号', exact: true }).click()
  await page.getByLabel('新账号登录名').fill('brand.user')
  await page.getByLabel('初始密码').fill('synthetic-password')
  await page.getByRole('button', { name: '创建品牌公司账号' }).click()
  await expect(page.getByRole('dialog', { name: '新建登录账号', exact: true })).not.toBeVisible()
  await expect(page.getByText('当前身份：部门职员（合成品牌部）', { exact: true })).toBeVisible()
  expect(created).toBe(true)
  await chooseAdminOption(page.getByRole('combobox', { name: '授予品牌部门职责', exact: true }), '部门主管')
  await page.getByRole('button', { name: '授予品牌部门职责' }).click()
  await expect(page.getByText('当前身份：部门职员（合成品牌部）、部门主管（合成品牌部）', { exact: true })).toBeVisible()
  await chooseAdminOption(page.getByRole('combobox', { name: '授予品牌部门职责', exact: true }), '财务')
  await page.getByRole('button', { name: '授予品牌部门职责' }).click()
  await expect(page.getByText('当前身份：部门职员（合成品牌部）、部门主管（合成品牌部）、财务（合成品牌部）', { exact: true })).toBeVisible()
  expect(roleWrites).toHaveLength(2)
  expect(roleWrites.every((payload: any) => payload.roleCode.startsWith('BID_') || payload.roleCode === 'FINANCE')).toBe(true)
  await expect(page.getByRole('button', { name: '绑定所选品牌' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '撤销本品牌身份' })).toHaveCount(0)
})

test('旧品牌授权先预检再显式转换，版本失效后必须重新预检', async ({ page }) => {
  const account: Record<string, any> = { accountId: 'a1', personId: 'p1', username: 'legacy.brand', displayName: '旧品牌人员', status: 'ACTIVE', version: 3, roles: [{ grantId: 'g1', roleCode: 'BRAND_SUPERVISOR', departmentId: null, dataScope: 'ALL', status: 'ACTIVE', version: 0 }], financeSubjectId: 'b1', brandStatus: 'ACTIVE', bindingVersion: 2 }
  const writes: unknown[] = []
  let previewCount = 0
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    const send = (json: unknown) => route.fulfill({ json })
    if (path.endsWith('/auth/me')) return send(admin)
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/environment')) return send({ database: '合成隔离环境' })
    if (path.endsWith('/account-identities/departments')) return send([brandDepartment])
    if (path.endsWith('/brands')) return send([{ financeSubjectId: 'b1', name: '合成品牌一' }])
    if (path.endsWith('/brand-persons')) return send([{ personId: 'p1', personCode: 'BRAND', displayName: '旧品牌人员', status: 'ACTIVE', version: 1, accounts: [account] }])
    if (path.endsWith('/persons/p1/role-grants')) return send({ personId: 'p1', accounts: [{ accountId: 'a1', username: 'legacy.brand', displayName: '旧品牌人员', status: 'ACTIVE', grants: account.roles }] })
    if (path.endsWith('/a1/brand-authorization-conversion/preview')) {
      previewCount++
      return send({ accountId: 'a1', personId: 'p1', departmentId: 'd-brand', subjectId: 'b1', accountVersion: account.version, bindingVersion: account.bindingVersion, departmentVersion: 1, linkVersion: previewCount === 1 ? 1 : 2, subjectVersion: 4, duties: ['BID_STAFF', 'BID_SUPERVISOR'] })
    }
    if (path.endsWith('/a1/brand-authorization-conversion')) {
      const payload = request.postDataJSON()
      writes.push(payload)
      if (writes.length === 1) {
        account.version = 4
        account.bindingVersion = 3
        return route.fulfill({ status: 409, json: { message: '账号、绑定或部门主体已变化，请重新预检' } })
      }
      account.brandStatus = 'INACTIVE'
      account.bindingVersion = 4
      account.roles = [{ grantId: 'g2', roleCode: 'BID_STAFF', departmentId: 'd-brand', dataScope: 'DEPARTMENT', status: 'ACTIVE', version: 0 }, { grantId: 'g3', roleCode: 'BID_SUPERVISOR', departmentId: 'd-brand', dataScope: 'DEPARTMENT', status: 'ACTIVE', version: 0 }]
      return send({ accountId: 'a1', personId: 'p1', departmentId: 'd-brand', subjectId: 'b1', accountVersion: 4, bindingVersion: 4, departmentVersion: 1, linkVersion: 2, subjectVersion: 4, duties: ['BID_STAFF', 'BID_SUPERVISOR'] })
    }
    return send([])
  })
  await page.goto(root + '/#/access/accounts')
  await page.getByRole('tab', { name: '品牌公司账号', exact: true }).click()
  await chooseAdminOption(page.getByRole('combobox', { name: '品牌公司', exact: true }), /^合成品牌(?:一|$)/)
  await chooseAdminOption(page.getByRole('combobox', { name: '人员', exact: true }), /合成人员|旧品牌人员|品牌职员/)
  await chooseAdminOption(page.getByRole('combobox', { name: '已有账号', exact: true }), /internal\.staff|brand\.user|legacy\.brand|demo|brand\.staff/)
  await page.getByRole('button', { name: '转换旧品牌授权', exact: true }).click()
  await expect(page.getByRole('heading', { name: '旧品牌授权显式转换' })).toBeVisible()
  await page.getByRole('button', { name: '预检旧品牌授权转换' }).click()
  await expect(page.getByText('将转换职责：部门职员、部门主管')).toBeVisible()
  await expect(page.getByText(/原品牌主体 合成品牌一/)).toBeVisible()
  await expect(page.getByRole('button', { name: '确认旧品牌授权转换' })).toBeDisabled()
  await page.getByLabel('转换原因').fill('已核实旧绑定与部门归属')
  await page.getByRole('button', { name: '确认旧品牌授权转换' }).click()
  await expect(page.getByRole('alert').filter({ hasText: '预检已失效，请重新预检' })).toBeVisible()
  await expect(page.getByText('旧品牌授权已显式转换')).toHaveCount(0)
  await page.getByRole('button', { name: '预检旧品牌授权转换' }).click()
  await page.getByRole('button', { name: '确认旧品牌授权转换' }).click()
  await expect(page.getByRole('status').filter({ hasText: '旧品牌授权已显式转换' })).toBeVisible()
  expect(writes[0]).toEqual({ departmentId: 'd-brand', expectedAccountVersion: 3, expectedBindingVersion: 2, expectedDepartmentVersion: 1, expectedLinkVersion: 1, expectedSubjectVersion: 4, reason: '已核实旧绑定与部门归属' })
  expect(writes[1]).toEqual({ departmentId: 'd-brand', expectedAccountVersion: 4, expectedBindingVersion: 3, expectedDepartmentVersion: 1, expectedLinkVersion: 2, expectedSubjectVersion: 4, reason: '已核实旧绑定与部门归属' })
})

test('部门角色授予保留账号版本与部门范围，冲突不报成功', async ({ page }) => {
  let payload: unknown
  await page.route('**/api/internal/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/environment')) return route.fulfill({ json: { database: '合成隔离环境', mode: 'LOCAL' } })
    if (path.endsWith('/auth/me')) return route.fulfill({ json: admin })
    if (path.endsWith('/auth/me/workspace-capabilities')) return route.fulfill({ json: adminWorkspaceCapabilities() })
    if (path.endsWith('/account-identities/departments')) return route.fulfill({ json: [{ departmentId: 'd1', departmentName: '合成部门', departmentCode: 'BID_ONE' }] })
    if (path.endsWith('/department-persons')) return route.fulfill({ json: [{ personId: 'p1', personCode: 'DEMO', displayName: '合成人员', status: 'ACTIVE', version: 1, accounts: [{ accountId: 'a1', username: 'demo', status: 'ACTIVE', version: 9, roles: [] }] }] })
    if (path.endsWith('/persons/p1/role-grants')) return route.fulfill({ json: { personId: 'p1', accounts: [{ accountId: 'a1', username: 'demo', displayName: '合成人员', status: 'ACTIVE', grants: [] }] } })
    if (path.endsWith('/a1/roles')) { payload = route.request().postDataJSON(); return route.fulfill({ status: 409, json: { message: '授权版本变化，请刷新后核对' } }) }
    return route.fulfill({ json: [] })
  })
  await page.goto(root + '/#/access/accounts')
  await chooseAdminOption(page.getByRole('combobox', { name: '办理部门', exact: true }), /合成杭运中心|合成部门|合成投标一部|投标一部/)
  await chooseAdminOption(page.getByRole('combobox', { name: '人员', exact: true }), /合成人员|旧品牌人员|品牌职员/)
  await chooseAdminOption(page.getByRole('combobox', { name: '已有账号', exact: true }), /internal\.staff|brand\.user|legacy\.brand|demo|brand\.staff/)
  await chooseAdminOption(page.getByRole('combobox', { name: '授予角色', exact: true }), '财务')
  await page.getByRole('button', { name: '授予部门角色' }).click()
  await expect(page.getByRole('alert')).toContainText('授权版本变化')
  expect(payload).toEqual({ departmentId: 'd1', roleCode: 'FINANCE', expectedVersion: 9 })
  await expect(page.getByText('部门职责已核对并保存')).toHaveCount(0)
})

test('品牌主管与财务统一使用 BID 角色且限定品牌部门', async ({ page }) => {
  const account = { accountId: 'a1', personId: 'p1', username: 'brand.staff', displayName: '品牌职员', status: 'ACTIVE', version: 7, roles: [] as any[], financeSubjectId: null, brandStatus: null, bindingVersion: 0 }
  const payloads: unknown[] = []
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    const send = (json: unknown) => route.fulfill({ json })
    if (path.endsWith('/environment')) return send({ database: '合成隔离环境', mode: 'LOCAL' })
    if (path.endsWith('/auth/me')) return send(admin)
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/account-identities/departments')) return send([brandDepartment])
    if (path.endsWith('/brands')) return send([{ financeSubjectId: 'b1', name: '合成品牌' }])
    if (path.endsWith('/brand-persons')) return send([{ personId: 'p1', personCode: 'BRAND', displayName: '品牌职员', status: 'ACTIVE', version: 1, accounts: [account] }])
    if (path.endsWith('/persons/p1/role-grants')) return send({ personId: 'p1', accounts: [{ accountId: 'a1', username: 'brand.staff', displayName: '品牌职员', status: 'ACTIVE', grants: account.roles }] })
    if (path.endsWith('/a1/roles')) {
      const payload = request.postDataJSON()
      payloads.push(payload)
      expect(payload).toEqual({ departmentId: 'd-brand', roleCode: payloads.length === 1 ? 'BID_SUPERVISOR' : 'FINANCE', expectedVersion: payloads.length === 1 ? 7 : 8 })
      account.roles.push({ grantId: String(payloads.length), roleCode: payload.roleCode, departmentId: 'd-brand', dataScope: 'DEPARTMENT', status: 'ACTIVE', version: 0 })
      account.version++
      return send(account)
    }
    return send([])
  })
  await page.goto(root + '/#/access/accounts')
  await page.getByRole('tab', { name: '品牌公司账号', exact: true }).click()
  await chooseAdminOption(page.getByRole('combobox', { name: '品牌公司', exact: true }), /^合成品牌(?:一|$)/)
  await chooseAdminOption(page.getByRole('combobox', { name: '人员', exact: true }), /合成人员|旧品牌人员|品牌职员/)
  await expectAdminSelection(page.getByRole('combobox', { name: '已有账号', exact: true }), 'brand.staff')
  await expect(page.getByLabel('新账号登录名')).toHaveCount(0)
  await expect(page.getByText('当前身份：尚未配置身份', { exact: true })).toBeVisible()
  await chooseAdminOption(page.getByRole('combobox', { name: '授予品牌部门职责', exact: true }), '部门主管')
  await page.getByRole('button', { name: '授予品牌部门职责' }).click()
  await expect(page.getByText('当前身份：部门主管（合成品牌部）', { exact: true })).toBeVisible()
  await chooseAdminOption(page.getByRole('combobox', { name: '授予品牌部门职责', exact: true }), '财务')
  await page.getByRole('button', { name: '授予品牌部门职责' }).click()
  await expect(page.getByText('当前身份：部门主管（合成品牌部）、财务（合成品牌部）', { exact: true })).toBeVisible()
  expect(payloads).toHaveLength(2)
  expect(payloads.every((payload: any) => payload.roleCode === 'BID_SUPERVISOR' || payload.roleCode === 'FINANCE')).toBe(true)
  await expect(page.getByRole('button', { name: '授予部门角色' })).toHaveCount(0)
})

test('新增超级管理员按需打开，保留全局授权确认、浏览器校验与失败重试保护', async ({ page }) => {
  const writes: Array<Record<string, any>> = []
  const administrators = [{ accountId: 'admin', personId: 'admin-person', displayName: '合成管理员', username: 'admin', status: 'ACTIVE', version: 0, roles: [] }]
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    const send = (json: unknown) => route.fulfill({ json })
    if (path.endsWith('/auth/me')) return send(admin)
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/environment')) return send({ database: '合成隔离环境' })
    if (path.endsWith('/administrator-accounts') && request.method() === 'POST') {
      writes.push(request.postDataJSON())
      if (writes.length === 1) return route.fulfill({ status: 409, json: { message: '登录名已存在，请核对' } })
      administrators.push({ accountId: 'a2', personId: 'p2', displayName: '合成新管理员', username: 'new.admin', status: 'ACTIVE', version: 0, roles: [] })
      return send({ personId: 'p2', accountId: 'a2', outcome: 'CREATED' })
    }
    if (path.endsWith('/administrator-accounts')) return send(administrators)
    return send([])
  })
  await page.goto(root + '/#/access/accounts')
  await page.getByRole('tab', { name: '超级管理员账号', exact: true }).click()
  await expect(page.getByRole('cell', { name: '合成管理员', exact: true })).toBeVisible()
  await expect(page.getByRole('textbox', { name: '登录名', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '新增超级管理员', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '新增超级管理员', exact: true })
  await expect(dialog).toContainText('超级管理员可管理全部部门及内部业务，并代办审批')
  await dialog.getByRole('textbox', { name: '人员姓名', exact: true }).fill('合成新管理员')
  await dialog.getByRole('textbox', { name: '登录名', exact: true }).fill('ab')
  await dialog.getByLabel('初始密码', { exact: true }).fill('short')
  await expect(dialog.getByRole('button', { name: '创建超级管理员账号' })).toBeDisabled()
  await dialog.getByText('明确授予全局超级管理员权限', { exact: true }).click()
  await expect(dialog.getByRole('checkbox', { name: '明确授予全局超级管理员权限', exact: true })).toBeChecked()
  await dialog.getByRole('button', { name: '创建超级管理员账号' }).click()
  expect(writes).toEqual([])
  await dialog.getByRole('textbox', { name: '登录名', exact: true }).fill('new.admin')
  await dialog.getByLabel('初始密码', { exact: true }).fill('synthetic-password')
  await dialog.getByLabel('初始密码', { exact: true }).press('Enter')
  await expect(dialog.getByRole('alert').filter({ hasText: '登录名已存在' })).toBeVisible()
  await expect(dialog.getByLabel('初始密码', { exact: true })).toHaveValue('')
  await expect(dialog.getByRole('textbox', { name: '登录名', exact: true })).toHaveValue('new.admin')
  await expect(page.getByRole('status').filter({ hasText: '账号已创建' })).toHaveCount(0)
  await dialog.getByLabel('初始密码', { exact: true }).fill('synthetic-password')
  await dialog.getByRole('button', { name: '创建超级管理员账号' }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.getByRole('cell', { name: '合成新管理员', exact: true })).toBeVisible()
  expect(writes).toHaveLength(2)
  expect(writes[0]).toMatchObject({ displayName: '合成新管理员', username: 'new.admin', password: 'synthetic-password', confirmAdministrator: true })
  expect(writes[0].requestKey).toBeTruthy()
  expect(writes[1].requestKey).toBe(writes[0].requestKey)
})

test('管理员授权核验失败返回登录，恢复后账号表单不沿用旧输入', async ({ page }) => {
  let identityFailed = false
  const writes: unknown[] = []
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    const send = (json: unknown) => route.fulfill({ json })
    if (request.method() !== 'GET') writes.push(request.postDataJSON())
    if (path.endsWith('/auth/me')) return identityFailed ? route.fulfill({ status: 503, json: { message: '授权暂时无法核验' } }) : send(admin)
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities(!identityFailed))
    if (path.endsWith('/account-identities/departments')) return send([{ departmentId: 'd1', departmentName: '合成一部' }, { departmentId: 'd2', departmentName: '合成二部' }])
    if (path.endsWith('/department-persons')) return send([{ personId: 'p1', personCode: 'PERSON_ONE', displayName: '合成人员', status: 'ACTIVE', version: 5, accounts: [] }])
    if (path.endsWith('/persons/p1/role-grants')) return send({ personId: 'p1', accounts: [] })
    return send([])
  })
  await page.goto(root + '/#/access/accounts')
  await chooseAdminOption(page.getByRole('combobox', { name: '办理部门', exact: true }), '合成一部')
  await chooseAdminOption(page.getByRole('combobox', { name: '人员', exact: true }), '合成人员')
  await expect(page.getByLabel('新账号登录名')).toHaveCount(0)
  await page.getByRole('button', { name: '新建账号', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '新建登录账号', exact: true })
  await dialog.getByLabel('新账号登录名', { exact: true }).fill('draft.staff')
  await dialog.getByLabel('初始密码', { exact: true }).fill('synthetic-password')
  identityFailed = true
  const failedIdentityCheck = page.waitForResponse(response =>
    new URL(response.url()).pathname === '/api/internal/auth/me' && response.status() === 503)
  await page.evaluate(() => window.dispatchEvent(new Event('jindian:internal-session-invalidated')))
  await failedIdentityCheck
  await expect(page).toHaveURL(/\/login\.html$/)
  expect(writes).toEqual([])
  identityFailed = false
  await page.goto(root + '/#/access/accounts')
  await chooseAdminOption(page.getByRole('combobox', { name: '办理部门', exact: true }), '合成二部')
  await expect(page.getByRole('combobox', { name: '人员', exact: true })).toHaveValue('')
  await chooseAdminOption(page.getByRole('combobox', { name: '人员', exact: true }), '合成人员')
  await page.getByRole('button', { name: '新建账号', exact: true }).click()
  await expect(dialog.getByLabel('新账号登录名', { exact: true })).toHaveValue('')
  await expect(dialog.getByLabel('初始密码', { exact: true })).toHaveValue('')
  expect(writes).toEqual([])
})

test('账号分类切换只用新分类选中的范围读取人员', async ({ page }) => {
  const peopleReads: string[] = []
  await page.route('**/api/internal/**', route => {
    const url = new URL(route.request().url())
    const send = (json: unknown) => route.fulfill({ json })
    if (url.pathname.endsWith('/auth/me')) return send(admin)
    if (url.pathname.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (url.pathname.endsWith('/environment')) return send({ database: '合成隔离环境' })
    if (url.pathname.endsWith('/account-identities/departments')) {
      return send([{ departmentId: 'department-one', departmentName: '合成部门' }])
    }
    if (url.pathname.endsWith('/account-identities/brands')) {
      return send([{ financeSubjectId: 'brand-one', name: '合成品牌' }])
    }
    if (url.pathname.endsWith('/department-persons')) {
      peopleReads.push('department:' + url.searchParams.get('departmentId'))
    }
    if (url.pathname.endsWith('/brand-persons')) {
      peopleReads.push('brand:' + url.searchParams.get('financeSubjectId'))
    }
    return send([])
  })
  await page.goto(root + '/#/access/accounts')
  await chooseAdminOption(page.getByRole('combobox', { name: '办理部门', exact: true }), '合成部门')
  await expect.poll(() => peopleReads.slice()).toEqual(['department:department-one'])
  await page.getByRole('tab', { name: '品牌公司账号', exact: true }).click()
  await chooseAdminOption(page.getByRole('combobox', { name: '品牌公司', exact: true }), '合成品牌')
  await expect.poll(() => peopleReads.slice()).toEqual(['department:department-one', 'brand:brand-one'])
  await page.getByRole('tab', { name: '内部部门账号', exact: true }).click()
  await expect(page.getByRole('combobox', { name: '人员', exact: true })).toBeDisabled()
  await chooseAdminOption(page.getByRole('combobox', { name: '办理部门', exact: true }), '合成部门')
  await expect.poll(() => peopleReads.slice()).toEqual([
    'department:department-one', 'brand:brand-one', 'department:department-one',
  ])
})

test('账号与身份使用独立授权接口列出全部账号，接口缺失时报中文错误且不退回旧账号', async ({ page }) => {
  const departments = [
    { departmentId: 'd1', departmentCode: 'BID_ONE', departmentName: '合成投标一部', departmentType: 'BID' },
    { departmentId: 'd2', departmentCode: 'OPS_ONE', departmentName: '合成运营中心', departmentType: 'OPERATIONS_CENTER' },
  ]
  const firstGrant = { grantId: 'g1', roleCode: 'BID_STAFF', departmentId: 'd1', dataScope: 'DEPARTMENT', status: 'ACTIVE', version: 3 }
  const secondGrant = { grantId: 'g2', roleCode: 'BID_SUPERVISOR', departmentId: 'd2', dataScope: 'DEPARTMENT', status: 'ACTIVE', version: 7 }
  const inactiveGrant = { grantId: 'g3', roleCode: 'FINANCE', departmentId: 'd1', dataScope: 'DEPARTMENT', status: 'INACTIVE', version: 2 }
  const people = [{
    personId: 'p1', personCode: 'RY-ONE', displayName: '合成人员', status: 'ACTIVE', version: 5, membershipId: null, membershipVersion: 0,
    accounts: [
      { accountId: 'a1', personId: 'p1', username: 'alpha.user', displayName: '合成人员', status: 'ACTIVE', version: 4, roles: [firstGrant] },
      { accountId: 'a2', personId: 'p1', username: 'beta.user', displayName: '合成人员', status: 'ACTIVE', version: 2, roles: [] },
    ],
  }]
  const grantAccounts = () => [
    { accountId: 'a1', username: 'alpha.user', displayName: '合成人员', status: 'ACTIVE', grants: [firstGrant, inactiveGrant] },
    { accountId: 'a2', username: 'beta.user', displayName: '合成人员', status: 'ACTIVE', grants: [secondGrant] },
  ]
  const paths: string[] = []
  const revocations: Array<{ path: string; body: unknown }> = []
  let grantReads = 0
  let grantEndpointAvailable = false
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    const send = (json: unknown) => route.fulfill({ json })
    paths.push(path)
    if (path.endsWith('/auth/me')) return send(admin)
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/environment')) return send({ database: '合成隔离环境', mode: 'LOCAL' })
    if (path.endsWith('/account-identities/departments')) return send(departments)
    if (path.endsWith('/department-persons')) return send(people)
    if (path.endsWith('/persons/p1/role-grants')) {
      grantReads++
      if (!grantEndpointAvailable) return route.fulfill({ status: 404, json: { message: '受保护授权读取失败' } })
      return send({ personId: 'p1', accounts: grantAccounts() })
    }
    if (path.endsWith('/persons/p1/role-grants/g2/revoke')) {
      revocations.push({ path, body: request.postDataJSON() })
      secondGrant.status = 'INACTIVE'
      return route.fulfill({ status: 204 })
    }
    return send([])
  })
  await page.goto(root + '/#/access/accounts')
  await chooseAdminOption(page.getByRole('combobox', { name: '办理部门', exact: true }), '合成投标一部')
  await chooseAdminOption(page.getByRole('combobox', { name: '人员', exact: true }), '合成人员')
  const grants = page.getByRole('region', { name: '角色授权撤销', exact: true })
  await expect(grants).toBeVisible()
  await expect(grants.getByRole('alert')).toContainText('受保护授权读取失败')
  await expect(grants.getByRole('article')).toHaveCount(0)
  await expect(grants.getByText('该人员尚未开通登录账号')).toHaveCount(0)
  expect(grantReads).toBe(1)

  grantEndpointAvailable = true
  await page.reload()
  await chooseAdminOption(page.getByRole('combobox', { name: '办理部门', exact: true }), '合成投标一部')
  await chooseAdminOption(page.getByRole('combobox', { name: '人员', exact: true }), '合成人员')
  await expect(page.getByText('当前身份：部门职员（合成投标一部）', { exact: true })).toBeVisible()
  const alpha = grants.getByRole('article', { name: '账号 alpha.user', exact: true })
  const beta = grants.getByRole('article', { name: '账号 beta.user', exact: true })
  await expect(alpha).toContainText('部门职员')
  await expect(alpha).toContainText('合成投标一部')
  await expect(alpha).toContainText('已撤销')
  await expect(beta).toContainText('部门主管')
  await expect(beta).toContainText('合成运营中心')
  await expect(grants.getByText('撤销授权', { exact: true })).toHaveCount(2)
  await beta.getByText('撤销授权', { exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '撤销授权', exact: true })
  await expect(dialog).toContainText('仅撤销以下这一条角色授权，不结束任职')
  await expect(dialog).toContainText('beta.user（合成人员）')
  await expect(dialog).toContainText('合成运营中心')
  await expect(dialog).toContainText('部门主管')
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  expect(revocations).toEqual([])
  await beta.getByRole('button', { name: '撤销 beta.user 的部门主管授权', exact: true }).click()
  await page.getByRole('dialog', { name: '撤销授权', exact: true }).getByRole('button', { name: '确认撤销', exact: true }).click()
  await expect.poll(() => revocations.length).toBe(1)
  expect(revocations[0]).toEqual({ path: '/api/internal/admin/persons/p1/role-grants/g2/revoke', body: { expectedVersion: 7 } })
  await expect(page.getByRole('status').filter({ hasText: '该条角色授权已撤销，任职关系未变更' })).toBeVisible()
  await expect.poll(() => grantReads).toBeGreaterThan(2)
  await expect(beta.getByText('已撤销', { exact: true })).toBeVisible()
  await expect(beta.getByRole('button', { name: /撤销 beta\.user/ })).toHaveCount(0)
  await expect(alpha.getByRole('button', { name: '撤销 alpha.user 的部门职员授权', exact: true })).toBeVisible()
  expect(paths.filter(path => path.endsWith('/end'))).toEqual([])
})

test('撤销授权遇到已撤销或版本过期时显示中文冲突并重新读取独立授权接口', async ({ page }) => {
  const grant = { grantId: 'g1', roleCode: 'BID_STAFF', departmentId: 'd1', dataScope: 'DEPARTMENT', status: 'ACTIVE', version: 7 }
  const people = [{
    personId: 'p1', personCode: 'RY-ONE', displayName: '合成人员', status: 'ACTIVE', version: 5, membershipId: null, membershipVersion: 0,
    accounts: [{ accountId: 'a1', personId: 'p1', username: 'alpha.user', displayName: '合成人员', status: 'ACTIVE', version: 4, roles: [grant] }],
  }]
  const paths: string[] = []
  let grantReads = 0
  let body: unknown
  await page.route('**/api/internal/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    const send = (json: unknown) => route.fulfill({ json })
    paths.push(path)
    if (path.endsWith('/auth/me')) return send(admin)
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/environment')) return send({ database: '合成隔离环境', mode: 'LOCAL' })
    if (path.endsWith('/account-identities/departments')) return send([{ departmentId: 'd1', departmentCode: 'BID_ONE', departmentName: '合成投标一部', departmentType: 'BID' }])
    if (path.endsWith('/department-persons')) return send(people)
    if (path.endsWith('/persons/p1/role-grants')) {
      grantReads++
      return send({ personId: 'p1', accounts: [{ accountId: 'a1', username: 'alpha.user', displayName: '合成人员', status: 'ACTIVE', grants: [grant] }] })
    }
    if (path.endsWith('/persons/p1/role-grants/g1/revoke')) {
      body = request.postDataJSON()
      return route.fulfill({ status: 409, json: { message: 'grant already revoked or version expired' } })
    }
    return send([])
  })
  await page.goto(root + '/#/access/accounts')
  await chooseAdminOption(page.getByRole('combobox', { name: '办理部门', exact: true }), '合成投标一部')
  await chooseAdminOption(page.getByRole('combobox', { name: '人员', exact: true }), '合成人员')
  await page.getByRole('article', { name: '账号 alpha.user', exact: true }).getByRole('button', { name: '撤销 alpha.user 的部门职员授权', exact: true }).click()
  await page.getByRole('dialog', { name: '撤销授权', exact: true }).getByRole('button', { name: '确认撤销', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: '该授权已被撤销或版本已过期，请刷新后核对。' })).toBeVisible()
  await expect(page.getByText('该条角色授权已撤销')).toHaveCount(0)
  await expect.poll(() => grantReads).toBeGreaterThan(1)
  expect(body).toEqual({ expectedVersion: 7 })
})
