import { chooseAdminOption } from './helpers/adminControls'
import { test, expect } from '@playwright/test'
import { expectUnifiedTableActions } from './helpers/tableRowActionsAppearance'
import { adminWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'
test('核算主体配置、账号授予与冲突反馈', async ({ page }) => {
 let signed = true, renamed = false, granted = false
 const subject = { financeSubjectId: 'brand', code: 'BRAND_A', name: '合成品牌', type: 'AGENT', status: 'ACTIVE', version: 0, source: '合成验证档案' }
 await page.route('**/api/**', async route => {
  const r = route.request(), p = new URL(r.url()).pathname
  const send = (x: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) })
  if (p.endsWith('/auth/login')) { signed = true; return send({}) }
  if (p.endsWith('/auth/csrf')) return route.fulfill({ headers: { 'set-cookie': 'XSRF-TOKEN=synthetic; Path=/' }, contentType: 'application/json', body: '{}' })
  if (p.endsWith('/auth/me')) return send(signed ? { accountId: 'admin', displayName: '管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] } : { message: '请登录' }, signed ? 200 : 401)
  if (p.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities(signed), signed ? 200 : 401)
  if (p.endsWith('/environment')) return send({ database: 'jindian_foundation_test_v2' })
  if (p.endsWith('/dictionary-types')) return send([])
  if (p.endsWith('/dictionary-items')) return send([])
  if (p.endsWith('/subjects/brand') && r.method() === 'PUT') { expect(r.postDataJSON().code).toBe('BRAND_A'); renamed = true; return send({ message: '主体配置已变化，请刷新后重试' }, 409) }
  if (p.endsWith('/subjects')) return send([subject])
  if (p.endsWith('/department-links')) return send([{ departmentId: 'dep', departmentCode: 'BID_ONE', departmentName: '投标一部', organizationSubjectId: 'org', financeSubjectId: null, version: 0 }])
  if (p.endsWith('/accounts')) return send([{ accountId: 'account', username: 'brand-user', displayName: '品牌人员' }])
  if (p.endsWith('/brand-bindings/account') && r.method() === 'PUT') { expect(r.postDataJSON()).toMatchObject({ financeSubjectId: 'brand', active: true, expectedVersion: 0 }); granted = true; return send({}) }
  if (p.endsWith('/brand-bindings')) return send(granted ? [{ accountId: 'account', username: 'brand-user', financeSubjectId: 'brand', subjectName: '合成品牌', status: 'ACTIVE', version: 1, roleCode: 'BRAND_OPERATOR' }] : [])
  return send([])
 })
 await page.goto('http://127.0.0.1:5191/#/master-data/accounting')
 await expect(page.getByRole('heading', { name: '核算主体', exact: true }).last()).toBeVisible()
 await expectUnifiedTableActions(page.getByRole('row', { name: /合成品牌/ }).locator('.table-row-actions'))
 await page.screenshot({ path: 'test-results/ui-review/button-admin-accounting.png', fullPage: true })
 await page.getByRole('button', { name: '编辑资料' }).click(); await expect(page.getByLabel('编码', { exact: true })).toHaveCount(0); await page.getByLabel('名称', { exact: true }).fill('合成修改'); await page.getByRole('button', { name: '保存', exact: true }).click(); await expect(page.getByRole('dialog').getByRole('alert')).toContainText('主体配置已变化'); expect(renamed).toBeTruthy(); await page.getByRole('button', { name: '取消', exact: true }).click()
})

test('新建品牌公司时必须绑定有效运营中心，映射失败可安全重试', async ({ page }) => {
 let signed = true, subjectCreates = 0, mappingAttempts = 0, mappingCreated = false
 const center = { departmentId: 'center-1', departmentCode: 'OPS_ONE', departmentName: '接口测试运营中心', departmentType: 'OPERATIONS_CENTER', financeSubjectId: 'ops-finance', version: 0 }
 await page.route('**/api/**', async route => {
  const request = route.request(), path = new URL(request.url()).pathname
  const send = (value: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) })
  if (path.endsWith('/auth/login')) { signed = true; return send({}) }
  if (path.endsWith('/auth/csrf')) return route.fulfill({ headers: { 'set-cookie': 'XSRF-TOKEN=synthetic; Path=/' }, contentType: 'application/json', body: JSON.stringify({ headerName: 'X-XSRF-TOKEN' }) })
  if (path.endsWith('/auth/me')) return send(signed ? { accountId: 'admin', displayName: '管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] } : {}, signed ? 200 : 401)
  if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities(signed), signed ? 200 : 401)
  if (path.endsWith('/environment')) return send({ database: 'jindian_foundation_test_v2' })
  if (path.endsWith('/accounting-configuration/subjects') && request.method() === 'POST') {
   subjectCreates++
   expect(request.postDataJSON()).toMatchObject({ name: '接口联调品牌', type: 'AGENT', status: 'ACTIVE' })
   return send({ financeSubjectId: 'new-brand', code: 'BRAND_TEST', name: '接口联调品牌', type: 'AGENT', status: 'ACTIVE', version: 0 }, 201)
  }
  if (path.endsWith('/accounting-configuration/subjects')) return send([])
  if (path.endsWith('/accounting-configuration/department-links')) return send([])
  if (path.endsWith('/admin/departments') && new URL(request.url()).searchParams.get('departmentType') === 'OPERATIONS_CENTER') return send([center])
  if (path.endsWith('/brand-operations-center-mappings') && request.method() === 'GET') return send(mappingCreated ? [{ mappingId: 'map-1', brandSubjectId: 'new-brand', brandSubjectName: '接口联调品牌', operationsDepartmentId: 'center-1', operationsDepartmentName: center.departmentName, status: 'ACTIVE', validFrom: '2026-11-05T00:00:00Z', validTo: null, version: 0 }] : [])
  if (path.endsWith('/brand-operations-center-mappings') && request.method() === 'POST') {
   mappingAttempts++
   expect(request.postDataJSON()).toEqual({ brandSubjectId: 'new-brand', operationsDepartmentId: 'center-1' })
   if (mappingAttempts === 1) return send({ message: '临时服务错误' }, 500)
   mappingCreated = true
   return send({ mappingId: 'map-1', brandSubjectId: 'new-brand', brandSubjectName: '接口联调品牌', operationsDepartmentId: 'center-1', operationsDepartmentName: center.departmentName, status: 'ACTIVE', validFrom: '2026-11-05T00:00:00Z', validTo: null, version: 0 }, 201)
  }
  return send([])
 })
 await page.goto('http://127.0.0.1:5191/#/master-data/accounting')
 await page.getByRole('button', { name: '新增核算主体' }).click()
 await page.getByLabel('名称', { exact: true }).fill('接口联调品牌')
 await page.getByRole('combobox', { name: '绑定运营中心', exact: true }).click()
 await page.getByRole('option', { name: '接口测试运营中心（OPS_ONE）' }).click()
 await page.getByRole('button', { name: '创建并绑定' }).click()
 await expect(page.getByRole('dialog').getByRole('alert')).toContainText('品牌公司“接口联调品牌”已创建，但运营中心绑定未完成')
 await page.getByRole('button', { name: '重试绑定' }).click()
 await expect(page.getByText('品牌公司已与运营中心绑定', { exact: true })).toBeVisible()
 expect(subjectCreates).toBe(1)
 expect(mappingAttempts).toBe(2)
 expect(mappingCreated).toBeTruthy()
})

