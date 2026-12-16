import { request } from './configuration'
export interface AccountingSubject { financeSubjectId: string; code: string; name: string; type: string; status: string; version: number; source: string }
export interface DepartmentLink { departmentId: string; departmentCode: string; departmentName: string; departmentType: string | null; financeSubjectId: string | null; version: number }
export interface BrandBinding { accountId: string; username: string; financeSubjectId: string; subjectName: string; status: string; version: number; roleCode: string }
export interface AccountChoice { accountId: string; username: string; displayName: string }
export interface SubjectEdit { code: string; name: string; type: string; status: string; expectedVersion: number }
export interface ConfigurationAudit { audit_id: string; entity_kind: string; entity_id: string; action: string; actor_account_id: string; request_id: string; before_json: string; after_json: string; occurred_at: string }
export interface BankAccount { account_reference_id: string; finance_subject_id: string; department_id: string; department_name: string | null; account_name_snapshot: string; bank_name_snapshot: string; masked_account_no_snapshot: string; account_attribute: string | null; account_holder: string | null; status: string }
export interface BankAccountInput { departmentId: string; accountName: string; bankName: string; maskedAccountNumber: string; accountAttribute: 'BASIC' | 'GENERAL' | 'PRIVATE_RESERVE'; accountHolder: string }
export interface BankAccountDepartment { departmentId: string; departmentCode: string; departmentName: string; status: string }
export interface CounterpartyBindingCustomer { customerId: string; customerCode: string; customerName: string; directoryStatus: string; directoryVersion: number; financeSubjectId: string | null; financeSubjectCode: string | null; financeSubjectName: string | null; financeSubjectStatus: string | null }
export interface CounterpartyBindingReference { referenceType: string; referenceId: string; status: string }
export interface CounterpartySubjectAccessGrantAudit { grantId: string; accountId: string; username: string | null; departmentId: string; departmentCode: string; permissionCode: string }
export interface CounterpartyBankAccountGrantAudit { grantId: string; accountId: string; username: string | null; permissionCode: string }
export interface CounterpartyBankAccountAudit { accountReferenceId: string; financeSubjectId: string; financeSubjectCode: string; departmentId: string; departmentCode: string; accountName: string; bankName: string; maskedAccountNumber: string; status: string; activeAccessGrants: CounterpartyBankAccountGrantAudit[] }
export interface CounterpartyFinanceIdentityAudit { financeSubjectId: string; financeSubjectCode: string; financeSubjectName: string; status: string; workflowReferences: number; unfinishedWorkflowReferences: number; financialEventReferences: number; invoiceReferences: number; bondReturnReferences: number; obligationReferences: number; openObligationReferences: number; allocationReferences: number; activeAccessGrantReferences: number; boundDirectoryId: string | null; boundDirectoryName: string | null; boundDirectoryKind: string | null; boundDepartmentCode: string | null; unfinishedReferences: CounterpartyBindingReference[]; activeSubjectAccessGrants: CounterpartySubjectAccessGrantAudit[] }
export interface CounterpartyBindingSnapshot { database: string; departmentId: string; departmentCode: string; departmentName: string; departmentStatus: string; accountingSubjectId: string; accountingSubjectCode: string; customers: CounterpartyBindingCustomer[]; financeIdentities: CounterpartyFinanceIdentityAudit[]; syntheticBankAccounts: CounterpartyBankAccountAudit[]; selectedFinanceSubjectId: string | null; selectionStatus: string; selectionMessage: string }
export interface CounterpartyBindingResult { customerId: string; customerCode: string; customerName: string; departmentId: string; financeSubjectId: string; financeSubjectCode: string; financeSubjectName: string; financeSubjectStatus: string; directoryVersion: number; alreadyBound: boolean }
export interface CounterpartyAccessGrantRevocationResult { grantId: string; financeSubjectId: string; departmentId: string; permissionCode: string; alreadyRevoked: boolean }
const base = '/api/internal/admin/accounting-configuration'
export const accountingApi = {
 subjects: () => request<AccountingSubject[]>(base + '/subjects'),
 create: (edit: SubjectEdit) => request<AccountingSubject>(base + '/subjects', 'POST', edit),
 update: (id: string, edit: SubjectEdit) => request<AccountingSubject>(base + '/subjects/' + encodeURIComponent(id), 'PUT', edit),
 links: () => request<DepartmentLink[]>(base + '/department-links'),
 provisionDepartment: (id: string) => request<{financeSubjectId:string}>('/api/internal/admin/departments/' + encodeURIComponent(id) + '/accounting', 'POST'),
 bindings: () => request<BrandBinding[]>(base + '/brand-bindings'),
 accounts: () => request<AccountChoice[]>(base + '/accounts'),
 audit: () => request<ConfigurationAudit[]>(base + '/audit'),
 bankAccounts: (id: string) => request<BankAccount[]>(base + '/subjects/' + encodeURIComponent(id) + '/bank-accounts'),
  bankAccountDepartments: (id: string) => request<BankAccountDepartment[]>(base + '/subjects/' + encodeURIComponent(id) + '/bank-account-departments'),
  createBankAccount: (id: string, body: BankAccountInput) => request(base + '/subjects/' + encodeURIComponent(id) + '/bank-accounts', 'POST', body),
  setBankAccountStatus: (subjectId: string, accountId: string, active: boolean) => request<void>(base + '/subjects/' + encodeURIComponent(subjectId) + '/bank-accounts/' + encodeURIComponent(accountId) + '/status', 'PUT', { active }),
  counterpartyBindings: (departmentId: string) => request<CounterpartyBindingSnapshot>(base + '/counterparty-bindings?departmentId=' + encodeURIComponent(departmentId)),
  bindCounterparty: (body: { counterpartyId: string; departmentId: string; financeSubjectId: string; expectedDirectoryVersion: number; reason: string }) => request<CounterpartyBindingResult>(base + '/counterparty-bindings', 'POST', body),
  revokeTestSubjectAccessGrant: (body: { grantId: string; reason: string }) => request<CounterpartyAccessGrantRevocationResult>(base + '/counterparty-bindings/subject-access-revocations', 'POST', body),
}
