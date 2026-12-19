import { computed, watch } from 'vue'
import { useQuery } from 'vue-query'
import { internalIdentityFingerprint, type LoginAccountingContext } from '../../../../shared/stores/login'
import { getInternalIdentity, internalIdentityQueryKey, type InternalIdentity } from '../../../../shared/services/internalSession'
import {
  resolveBusinessContextSelection,
  type BusinessContext,
} from '../../../../shared/types/identityaccess/businessContext'
import { useBrandBusinessContextStore } from '../../stores/businessContext'
import { brandBusinessContextsQueryKey, listBrandBusinessContexts } from '../../services/identityaccess/businessContexts'

/** 品牌门户唯一可信候选入口；候选只来自接口，选择仅保留在内存 Pinia。 */
export function useBrandBusinessContext() {
  const store = useBrandBusinessContextStore()
  const identityQuery = useQuery<InternalIdentity>(internalIdentityQueryKey, getInternalIdentity, {
    retry: false,
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: true,
  })
  const identity = computed<InternalIdentity | null>(() => identityQuery.error.value ? null : identityQuery.data.value || null)
  const identityKey = computed(() => internalIdentityFingerprint(identity.value))
  const contextsQuery = useQuery<BusinessContext[], Error>({
    queryKey: computed(() => brandBusinessContextsQueryKey(identityKey.value)),
    queryFn: listBrandBusinessContexts,
    enabled: computed(() => Boolean(identity.value)),
    retry: false,
    refetchOnWindowFocus: false,
  })
  const contexts = computed<BusinessContext[]>(() => (contextsQuery.error.value ? [] : contextsQuery.data.value || [])
    .filter((context: BusinessContext) => context.departmentType === 'BRAND'))
  watch([contexts, () => store.selectedDepartmentId, () => contextsQuery.data.value], ([rows, selected, data]) => {
    // 身份切换会移除旧候选查询；没有当前候选数据时不能把“尚未返回”误判为原选择失效。
    if (!data) return
    if (selected) {
      if (!rows.some((context: BusinessContext) => context.departmentId === selected)) store.invalidateSelection()
      return
    }
    // 仅首次单候选自动选择；原选择失效后即使只剩一个候选也必须显式重选。
    if (!store.selectionInvalid && rows.length === 1) store.select(rows[0]!.departmentId)
  }, { immediate: true, flush: 'sync' })
  const selection = computed(() => resolveBusinessContextSelection(contexts.value, store.selectedDepartmentId))
  const selectedContext = computed(() => selection.value.selected)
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
    identityQuery,
    identity,
    contextsQuery,
    contexts,
    selectedDepartmentId: computed(() => store.selectedDepartmentId),
    selectDepartment: (departmentId: string) => { if (departmentId) store.select(departmentId) },
    selectedContext,
    accountingContext,
    requiresSelection: computed(() => !selection.value.selected && contexts.value.length > 0
      && (contexts.value.length > 1 || store.selectionInvalid)),
    selectionInvalid: computed(() => store.selectionInvalid),
  }
}
