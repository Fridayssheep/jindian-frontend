import { expect, test, type Page } from '@playwright/test'

const origin = new URL(process.env.EXTERNAL_ENTRUSTMENT_URL ?? 'http://127.0.0.1:4320').origin
const token = 'k7m9p2x4a1'
const expiresAt = '2099-01-01T12:00:00Z'
const entrance = `${origin}/e/${token}`

const basicTemplate = {
  fields: { businessCategory: '项目监理', engineeringType: '市政公用工程', directorFree: '否',
    registrationFeeRequired: '否', bondType: '免保证金', paymentMethod: '不适用', contractorName: '合成承揽方' },
  qualifications: [{ name: '005-市政监理', level: '甲级' }],
  costEstimates: [{ scope: '建设工程总投资', definition: '投资估算', amount: '500' }],
}

async function choose(page: Page, label: string, option: string) {
  const input = page.getByRole('combobox', { name: label, exact: true })
  await input.click()
  const dropdown = page.getByRole('listbox', { name: label, exact: true })
  await dropdown.getByRole('option', { name: option, exact: true }).click({ timeout: 5000 })
}

async function chooseLocation(page: Page, district = '西湖区') {
  const input = page.locator('label[for="project-location"] input')
  await input.click()
  const entries = page.locator('.intake-region-dropdown .el-cascader-node__label')
  for (const area of ['浙江省', '杭州市', district]) {
    await entries.getByText(area, { exact: true }).click()
  }
  await expect(input).toHaveValue('浙江省 / 杭州市 / ' + district)
}

async function fillContactAndProject(page: Page) {
  await page.getByLabel('报备人姓名').fill('  合成客户  ')
  await page.getByLabel('报备人电话').fill('（0571） 1234-5678')
  await page.getByLabel('项目名称', { exact: true }).fill('合成项目')
}

async function fillRequiredTemplate(page: Page, district?: string) {
  await chooseLocation(page, district)
  await page.getByLabel('项目标的额（万元）').fill('100')
  await choose(page, '业务大类', basicTemplate.fields.businessCategory)
  await choose(page, '主要工程类型', basicTemplate.fields.engineeringType)
  await choose(page, '是否要求总监无在建工程', basicTemplate.fields.directorFree)
  await choose(page, '是否需要报名费', basicTemplate.fields.registrationFeeRequired)
  await choose(page, '保证金类型', basicTemplate.fields.bondType)
  await choose(page, '支付形式', basicTemplate.fields.paymentMethod)
  await page.getByLabel('参标单位名称').fill(basicTemplate.fields.contractorName)
  await choose(page, '资质名称1', basicTemplate.qualifications[0]!.name)
  await choose(page, '资质等级1', basicTemplate.qualifications[0]!.level)
  await choose(page, '工程范围1', basicTemplate.costEstimates[0]!.scope)
  await choose(page, '造价定义1', basicTemplate.costEstimates[0]!.definition)
  await page.getByLabel('造价金额1').fill(basicTemplate.costEstimates[0]!.amount)
}

