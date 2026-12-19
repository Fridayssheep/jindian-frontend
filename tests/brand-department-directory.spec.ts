import { expect, test, type Page } from '@playwright/test'
import { brandBankScopeContext, brandDutiesContext, brandDepartmentId, brandIdentity } from './helpers/brandBusinessContextFixture'
import type { BusinessDuty } from '../src/shared/types/identityaccess/businessContext'

const brandUrl = process.env.BRAND_E2E_URL || 'http://127.0.0.1:5192'
const cards = [
  { accountReferenceId: 'basic', accountName: '品牌基本账户', accountAttribute: 'BASIC' },
  { accountReferenceId: 'general', accountName: '品牌一般账户', accountAttribute: 'GENERAL' },
  { accountReferenceId: 'reserve', accountName: '人员备用金', accountAttribute: 'PRIVATE_RESERVE', accountHolder: '品牌职员' },
  { accountReferenceId: 'legacy', accountName: '历史待分类账户', accountAttribute: null },
].map(card => ({ ...card, subjectId: 'brand-subject', departmentId: null, bankName: '测试银行', maskedAccountNumber: '****1234', status: 'ACTIVE', version: 0,
  allowedActions: ['UPDATE_ACCOUNT', 'DISABLE_ACCOUNT'],
}))

async function fixture(page: Page, duty: BusinessDuty = 'BID_STAFF') {
  const state = { peopleStatus: 200, bankStatus: 200, contactReads: 0, cardReads: 0, peopleTotal: 1, filters: new URLSearchParams() }
  await page.route('**/api/internal/**', route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: brandIdentity({
      grants: [{ departmentId: brandDepartmentId, departmentType: 'BRAND', roleCode: duty, dataScope: 'DEPARTMENT' }],
    }) })
    if (path.endsWith('/auth/me/business-contexts')) return route.fulfill({ json: [brandDutiesContext([duty])] })
    if (path.startsWith('/api/internal/organization/') || path.startsWith('/api/internal/finance/')) {
      expect(request.headers()['x-jindian-business-department-id']).toBe(brandDepartmentId)
      expect(url.searchParams.has('departmentId')).toBe(false)
    }
    if (path.endsWith('/organization/department-persons')) {
      state.filters = url.searchParams
      if (state.peopleStatus !== 200) return route.fulfill({ status: state.peopleStatus, json: { message: '当前品牌人员读取失败，请重试' } })
      const pageNumber = Number(url.searchParams.get('page') || 1)
      const people = Array.from({ length: state.peopleTotal }, (_, index) => ({
        personId: `brand-employee-${index}`, departmentId: brandDepartmentId, personCode: `P${index + 1}`,
        displayName: index === 0 ? '品牌职员' : `品牌人员 ${index + 1}`,
        status: 'ACTIVE', positionName: '经办人', userType: 'INTERNAL', maskedPhone: '138****8000', username: null,
      }))
      const matchingPeople = url.searchParams.get('name') === '无此人员' ? [] : people
      const items = matchingPeople.slice((pageNumber - 1) * 20, pageNumber * 20)
      return route.fulfill({ json: { results: { items, total: matchingPeople.length, page: pageNumber, pageSize: 20 }, activeCount: matchingPeople.length, inactiveCount: 0 } })
    }
    if (path.endsWith('/finance/context') && url.searchParams.get('include') === 'bankAccountScopes') return route.fulfill({ json: brandBankScopeContext() })
    if (path.endsWith('/finance/bank-accounts')) return route.fulfill({ status: state.bankStatus, json: state.bankStatus === 200 ? cards : { message: '账户暂不可用' } })
    if (path.endsWith('/finance/subjects/brand-companies')) return route.fulfill({ json: [
      { subjectId: 'party-brand', subjectName: '往来品牌', subjectCode: 'BR001', subjectType: 'AGENT', status: 'ACTIVE' },
      { subjectId: 'party-brand-two', subjectName: '往来品牌乙', subjectCode: 'BR002', subjectType: 'AGENT', status: 'ACTIVE' },
    ] })
    if (path.endsWith('/party-brand/contacts')) { state.contactReads++; return route.fulfill({ json: [{ contactId: 'contact', subjectId: 'party-brand', name: '品牌联系人甲', status: 'ACTIVE', version: 0 }] }) }
    if (path.includes('/counterparty-bank-accounts/AGENT/')) {
      state.cardReads++
      const partyId = path.split('/').at(-1)
      return route.fulfill({ json: { partyKind: 'AGENT', partyId, departmentId: brandDepartmentId, accounts: cards, allowedActions: [] } })
    }
    return route.fulfill({ json: [] })
  })
  return state
}

