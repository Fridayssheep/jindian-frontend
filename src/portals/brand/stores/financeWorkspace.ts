import { defineStore } from 'pinia'
import { reactive, ref } from 'vue'
import { createSystemLedgerState } from '../../../shared/types/finance/SystemLedger'

import { ownLedgerListState as list } from '../../../shared/composable/finance/ownLedgerWorkspaceState'

export const useBrandFinanceWorkspaceStore = defineStore('brand-finance-workspace', () => {
  const scope = ref('')
  const PAYMENT = reactive(list()), INCOME = reactive(list()), systemLedger = reactive(createSystemLedgerState())
  function setScope(next: string) {
    if (scope.value === next) return
    Object.assign(PAYMENT, list()); Object.assign(INCOME, list()); Object.assign(systemLedger.filters, createSystemLedgerState().filters); Object.assign(systemLedger.obligationFilters, createSystemLedgerState().obligationFilters); Object.assign(systemLedger, { ...createSystemLedgerState(), filters: systemLedger.filters, obligationFilters: systemLedger.obligationFilters })
    scope.value = next
  }
  return { scope, PAYMENT, INCOME, systemLedger, setScope }
})