test('从投标门户同源打开客户表单，刷新后仍可免登录提交，不发送会话或提交键', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  await context.addCookies([{ name: 'JSESSIONID', value: 'should-not-be-sent', url: origin }])
  const page = await context.newPage()
  const calls: string[] = []
  let finishSubmission!: () => void
  const submissionReady = new Promise<void>(resolve => { finishSubmission = resolve })
  await page.route('**/api/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const headers = await request.allHeaders()
    expect(url.origin).toBe(origin)
    expect(url.searchParams.has('invite')).toBe(false)
    expect(headers.cookie).toBeUndefined()
    expect(headers.authorization).toBeUndefined()
    expect(headers.referer).toBeUndefined()
    expect(headers['idempotency-key']).toBeUndefined()
    expect(headers['x-entrustment-invite']).toBe(token)
    if (url.pathname === '/api/public/tender/context') {
      expect(url.searchParams.has('departmentId')).toBe(false)
      calls.push('context')
      return route.fulfill({ json: { departmentName: '合成投标部', expiresAt } })
    }
    expect(url.pathname).toBe('/api/public/tender/entrustments')
    expect(request.method()).toBe('POST')
    calls.push('submit')
    expect(request.postDataJSON()).toEqual({ reporterName: '合成客户', reporterPhone: '+86 138-0000-0001', projectInputMode: 'DECLARED_NEW', declaredProjectName: '滨江工程',
      projectLocation: '浙江省 / 杭州市 / 滨江区', projectAmount: '125.50', registrationUrl: '合成招标平台',
      registrationDeadline: '2026-12-05T17:30', openingDeadline: '2026-12-07T09:00',
      template: { ...basicTemplate,
        fields: { ...basicTemplate.fields, registrationFeeRequired: '是', registrationFee: '50',
          bondType: '投标保证金', bondAmount: '1000', bondDeadline: '2026-12-06T16:30', paymentMethod: '转账',
          bondBankName: '合成开户行', agencyName: '合成代理机构',
          contractorContact: '合成参标联系人', contractorPhone: '13800000003' },
        qualifications: [...basicTemplate.qualifications, { name: '006-房建监理', level: '乙级' }],
      },
    })
    await submissionReady
    return route.fulfill({ status: 201, json: { receiptId: 'SYNTHETIC-RECEIPT', submittedAt: '2026-11-28T04:00:00Z' } })
  })
  await page.goto(entrance)
  await expect(page.getByText('合成投标部', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(entrance)
  expect(calls).toEqual(['context'])
  await page.reload()
  await expect(page.getByText('合成投标部', { exact: true })).toBeVisible()
  expect(calls).toEqual(['context', 'context'])
  await expect(page.getByRole('heading', { name: '投标委托报备', exact: true })).toBeVisible()
  await expect(page.getByText('只需填写报备人姓名、电话和项目名称即可提交', { exact: false })).toHaveCount(0)
  await expect(page.getByLabel('报备客户名称', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('委托名称', { exact: true })).toHaveCount(0)
  const bondDeadline = page.getByLabel('保证金截止时间', { exact: true })
  await expect(bondDeadline).toBeEditable()
  await bondDeadline.fill('2026-12-06 16:30')
  await bondDeadline.press('Enter')
  await fillRequiredTemplate(page, '滨江区')
  await expect(bondDeadline).toHaveValue('2026-12-06 16:30')
  await page.getByLabel('报备人姓名').fill('合成客户')
  await page.getByLabel('报备人电话').fill('+86 138-0000-0001')
  const bidder = page.getByRole('group', { name: '参标单位', exact: true })
  await expect(bidder.getByLabel('参标单位名称')).toHaveValue(basicTemplate.fields.contractorName)
  await bidder.getByLabel('参标单位联系人').fill('合成参标联系人')
  await bidder.getByLabel('参标单位联系方式').fill('13800000003')
  await expect(page.getByText('选择已有项目', { exact: true })).toHaveCount(0)
  await page.getByLabel('项目名称', { exact: true }).fill('滨江工程')
  await page.getByLabel('项目标的额（万元）').fill('125.50')
  await page.getByLabel('报名网址或说明').fill('合成招标平台')
  const registrationDeadline = page.getByLabel('报名截止时间')
  await registrationDeadline.fill('2026-12-05 17:30')
  await registrationDeadline.press('Enter')
  const openingDeadline = page.getByLabel('开标时间')
  await openingDeadline.fill('2026-12-07 09:00')
  await openingDeadline.press('Enter')
  await choose(page, '是否需要报名费', '是')
  await page.getByLabel('报名费（元）').fill('50')
  await choose(page, '保证金类型', '投标保证金')
  await page.getByLabel('保证金／保函费（元）').fill('1000')
  await choose(page, '支付形式', '转账')
  await page.getByLabel('开户银行').fill('合成开户行')
  await page.getByLabel('代理机构名称').fill('合成代理机构')
  await page.getByRole('button', { name: '添加承揽资质' }).click()
  await choose(page, '资质名称2', '006-房建监理')
  await choose(page, '资质等级2', '乙级')
  await page.getByRole('button', { name: '提交委托' }).click()
  await expect(page.getByRole('button', { name: '正在提交…' })).toBeDisabled()
  await expect(page.locator('label[for="project-name"] .el-input__wrapper')).toHaveCSS('background-color', 'rgb(238, 243, 247)')
  await page.locator('form').evaluate(form => (form as HTMLFormElement).requestSubmit())
  finishSubmission()
  await expect(page.getByText('SYNTHETIC-RECEIPT')).toBeVisible()
  expect(calls).toEqual(['context', 'context', 'submit'])
  const storedKeys = await page.evaluate(() => ({
    local: Object.keys(localStorage).filter(key => !['__vue-devtools-theme__', '__vue-devtools-frame-state__'].includes(key)),
    session: Object.keys(sessionStorage),
  }))
  expect(storedKeys).toEqual({ local: [], session: [] })
  await page.reload()
  await expect(page.getByText('合成投标部', { exact: true })).toBeVisible()
  await expect(page.getByLabel('报备人姓名')).toHaveValue('')
  expect(calls).toEqual(['context', 'context', 'submit', 'context'])
  await context.close()
})

test('仅填写报备人姓名、电话和项目名称即可提交成功，选填项留空不拦阻', async ({ page }) => {
  const bodies: unknown[] = []
  await page.route('**/api/public/tender/context', route => route.fulfill({ json: { departmentName: '合成投标部', expiresAt } }))
  await page.route('**/api/public/tender/entrustments', route => {
    bodies.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: { receiptId: 'SYNTHETIC-MINIMAL-RECEIPT', submittedAt: expiresAt } })
  })
  await page.goto(entrance)
  await expect(page.locator('label.required-field')).toHaveCount(3)
  await page.getByLabel('报备人姓名').fill('极简客户')
  await page.getByLabel('报备人电话').fill('13800000099')
  await page.getByLabel('项目名称', { exact: true }).fill('仅填三项的项目')
  await page.getByRole('button', { name: '提交委托' }).click()
  await expect(page.getByText('SYNTHETIC-MINIMAL-RECEIPT')).toBeVisible()
  expect(bodies).toEqual([{
    reporterName: '极简客户',
    reporterPhone: '13800000099',
    projectInputMode: 'DECLARED_NEW',
    declaredProjectName: '仅填三项的项目',
  }])
})

