import { computed, type Ref } from 'vue'
import { useQuery } from 'vue-query'
import { getInternalIncomeContext } from '../../services/finance/directory'
import { hasInternalSession } from '../../services/identityaccess/sessionScope'
import { useBidBusinessContextStore } from '../../stores/businessContext'

export function useBidRegistrationContext(authorizationKey: Readonly<Ref<string>>, needsContext: Readonly<Ref<boolean>>) {
  const businessContext = useBidBusinessContextStore()
  const query = useQuery({
    queryKey: computed(() => ['internal', 'accounting-context', authorizationKey.value, businessContext.selectedDepartmentId] as const),
    queryFn: ({ queryKey, signal }) => getInternalIncomeContext(queryKey[3], signal),
    enabled: computed(() => hasInternalSession.value && needsContext.value && Boolean(businessContext.selectedDepartmentId)),
    keepPreviousData: false,
    retry: false,
  })
  const context = computed(() => {
    const candidate = query.data.value
    return needsContext.value && candidate?.departmentId === businessContext.selectedDepartmentId ? candidate : undefined
  })
  return { query, context }
}
