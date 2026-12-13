import type { BusinessAttachmentFile } from '../../services/documents/businessFileSelection'
import type { FinanceKind, FinanceRecordViewModel } from './FinanceModels';
import type { FinanceApplicantRepairCandidate } from './FinanceApplicantRepair';
import type { FinanceObligationDisplay } from './FinancePartyDisplay';
import type { FinanceManualBankAccountInput, FinancePayeeBankAccount, FinancePersonalPayeeMaintenanceContext, FinancePersonalPayee, FinancePersonalPayeeBankAccountInput, FinancePersonalPayeeInput, FinanceUnitAccountContext, FinanceUnitCategory, FinanceUnitDirectoryAccountCategory } from './FinancePayee';
import type { AccountSetBankAccountContext } from './AccountSetManagementTypes'
import type { FinanceAttachmentDisplayMetadata, FinanceDocumentEvidence } from './FinanceDocumentEvidence';
export interface BrandFinanceRecord extends FinanceRecordViewModel {
    relationshipResponsibilities?: Record<string, unknown>[] | null;
    counterpartySubjectId?: string | null;
    taskId?: string | null;
    sourceType?: string | null;
    requestedAmount: number;
    actualAmount?: number | null;
    applicantAccountId?: string;
    applicantName?: string | null;
    applicantAccountExists?: boolean;
    returnReason?: string | null;
    invoiceMode?: string;
    accountReferenceId?: string | null;
    accountName?: string | null;
    bankName?: string | null;
    maskedAccountNumber?: string | null;
    confirmedByAccountId?: string | null;
}
export interface BrandFinanceDraftInput {
    kind: FinanceKind;
    taskId?: string;
    typeCode?: string;
    amount: number;
    counterpartyName: string;
    invoiceMode?: string;
    details?: Record<string, unknown>;
}
export interface BrandBankAccount {
  subjectId?: string | null
    accountReferenceId: string;
    accountName: string;
    bankName: string;
    maskedAccountNumber: string;
    departmentId: string | null;
    status: string;
    accountAttribute?: string | null;
    accountHolder?: string | null;
}
export interface BrandManagedBankAccount {
    accountReferenceId: string;
    subjectId: string;
    departmentId: null;
    accountName: string;
    bankName: string;
    maskedAccountNumber: string;
    status: string;
    version: number;
    accountAttribute?: string | null;
    accountHolder?: string | null;
}
type BrandBankAccountInput = {
    accountName: string;
    bankName: string;
    maskedAccountNumber: string;
    accountAttribute?: string;
    accountHolder?: string;
};
export interface BrandFinanceCounterpartyOption {
    category: FinanceUnitCategory;
    objectId: string;
    name: string;
    subjectId?: string | null;
    departmentId?: string | null;
    departmentName?: string | null;
    mapped?: boolean;
}
export interface BrandFinanceObligation extends Partial<FinanceObligationDisplay> {
    id: string;
    subjectId: string;
    subjectName: string;
    counterpartyKind: 'CUSTOMER' | 'DEPARTMENT' | 'SUBJECT';
    counterpartyId: string;
    counterpartyName: string;
    direction: 'INCOME' | 'OUTFLOW';
    amount: number;
    remainingAmount: number;
    state: string;
    sourceRecordId?: string | null;
    financialEventId?: string | null;
    createdAt: string;
}
export interface BrandFinanceObligationPage {
    items: BrandFinanceObligation[];
    page: number;
    pageSize: number;
    total: number;
}
type ObligationFilters = {
    counterpartyKind?: string;
    counterpartyId?: string;
    direction?: string;
    state?: string;
};
type ObligationPageInput = ObligationFilters & {
    page: number;
    pageSize: number;
};
export interface BrandFinanceAttachment extends FinanceAttachmentDisplayMetadata {
    attachmentId: string;
    filename: string;
    attachmentType: 'EVIDENCE' | 'INVOICE' | 'PAYMENT_PROOF';
    documentVersionId: string;
    /** 后端下发的固定版本下载地址；不使用旧附件 content 端点。 */
    contentUrl: string;
}
/** 共享办理编排只依赖门户注入的能力；不包含HTTP实现或身份来源。 */
export interface OwnLedgerApi {
deleteBrandFinance: (kind: FinanceKind, id: string, version: number) => Promise<void>
listBrandApplicantRepairCandidates: (kind: FinanceKind, id: string) => Promise<FinanceApplicantRepairCandidate[]>
repairBrandFinanceApplicant: (kind: FinanceKind, id: string, input: { version: number; applicantAccountId: string; reason: string }) => Promise<BrandFinanceRecord>
getFinancePersonalPayeeContext: () => Promise<FinancePersonalPayeeMaintenanceContext>
listFinancePersonalPayees: (keyword?: string, status?: string) => Promise<FinancePersonalPayee[]>
createFinancePersonalPayee: (input: FinancePersonalPayeeInput) => Promise<FinancePersonalPayee>
listFinancePersonalPayeeAccounts: (payeeId: string) => Promise<FinancePayeeBankAccount[]>
createFinancePersonalPayeeAccount: (payeeId: string, input: FinancePersonalPayeeBankAccountInput) => Promise<FinancePayeeBankAccount>
    getFinanceUnitAccountContext: (category: FinanceUnitCategory, objectId: string, signal?: AbortSignal) => Promise<FinanceUnitAccountContext>
    getBrandBankAccountContext: (signal?: AbortSignal) => Promise<AccountSetBankAccountContext>
    createFinanceUnitPayeeAccount: (departmentId: string, category: FinanceUnitDirectoryAccountCategory, objectId: string, input: FinanceManualBankAccountInput) => Promise<FinancePayeeBankAccount>
createBrandFinanceDraft: (input: BrandFinanceDraftInput) => Promise<BrandFinanceRecord>
completeBrandDelegatedIncome: (id: string, input: { version: number }) => Promise<BrandFinanceRecord>
completeBrandDelegatedPayment: (id: string, input: {
    version: number;
    completionKey: string;
}) => Promise<BrandFinanceRecord>
submitBrandFinance: (kind: FinanceKind, id: string, version: number) => Promise<BrandFinanceRecord>
updateBrandFinance: (kind: FinanceKind, id: string, version: number, input: Omit<BrandFinanceDraftInput, 'kind'>) => Promise<BrandFinanceRecord>
decideBrandFinance: (kind: FinanceKind, id: string, version: number, approved: boolean, reason: string) => Promise<BrandFinanceRecord>
returnBrandIncome: (id: string, version: number, reason: string) => Promise<BrandFinanceRecord>
returnBrandPayment: (id: string, version: number, reason: string) => Promise<BrandFinanceRecord>
reviewBrandPayment: (id: string, version: number, approved: boolean, reason: string) => Promise<BrandFinanceRecord>
attachBrandFinance: (kind: FinanceKind, id: string, version: number, file: BusinessAttachmentFile, attachmentType?: 'EVIDENCE' | 'INVOICE' | 'PAYMENT_PROOF') => Promise<number>
confirmBrandFinance: (kind: FinanceKind, id: string, input: {
    version: number;
    amount: number;
    accountReferenceId: string | null;
    accountName: string;
    bankName: string;
    maskedAccountNumber: string;
    evidenceAttachmentIds: string[];
    occurredAt: string;
    accountSource: 'OWN' | 'OTHER';
    otherAccountReason?: string;
    bankTransactions?: Array<{
        amount: number;
        accountReferenceId: string | null;
        accountName: string;
        bankName: string;
        maskedAccountNumber: string;
        occurredAt: string;
        bankTransactionReference?: string;
        counterpartyName?: string;
        counterpartyMaskedAccountNumber?: string;
        evidenceAttachmentIds: string[];
        accountSource: 'OWN' | 'OTHER';
        otherAccountReason?: string;
    }>;
    obligationAllocations?: Array<{
        obligationId: string;
        amount: number;
    }>;
}) => Promise<BrandFinanceRecord>
listBrandBankAccounts: () => Promise<BrandBankAccount[]>
listBrandConfirmationBankAccounts: (kind: FinanceKind, id: string) => Promise<BrandBankAccount[]>
listManagedBrandBankAccounts: (status?: string) => Promise<BrandManagedBankAccount[]>
createBrandBankAccount: (input: BrandBankAccountInput) => Promise<BrandManagedBankAccount>
updateBrandBankAccount: (accountReferenceId: string, expectedVersion: number, input: BrandBankAccountInput) => Promise<BrandManagedBankAccount>
setBrandBankAccountStatus: (account: BrandManagedBankAccount, active: boolean) => Promise<void>
deleteBrandBankAccount: (account: BrandManagedBankAccount, reason: string) => Promise<void>
listBrandFinanceCounterparties: (category: BrandFinanceCounterpartyOption['category']) => Promise<BrandFinanceCounterpartyOption[]>
createBrandFinanceCustomer: (name: string) => Promise<BrandFinanceCounterpartyOption>
listBrandFinanceObligations: (params: ObligationPageInput, signal?: AbortSignal) => Promise<BrandFinanceObligationPage>
listBrandFinanceObligationCandidates: (params: ObligationFilters, signal?: AbortSignal) => Promise<BrandFinanceObligation[]>
listBrandFinanceAttachments: (kind: FinanceKind, id: string) => Promise<BrandFinanceAttachment[]>
listBrandFinanceDocumentEvidence: (kind: FinanceKind, id: string) => Promise<FinanceDocumentEvidence[]>
listBrandPaymentAttachments: (id: string) => Promise<BrandFinanceAttachment[]>
brandFinanceAttachmentUrl: (kind: FinanceKind, id: string, attachment: {
    attachmentId: string;
    filename: string;
    attachmentType: 'EVIDENCE' | 'INVOICE' | 'PAYMENT_PROOF';
    documentVersionId: string;
    contentUrl: string;
}, preview?: boolean) => string
removeBrandFinanceAttachment: (kind: FinanceKind, id: string, attachmentId: string, version: number, signal?: AbortSignal) => Promise<BrandFinanceRecord>
listBrandFinanceHistory: (id: string) => Promise<Array<{
    eventType: string;
    actorName: string;
    occurredAt: string;
    detail?: string;
}>>
listBrandPaymentHistory: (id: string) => Promise<Array<{
    eventType: string;
    actorName: string;
    occurredAt: string;
    detail?: string;
}>>
listBrandFinanceRecords: (kind: FinanceKind, signal?: AbortSignal) => Promise<BrandFinanceRecord[]>
getBrandFinanceRecord: (kind: FinanceKind, id: string, signal?: AbortSignal) => Promise<BrandFinanceRecord>
financeError: (error: unknown) => string
}