test('品牌部门管理显示人员和账套入口，本部门人员支持筛选与脱敏详情', async ({ page }, testInfo) => {
  const state = await fixture(page)
  await page.goto(`${brandUrl}/#/people`)
  await expect(page.getByText('基础资料', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: '人员管理', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: '账套管理', exact: true })).toBeVisible()
  await expect(page.locator('a[href="#/documents"]')).toHaveCount(0)
  await expect(page.getByText('部门管理', { exact: true })).toBeVisible()
  const row = page.getByRole('row').filter({ hasText: '品牌职员' })
  await expect(row).toContainText('人员备用金')
  await expect(row).toContainText('138****8000')
  await expect(row).not.toContainText('品牌基本账户')
  await row.getByRole('button', { name: '查看', exact: true }).click()
  const drawer = page.getByRole('dialog', { name: '人员详情' })
  await expect(drawer).toContainText('未开通')
  await expect(drawer).toContainText('测试品牌部')
  await expect(drawer).toContainText('138****8000')
  await drawer.getByRole('button', { name: '关闭', exact: true }).click()
  await page.screenshot({ path: testInfo.outputPath('品牌部门管理-人员.png'), fullPage: true, animations: 'disabled' })
  await page.getByPlaceholder('姓名或人员编号').fill('无此人员')
  await page.getByRole('button', { name: '更多筛选', exact: true }).click()
  await page.getByPlaceholder('职位', { exact: true }).fill('经办人')
  await page.getByRole('button', { name: '查询', exact: true }).click()
  await expect(row).toHaveCount(0)
  expect(state.filters.get('name')).toBe('无此人员')
  expect(state.filters.get('position')).toBe('经办人')
  await page.getByRole('button', { name: '重置', exact: true }).click()
  await expect(row).toBeVisible()
})

test('品牌人员列表翻页后按新页请求数据，提交筛选时回到第一页', async ({ page }) => {
  const state = await fixture(page)
  state.peopleTotal = 21
  await page.goto(`${brandUrl}/#/people`)
  await expect(page.getByRole('cell', { name: '品牌职员', exact: true })).toBeVisible()
  await page.getByLabel(/^(第 2 页|page 2)$/i).click()
  await expect(page.getByRole('cell', { name: '品牌人员 21', exact: true })).toBeVisible()
  expect(state.filters.get('page')).toBe('2')
  await page.getByPlaceholder('姓名或人员编号').fill('无此人员')
  await page.getByRole('button', { name: '查询', exact: true }).click()
  await expect(page.getByText('暂无人员', { exact: true })).toBeVisible()
  expect(state.filters.get('page')).toBe('1')
})

for (const type of [
  { code: 'BASIC', label: '基本户', account: '品牌基本账户' },
  { code: 'GENERAL', label: '一般户', account: '品牌一般账户' },
  { code: 'PRIVATE_RESERVE', label: '私人备用金账户', account: '人员备用金' },
]) {
  test(`品牌账套${type.label}独立筛选，新增自动填入类型并可查看待分类账户`, async ({ page }, testInfo) => {
    await fixture(page)
    await page.goto(`${brandUrl}/#/account-sets?accountType=${type.code}`)
    await expect(page.getByRole('tab', { name: type.label, exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('cell', { name: type.account, exact: true })).toBeVisible()
    for (const card of cards.filter(card => card.accountAttribute !== type.code)) await expect(page.getByRole('cell', { name: card.accountName, exact: true })).toHaveCount(0)
    await expect(page.getByRole('tab', { name: '个人银行卡', exact: true })).toHaveCount(type.code === 'PRIVATE_RESERVE' ? 1 : 0)
    await page.getByRole('button', { name: '新增银行账户', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '新增银行账户' })
    if (type.code === 'BASIC') {
      await expect(dialog).toContainText('本品牌已维护基本户，每个品牌只能保留一个')
    } else {
      await expect(dialog.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '本方账户类型' }) }).locator('.el-select__selected-item').getByText(type.label, { exact: true })).toBeVisible()
    }
    await dialog.getByRole('button', { name: '取消', exact: true }).click()
    await page.getByText('查看类型待补齐的账户', { exact: true }).click()
    await expect(page.getByRole('checkbox', { name: '查看类型待补齐的账户' })).toBeChecked()
    await expect(page.getByRole('cell', { name: '历史待分类账户', exact: true })).toBeVisible()
    await page.getByText('查看类型待补齐的账户', { exact: true }).click()
    if (type.code === 'BASIC') await page.screenshot({ path: testInfo.outputPath('品牌部门管理-账套.png'), fullPage: true, animations: 'disabled' })
  })
}

