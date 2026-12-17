import { exportFinanceRows } from '../../../../shared/services/finance/exportFinanceRows';
import type { InternalFinanceWorkflow } from '../../services/finance/types';
import { financeWorkflowStatusLabel } from '../../services/financeWorkflowStatus';
import { financeWorkflowDisplayStatus } from '../../../../shared/labels/statusCatalog';
import { entrustmentStatusLabel } from '../../../../shared/mappings/FinanceEntrustmentStatus';
import { maskFinanceAccountNumber } from '../../../../shared/mappings/financePayee';
export type PaymentListPresentation = {
    recordNumberDisplay: (row: InternalFinanceWorkflow) => string;
    paymentCounterpartyDisplay: (row: InternalFinanceWorkflow) => string;
    paymentTypeDisplay: (row: InternalFinanceWorkflow) => string;
    caseDisplay: (row: InternalFinanceWorkflow) => string;
    projectDisplay: (row: InternalFinanceWorkflow) => string;
    taskDisplay: (row: InternalFinanceWorkflow) => string;
    applicantDisplay: (row: InternalFinanceWorkflow) => string;
};
export function filterPaymentRows(records: InternalFinanceWorkflow[], criteria: {
    keyword: string;
    status: string;
    entrusted: string;
}, display: PaymentListPresentation) {
    const { recordNumberDisplay, paymentCounterpartyDisplay, paymentTypeDisplay, caseDisplay, projectDisplay, taskDisplay, applicantDisplay } = display;
    return (records).filter((row: InternalFinanceWorkflow) => {
        const searchText = [recordNumberDisplay(row), row.subjectName, paymentCounterpartyDisplay(row), paymentTypeDisplay(row), caseDisplay(row), projectDisplay(row), taskDisplay(row)].join(' ').toLocaleLowerCase('zh-CN');
        const matchesKeyword = !criteria.keyword || searchText.includes(criteria.keyword.toLocaleLowerCase('zh-CN'));
        if (!matchesKeyword || !matchesPaymentStatus(financeWorkflowDisplayStatus(row.status, row.executionRole), criteria.status))
            return false;
        if (criteria.entrusted !== 'ALL') {
            const entrusted = row.details?.entrusted;
            if (criteria.entrusted === 'YES' && entrusted !== true)
                return false;
            if (criteria.entrusted === 'NO' && entrusted !== false)
                return false;
            if (criteria.entrusted === 'PENDING' && entrusted !== null && entrusted !== undefined)
                return false;
        }
        return row.allowedActions?.includes('READ') === true;
    });
}
function matchesPaymentStatus(status: string, selected: string): boolean {
    if (selected === 'ALL')
        return true;
    if (selected === 'SUPERVISOR_REVIEW')
        return status === 'SUPERVISOR_REVIEW' || status === 'SUBMITTED';
    return status === selected;
}
function formatAmount(value: unknown): string {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00';
}
export function paymentPayeeAccountDisplay(row: InternalFinanceWorkflow): string {
    const accountName = typeof row.details?.payeeAccountName === 'string' ? row.details.payeeAccountName.trim() : '';
    const accountNumber = maskFinanceAccountNumber(row.details?.payeeBankCard);
    return [accountName, accountNumber].filter(Boolean).join(' · ') || '收款账户未填写';
}
export function paymentPayerAccountDisplay(row: InternalFinanceWorkflow): string {
    const confirmedName = row.accountName?.trim();
    const confirmedNumber = row.maskedAccountNumber?.trim();
    const registeredName = row.details?.paymentAccountName || row.details?.accountName;
    const registeredNumber = row.details?.paymentMaskedAccountNumber || row.details?.paymentBankCard || row.details?.maskedAccountNumber;
    // 已确认的付款账户与登记账户可能不同，户名和账号须取自同一份记录。
    const [name, number] = confirmedName || confirmedNumber
        ? [confirmedName, confirmedNumber]
        : [registeredName, registeredNumber];
    const accountName = typeof name === 'string' ? name.trim() : '';
    const maskedNumber = maskFinanceAccountNumber(number);
    const accountNumber = /^\*{4}\d{4}$/.test(maskedNumber) ? maskedNumber : '';
    return [accountName, accountNumber].filter(Boolean).join(' · ') || '付款账户未记录';
}
export function exportPaymentRows(filteredRows: InternalFinanceWorkflow[], display: PaymentListPresentation): void {
    const { recordNumberDisplay, paymentCounterpartyDisplay, paymentTypeDisplay, caseDisplay, projectDisplay, applicantDisplay } = display;
    const headers = ['请款编号', '一级投标任务', '项目', '款项类型', '往来方', '付款账户', '收款账户', '是否委托', '申请人', '申请金额（元）', '办理状态'];
    const lines = filteredRows.map((row: InternalFinanceWorkflow) => [
        recordNumberDisplay(row), caseDisplay(row), projectDisplay(row), paymentTypeDisplay(row), paymentCounterpartyDisplay(row),
        paymentPayerAccountDisplay(row), paymentPayeeAccountDisplay(row), entrustmentStatusLabel(row.details?.entrusted),
        applicantDisplay(row), formatAmount(row.requestedAmount), financeWorkflowStatusLabel('PAYMENT', row.status, row.executionRole),
    ]);
    exportFinanceRows(headers, lines, '请款记录');
}
