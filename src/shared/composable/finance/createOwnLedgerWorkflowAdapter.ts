import type { BusinessAttachmentFile } from '../../services/documents/businessFileSelection'
import type { OwnLedgerApi, BrandFinanceDraftInput, BrandFinanceRecord } from '../../types/finance/OwnLedgerApi'
import type { FinanceKind } from '../../types/finance/FinanceModels'
import type { FinanceRegistrationAdapter } from '../../types/finance/FinanceWorkflowTypes'

export function createOwnLedgerWorkflowAdapter(kind: FinanceKind, api: OwnLedgerApi, cacheKey: string) {
  const commands = {
    create: (input: Omit<BrandFinanceDraftInput, 'kind'>) => api.createBrandFinanceDraft({ ...input, kind }),
    update: (id: string, version: number, input: Parameters<typeof api.updateBrandFinance>[3]) => api.updateBrandFinance(kind, id, version, input),
    submit: (id: string, version: number) => api.submitBrandFinance(kind, id, version),
    review: (id: string, version: number, approved: boolean, reason: string) => api.decideBrandFinance(kind, id, version, approved, reason),
    externalComplete: api.completeBrandDelegatedPayment,
    externalIncomeComplete: api.completeBrandDelegatedIncome,
    invoiceReview: api.reviewBrandPayment,
    returnIncome: api.returnBrandIncome,
    returnPayment: api.returnBrandPayment,
    attach: (id: string, version: number, file: BusinessAttachmentFile, type?: 'EVIDENCE' | 'INVOICE' | 'PAYMENT_PROOF') => api.attachBrandFinance(kind, id, version, file, type),
    confirm: (id: string, input: Parameters<typeof api.confirmBrandFinance>[2]) => api.confirmBrandFinance(kind, id, input),
  }
  return {
    cacheKey, list: (signal?: AbortSignal) => api.listBrandFinanceRecords(kind, signal),
    get: (id: string, signal?: AbortSignal) => api.getBrandFinanceRecord(kind, id, signal), commands,
    actionFor(name, args) {
      if (name === 'create') return null
      const action = ({ update: 'EDIT', submit: 'SUBMIT', review: kind === 'PAYMENT' ? 'APPROVE' : 'INCOME_APPROVE', returnIncome: 'INCOME_RETURN', returnPayment: 'PAYMENT_RETURN',
        externalComplete: 'EXTERNAL_PAYMENT_COMPLETE', externalIncomeComplete: 'EXTERNAL_INCOME_COMPLETE', invoiceReview: 'INVOICE_REVIEW', attach: 'ATTACH', confirm: kind === 'PAYMENT' ? 'PAYMENT_CONFIRM' : 'INCOME_CONFIRM' })[name]
      const payload = args[1] as { version?: number } | number | undefined
      return { id: String(args[0]), action, version: typeof payload === 'number' ? payload : payload?.version }
    },
    invalidate: [[cacheKey, 'finance'], [cacheKey, 'task-assistance']],
  } satisfies FinanceRegistrationAdapter<BrandFinanceRecord, typeof commands>
}
