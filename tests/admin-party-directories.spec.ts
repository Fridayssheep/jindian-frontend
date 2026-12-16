import { chooseAdminOption } from './helpers/adminControls'
import { test, expect } from '@playwright/test'
import { adminWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'

test('管理业主按常用部门治理共享主档及联系人', async ({ page }) => {
  await page.context().addCookies([{ name: 'XSRF-TOKEN', value: 'isolated-test-token', url: 'http://127.0.0.1:5191' }])
  const writes: unknown[] = []
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname
    const send = (value: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(value) })
    if (path.endsWith('/auth/csrf')) return send({ headerName: 'X-XSRF-TOKEN' })
    if (path.endsWith('/auth/me')) return send({ accountId: 'admin', displayName: '合成管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] })
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/environment')) return send({ database: 'isolated_party_test' })
    if (path.endsWith('/admin/departments')) return send([{ departmentId: 'one', departmentName: '一部', subjectName: '今典' }, { departmentId: 'two', departmentName: '二部', subjectName: '今典' }])
    if (path.includes('/admin/owner-units')) {
      if (path.endsWith('/contacts')) {
        expect(url.searchParams.get('departmentId')).toBe('one')
        return send([{ id: 'contact', customerId: 'new', name: '共享业主联系人', status: 'ACTIVE', version: 0 }])
      }
      if (route.request().method() === 'POST') {
        writes.push(route.request().postDataJSON())
        return send({ id: 'new', name: '合成业主', departmentId: 'two', status: 'ACTIVE', version: 0 })
      }
      expect(url.searchParams.get('departmentId')).toBeTruthy()
      return send([])
    }
    return send([])
  })
  await page.goto('http://127.0.0.1:5191/#/master-data/owners')
  await chooseAdminOption(page.getByRole('combobox', { name: '业主单位所属部门', exact: true }), /^投标一部|^一部/)
  await page.getByRole('button', { name: /新增业主单位/ }).click()
  await page.getByLabel('业主单位名称').fill('合成业主')
  await page.getByRole('button', { name: '保存业主单位', exact: true }).click()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]).toEqual({ departmentId: 'one', name: '合成业主' })
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(page.getByRole('cell', { name: '共享业主联系人', exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/party-directory-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: 'test-results/party-directory-mobile.png', fullPage: true })
})
