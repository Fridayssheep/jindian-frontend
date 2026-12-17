import { getInternalTenderTask } from './task/tenderTasks'
import { hasInternalSession } from './identityaccess/sessionScope'
import { getInternalCurrentSettlementSnapshot } from './finance/settlement'
import { listInternalTenderCaseTasks } from './task/tenderTasks'
import { internalIdentity } from './identityaccess/sessionScope'
import { listInternalFinanceSubjects } from './finance/directory'
import { getInternalEntrustmentDefaults } from './identityaccess/session'
import { getIncomeWorkflowHistory } from './finance/audit'
import { listInternalFinanceAccounts } from './finance/directory'
import { listPartyBankAccounts } from './finance/directory'
import { listInternalConfirmationAccounts } from './finance/directory'
import { listIncomeReceiptAttachments } from './finance/registrations'
import { getInternalTaskFinanceRelationships } from './finance/taskContext'
import { getInternalTaskBondContext } from './finance/bonds'
import { listInternalTenderCases } from './task/tenderTasks'
import * as apiFinanceRegistrations from './finance/registrations'
import * as apiFinanceTypes from './finance/types'
import type { FinanceRegistrationAdapter } from '../../../shared/types/finance/FinanceWorkflowTypes'
import type { usePaymentRequest } from '../../../shared/composable/finance/usePaymentRequest'

function adapter(kind: 'PAYMENT' | 'INCOME') {
  const commands = {
    create: kind === 'PAYMENT' ? apiFinanceRegistrations.createInternalFinancePayment : apiFinanceRegistrations.createInternalFinanceIncome,
    update: (id: string, version: number, input: Parameters<typeof apiFinanceRegistrations.createInternalFinanceIncome>[0]) => apiFinanceRegistrations.updateInternalFinanceRecord(kind, id, version, input),
    submit: kind === 'PAYMENT' ? apiFinanceRegistrations.submitInternalFinancePayment : apiFinanceRegistrations.submitInternalFinanceIncome,
    review: kind === 'PAYMENT' ? apiFinanceRegistrations.approveInternalFinancePayment : apiFinanceRegistrations.reviewInternalFinanceIncome,
    externalComplete: apiFinanceRegistrations.completeInternalDelegatedPayment,
    externalIncomeComplete: apiFinanceRegistrations.completeInternalDelegatedIncome,
    invoiceReview: apiFinanceRegistrations.reviewInternalFinancePaymentInvoice,
    returnIncome: apiFinanceRegistrations.returnInternalFinanceIncome,
    returnPayment: apiFinanceRegistrations.returnInternalFinancePayment,
    confirm: kind === 'PAYMENT' ? apiFinanceRegistrations.confirmInternalFinancePayment : apiFinanceRegistrations.confirmInternalFinanceIncome,
    remove: kind === 'PAYMENT' ? apiFinanceRegistrations.deleteInternalFinancePayment : apiFinanceRegistrations.deleteInternalFinanceIncome,
    relationships: (id: string, input: Parameters<typeof apiFinanceRegistrations.submitInternalFinanceRelationships>[2]) => apiFinanceRegistrations.submitInternalFinanceRelationships(kind, id, input),
  }
  return {
    cacheKey: 'bid', list: kind === 'PAYMENT' ? apiFinanceRegistrations.listInternalFinancePayments : apiFinanceRegistrations.listInternalFinanceIncome,
    get: (id: string, signal?: AbortSignal) => apiFinanceRegistrations.getInternalFinanceRecord(kind, id, signal), commands,
    actionFor(name, args) {
      if (name === 'create') return null
      const action = ({ update: 'EDIT', submit: 'SUBMIT', review: kind === 'PAYMENT' ? 'APPROVE' : 'INCOME_APPROVE',
        externalComplete: 'EXTERNAL_PAYMENT_COMPLETE', externalIncomeComplete: 'EXTERNAL_INCOME_COMPLETE', invoiceReview: 'INVOICE_REVIEW', returnIncome: 'INCOME_RETURN', returnPayment: 'PAYMENT_RETURN', confirm: kind === 'PAYMENT' ? 'PAYMENT_CONFIRM' : 'INCOME_CONFIRM',
        remove: 'DELETE', relationships: 'EDIT' })[name]
      const payload = args[1] as { version?: number } | number | undefined
      return { id: String(args[0]), action, version: typeof payload === 'number' ? payload : payload?.version }
    },
    invalidate: [['internal', 'finance'], ['internal', 'income'], ['internal', 'tender'], ['internal', 'task-flow']],
  } satisfies FinanceRegistrationAdapter<apiFinanceTypes.InternalFinanceWorkflow, typeof commands>
}
export const bidPaymentAdapter = adapter('PAYMENT')
export const bidIncomeAdapter = adapter('INCOME')
export type BidFinanceFlow = ReturnType<typeof usePaymentRequest<apiFinanceTypes.InternalFinanceWorkflow, typeof bidPaymentAdapter.commands>>
export type BidFinanceFlows = { PAYMENT: BidFinanceFlow; INCOME: BidFinanceFlow }

/** 保留原门户协议签名，现有任务表单只负责 Mapping/来源/字段校验。 */
export function bindBidFinanceCommands(flows: BidFinanceFlows) {
  return {
    getInternalTenderTask,
    hasInternalSession,
    getInternalCurrentSettlementSnapshot,
    listInternalTenderCaseTasks,
    internalIdentity,
    listInternalFinanceSubjects,
    getInternalEntrustmentDefaults,
    getIncomeWorkflowHistory,
    listInternalFinanceAccounts,
    listPartyBankAccounts,
    listInternalConfirmationAccounts,
    listIncomeReceiptAttachments,
    getInternalTaskFinanceRelationships,
    getInternalTaskBondContext,
    listInternalTenderCases,
    getInternalFinanceRecord: (kind: 'PAYMENT' | 'INCOME', id: string) => flows[kind].readRecord(id),
    createInternalFinancePayment: flows.PAYMENT.commands.create,
    createInternalFinanceIncome: flows.INCOME.commands.create,
    updateInternalFinanceRecord: (kind: 'PAYMENT' | 'INCOME', ...args: Parameters<typeof bidPaymentAdapter.commands.update>) => flows[kind].commands.update(...args),
    submitInternalFinancePayment: flows.PAYMENT.commands.submit,
    submitInternalFinanceIncome: flows.INCOME.commands.submit,
    approveInternalFinancePayment: flows.PAYMENT.commands.review,
    reviewInternalFinanceIncome: flows.INCOME.commands.review,
    reviewInternalFinancePaymentInvoice: flows.PAYMENT.commands.invoiceReview,
    returnInternalFinanceIncome: flows.INCOME.commands.returnIncome,
    returnInternalFinancePayment: flows.PAYMENT.commands.returnPayment,
    completeInternalDelegatedPayment: flows.PAYMENT.commands.externalComplete,
    completeInternalDelegatedIncome: flows.INCOME.commands.externalIncomeComplete,
    confirmInternalFinancePayment: flows.PAYMENT.commands.confirm,
    confirmInternalFinanceIncome: flows.INCOME.commands.confirm,
    deleteInternalFinancePayment: flows.PAYMENT.commands.remove,
    deleteInternalFinanceIncome: flows.INCOME.commands.remove,
    submitInternalFinanceRelationships: (kind: 'PAYMENT' | 'INCOME', ...args: Parameters<typeof bidPaymentAdapter.commands.relationships>) => flows[kind].commands.relationships(...args),
  }
}
