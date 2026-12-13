import type { SystemLedgerDictionaryItem } from './SystemLedger'

export type FinanceSubjectDictionaryItem = SystemLedgerDictionaryItem & { legacyValue?: string | null; secondaryRequired?: boolean; incomeTaskRequired?: boolean; unlinkedIncomeAllowed?: boolean }
export interface FinanceSubjectSelection { primaryCode: string; secondaryCode: string; primaryName: string; secondaryName: string }
export interface FinanceSubjectResources { financeDictionaries?: readonly FinanceSubjectDictionaryItem[]; financeDictionariesLoading?: boolean; financeDictionariesError?: string }
