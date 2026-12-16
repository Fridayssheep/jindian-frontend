import { expect, test, type Page } from '@playwright/test'
import type { BrandOperationsCenterMapping, ProjectOperationsRefreshInput, ProjectOperationsRefreshPreview, ProjectOperationsRefreshResult } from '../src/portals/admin/services/management/brandOperationsCenterMappings'
import { adminWorkspaceCapabilities } from './helpers/workspaceCapabilitiesFixture'

async function fixture(page: Page) {
  const state = {
    mapping: null as BrandOperationsCenterMapping | null, conflict: false,
    writes: [] as Array<{ path: string; method: string; body: unknown }>, previews: [] as URL[],
    refreshBlocked: false, refreshConflict: false, refreshDenied: false, loseRefreshResponse: false,
    refreshVersion: 3, refreshTaskIds: [] as string[], refreshPreviewCounts: {} as Record<string, number>,
    refreshWrites: [] as ProjectOperationsRefreshInput[], receipts: new Map<string, ProjectOperationsRefreshResult>(),
    taskVersions: { tender: 7, 'tender-other': 4 } as Record<string, number>,
  }
  const projectPreview = (primaryTaskId = 'tender', fingerprint: 'a' | 'b' = 'a'): ProjectOperationsRefreshPreview => ({
    projectId: 'old-project', primaryTaskId, caseId: primaryTaskId === 'tender' ? 'case' : 'case-2',
    projectVersion: state.refreshVersion, primaryTaskVersion: state.taskVersions[primaryTaskId] ?? 0,
    brand: { kind: 'SUBJECT', recordId: 'brand', name: '测试品牌' },
    previousOperationsCenter: { kind: 'DEPARTMENT', recordId: state.taskVersions[primaryTaskId] === 7 ? 'center-a' : 'center-b', name: state.taskVersions[primaryTaskId] === 7 ? '运营中心甲' : '运营中心乙' },
    currentOperationsCenter: { kind: 'DEPARTMENT', recordId: 'center-b', name: '运营中心乙' },
    mappingId: 'mapping', mappingVersion: state.mapping?.version ?? 1,
    blockedReasons: state.refreshBlocked ? ['当前任务已有财务业务（含草稿），禁止刷新运营归属'] : [],
    sourceFingerprint: fingerprint.repeat(64),
  })
  await page.route('**/api/internal/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname, method = request.method()
    const send = (json: unknown, status = 200) => route.fulfill({ status, json })
    if (path.endsWith('/auth/me')) return send({ accountId: 'admin', displayName: '管理员', grants: [{ roleCode: 'SYSTEM_ADMIN', dataScope: 'ALL' }] })
    if (path.endsWith('/auth/me/workspace-capabilities')) return send(adminWorkspaceCapabilities())
    if (path.endsWith('/auth/csrf')) return route.fulfill({ headers: { 'set-cookie': 'XSRF-TOKEN=synthetic; Path=/' }, json: {} })
    if (path.endsWith('/environment')) return send({ database: 'isolated_fixture' })
    if (path.endsWith('/accounting-configuration/subjects')) return send([{ financeSubjectId: 'brand', code: 'B', name: '测试品牌', type: 'AGENT', status: 'ACTIVE', version: 0 }, { financeSubjectId: 'not-brand', name: '其他主体', type: 'CUSTOMER', status: 'ACTIVE' }])
    if (path.endsWith('/admin/departments')) {
      expect(url.searchParams.get('departmentType')).toBe('OPERATIONS_CENTER')
      return send([{ departmentId: 'center-a', departmentName: '运营中心甲' }, { departmentId: 'center-b', departmentName: '运营中心乙' }])
    }
    if (path.includes('/brand-operations-center-mappings')) {
      if (path.endsWith('/refresh-preview')) {
        expect(method).toBe('GET')
        const primaryTaskId = url.searchParams.get('primaryTaskId') || ''
        expect(primaryTaskId).toBeTruthy()
        state.refreshTaskIds.push(primaryTaskId)
        state.refreshPreviewCounts[primaryTaskId] = (state.refreshPreviewCounts[primaryTaskId] || 0) + 1
        const fingerprint = state.refreshPreviewCounts[primaryTaskId]! > 1 ? 'b' : 'a'
        return state.refreshDenied ? send({ message: '当前账号无权核查此任务' }, 403) : send(projectPreview(primaryTaskId, fingerprint))
      }
      if (path.endsWith('/refresh')) {
        const body = request.postDataJSON() as ProjectOperationsRefreshInput
        expect(method).toBe('POST')
        expect(Object.keys(body).sort()).toEqual(['expectedMappingVersion', 'expectedPrimaryTaskVersion', 'expectedProjectVersion', 'primaryTaskId', 'reason', 'requestKey', 'sourceFingerprint'])
        state.refreshWrites.push(body)
        if (state.refreshConflict) return send({ message: '映射版本已变化，请重新预览任务' }, 409)
        let result = state.receipts.get(body.requestKey)
        if (!result) {
          state.refreshVersion++
          state.taskVersions[body.primaryTaskId] = (state.taskVersions[body.primaryTaskId] || 0) + 1
          result = { projectId: 'old-project', primaryTaskId: body.primaryTaskId, projectVersion: state.refreshVersion, primaryTaskVersion: state.taskVersions[body.primaryTaskId]!, snapshot: projectPreview(body.primaryTaskId, 'b') }
          state.receipts.set(body.requestKey, result)
        }
        if (state.loseRefreshResponse) { state.loseRefreshResponse = false; return route.abort('failed') }
        return send(result)
      }
      if (path.endsWith('/impact-preview')) {
        expect(method).toBe('GET'); state.previews.push(url)
        return send({ brandSubjectId: 'brand', brandSubjectName: '测试品牌', currentMapping: state.mapping, proposedMapping: { active: url.searchParams.get('proposedActive') === 'true', operationsDepartmentId: url.searchParams.get('proposedOperationsDepartmentId'), operationsDepartmentName: '运营中心乙' }, historicalProjectsWillBeChanged: false, futureCreationBlocked: url.searchParams.get('proposedActive') === 'false', projects: { items: [{ projectId: 'old-project', projectName: '历史项目', primaryTaskId: 'tender', caseId: 'case', projectVersion: 3, primaryTaskVersion: 7, brandNameSnapshot: '测试品牌', operationsDepartmentIdSnapshot: 'center-a', operationsCenterNameSnapshot: '运营中心甲', classification: 'SNAPSHOT_PRESERVED', issues: [] }, { projectId: 'old-project', projectName: '历史项目', primaryTaskId: 'tender-other', caseId: 'case-2', projectVersion: 3, primaryTaskVersion: 4, brandNameSnapshot: '测试品牌', operationsDepartmentIdSnapshot: 'center-a', operationsCenterNameSnapshot: '运营中心甲', classification: 'SNAPSHOT_PRESERVED', issues: [] }, { projectId: 'missing', projectName: '待核查项目', primaryTaskId: 'tender-2', caseId: null, projectVersion: 0, primaryTaskVersion: 0, brandNameSnapshot: '测试品牌', operationsDepartmentIdSnapshot: null, operationsCenterNameSnapshot: null, classification: 'MISSING_SNAPSHOT', issues: ['原运营中心快照缺失，请人工核实'] }], page: 1, pageSize: 20, total: 3 } })
      }
      if (method === 'GET') return send(state.mapping ? [state.mapping] : [])
      const body = request.postDataJSON()
      state.writes.push({ path, method, body })
      if (state.conflict) return send({ message: '映射版本已变化，请刷新后重试' }, 409)
      if (path.endsWith('/disable')) {
        expect(body).toEqual({ expectedVersion: state.mapping!.version })
        state.mapping = { ...state.mapping!, status: 'INACTIVE', version: state.mapping!.version + 1 }
      } else if (method === 'PUT') {
        expect(body).toEqual({ operationsDepartmentId: 'center-b', expectedVersion: state.mapping!.version, active: true })
        state.mapping = { ...state.mapping!, operationsDepartmentId: body.operationsDepartmentId, operationsDepartmentName: '运营中心乙', version: state.mapping!.version + 1 }
      } else state.mapping = { mappingId: 'mapping', brandSubjectId: body.brandSubjectId, brandSubjectName: '测试品牌', operationsDepartmentId: body.operationsDepartmentId, operationsDepartmentName: '运营中心甲', status: 'ACTIVE', version: 0, validFrom: '2026-11-03', validTo: null }
      return send(state.mapping, method === 'POST' && !path.endsWith('/disable') ? 201 : 200)
    }
    return send([])
  })
  return state
}
async function choose(page: Page, label: string, name: string) {
  await page.getByRole('combobox', { name: label }).click()
  await page.getByRole('option', { name, exact: true }).click()
}

