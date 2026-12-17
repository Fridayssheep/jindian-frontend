import { writeApi } from '../http/client'
import type { InternalBankAccountPartyKind } from '../finance/directory'
import { getTenderCaseDetail, requireTenderSection } from './tenderTasks'

export interface CaseWorkingParty {
  id: string | null
  name: string
  contactId: string | null
  contactName: string | null
  contactDetail: string | null
}

export interface CaseWorkingBondAccount {
  partyKind: InternalBankAccountPartyKind | null
  partyId: string | null
  accountReferenceId: string | null
  accountName: string | null
  bankName: string | null
  maskedAccountNumber: string | null
  city: string | null
  receiptRemark: string | null
}

export interface CaseWorkingQualification {
  qualificationCode: string | null
  qualificationName: string | null
  qualificationLevelCode: string | null
}

export interface CaseWorkingValues {
  projectName: string | null
  businessCategoryCode: string | null
  projectLocation: string | null
  engineeringTypeCode: string | null
  projectAmount: number | null
  bondTypeCode: string | null
  bondAmount: number | null
  registrationFeeRequired: boolean | null
  registrationFee: number | null
  supervisorNoActiveProjectRequired: boolean | null
  paymentMethodCode: string | null
  customer: CaseWorkingParty | null
  contractor: CaseWorkingParty | null
  owner: CaseWorkingParty | null
  tenderAgent: CaseWorkingParty | null
  bondAccount: CaseWorkingBondAccount | null
  qualifications: CaseWorkingQualification[]
}

export interface CaseWorkingDetails {
  allowedActions: string[]
  lockedFields?: Partial<Record<keyof CaseWorkingValues, string>>
  values: CaseWorkingValues
}

export type CaseWorkingChanges = Partial<Omit<CaseWorkingValues, 'bondAccount'>> & {
  bondAccount?: (Omit<CaseWorkingBondAccount, 'maskedAccountNumber'> & { accountNumber?: string | null }) | null
}

export interface CaseWorkingUpdate {
  changes: CaseWorkingChanges
  originalValues: Partial<CaseWorkingValues>
}

export async function getCaseWorkingDetails(caseId: string): Promise<CaseWorkingDetails> {
  return requireTenderSection((await getTenderCaseDetail(caseId, ['workingDetails'])).workingDetails)
}

export function saveCaseWorkingDetails(caseId: string, input: CaseWorkingUpdate): Promise<CaseWorkingDetails> {
  return writeApi(`/tender/cases/${encodeURIComponent(caseId)}/working-details`, 'PATCH', input)
}
