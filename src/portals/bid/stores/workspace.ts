import { defineStore } from 'pinia'
import { reactive, ref } from 'vue'
import { createSystemLedgerState, emptySystemLedgerFilters, emptySystemObligationFilters } from '../../../shared/types/finance/SystemLedger'
import type { SearchState } from '../../../shared/search'

const taskList = () => ({ page: 1, pageSize: 20, status: '', caseId: '', executorFilter: '', assignmentStatus: '' })
const paymentList = () => ({ keyword: '', statusFilter: 'ALL', entrustedFilter: 'ALL', appliedKeyword: '', appliedStatusFilter: 'ALL', appliedEntrustedFilter: 'ALL', page: 1, pageSize: 10 })
const incomeList = () => ({ keyword: '', status: 'ALL', typeFilter: 'ALL', appliedKeyword: '', appliedStatus: 'ALL', appliedType: 'ALL', page: 1, pageSize: 10 })

/** 只记住当前授权范围的列表操作上下文，不保存查询结果或单据。 */
export const useBidWorkspaceStore = defineStore('bid-workspace', () => {
  const scope = ref('')
  const cases = ref<SearchState | null>(null)
  const tasks = reactive(taskList()), management = reactive(taskList())
  const payment = reactive(paymentList()), income = reactive(incomeList()), systemLedger = reactive(createSystemLedgerState())
  function setScope(next: string) {
    if (scope.value === next) return
    cases.value = null
    Object.assign(tasks, taskList()); Object.assign(management, taskList())
    Object.assign(payment, paymentList()); Object.assign(income, incomeList())
    // 保持筛选对象引用，页面解构得到的 ref 在范围切换后仍指向当前状态。
    Object.assign(systemLedger.filters, emptySystemLedgerFilters())
    Object.assign(systemLedger.obligationFilters, emptySystemObligationFilters())
    Object.assign(systemLedger, { ...createSystemLedgerState(), filters: systemLedger.filters, obligationFilters: systemLedger.obligationFilters })
    scope.value = next
  }
  return { scope, cases, tasks, management, payment, income, systemLedger, setScope }
})