test('管理端新增、变更和停用映射前预览，正常旧快照不误报为错配', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const state = await fixture(page)
  await page.goto('http://127.0.0.1:5191/#/master-data/accounting')
  await page.getByRole('tab', { name: '品牌对应关系' }).click()
  await page.getByRole('button', { name: '新增对应关系', exact: true }).click()
  await choose(page, '配置品牌公司', '测试品牌')
  await choose(page, '对应运营中心', '运营中心甲')
  await page.getByRole('button', { name: '查看存量影响' }).click()
  await expect(page.getByTestId('mapping-impact-preview')).toContainText('正常历史快照，保留')
  await expect(page.getByTestId('mapping-impact-preview')).toContainText('参与方快照缺失')
  await page.screenshot({ path: '/tmp/jindian-package3-admin-mapping.png', fullPage: true })
  expect(errors).toEqual([])
  expect(state.writes).toHaveLength(0)
  await page.getByRole('button', { name: '保存对应关系' }).click()
  await expect.poll(() => state.mapping?.version).toBe(0)
  await page.getByRole('button', { name: '修改', exact: true }).click()
  await choose(page, '对应运营中心', '运营中心乙')
  await expect(page.getByRole('button', { name: '保存对应关系' })).toBeDisabled()
  await page.getByRole('button', { name: '查看存量影响' }).click()
  await expect(page.getByTestId('mapping-impact-preview')).toContainText('运营中心甲')
  await page.getByRole('button', { name: '保存对应关系' }).click()
  await expect.poll(() => state.mapping?.version).toBe(1)
  await page.getByRole('button', { name: '修改', exact: true }).click()
  await expect(page.getByRole('button', { name: '查看存量影响' })).toBeEnabled()
  await page.getByText('启用品牌对应关系', { exact: true }).click()
  await expect(page.getByRole('checkbox', { name: '启用品牌对应关系' })).not.toBeChecked()
  await page.getByRole('button', { name: '查看存量影响' }).click()
  await expect(page.getByTestId('mapping-impact-preview')).toContainText('停用后该品牌无法承接新的监理任务')
  await page.getByRole('button', { name: '保存对应关系' }).click()
  await expect.poll(() => state.mapping?.status).toBe('INACTIVE')
  expect(state.writes).toHaveLength(3)
  expect(state.writes.every(row => row.path.includes('/brand-operations-center-mappings'))).toBeTruthy()
})

