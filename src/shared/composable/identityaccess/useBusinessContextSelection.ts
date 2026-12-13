import { computed, watch, type ComputedRef, type Ref } from 'vue'
import { useQuery, type UseQueryReturnType } from 'vue-query'
import {
  resolveBusinessContextSelection,
  type BusinessContext,
} from '../../types/identityaccess/businessContext'

/** 门户只提供候选接口、身份指纹和内存选择 store；候选与授权仍由后端返回。 */
export interface BusinessContextSelectionStore {
  selectedDepartmentId: string
  selectionInvalid: boolean
  select(departmentId: string): void
  invalidateSelection(): void
  clear(): void
}

export interface BusinessContextSelectionOptions {
  identityKey: Readonly<Ref<string>>
  queryKey: (identityKey: string) => readonly unknown[]
  loadContexts: () => Promise<BusinessContext[]>
  store: BusinessContextSelectionStore
  filter?: (context: BusinessContext) => boolean
}

export interface BusinessContextSelection {
  contextsQuery: UseQueryReturnType<BusinessContext[], Error>
  contexts: ComputedRef<BusinessContext[]>
  selection: ComputedRef<ReturnType<typeof resolveBusinessContextSelection>>
  selectedContext: ComputedRef<BusinessContext | null>
  requiresSelection: ComputedRef<boolean>
  selectionInvalid: ComputedRef<boolean>
}

/**
 * 中性候选/选择编排：单候选仅首次自动选择；多候选必须显式选择；
 * 已失效选择不会回退到第一条候选，身份变化时清空旧选择。
 */
export function useBusinessContextSelection(options: BusinessContextSelectionOptions): BusinessContextSelection {
  const contextsQuery = useQuery<BusinessContext[], Error>({
    queryKey: computed(() => options.queryKey(options.identityKey.value)),
    queryFn: options.loadContexts,
    enabled: computed(() => Boolean(options.identityKey.value)),
    retry: false,
    refetchOnWindowFocus: true,
  })
  const contexts = computed<BusinessContext[]>(() => {
    const rows = contextsQuery.error.value ? [] : contextsQuery.data.value || []
    return options.filter ? rows.filter(options.filter) : rows
  })
  watch(options.identityKey, (next, previous) => {
    if (previous && next !== previous) options.store.clear()
  }, { flush: 'sync' })
  watch([contexts, () => options.store.selectedDepartmentId, () => contextsQuery.data.value], ([rows, selected, data]: [BusinessContext[], string, BusinessContext[] | undefined]) => {
    // 身份切换会移除旧候选查询；没有当前候选数据时不能把“尚未返回”误判为原选择失效。
    if (!data) return
    if (selected) {
      if (!rows.some(context => context.departmentId === selected)) options.store.invalidateSelection()
      return
    }
    // 仅首次单候选自动选择；原选择失效后即使只剩一个候选也必须显式重选。
    if (!options.store.selectionInvalid && rows.length === 1) options.store.select(rows[0]!.departmentId)
  }, { immediate: true, flush: 'sync' })
  const selection = computed(() => resolveBusinessContextSelection(contexts.value, options.store.selectedDepartmentId))
  const selectedContext = computed(() => selection.value.selected)
  return {
    contextsQuery,
    contexts,
    selection,
    selectedContext,
    requiresSelection: computed(() => selection.value.requiresSelection),
    selectionInvalid: computed(() => selection.value.selectionInvalid || options.store.selectionInvalid),
  }
}
