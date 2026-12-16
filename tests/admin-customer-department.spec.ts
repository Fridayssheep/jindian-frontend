import { chooseAdminOption } from './helpers/adminControls'
import { test, expect } from '@playwright/test'
import { adminWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'

test('客户查询必须有部门且切换部门清除联系人', async ({ page }) => {
  const requests: string[] = []
  await page.route('**/api/**', async route => {
    const u = new URL(route.request().url()), p = u.pathname
    const send = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) })
    if (p.endsWith('/auth/me')) return send({ accountId: 'admin', displayName: '合成管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] })
    if (p.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (p.endsWith('/environment')) return send({ database: 'isolated_customer_scope', mode: '隔离测试' })
    if (p.endsWith('/dictionary-types') || p.endsWith('/dictionary-items') || p.endsWith('/projects') || p.endsWith('/organization-subjects')) return send([])
    if (p.endsWith('/admin/departments')) return send([{ departmentId: 'one', departmentCode: 'BM202610090001', departmentName: '投标一部', subjectName: '今典' }, { departmentId: 'two', departmentCode: 'BM202610090002', departmentName: '投标二部', subjectName: '今典' }])
    if (p.endsWith('/customers')) {
      const department = u.searchParams.get('departmentId'); expect(department).toBeTruthy(); requests.push(department!)
      return send([{ id: department + '-customer', code: department, name: department === 'one' ? '一部客户' : '二部客户', departmentId: department, departmentName: department === 'one' ? '投标一部' : '投标二部', status: 'ACTIVE', version: 0 }])
    }
    if (p.endsWith('/contacts')) { expect(u.searchParams.get('departmentId')).toBe('one'); return send([{ id: 'contact', customerId: 'one-customer', name: '一部联系人', status: 'ACTIVE', version: 0 }]) }
    return send([])
  })
  await page.goto('http://127.0.0.1:5191/#/master-data/customers')
  await expect(page.getByText('请先选择部门，再查询或新增客户。')).toBeVisible()
  expect(requests).toEqual([])
  await page.getByRole('combobox', { name: '客户所属部门', exact: true }).click(); await expect(page.getByRole('option', { name: '投标一部（BM202610090001）' })).toBeVisible(); await page.keyboard.press('Escape')
  await chooseAdminOption(page.getByRole('combobox', { name: '客户所属部门', exact: true }), /^投标一部|^一部/)
  await page.getByRole('row').filter({ hasText: '一部客户' }).getByRole('button', { name: '联系人', exact: true }).click()
  await expect(page.getByText('一部联系人', { exact: true })).toBeVisible()
  await chooseAdminOption(page.getByRole('combobox', { name: '客户所属部门', exact: true }), /^投标二部|^二部/)
  await expect(page.getByRole('row').filter({ hasText: '二部客户' })).toBeVisible()
  await expect(page.getByText('一部联系人', { exact: true })).toHaveCount(0)
  await expect(page.getByText('选择客户后管理联系人')).toBeVisible()
  expect(requests).toEqual(['one', 'two'])
})