test('申报新项目保留客户填写的原文，校验失败后允许修改', async ({ page }) => {
  const submissions: string[] = []
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/public/tender/context') return route.fulfill({ json: { departmentName: '合成投标部', expiresAt } })
    expect(path).toBe('/api/public/tender/entrustments')
    const body = request.postDataJSON()
    expect(body.projectInputMode).toBe('DECLARED_NEW')
    expect(body.projectId).toBeUndefined()
    expect(body.ownerUnitName).toBe('  业主单位原文  ')
    expect(request.headers()['idempotency-key']).toBeUndefined()
    submissions.push(body.declaredProjectName)
    if (submissions.length === 1) return route.fulfill({ status: 400, json: {} })
    return route.fulfill({ status: 201, json: { receiptId: 'SYNTHETIC-NEW-RECEIPT', submittedAt: expiresAt } })
  })
  await page.goto(entrance)
  await fillRequiredTemplate(page)
  await page.getByLabel('报备人姓名').fill('合成客户')
  await page.getByLabel('报备人电话').fill('13800000002')
  await page.getByLabel('业主单位名称').fill('  业主单位原文  ')
  const name = page.getByLabel('项目名称', { exact: true })
  await name.fill('  客户填写原文甲  ')
  await page.getByRole('button', { name: '提交委托' }).click()
  await expect(page.getByRole('alert')).toContainText('核对填写内容')
  await expect(name).toBeEditable()
  await name.fill('  客户填写原文乙  ')
  await page.getByRole('button', { name: '提交委托' }).click()
  await expect(page.getByText('SYNTHETIC-NEW-RECEIPT')).toBeVisible()
  expect(submissions).toEqual(['  客户填写原文甲  ', '  客户填写原文乙  '])
})

test('项目标的额无效时不提交，修正后可保留其他资料', async ({ page }) => {
  let submitted = 0
  await page.route('**/api/public/tender/context', route => route.fulfill({ json: { departmentName: '测试投标部', expiresAt } }))
  await page.route('**/api/public/tender/entrustments', route => {
    submitted++
    const body = route.request().postDataJSON()
    expect(body.projectLocation).toBe('浙江省 / 杭州市 / 西湖区')
    expect(body.projectAmount).toBe('0')
    return route.fulfill({ status: 201, json: { receiptId: 'SYNTHETIC-AMOUNT-RECEIPT', submittedAt: expiresAt } })
  })
  await page.goto(entrance)
  await fillRequiredTemplate(page)
  await page.getByLabel('报备人姓名').fill('合成客户')
  await page.getByLabel('报备人电话').fill('13800000002')
  await page.getByLabel('项目名称', { exact: true }).fill('合成项目')
  const amount = page.getByLabel('项目标的额（万元）')
  await amount.fill('1.12345')
  const submit = page.getByRole('button', { name: '提交委托' })
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('最多 12 位整数和 4 位小数')
  expect(submitted).toBe(0)
  await amount.fill('0')
  await submit.click()
  await expect(page.getByText('SYNTHETIC-AMOUNT-RECEIPT')).toBeVisible()
})

