/** 本人收款使用档案卡，其他个人和单位可以使用本笔手填账户。 */
export type FinancePayeeType = 'APPLICANT' | 'PERSON' | 'UNIT'
export type FinanceUnitCategory = 'AGENT' | 'CUSTOMER' | 'OWNER' | 'DEPARTMENT'
export type FinanceUnitDirectoryAccountCategory = Exclude<FinanceUnitCategory, 'DEPARTMENT'>
export type FinancePersonalPayeeType = Extract<FinancePayeeType, 'APPLICANT' | 'PERSON'>

export interface FinancePayeeSelectionFields {
  payeeType: FinancePayeeType | ''
  payeeName: string
  payeePersonId: string
  personalPayeeId: string
  payeeAccountReferenceId: string
  payeeAccountVersion: number | ''
  payeeCounterpartyCategory: FinanceUnitCategory | ''
  payeeCounterpartyObjectId: string
  payeeCounterpartySubjectId: string
  payeeAccountName: string
  payeeBankCard: string
  storedPayeeBankCard?: string
  payeeBankName: string
  payeeAccountAttribute: string
  payeeAccountHolder: string
}

export interface FinancePersonalPayee {
  payeeId: string
  personId: string
  personCode?: string | null
  displayName: string
  subjectId?: string | null
  departmentId?: string | null
  status?: string
  version?: number
}

export interface FinancePayeeBankAccount {
  accountReferenceId: string
  payeeId?: string | null
  personId?: string | null
  subjectId?: string | null
  departmentId?: string | null
  accountName: string
  bankName: string
  maskedAccountNumber: string
  accountAttribute?: string | null
  accountHolder?: string | null
  status?: string
  version: number
}

export interface FinanceUnitPayeeOption {
  category: FinanceUnitCategory
  objectId: string
  name: string
  subjectId?: string | null
  departmentId?: string | null
  departmentName?: string | null
  mapped?: boolean
}

export interface FinanceUnitAccountContext {
  counterpartyCategory: FinanceUnitCategory
  counterpartyObjectId: string
  departmentId: string | null
  accounts: FinancePayeeBankAccount[]
  allowedActions?: readonly string[]
}

export interface FinancePersonalPayeeInput {
  departmentId?: string
  personId?: string
  displayName?: string
}

export interface FinancePersonalPayeeBankAccountInput {
  departmentId?: string
  accountName: string
  bankName: string
  accountNumber: string
  accountAttribute?: 'PRIVATE_RESERVE'
}

export type FinanceManualBankAccountInput = Pick<FinancePersonalPayeeBankAccountInput, 'accountName' | 'bankName' | 'accountNumber'>

export interface FinancePersonalPayeeDirectoryAdapter {
  readContext(scopeId: string): Promise<FinancePersonalPayeeMaintenanceContext>
  listPayees(scopeId: string, keyword: string, status: string): Promise<FinancePersonalPayee[]>
  createPayee(scopeId: string, displayName: string): Promise<FinancePersonalPayee>
  updatePayee(scopeId: string, payeeId: string, displayName: string, expectedVersion: number): Promise<FinancePersonalPayee>
  setPayeeStatus(scopeId: string, payeeId: string, active: boolean, expectedVersion: number): Promise<void>
  listAccounts(scopeId: string, payeeId: string, status: string): Promise<FinancePayeeBankAccount[]>
  createAccount(scopeId: string, payeeId: string, input: FinancePersonalPayeeBankAccountInput): Promise<FinancePayeeBankAccount>
  updateAccount(scopeId: string, payeeId: string, accountId: string, input: FinancePersonalPayeeBankAccountInput, expectedVersion: number): Promise<FinancePayeeBankAccount>
  setAccountStatus(scopeId: string, payeeId: string, accountId: string, active: boolean, expectedVersion: number): Promise<void>
}

export interface FinancePersonalPayeeMaintenanceContext {
  subjectId: string
  businessDepartmentId: string
  allowedActions: string[]
  readOnlyReason: string | null
}

export type FinancePayeeSelectionKey = Pick<FinancePayeeSelectionFields,
  'payeeType' | 'personalPayeeId' | 'payeeCounterpartyCategory' | 'payeeCounterpartyObjectId'>
