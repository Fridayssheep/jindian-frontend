export interface IncomeRegistrationFormFields {
  remitterName: string
  amount: number | null
  interestAmount: number | null
  remark: string
}
export type IncomeRegistrationFieldPatch = Partial<IncomeRegistrationFormFields>
export interface IncomeRegistrationBankFields {
  accountName: string
  maskedAccountNumber: string
  bankName: string
}

export interface IncomeBankAccountCreateInput extends IncomeRegistrationBankFields {
  accountAttribute?: string
  accountHolder?: string
}

export type CreateIncomeBankAccount = (input: IncomeBankAccountCreateInput) => Promise<string | void>
