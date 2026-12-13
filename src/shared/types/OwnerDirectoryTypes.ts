import type { AccountSetContact, AccountSetDirectoryEntry } from './finance/AccountSetManagementTypes'

export interface OwnerDirectoryPage { items: AccountSetDirectoryEntry[]; page: number; pageSize: number; total: number }
export interface OwnerDirectorySearch { view: 'COMMON' | 'PUBLIC'; keyword: string; status: string; page: number; pageSize: number }
/** 当前公共资料与不可变的业务来源分别展示。 */
export interface ProjectOwnerView {
  resolutionStatus: 'LINKED' | 'UNLINKED'
  source: { projectId: string; primaryTaskId: string | null; submissionId: string | null; directoryId: string | null; contactId: string | null; nameSnapshot: string | null; contactNameSnapshot: string | null; contactDetailSnapshot: string | null }
  currentUnit: AccountSetDirectoryEntry | null
  currentContacts: AccountSetContact[]
}