test('品牌主管在所选品牌账套维护本方账户并提交版本', async ({ page }) => {
  await fixture(page, 'BID_SUPERVISOR')
  const base = '/api/internal/finance/bank-accounts'
  const id = 'brand-owned-card'
  const writes: { method: string; path: string; body: unknown }[] = []
  let account = { ...cards[1]!, accountReferenceId: id, accountName: '合成品牌账户' }
  let exists = false
  await page.route(url => url.pathname === base || url.pathname.startsWith(`${base}/`), async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const method = request.method()
    expect(request.headers()['x-jindian-business-department-id']).toBe(brandDepartmentId)
    if (method === 'GET') return route.fulfill({ json: exists ? [account] : [] })
    const body = request.postDataJSON()
    writes.push({ method, path, body })
    if (path === base) {
      exists = true
      return route.fulfill({ status: 201, json: account })
    }
    expect(body.expectedVersion).toBe(account.version)
    if (path.endsWith('/status')) {
      account = { ...account, status: body.active ? 'ACTIVE' : 'INACTIVE', version: account.version + 1,
        allowedActions: body.active ? ['UPDATE_ACCOUNT', 'DISABLE_ACCOUNT'] : ['ENABLE_ACCOUNT', 'DELETE_ACCOUNT'] }
    } else if (path.endsWith('/delete')) {
      exists = false
    } else {
      account = { ...account, accountName: body.account.accountName, version: account.version + 1 }
      return route.fulfill({ json: account })
    }
    return route.fulfill({ status: 204 })
  })

  await page.goto(`${brandUrl}/#/account-sets?accountType=GENERAL`)
  await expect(page.getByText('本品牌核算主体', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '新增银行账户', exact: true }).click()
  const add = page.getByRole('dialog', { name: '新增银行账户', exact: true })
  await add.getByLabel('账户名称', { exact: true }).fill('合成品牌账户')
  await add.getByLabel('开户银行', { exact: true }).fill('测试银行')
  await add.getByLabel('完整银行账号').fill('0000000000001234')
  await add.getByRole('button', { name: '保存', exact: true }).click()
  await expect(add).toBeHidden()

  await page.getByRole('row', { name: /合成品牌账户/ }).getByRole('button', { name: '编辑', exact: true }).click()
  const edit = page.getByRole('dialog', { name: '编辑银行账户', exact: true })
  await expect(edit.getByLabel('替换银行账号', { exact: true })).toHaveValue('')
  await edit.getByLabel('账户名称', { exact: true }).fill('合成品牌账户更新')
  await edit.getByRole('button', { name: '保存', exact: true }).click()
  await expect(edit).toBeHidden()
  const row = page.getByRole('row', { name: /合成品牌账户更新/ })
  await page.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '账户状态', exact: true }) }).click()
  await page.getByRole('option', { name: '全部账户', exact: true }).click()
  await row.getByRole('button', { name: '停用', exact: true }).click()
  await row.getByRole('button', { name: '恢复', exact: true }).click()
  await row.getByRole('button', { name: '停用', exact: true }).click()
  await row.getByRole('button', { name: '删除', exact: true }).click()
  const remove = page.getByRole('dialog', { name: '删除银行账户', exact: true })
  await remove.getByPlaceholder('删除原因').fill('合成测试账户清理')
  await remove.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect(row).toHaveCount(0)

  expect(writes).toEqual([
    { method: 'POST', path: base, body: { accountName: '合成品牌账户', bankName: '测试银行', maskedAccountNumber: '0000000000001234', accountAttribute: 'GENERAL' } },
    { method: 'PUT', path: `${base}/${id}`, body: { expectedVersion: 0, account: { accountName: '合成品牌账户更新', bankName: '测试银行', maskedAccountNumber: '', accountAttribute: 'GENERAL' } } },
    { method: 'PUT', path: `${base}/${id}/status`, body: { active: false, expectedVersion: 1 } },
    { method: 'PUT', path: `${base}/${id}/status`, body: { active: true, expectedVersion: 2 } },
    { method: 'PUT', path: `${base}/${id}/status`, body: { active: false, expectedVersion: 3 } },
    { method: 'POST', path: `${base}/${id}/delete`, body: { expectedVersion: 4, reason: '合成测试账户清理' } },
  ])
})