test('开发银行账户可以新建和停用，选择与账户归属保持一致', async ({ page }) => {
 let signed = true
 let account: any = null
 await page.route('**/api/**', async route => {
  const r=route.request(), p=new URL(r.url()).pathname
  const send=(x: unknown, status=200)=>route.fulfill({ status, contentType:'application/json',body:JSON.stringify(x) })
  if(p.endsWith('/auth/login')) { signed=true;return send({}) }
  if(p.endsWith('/auth/me')) return send(signed?{accountId:'admin',displayName:'管理员',grants:[{roleCode:'SYSTEM_ADMIN',dataScope:'ALL'}]}:{},signed?200:401)
  if (p.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities(signed), signed ? 200 : 401)
  if(p.endsWith('/auth/csrf')) return route.fulfill({headers:{'set-cookie':'XSRF-TOKEN=synthetic; Path=/'},contentType:'application/json',body:JSON.stringify({headerName:'X-XSRF-TOKEN'})})
  if(p.endsWith('/environment')) return send({database:'jindian_foundation_test_v2'})
  if(p.endsWith('/subjects')) return send([{financeSubjectId:'s1',code:'TEST',name:'合成核算主体',type:'INTERNAL_DEPARTMENT',status:'ACTIVE',version:0}])
  if(p.endsWith('/bank-account-departments')) return send([{departmentId:'d1',departmentCode:'BM202610090003',departmentName:'投标一部'}])
  if(p.endsWith('/bank-accounts') && r.method()==='POST') {
   expect(r.postDataJSON()).toEqual({departmentId:'d1',accountName:'合成账户',bankName:'合成银行',maskedAccountNumber:'622200001234',accountAttribute:'BASIC',accountHolder:''})
   account={account_reference_id:'b1',finance_subject_id:'s1',department_id:'d1',department_name:'投标一部',account_name_snapshot:'合成账户',bank_name_snapshot:'合成银行',masked_account_no_snapshot:'6222****1234',status:'ACTIVE'}
   return send(account,201)
  }
  if(p.endsWith('/bank-accounts')) return send(account?[account]:[])
  if(p.endsWith('/b1/status')) { expect(r.postDataJSON()).toEqual({active:false});account.status='INACTIVE';return route.fulfill({status:204}) }
  return send([])
 })
 await page.goto('http://127.0.0.1:5191/#/master-data/banks');await page.getByRole('button',{name:'查看账户'}).click()
 await page.getByRole('button',{name:'新增银行账户'}).click();await page.getByRole('combobox', { name: '所属部门', exact: true }).click();await expect(page.getByRole('option',{name:'投标一部（BM202610090003）'})).toBeVisible();await page.keyboard.press('Escape');await chooseAdminOption(page.getByRole('combobox', { name: '所属部门', exact: true }), /合成杭运中心|合成部门|合成投标一部|投标一部/);await page.getByLabel('账户名称',{exact:true}).fill('合成账户');await page.getByLabel('开户银行',{exact:true}).fill('合成银行');await page.getByLabel('银行账号',{exact:true}).fill('6222 0000 1234');await page.getByRole('button',{name:'保存账户'}).click()
 await expect(page.getByText('合成账户',{exact:true})).toBeVisible();await page.getByRole('button',{name:'停用',exact:true}).click();await expect(page.getByRole('button',{name:'启用',exact:true})).toBeVisible()
})
