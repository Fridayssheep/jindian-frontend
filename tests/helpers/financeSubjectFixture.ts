import { expect, type Locator, type Page } from '@playwright/test'
import { selectLocalFile } from './fileSelectionFixture'
import { financeSubjectDictionaries } from './financeSubjectDictionaries'

export { financeSubjectDictionaries }

export const financeSubjectDetails = { financeSubjectSchemaVersion: 1, financeCategoryCode: 'MAIN_REVENUE', financeCategoryName: '主营收入', financeSubcategoryCode: 'MAIN_REVENUE_13', financeSubcategoryName: '投标服务费（含保证金、投标成本及投标利润）' }
export async function chooseFinanceSubjects(page: Page, primary = '主营收入', secondary = '投标服务费（含保证金、投标成本及投标利润）') {
  const field = (name: string) => page.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label').filter({ hasText: new RegExp(`^${name}$`) }) }).locator('.el-select')
  await field('一级财务科目').click()
  await page.getByRole('option', { name: primary, exact: true }).click()
  await field('二级财务科目').click()
  await page.getByRole('option', { name: secondary, exact: true }).click()
}

/** 新表单测试使用当前目录；旧记录的配置只保留为历史读取项。 */
export function withCanonicalFinanceSubjects<T extends { type: string; code: string }>(items: readonly T[]) {
  const subjects = items.some(item => item.type === 'FIN_PAYMENT_SUBCATEGORY') ? financeSubjectDictionaries : financeSubjectDictionaries.filter(item => item.type === 'FIN_PAYMENT_CATEGORY' && ['CURRENT_ACCOUNT', 'MAIN_COST', 'ADMIN_EXPENSE'].includes(item.code))
  const current = new Set(subjects.map(item => `${item.type}/${item.code}`))
  return [...items.filter(item => !current.has(`${item.type}/${item.code}`)).map(item => item.type === 'FIN_PAYMENT_CATEGORY' || item.type === 'FIN_PAYMENT_SUBCATEGORY' ? { ...item, status: 'INACTIVE', historical: true } : item), ...subjects]
}

export async function expectFixedFinanceSubject(page: Page, level: '一级' | '二级', name: string) {
  const field = page.locator(`[data-validation-field="${level === '一级' ? 'financeCategory' : 'financeSubcategory'}"]`)
  await expect(field.getByRole('combobox')).toBeDisabled()
  await expect(field.locator('.el-select')).toContainText(name)
}

export async function expectIncomeRemitterBankPanel(page: Page) {
  const panel = page.locator('.finance-account-panel').filter({ has: page.locator('[data-validation-field="remitterName"]') })
  await expect(panel.getByLabel('汇款账户户名', { exact: true })).toBeVisible()
  await expect(panel.getByLabel('付款银行卡号', { exact: true })).toBeVisible()
  await expect(panel.getByLabel('汇款账户开户银行', { exact: true })).toBeVisible()
}

type FinanceReceiptFile = { name: string; mimeType: string; buffer: Buffer }

export async function enterBidExternalReceiptAccount(page: Page, accountName = '受托品牌到账户') {
  await page.getByLabel('收款账户户名', { exact: true }).fill(accountName)
  await page.getByLabel('收款银行卡号', { exact: true }).fill('000000001234')
  await page.getByLabel('收款开户银行', { exact: true }).fill('合成银行')
}

export async function selectFinanceReceiptFile(page: Page, file: FinanceReceiptFile | FinanceReceiptFile[], scope: Locator = page.getByTestId('shared-finance-registration-attachments')) {
  await selectLocalFile(page, scope.getByRole('button', { name: /^\+ 上传(?:附件|到账回单|申请票据)$/ }), file)
}
