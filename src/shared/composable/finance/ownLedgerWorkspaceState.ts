import type { FinanceListFilterState } from '../../types/finance/FinanceModels'
export interface OwnLedgerListState extends FinanceListFilterState {
  entrustedFilter: string; appliedEntrusted: string; typeFilter: string; appliedType: string; page: number; pageSize: number
}
export const ownLedgerListState = (): OwnLedgerListState => ({ keyword: '', statusFilter: 'ALL', appliedKeyword: '', appliedStatus: 'ALL', entrustedFilter: 'ALL', appliedEntrusted: 'ALL', typeFilter: 'ALL', appliedType: 'ALL', page: 1, pageSize: 10 })
export interface OwnLedgerWorkspaceState { PAYMENT: OwnLedgerListState; INCOME: OwnLedgerListState }
