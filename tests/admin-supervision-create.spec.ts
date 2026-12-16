import { expect, test, type Page } from '@playwright/test'
import { adminWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'

const admin = { accountId: 'admin', displayName: '管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] }
const creationContext = {
  projects: [{
    id: 'project-1', name: '接口监理项目', status: 'ACTIVE', archived: false, ready: true, version: 3,
    parties: [{ projectPartyId: 'party-1', role: 'OPERATIONS_CENTER', sourceId: 'operations-center-1', name: '运营中心甲' }],
    handoverSources: [{
      sourceTenderPrimaryTaskId: 'source-tender-1', expectedHandoverVersion: 5, sourceTaskVersion: 8,
      sourceTenderCaseId: 'case-1', sourceOpeningResultId: 'result-1', sourceHandoverTaskId: 'handover-1',
      awardAmount: 123456.78, implementationDepartmentId: 'impl-1', handoverAt: '2026-11-08T00:00:00Z',
    }],
  }],
  responsibleAccounts: [{ id: 'operations-owner', name: '运营负责人' }],
  templates: [{ templateId: 'template-1', templateCode: 'SUPERVISION_DEFAULT', templateName: '监理默认模板', currentVersion: 2, version: 1 }],
  defaultTemplateVersionId: 'template-version-1',
  allowedActions: ['CREATE'],
}

async function fixture(page: Page) {
  const writes: Array<{ path: string; body: any }> = []
  await page.context().addCookies([{ name: 'XSRF-TOKEN', value: 'contract-csrf', url: 'http://127.0.0.1' }])
  await page.route('**/api/internal/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname
    const send = (json: unknown, status = 200) => route.fulfill({ status, json })
    if (path.endsWith('/auth/me')) return send(admin)
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/auth/csrf')) return route.fulfill({ headers: { 'set-cookie': 'XSRF-TOKEN=contract-csrf; Path=/' }, json: { cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' } })
    if (path.endsWith('/environment')) return send({ database: 'isolated_fixture' })
    if (path === '/api/internal/supervision/creation-context') return send(creationContext)
    if (path === '/api/internal/supervision/tasks' && request.method() === 'POST') {
      const body = request.postDataJSON()
      writes.push({ path, body })
      return send({ task: { id: 'supervision-new', code: 'YJ-20261108-001', projectId: 'project-1', responsibleAccountId: 'operations-owner', status: 'OPEN', version: 0 }, name: '接口监理项目 · 工程监理' }, 201)
    }
    return send([])
  })
  return { writes }
}

test('ADMIN创建监理任务必须显式选择未承接来源并提交真实来源ID与就绪版本', async ({ page }) => {
  const state = await fixture(page)
  await page.goto('http://127.0.0.1:5191/#/supervision/create')
  await expect(page.getByRole('heading', { name: '创建监理任务', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: '创建监理任务', exact: true })).toBeVisible()
  const project = page.getByRole('combobox', { name: '选择监理项目' })
  const source = page.getByRole('combobox', { name: '选择未承接的投标移交来源' })
  const sourceSelect = page.locator('.el-form-item').filter({ hasText: '投标移交来源' }).locator('.el-select')
  const submit = page.getByRole('button', { name: '创建监理任务', exact: true })
  await expect(submit).toBeDisabled()

  await project.click()
  await page.getByRole('option', { name: '接口监理项目', exact: true }).click()
  await expect(source).toBeEnabled()
  await expect(sourceSelect).toContainText('请选择本任务的真实来源')
  await expect(submit).toBeDisabled()

  await source.click()
  await expect(page.getByRole('option', { name: /source-tender-1 · 案卷 case-1 · 移交版本 5/ })).toBeVisible()
  await page.getByRole('option', { name: /source-tender-1 · 案卷 case-1 · 移交版本 5/ }).click()
  await expect(page.getByText('来源任务版本', { exact: true })).toBeVisible()
  await expect(page.getByText('8', { exact: true })).toBeVisible()
  await expect(submit).toBeEnabled()
  await submit.click()

  await expect(page.getByTestId('supervision-create-success')).toContainText('YJ-20261108-001')
  expect(state.writes).toHaveLength(1)
  expect(state.writes[0]!.body).toMatchObject({
    projectId: 'project-1',
    sourceTenderPrimaryTaskId: 'source-tender-1',
    responsibleAccountId: null,
    templateId: null,
    expectedProjectVersion: 3,
    expectedHandoverVersion: 5,
  })
  expect(state.writes[0]!.body.requestKey).toMatch(/^[0-9a-f-]{36}$/)
  await expect(sourceSelect).toContainText('请选择本任务的真实来源')
})