test('映射版本冲突不显示保存成功并保留选择', async ({ page }) => {
  const state = await fixture(page)
  state.conflict = true
  await page.goto('http://127.0.0.1:5191/#/master-data/accounting')
  await page.getByRole('tab', { name: '品牌对应关系' }).click()
  await page.getByRole('button', { name: '新增对应关系', exact: true }).click()
  await choose(page, '配置品牌公司', '测试品牌')
  await choose(page, '对应运营中心', '运营中心甲')
  await page.getByRole('button', { name: '查看存量影响' }).click()
  await expect(page.getByTestId('mapping-impact-preview')).toBeVisible()
  await page.getByRole('button', { name: '保存对应关系' }).click()
  await expect(page.getByText('映射版本已变化，请刷新后重试')).toBeVisible()
  await expect(page.getByRole('button', { name: '保存对应关系' })).toBeDisabled()
  expect(state.mapping).toBeNull()
})

async function openProjectRefresh(page: Page, state: Awaited<ReturnType<typeof fixture>>) {
  state.mapping = { mappingId: 'mapping', brandSubjectId: 'brand', brandSubjectName: '测试品牌', operationsDepartmentId: 'center-b', operationsDepartmentName: '运营中心乙', status: 'ACTIVE', validFrom: '2026-11-03', validTo: null, version: 1 }
  await page.goto('http://127.0.0.1:5191/#/master-data/accounting')
  await expect(page).toHaveURL(/#\/master-data\/accounting$/)
  await expect(page).toHaveTitle('管理控制台')
  await page.getByRole('tab', { name: '品牌对应关系' }).click()
  await page.getByRole('button', { name: '修改', exact: true }).click()
  await choose(page, '配置品牌公司', '测试品牌')
  await page.getByRole('button', { name: '查看存量影响' }).click()
  await page.getByRole('button', { name: '核实并刷新历史项目case运营归属' }).click()
  const panel = page.getByTestId('project-operations-refresh')
  await expect(panel).toBeVisible()
  return panel
}

test('单任务刷新展示任务、版本与来源，填写核实原因后只提交受控原子命令', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()) })
  const state = await fixture(page)
  const panel = await openProjectRefresh(page, state)
  await expect(panel).toContainText('运营中心甲')
  await expect(panel).toContainText('运营中心乙')
  await expect(panel).toContainText('当前一级任务')
  await expect(panel).toContainText('tender')
  await expect(panel).toContainText('案卷：case')
  await expect(panel.getByTestId('project-refresh-task-version')).toHaveText('7')
  await expect(panel.getByRole('button', { name: '确认刷新此任务' })).toBeDisabled()
  expect(state.refreshWrites).toHaveLength(0)
  expect(state.refreshTaskIds).toEqual(['tender'])
  await panel.locator('summary').click()
  await expect(panel.locator('.refresh-verification')).toContainText('映射版本')
  await expect(panel.getByTestId('project-refresh-fingerprint')).toHaveText('a'.repeat(64))
  await panel.getByRole('textbox', { name: '核实与刷新原因' }).fill('已核实原配置错误，本次修正当前任务运营归属')
  await page.screenshot({ path: '/tmp/jindian-project-refresh-preview.png', fullPage: false })
  await panel.getByRole('button', { name: '确认刷新此任务' }).click()
  await expect(panel.getByTestId('project-refresh-success')).toHaveText('当前任务运营归属已更新')
  await expect(panel.getByTestId('project-refresh-result-version')).toHaveText('4')
  await expect(panel.getByTestId('project-refresh-result-task-version')).toHaveText('8')
  expect(state.refreshWrites).toHaveLength(1)
  expect(state.refreshWrites[0]).toMatchObject({ primaryTaskId: 'tender', expectedProjectVersion: 3, expectedPrimaryTaskVersion: 7, expectedMappingVersion: 1, sourceFingerprint: 'a'.repeat(64), reason: '已核实原配置错误，本次修正当前任务运营归属' })
  expect(state.refreshWrites[0].requestKey).toMatch(/^[\da-f-]{36}$/)
  await expect(panel.getByRole('button', { name: '确认刷新此任务' })).toHaveCount(0)
  await expect(panel.getByTestId('project-refresh-request-key')).toHaveText(state.refreshWrites[0].requestKey)
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  expect(errors).toEqual([])
  await page.screenshot({ path: '/tmp/jindian-project-refresh-success.png', fullPage: false })
})

