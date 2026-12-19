import { expect, test } from '@playwright/test'
import { fixture } from './helpers/taskAssistanceFixture'

test.use({ baseURL: 'http://127.0.0.1:5192' })

async function choosePrimary(page: import('@playwright/test').Page) {
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true }).click()
  const picker = page.getByRole('dialog', { name: '选择一级任务', exact: true })
  await picker.getByRole('button', { name: '查看并选择', exact: true }).click()
  return page.getByRole('dialog', { name: '选择财务关联节点', exact: true })
}

test('财务是默认入口，未关联来源时不读取任务且原协作页面不再可达', async ({ page }) => {
  const state = await fixture(page)
  for (const path of ['/', '/finance', '/dashboard', '/supervision', '/collaboration/old', '/tender-tasks/old']) {
    await page.goto(`http://127.0.0.1:5192/#${path}`)
    await expect(page).toHaveURL(/#\/finance\/payment-requests$/)
    await expect(page.getByRole('navigation', { name: '当前位置' })).toContainText('请款记录')
    await expect(page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '品牌公司门户', exact: true })).toHaveAttribute('href', '#/finance/payment-requests')
    await expect(page.getByRole('button', { name: '新增请款', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: '投标协作', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: '监理协作', exact: true })).toHaveCount(0)
  }
  await page.getByRole('button', { name: '新增请款', exact: true }).click()
  await expect(page.getByTestId('brand-task-binding')).toContainText('请选择一级任务')
  expect(state.reads.filter(url => url.pathname.includes('/task-assistance/'))).toEqual([])
  expect(state.writes).toEqual([])
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true }).click()
  const picker = page.getByRole('dialog', { name: '选择一级任务', exact: true })
  await expect(picker).toBeVisible()
  await expect(picker.getByTestId('finance-task-picker-primary').locator('.el-loading-mask')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/internal-auth/brand-task-binding-navigation-desktop-final.png', animations: 'disabled' })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(picker).toBeVisible()
  const box = await picker.boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(390)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.screenshot({ path: 'test-results/internal-auth/brand-task-binding-navigation-mobile-final.png', animations: 'disabled' })
})

test('建单内可只读查看没有财务节点的一级任务，不授予主营业务动作', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const state = await fixture(page)
  state.taskTotal = 0
  state.primaryNodes = []
  state.task.projectName = '没有财务节点的投标项目'
  await page.goto('/#/finance/payment-requests/new')
  const picker = await choosePrimary(page)
  await expect(picker.getByTestId('brand-task-picker-summary')).toContainText('本品牌获准查阅的投标任务')
  await expect(picker.getByTestId('brand-task-picker-summary')).not.toContainText('没有财务节点的投标项目')
  await expect(picker.getByTestId('brand-task-picker-summary')).toContainText('原运营中心')
  await expect(picker.getByText('该一级任务暂无适用于当前登记方向的财务节点，可返回选择其他任务。')).toBeVisible()
  await picker.getByRole('button', { name: '主营任务其他节点与进度' }).click()
  await expect(picker.getByText('当前一级任务尚未生成二级节点。')).toBeVisible()
  await expect(picker.getByRole('button', { name: '关联此任务', exact: true })).toBeDisabled()
  await expect(picker.getByRole('button', { name: /审核|提交结果|完成任务/ })).toHaveCount(0)
  await picker.getByRole('button', { name: '取消', exact: true }).click()
  expect(errors).toEqual([])
  expect(state.writes).toEqual([])
})

test('监理一级任务可在收款选择中阅读，但不伪造尚未接通的监理收款来源', async ({ page }) => {
  const state = await fixture(page, 'SUPERVISION_PERFORMANCE_BOND_PAYMENT')
  await page.goto('/#/finance/income-registrations/new')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true }).click()
  const primary = page.getByRole('dialog', { name: '选择一级任务', exact: true })
  await primary.getByRole('radio', { name: '监理', exact: true }).press('Space')
  await expect.poll(() => state.reads.some(url => url.searchParams.get('primaryTaskTypeCode') === 'SUPERVISION')).toBe(true)
  await primary.getByRole('button', { name: '查看并选择', exact: true }).click()
  const picker = page.getByRole('dialog', { name: '选择财务关联节点', exact: true })
  await expect(picker.getByTestId('brand-task-picker-summary')).toContainText('监理')
  await expect(picker.getByText('该一级任务暂无适用于当前登记方向的财务节点，可返回选择其他任务。')).toBeVisible()
  await expect(picker.getByRole('button', { name: '关联此任务', exact: true })).toBeDisabled()
  expect(state.reads.filter(url => url.pathname.endsWith('/task-assistance/tasks')).at(-1)?.searchParams.get('financeKind')).toBe('INCOME')
  expect(state.writes).toEqual([])
})

test('一级任务搜索与分页只提交筛选，不由客户端指定品牌身份', async ({ page }) => {
  const state = await fixture(page)
  await page.goto('/#/finance/payment-requests/new')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true }).click()
  const picker = page.getByRole('dialog', { name: '选择一级任务', exact: true })
  await picker.locator('.el-pagination .btn-next').click()
  await expect(picker).toContainText('YJ-002')
  await picker.getByPlaceholder('一级任务编号或名称').fill('投标任务')
  await expect.poll(() => state.reads.some(url => url.pathname.endsWith('/primary-tasks') && url.searchParams.get('keyword') === '投标任务' && url.searchParams.get('page') === '1' && url.searchParams.get('taskNameOrNumberOnly') === 'true')).toBe(true)
  for (const url of state.reads.filter(url => url.pathname.includes('/task-assistance/'))) {
    expect(url.searchParams.has('brandSubjectId')).toBe(false)
    expect(url.searchParams.has('subjectId')).toBe(false)
    expect(url.searchParams.has('departmentId')).toBe(false)
  }
  expect(state.writes).toEqual([])
})

test('一级详情权限被撤销后不沿用旧列表资料，不允许确认关联', async ({ page }) => {
  const state = await fixture(page)
  await page.goto('/#/finance/payment-requests/new')
  await page.getByTestId('brand-primary-task-cell').getByRole('button', { name: '选择', exact: true }).click()
  const primary = page.getByRole('dialog', { name: '选择一级任务', exact: true })
  await expect(primary).toContainText('原运营中心')
  state.denied = true
  await primary.getByRole('button', { name: '查看并选择', exact: true }).click()
  const picker = page.getByRole('dialog', { name: '选择财务关联节点', exact: true })
  await expect(picker.getByText('当前品牌不是此项目的协作方', { exact: true })).toBeVisible()
  await expect(picker.getByTestId('brand-task-picker-summary')).not.toContainText('原运营中心')
  await expect(picker.getByRole('button', { name: '关联此任务', exact: true })).toBeDisabled()
  expect(state.writes).toEqual([])
})