test('网络异常时保留可编辑表单，不自动重提交', async ({ page }) => {
  let submissions = 0
  await page.route('**/api/**', async route => {
    if (new URL(route.request().url()).pathname.endsWith('/context')) {
      return route.fulfill({ json: { departmentName: '合成投标部', expiresAt } })
    }
    submissions++
    return route.abort('failed')
  })
  await page.goto(entrance)
  const reporter = page.getByLabel('报备人姓名')
  const submit = page.getByRole('button', { name: '提交委托' })
  await fillRequiredTemplate(page)
  await reporter.fill('合成客户')
  await page.getByLabel('报备人电话').fill('13800000002')
  await page.getByLabel('项目名称', { exact: true }).fill('合成项目')
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('核实是否收到')
  await expect(submit).toBeEnabled()
  await expect(reporter).toBeEditable()
  await expect(reporter).toHaveValue('合成客户')
  expect(submissions).toBe(1)
})

for (const [width, columnCount] of [[360, 1], [768, 2], [1024, 3], [1920, 4]] as const) test(`客户在 ${width}px 宽度下能看到完整的招标字段`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 })
  await page.route('**/api/public/tender/context', route => route.fulfill({ json: { departmentName: '测试投标部', expiresAt } }))
  await page.goto(entrance)
  await expect(page.getByLabel('项目名称', { exact: true })).toBeVisible()
  await expect(page.getByLabel('报名网址或说明')).toBeVisible()
  await expect(page.getByLabel('报名截止时间')).toBeVisible()
  await expect(page.getByLabel('开标时间')).toBeVisible()
  await expect(page.getByRole('group', { name: /招标信息/ }).getByText('时间按北京时间填写')).toBeVisible()
  await expect(page.getByLabel('保证金截止时间', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  const shell = await page.locator('.intake-shell').boundingBox()
  expect(shell?.width).toBeGreaterThan(width - 150)
  const contacts = page.getByRole('group', { name: '客户及联系人' }).locator('.intake-fields')
  const columns = await contacts.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)
  expect(columns).toBe(columnCount)
  await expect(page.locator('form.intake-card')).toHaveCSS('background-color', 'rgb(245, 247, 250)')
  await expect(page.locator('form.intake-card')).toHaveCSS('--el-color-danger', '#c15858')
  await expect(page.getByRole('button', { name: '提交委托' })).toHaveCSS('font-weight', '600')
  const fieldStyles = await Promise.all(['project-name', 'project-location', 'businessCategory', 'registration-deadline'].map(id =>
    page.locator(`label[for="${id}"] :is(.el-input__wrapper, .el-select__wrapper)`).evaluate(wrapper => {
      const { backgroundColor, borderRadius, boxShadow, height } = getComputedStyle(wrapper)
      return { backgroundColor, borderRadius, boxShadow, height }
    }),
  ))
  expect(fieldStyles[0]?.backgroundColor).toBe('rgb(255, 255, 255)')
  for (const style of fieldStyles.slice(1)) expect(style).toEqual(fieldStyles[0])
  const registrationDeadline = page.getByLabel('报名截止时间')
  await registrationDeadline.click()
  const datePanel = page.locator('.intake-datetime-panel:visible')
  await expect(datePanel.getByRole('button', { name: '确定', exact: true })).toBeVisible()
  const datePanelBox = (await datePanel.boundingBox())!
  expect(datePanelBox.x).toBeGreaterThanOrEqual(0)
  expect(datePanelBox.x + datePanelBox.width).toBeLessThanOrEqual(width)
  await datePanel.getByPlaceholder('选择时间').click()
  const timePanel = datePanel.locator('.el-time-panel')
  await expect(timePanel.getByRole('button', { name: '确定', exact: true })).toBeVisible()
  const currentDatePanelBox = (await datePanel.boundingBox())!
  const timePanelBox = (await timePanel.boundingBox())!
  expect(timePanelBox.x).toBeGreaterThanOrEqual(currentDatePanelBox.x)
  expect(timePanelBox.x + timePanelBox.width).toBeLessThanOrEqual(currentDatePanelBox.x + currentDatePanelBox.width)
  await timePanel.getByRole('button', { name: '确定', exact: true }).click()
  await expect(timePanel).toBeHidden()
  await registrationDeadline.focus()
  await registrationDeadline.press('Escape')
  await expect(datePanel).toBeHidden()
})

