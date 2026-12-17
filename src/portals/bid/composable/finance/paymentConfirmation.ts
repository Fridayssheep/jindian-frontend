import { financeBankAccountIssue } from '../../../../shared/mappings/financeBankAccount';
import { serverNow } from '../../../../shared/services/serverClock';
import type { confirmInternalFinancePayment } from '../../services/finance/registrations';
import type { listInternalFinanceAccounts } from '../../services/finance/directory';
import type { InternalFinanceWorkflow } from '../../services/finance/types';
export type ExtraBankLine = {
    amount: number;
    accountSource: 'OWN' | 'OTHER';
    accountReferenceId: string;
    accountName: string;
    bankName: string;
    maskedAccountNumber: string;
    otherReason: string;
    occurredAt: string;
    bankTransactionReference: string;
    counterpartyName: string;
    counterpartyMaskedAccountNumber: string;
    evidenceAttachmentIds: string[];
};
type ConfirmationForm = {
    accountSource: 'OWN' | 'OTHER';
    accountReferenceId: string;
    accountName: string;
    bankName: string;
    maskedAccountNumber: string;
    otherReason: string;
    occurredAt: string;
    amount: number;
    bankTransactionReference: string;
    counterpartyName: string;
    counterpartyMaskedAccountNumber: string;
};
export function buildPaymentConfirmationInput(context: {
    row: InternalFinanceWorkflow;
    confirmation: ConfirmationForm;
    firstBankEvidenceIds: string[];
    extraBankLines: ExtraBankLine[];
    transferTotal: number;
    accounts: Awaited<ReturnType<typeof listInternalFinanceAccounts>> | undefined;
    accountsError: Error | null;
}): Parameters<typeof confirmInternalFinancePayment>[1] {
    const { row, confirmation, firstBankEvidenceIds, extraBankLines, transferTotal, accounts, accountsError } = context;
    if (!confirmation.occurredAt)
        throw new Error('请填写实际收付时间。');
    const proofs = firstBankEvidenceIds;
    if (!proofs.length)
        throw new Error('请选择本笔银行流水对应的实际收付凭证；发票不能代替支付凭证。');
    if (extraBankLines.some(line => !line.evidenceAttachmentIds.length))
        throw new Error('请为每笔银行流水选择对应的实际转账凭证。');
    const allProofs = [...new Set([...proofs, ...extraBankLines.flatMap(line => line.evidenceAttachmentIds)])];
    if (Math.round(transferTotal * 100) !== Math.round(Number(row.requestedAmount) * 100))
        throw new Error('银行流水金额合计必须等于本次系统流水金额。');
    const now = serverNow();
    if (![confirmation, ...extraBankLines].every(line => new Date(line.occurredAt).getTime() <= now))
        throw new Error('实际发生时间不能晚于当前时间。');
    for (const line of extraBankLines) {
        if (line.amount <= 0)
            throw new Error('每笔银行流水金额必须大于零。');
    }
    if (accountsError) throw new Error(accountsError.message);
    for (const line of [confirmation, ...extraBankLines]) {
        if (line.accountSource !== 'OWN' || !line.accountReferenceId)
            throw new Error('本方实际收付款必须选择已维护银行账户，不能手填其他账户。');
        const selected = accounts?.find(item => item.accountReferenceId === line.accountReferenceId);
        const issue = financeBankAccountIssue(selected);
        if (issue) throw new Error(`所选银行账户不可用：${issue}，请重新选择后确认。`);
    }
    const bankLine = (line: ConfirmationForm, evidenceAttachmentIds: string[]) => {
        const selected = accounts?.find(item => item.accountReferenceId === line.accountReferenceId);
        if (!selected) throw new Error('请选择当前单据可用的有效账户。');
        return { amount: Number(line.amount), accountReferenceId: selected.accountReferenceId,
            accountName: selected.accountName, bankName: selected.bankName, maskedAccountNumber: selected.maskedAccountNumber,
            occurredAt: new Date(line.occurredAt).toISOString(), bankTransactionReference: line.bankTransactionReference.trim(),
            counterpartyName: line.counterpartyName.trim(), counterpartyMaskedAccountNumber: line.counterpartyMaskedAccountNumber.trim(),
            evidenceAttachmentIds, accountSource: 'OWN' as const, otherAccountReason: '' };
    };
    const first = bankLine(confirmation, proofs);
    const rest = extraBankLines.map(line => bankLine(line, line.evidenceAttachmentIds));
    const bankTransactions = [first, ...rest];
    const input = { version: row.version, amount: Number(row.requestedAmount), accountReferenceId: bankTransactions.length === 1 ? first.accountReferenceId : null, accountName: bankTransactions.length === 1 ? first.accountName : '多笔银行流水', bankName: bankTransactions.length === 1 ? first.bankName : '详见银行流水明细', maskedAccountNumber: bankTransactions.length === 1 ? first.maskedAccountNumber : '详见银行流水明细', occurredAt: bankTransactions.map(line => line.occurredAt).sort()[0], idempotencyKey: `${'PAYMENT'.toLowerCase()}-confirm:${row.id}`, evidenceAttachmentIds: allProofs, accountSource: first.accountSource, otherAccountReason: first.otherAccountReason, bankTransactions };
    return input;
}
