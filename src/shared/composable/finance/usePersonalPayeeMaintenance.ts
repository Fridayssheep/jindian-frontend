import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery } from 'vue-query'
import { useLoginStore } from '../../stores/login'
import type { FinancePersonalPayeeMaintenanceContext } from '../../types/finance/FinancePayee'

/** 查询和写接口使用同一办理上下文；不从全局角色推测主数据维护权。 */
export function usePersonalPayeeMaintenance(options: {
  cacheKey: string
  scopeId: MaybeRefOrGetter<string>
  active: MaybeRefOrGetter<boolean>
  readContext: (scopeId: string) => Promise<FinancePersonalPayeeMaintenanceContext>
}) {
  const login = useLoginStore()
  const scopeId = computed(() => toValue(options.scopeId))
  const contextQuery = useQuery<FinancePersonalPayeeMaintenanceContext, Error>({
    queryKey: computed(() => ['finance-personal-payee-maintenance', options.cacheKey, login.authorizationKey, scopeId.value]),
    queryFn: () => options.readContext(scopeId.value),
    enabled: computed(() => toValue(options.active) && Boolean(scopeId.value && login.authorizationKey)),
    retry: false,
  })
  function allowed(action: string) {
    return toValue(options.active) && !contextQuery.isFetching.value && !contextQuery.error.value
      && contextQuery.data.value?.businessDepartmentId === scopeId.value
      && contextQuery.data.value.allowedActions?.includes(action) === true
  }
  const canMaintainPayees = computed(() => allowed('MAINTAIN_PAYEE'))
  const canMaintainBankAccounts = computed(() => allowed('MAINTAIN_BANK_ACCOUNT'))
  const readOnlyReason = computed(() => contextQuery.error.value?.message
    || contextQuery.data.value?.readOnlyReason || '个人收款档案由本部门财务维护，请联系财务补齐资料')
  return { contextQuery, canMaintainPayees, canMaintainBankAccounts, readOnlyReason }
}