test('失效邀请只显示安全空态，不访问登录或内部接口', async ({ page }) => {
  const requests: string[] = []
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    requests.push(path)
    await route.fulfill({ status: 403, json: { message: '不应把内部信息透出' } })
  })
  await page.goto(entrance)
  await expect(page.getByText('委托链接不可用')).toBeVisible()
  await expect(page.getByText('不应把内部信息透出')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '提交委托' })).toHaveCount(0)
  expect(requests).toEqual(['/api/public/tender/context'])
})

test('费用切换隐藏账户后，已隐藏的金额和银行信息不校验也不提交', async ({ page }) => {
  const submissions: unknown[] = []
  await page.route('**/api/public/tender/context', route => route.fulfill({ json: { departmentName: '投标部', expiresAt } }))
  await page.route('**/api/public/tender/entrustments', route => {
    submissions.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: { receiptId: 'SYNTHETIC-NO-BOND', submittedAt: expiresAt } })
  })
  await page.goto(entrance)
  await fillContactAndProject(page)
  const submit = page.getByRole('button', { name: '提交委托' })
  await choose(page, '是否需要报名费', '是')
  const registrationFee = page.getByLabel('报名费（元）')
  await registrationFee.fill('-100')
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('报名费（元）须为非负数')
  await choose(page, '是否需要报名费', '否')
  await expect(registrationFee).toHaveCount(0)
  await choose(page, '保证金类型', '投标保函费')
  const account = page.getByLabel('银行账号')
  await account.fill('0000000000000000')
  await page.getByLabel('保证金／保函费（元）').fill('1234567890123')
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('保证金／保函费（元）须为非负数')
  expect(submissions).toHaveLength(0)
  await choose(page, '保证金类型', '免保证金')
  await expect(account).toHaveCount(0)
  await expect(page.getByLabel('保证金截止时间', { exact: true })).toBeEditable()
  await submit.click()
  await expect(page.getByText('SYNTHETIC-NO-BOND')).toBeVisible()
  expect(submissions).toEqual([{
    reporterName: '合成客户', reporterPhone: '(0571) 1234-5678',
    projectInputMode: 'DECLARED_NEW', declaredProjectName: '合成项目',
    template: { fields: { registrationFeeRequired: '否', bondType: '免保证金' }, qualifications: [], costEstimates: [] },
  }])
})

test('增删资质和造价行时保留其余行，金额和联系电话错误可原地修正', async ({ page }) => {
  const submissions: unknown[] = []
  await page.route('**/api/public/tender/context', route => route.fulfill({ json: { departmentName: '投标部', expiresAt } }))
  await page.route('**/api/public/tender/entrustments', route => {
    submissions.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: { receiptId: 'SYNTHETIC-ROWS', submittedAt: expiresAt } })
  })
  await page.goto(entrance)
  await fillContactAndProject(page)
  await page.getByRole('button', { name: '添加承揽资质' }).click()
  await choose(page, '资质名称2', '006-房建监理')
  await choose(page, '资质等级2', '乙级')
  await page.getByRole('button', { name: '删除资质' }).first().click()
  await expect(page.getByRole('button', { name: '删除资质' })).toHaveCount(0)
  await page.getByLabel('造价金额1').fill('20')
  await page.getByRole('button', { name: '添加工程造价' }).click()
  await choose(page, '工程范围2', '建设工程总投资')
  await choose(page, '造价定义2', '投资估算')
  await page.getByLabel('造价金额2').fill('10.00001')
  await page.getByRole('button', { name: '删除造价' }).first().click()
  await expect(page.getByLabel('造价金额1')).toHaveValue('10.00001')
  const submit = page.getByRole('button', { name: '提交委托' })
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('工程造价金额须为非负数')
  await page.getByLabel('造价金额1').fill('10.0001')
  await page.getByLabel('报备人电话').fill('123456')
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('7 至 15 位数字')
  expect(submissions).toHaveLength(0)
  await page.getByLabel('报备人电话').fill('13800000001')
  await submit.click()
  await expect(page.getByText('SYNTHETIC-ROWS')).toBeVisible()
  expect(submissions).toEqual([{
    reporterName: '合成客户', reporterPhone: '13800000001',
    projectInputMode: 'DECLARED_NEW', declaredProjectName: '合成项目',
    template: {
      fields: {}, qualifications: [{ name: '006-房建监理', level: '乙级' }],
      costEstimates: [{ scope: '建设工程总投资', definition: '投资估算', amount: '10.0001' }],
    },
  }])
})

