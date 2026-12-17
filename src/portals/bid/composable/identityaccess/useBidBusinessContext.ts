import { computed } from 'vue'
import { internalIdentityFingerprint, type LoginAccountingContext } from '../../../../shared/stores/login'
import { useBusinessContextSelection } from '../../../../shared/composable/identityaccess/useBusinessContextSelection'
import type { BusinessContext } from '../../../../shared/types/identityaccess/businessContext'
import { useBidBusinessContextStore } from '../../stores/businessContext'
import { internalIdentity } from '../../services/identityaccess/sessionScope'
import { bidBusinessContextsQueryKey, listBidBusinessContexts } from '../../services/identityaccess/businessContexts'

/** 投标门户唯一可信候选入口；候选只来自接口，选择仅保留在内存 Pinia。 */
export function useBidBusinessContext() {
  const store = useBidBusinessContextStore()
  const identity = computed(() => internalIdentity.value)
  const identityKey = computed(() => internalIdentityFingerprint(identity.value))
  const {
    contextsQuery,
    contexts,
    selectedContext,
    requiresSelection,
    selectionInvalid,
  } = useBusinessContextSelection({
    identityKey,
    queryKey: bidBusinessContextsQueryKey,
    loadContexts: listBidBusinessContexts,
    store,
    filter: (context: BusinessContext) => context.departmentType === 'BID',
  })
  const accountingContext = computed<LoginAccountingContext | null>(() => selectedContext.value ? {
    subjectId: selectedContext.value.subjectId,
    subjectName: selectedContext.value.subjectName,
    departmentId: selectedContext.value.departmentId,
    departmentType: selectedContext.value.departmentType,
    departmentVersion: selectedContext.value.departmentVersion,
    linkVersion: selectedContext.value.linkVersion,
    subjectVersion: selectedContext.value.subjectVersion,
    duties: selectedContext.value.duties,
    capabilities: selectedContext.value.duties,
  } : null)
  return {
    identity,
    identityKey,
    contextsQuery,
    contexts,
    selectedDepartmentId: computed(() => store.selectedDepartmentId),
    selectDepartment: (departmentId: string) => { if (departmentId) store.select(departmentId) },
    selectedContext,
    accountingContext,
    requiresSelection,
    selectionInvalid,
  }
}
