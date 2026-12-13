import { saveFinanceRegistration } from './saveFinanceRegistration'
import type { FinanceKind } from '../../types/finance/FinanceModels'
import type { BrandFinanceRegistrationInput } from '../../types/finance/OwnLedgerRegistrationTypes'
import type { BrandFinanceRecord, OwnLedgerApi } from '../../types/finance/OwnLedgerApi'

type RegistrationCommands = Pick<OwnLedgerApi, 'attachBrandFinance' | 'createBrandFinanceDraft' | 'getBrandFinanceRecord' | 'submitBrandFinance' | 'updateBrandFinance'>

/** 使用共享办理序列，品牌请求与主体授权仍经过品牌 service。 */
export function saveBrandFinanceRegistration(
  kind: FinanceKind, input: BrandFinanceRegistrationInput, commands: RegistrationCommands, existing?: BrandFinanceRecord | null, submit = false,
): Promise<BrandFinanceRecord> {
  const { attachBrandFinance, createBrandFinanceDraft, getBrandFinanceRecord, submitBrandFinance, updateBrandFinance } = commands
  const { files, taskId, typeCode, amount, counterpartyName, invoiceMode, details } = input
  const fields = { taskId, typeCode, amount, counterpartyName, invoiceMode, details }
  const registration = existing?.sourceType === 'TASK_ASSISTANCE'
    ? { ...fields, taskId: existing.taskId || undefined, typeCode: existing.typeCode }
    : fields
  return saveFinanceRegistration({
    saveDraft: () => existing
      ? updateBrandFinance(kind, existing.id, existing.version || 0, registration)
      : createBrandFinanceDraft({ kind, ...registration }),
    files,
    attachments: {
      upload: (row, file) => attachBrandFinance(kind, row.id, row.version || 0, file, kind === 'INCOME' ? 'EVIDENCE' : 'INVOICE'),
      reload: row => getBrandFinanceRecord(kind, row.id),
    },
    submit: submit ? row => submitBrandFinance(kind, row.id, row.version || 0) : undefined,
  })
}