test('独立入口缺少邀请时不访问接口，邀请上下文异常时允许重试', async ({ page }) => {
  const codes: string[] = []
  await page.route('**/api/**', route => {
    expect(new URL(route.request().url()).pathname).toBe('/api/public/tender/context')
    codes.push(route.request().headers()['x-entrustment-invite'])
    if (codes.length === 1) return route.fulfill({ status: 503, json: { message: '内部异常信息' } })
    if (codes.length === 2) return route.fulfill({ json: { departmentName: '投标部', expiresAt: 'bad-time' } })
    return route.fulfill({ json: { departmentName: '投标部', expiresAt } })
  })
  const direct = `${origin}/external/entrustment/`
  await page.goto(direct)
  await expect(page.getByRole('heading', { name: '委托链接不可用' })).toBeVisible()
  await expect(page.getByRole('button', { name: '重试' })).toHaveCount(0)
  expect(codes).toEqual([])
  await page.goto(`${direct}?invite=${token}`)
  await expect(page.getByText('服务暂不可用，请稍后重试。')).toBeVisible()
  await expect(page.getByText('内部异常信息')).toHaveCount(0)
  await page.getByRole('button', { name: '重试' }).click()
  await expect(page.getByText('暂时无法读取服务响应，请重试。')).toBeVisible()
  await expect(page.locator('form')).toHaveCount(0)
  await page.getByRole('button', { name: '重试' }).click()
  await expect(page.getByLabel('报备人姓名')).toBeEditable()
  expect(codes).toEqual([token, token, token])
})

test('演示回执明确标注且不联网，真实短码优先于演示参数', async ({ page }) => {
  const requests: string[] = []
  await page.route('**/api/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    expect(request.headers()['x-entrustment-invite']).toBe(token)
    requests.push(path)
    if (path.endsWith('/context')) return route.fulfill({ json: { departmentName: '投标部', expiresAt } })
    return route.fulfill({ status: 201, json: { receiptId: 'SYNTHETIC-FORMAL', submittedAt: expiresAt } })
  })
  await page.goto(`${origin}/e/preview/`)
  await expect(page.getByText('投标部门（演示）')).toBeVisible()
  await fillContactAndProject(page)
  await page.getByRole('button', { name: '提交委托' }).click()
  await expect(page.getByText('这是演示回执，填写内容未提交给投标部门。')).toBeVisible()
  expect(requests).toEqual([])
  await page.goto(`${entrance}?mode=demo&invite=preview`)
  await expect(page.getByText('投标部', { exact: true })).toBeVisible()
  await fillContactAndProject(page)
  await page.getByRole('button', { name: '提交委托' }).click()
  await expect(page.getByText('SYNTHETIC-FORMAL')).toBeVisible()
  await expect(page.locator('form')).toHaveCount(0)
  expect(requests).toEqual(['/api/public/tender/context', '/api/public/tender/entrustments'])
})

test('超长、限流与异常回执保留表单，邀请失效后关闭表单', async ({ page }) => {
  const attempts = [
    [413, '超过大小限制'],
    [429, '操作过于频繁'],
    [503, '暂时无法确认提交结果'],
    [201, '暂时无法确认提交结果'],
  ] as const
  let submitted = 0
  await page.route('**/api/public/tender/context', route => route.fulfill({ json: { departmentName: '投标部', expiresAt } }))
  await page.route('**/api/public/tender/entrustments', route => {
    const status = attempts[submitted++]?.[0] ?? 410
    return route.fulfill({ status, json: { receiptId: '无效回执', message: '内部异常信息' } })
  })
  await page.goto(entrance)
  await fillContactAndProject(page)
  const submit = page.getByRole('button', { name: '提交委托' })
  for (const [index, [, message]] of attempts.entries()) {
    await submit.click()
    await expect(submit).toBeEnabled()
    await expect(page.getByRole('alert')).toContainText(message)
    await expect(page.getByLabel('项目名称', { exact: true })).toHaveValue('合成项目')
    await expect(page.getByText('无效回执')).toHaveCount(0)
    expect(submitted).toBe(index + 1)
  }
  await submit.click()
  await expect(page.getByRole('heading', { name: '委托链接不可用' })).toBeVisible()
  await expect(page.getByText('内部异常信息')).toHaveCount(0)
  await expect(page.locator('form')).toHaveCount(0)
  expect(submitted).toBe(attempts.length + 1)
})