test('品牌联系人与银行卡分开维护，跨页保留当前品牌单位', async ({ page }) => {
  const state = await fixture(page)
  await page.goto(`${brandUrl}/#/people?section=AGENT`)
  await page.getByRole('row').filter({ hasText: '往来品牌' }).getByRole('cell', { name: '往来品牌', exact: true }).click()
  const contacts = page.getByRole('dialog', { name: '联系人', exact: true })
  await expect(contacts.getByRole('cell', { name: '品牌联系人甲', exact: true })).toBeVisible()
  expect(state.cardReads).toBe(0)
  await contacts.getByRole('button', { name: '关闭', exact: true }).click()
  await page.getByRole('link', { name: '前往账套管理', exact: true }).click()
  await expect(page.getByRole('tab', { name: '品牌公司账户' })).toHaveAttribute('aria-selected', 'true')
  const contactReads = state.contactReads
  await page.getByRole('row').filter({ hasText: '往来品牌' }).getByRole('cell', { name: '往来品牌', exact: true }).click()
  const accounts = page.getByRole('dialog', { name: '银行卡维护', exact: true })
  await expect(accounts.getByRole('cell', { name: '品牌基本账户', exact: true })).toBeVisible()
  await expect(accounts.getByRole('cell', { name: '品牌一般账户', exact: true })).toHaveCount(0)
  await accounts.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '银行卡账户类型筛选' }) }).click()
  await page.getByRole('option', { name: '账户类型待补齐', exact: true }).click()
  await expect(accounts.getByRole('cell', { name: '历史待分类账户', exact: true })).toBeVisible()
  await expect(accounts.getByRole('cell', { name: '品牌基本账户', exact: true })).toHaveCount(0)
  expect(state.contactReads).toBe(contactReads)
  await accounts.getByRole('button', { name: '关闭', exact: true }).click()
  await page.getByRole('cell', { name: '往来品牌乙', exact: true }).click()
  await expect(accounts).toContainText('往来品牌乙')
  await expect(accounts.getByRole('cell', { name: '品牌基本账户', exact: true })).toBeVisible()
  await accounts.getByRole('button', { name: '关闭', exact: true }).click()
  await page.getByRole('link', { name: '前往人员管理', exact: true }).click()
  await expect(page).toHaveURL(/entryId=party-brand-two/)
})

test('品牌账户读取失败保留人员列表，人员错误提示醒目且支持重试', async ({ page }) => {
  const state = await fixture(page)
  state.bankStatus = 503
  await page.goto(`${brandUrl}/#/people`)
  await expect(page.getByRole('cell', { name: '品牌职员', exact: true })).toBeVisible()
  await expect(page.getByText('本部门账户读取失败，人员列表已保留；请重试后查看持有人账户。')).toBeVisible()
  state.peopleStatus = 503
  await page.getByRole('button', { name: '查询', exact: true }).click()
  // 筛选未变化时用路由重新进入，重新触发本页查询。
  await page.reload()
  const alert = page.locator('.department-people > .el-alert--error')
  await expect(alert).toContainText('当前品牌人员读取失败，请重试')
  await expect(alert).toHaveCSS('border-left-width', '4px')
  state.peopleStatus = 200
  await page.getByRole('button', { name: '重新读取人员', exact: true }).click()
  await expect(page.getByRole('cell', { name: '品牌职员', exact: true })).toBeVisible()
})