test('同项目多个一级任务分别预览和刷新，兄弟任务版本不被消耗', async ({ page }) => {
  const state = await fixture(page)
  state.mapping = { mappingId: 'mapping', brandSubjectId: 'brand', brandSubjectName: '测试品牌', operationsDepartmentId: 'center-b', operationsDepartmentName: '运营中心乙', status: 'ACTIVE', validFrom: '2026-11-03', validTo: null, version: 1 }
  await page.goto('http://127.0.0.1:5191/#/master-data/accounting')
  await page.getByRole('tab', { name: '品牌对应关系' }).click()
  await page.getByRole('button', { name: '修改', exact: true }).click()
  await choose(page, '配置品牌公司', '测试品牌')
  await page.getByRole('button', { name: '查看存量影响' }).click()

  await page.getByRole('button', { name: '核实并刷新历史项目case运营归属' }).click()
  let panel = page.getByTestId('project-operations-refresh')
  await expect(panel.getByTestId('project-refresh-task-version')).toHaveText('7')
  await panel.getByRole('textbox', { name: '核实与刷新原因' }).fill('只刷新第一个任务')
  await panel.getByRole('button', { name: '确认刷新此任务' }).click()
  await expect(panel.getByTestId('project-refresh-success')).toBeVisible()
  expect(state.refreshWrites[0]).toMatchObject({ primaryTaskId: 'tender', expectedPrimaryTaskVersion: 7 })
  expect(state.taskVersions['tender-other']).toBe(4)

  await page.locator('.el-overlay-dialog:visible').click({ position: { x: 2, y: 2 } })
  await expect(panel).not.toBeVisible()
  await page.getByRole('button', { name: '核实并刷新历史项目case-2运营归属' }).click()
  panel = page.getByTestId('project-operations-refresh')
  await expect(panel.getByTestId('project-refresh-task-version')).toHaveText('4')
  await expect(panel).toContainText('案卷：case-2')
  await panel.getByRole('textbox', { name: '核实与刷新原因' }).fill('只刷新第二个任务')
  await panel.getByRole('button', { name: '确认刷新此任务' }).click()
  await expect(panel.getByTestId('project-refresh-success')).toBeVisible()
  expect(state.refreshWrites[1]).toMatchObject({ primaryTaskId: 'tender-other', expectedProjectVersion: 4, expectedPrimaryTaskVersion: 4 })
  expect(state.taskVersions.tender).toBe(8)
  expect(state.taskVersions['tender-other']).toBe(5)
})

