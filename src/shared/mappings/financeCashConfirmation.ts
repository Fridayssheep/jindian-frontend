import { maskFinanceAccountNumber } from './financePayee'
import { financeBankAccountIssue } from './financeBankAccount'
import type { FormFieldErrors } from '../composable/useFormSubmitValidation'
import type { FinanceBankTransactionDraft, FinanceConfirmationAccount, FinanceConfirmationBankLine, FinanceConfirmationEvidence } from '../types/finance/FinancePaymentConfirmation'

export function registeredBankCounterparty(kind: 'PAYMENT' | 'INCOME', details: Record<string, unknown> = {}) {
  const payment = kind === 'PAYMENT'
  const accountName = String((payment ? details.payeeAccountName : details.remitterName) || '').trim()
  const registeredNumber = payment
    ? details.payeeBankCard || details.payeeMaskedAccountNumber
    : details.remitterBankCard || details.remitterMaskedAccountNumber
  const number = maskFinanceAccountNumber(registeredNumber)
  return {
    counterpartyName: accountName || (payment ? String(details.payeeName || '').trim() : ''),
    counterpartyMaskedAccountNumber: /^\*{4}\d{4}$/.test(number) ? number : '',
  }
}

/** 收付确认共用校验；页面额外校验自己的核销、版本和权限约束。 */
export interface FinanceCashConfirmationInput {
  confirmation: FinanceBankTransactionDraft
  lines: FinanceConfirmationBankLine[]
  firstEvidenceIds: string[]
  accounts: FinanceConfirmationAccount[]
  evidence: FinanceConfirmationEvidence[]
  accountsLoading?: boolean
  accountsError?: string
  expectedAmount?: number
  now?: () => number
}

export function financeCashConfirmationResourceIssue(input: FinanceCashConfirmationInput): string {
  if (input.accountsLoading) return '正在读取当前单据可用账户，请稍候。'
  if (input.accountsError) return '账户读取失败，请重试后确认。'
  if (!input.accounts.some(account => !financeBankAccountIssue(account))) return '当前单据暂无可用账户，请维护后重新读取。'
  return ''
}

export function financeCashConfirmationFieldErrors(input: FinanceCashConfirmationInput): FormFieldErrors {
  const errors: Record<string, string> = {}
  const now = (input.now ?? Date.now)()
  const lines = [{ ...input.confirmation, evidenceAttachmentIds: input.firstEvidenceIds }, ...input.lines]
  for (const [index, line] of lines.entries()) {
    const prefix = `bankTransactions.${index}.`
    if (!Number.isFinite(line.amount) || line.amount <= 0) errors[`${prefix}amount`] = '实际收付金额须大于0'
    const time = new Date(line.occurredAt).getTime()
    if (!Number.isFinite(time) || time > now) errors[`${prefix}occurredAt`] = '请选择有效时间，不能晚于当前时间'
    const account = input.accounts.find(item => item.accountReferenceId === line.accountReferenceId)
    if (!financeCashConfirmationResourceIssue(input) && (!account || financeBankAccountIssue(account))) errors[`${prefix}accountReferenceId`] = '请选择当前单据可用的有效账户'
    if (!line.evidenceAttachmentIds.length || line.evidenceAttachmentIds.some(id => !input.evidence.some(item => item.attachmentId === id))) {
      errors[`${prefix}evidenceAttachmentIds`] = '请选择对应的银行回单或支付凭证'
    }
  }
  if (input.expectedAmount !== undefined && lines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0) !== Math.round(input.expectedAmount * 100)) {
    errors.bankTransactionTotal = '实际收付金额合计必须等于本次登记金额'
  }
  return errors
}

export function financeCashConfirmationIssue(input: FinanceCashConfirmationInput): string {
  return financeCashConfirmationResourceIssue(input) || Object.values(financeCashConfirmationFieldErrors(input)).find(Boolean) || ''
}
