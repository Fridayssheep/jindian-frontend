export interface DepartmentPersonRow {
  displayName: string
  personCode: string
  positionName: string | null
  userType: string | null
  maskedPhone: string | null
  status: string
}

export interface DepartmentPersonHolderAccount {
  accountReferenceId: string
  accountName: string
  bankName: string
  maskedAccountNumber: string
  accountAttribute?: string | null
  accountHolder?: string | null
  status: string
}