test('财务草稿阻断当前任务刷新，移动端可见原因且不产生写请求', async ({ page }) => {
  const state = await fixture(page)
  state.refreshBlocked = true
  await page.setViewportSize({ width: 390, height: 844 })
  const panel = await openProjectRefresh(page, state)
  await expect(panel.getByTestId('project-refresh-blockers')).toContainText('含草稿')
  await expect(panel.getByRole('button', { name: '确认刷新此任务' })).toBeDisabled()
  await expect(panel.getByRole('textbox', { name: '核实与刷新原因' })).toHaveCount(0)
  expect(state.refreshWrites).toHaveLength(0)
  await page.screenshot({ path: '/tmp/jindian-project-refresh-blocked-mobile.png', fullPage: false })
})

test('任务刷新409后必须重新预览并重新核实，使用新版本与新的办理编号', async ({ page }) => {
  const state = await fixture(page)
  state.refreshConflict = true
  const panel = await openProjectRefresh(page, state)
  await panel.getByRole('textbox', { name: '核实与刷新原因' }).fill('首次核实')
  await panel.getByRole('button', { name: '确认刷新此任务' }).click()
  await expect(panel).toContainText('预览已失效')
  await expect(panel.getByTestId('project-refresh-success')).toHaveCount(0)
  await expect(panel.getByRole('button', { name: '确认刷新此任务' })).toBeDisabled()
  state.refreshConflict = false
  state.mapping!.version = 2
  await panel.getByRole('button', { name: '重新预览当前任务' }).click()
  await expect(panel.getByRole('textbox', { name: '核实与刷新原因' })).toHaveValue('')
  await panel.getByRole('textbox', { name: '核实与刷新原因' }).fill('根据新映射再次核实')
  await panel.getByRole('button', { name: '确认刷新此任务' }).click()
  await expect(panel.getByTestId('project-refresh-success')).toBeVisible()
  expect(state.refreshWrites[1]).toMatchObject({ primaryTaskId: 'tender', expectedMappingVersion: 2, sourceFingerprint: 'b'.repeat(64) })
  expect(state.refreshWrites[1].requestKey).not.toBe(state.refreshWrites[0].requestKey)
})

test('刷新成功但响应丢失后沿用原办理事实重试，仅产生一份回执', async ({ page }) => {
  const state = await fixture(page)
  state.loseRefreshResponse = true
  const panel = await openProjectRefresh(page, state)
  await panel.getByRole('textbox', { name: '核实与刷新原因' }).fill('核实后刷新，同一次办理')
  await panel.getByRole('button', { name: '确认刷新此任务' }).click()
  await expect(panel).toContainText('上次响应未确认')
  await expect(panel.getByRole('textbox', { name: '核实与刷新原因' })).toBeDisabled()
  await expect(panel.getByRole('button', { name: '重新预览当前任务' })).toBeDisabled()
  await panel.getByRole('button', { name: '重试同一次刷新' }).click()
  await expect(panel.getByTestId('project-refresh-success')).toBeVisible()
  expect(state.refreshWrites).toHaveLength(2)
  expect(state.refreshWrites[1]).toEqual(state.refreshWrites[0])
  expect(state.receipts.size).toBe(1)
  expect(state.refreshVersion).toBe(4)
  expect(state.taskVersions.tender).toBe(8)
})

test('任务预览403不展示旧任务依据也不开放刷新，支持点击遮罩关闭', async ({ page }) => {
  const state = await fixture(page)
  const panel = await openProjectRefresh(page, state)
  await expect(panel.getByTestId('project-refresh-task-version')).toHaveText('7')
  await panel.locator('summary').click()
  await expect(panel.getByTestId('project-refresh-fingerprint')).toHaveText('a'.repeat(64))
  await page.locator('.el-overlay-dialog:visible').click({ position: { x: 2, y: 2 } })
  await expect(panel).not.toBeVisible()
  state.refreshDenied = true
  await page.getByRole('button', { name: '核实并刷新历史项目case运营归属' }).click()
  await expect(panel).toContainText('当前账号无权核查此任务')
  await expect(panel.getByTestId('project-refresh-fingerprint')).toHaveCount(0)
  await expect(panel.getByRole('button', { name: '确认刷新此任务' })).toBeDisabled()
  expect(state.refreshWrites).toHaveLength(0)
  await page.locator('.el-overlay-dialog:visible').click({ position: { x: 2, y: 2 } })
  await expect(panel).not.toBeVisible()
})
