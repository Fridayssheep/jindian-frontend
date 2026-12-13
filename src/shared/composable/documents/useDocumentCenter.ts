import { computed, reactive, ref, watch, type ComputedRef } from 'vue'
import { useQuery, useQueryClient } from 'vue-query'
import { useLoginStore } from '../../stores/login'
import { documentErrorMessage, documentVersionContentUrl } from '../../services/documents/documentUpload'
import type { ArchiveDocumentPage, ArchiveDocumentView, DocumentBusinessLinkView, DocumentCenterAdapter, DocumentListFilter, DocumentReferenceOption } from '../../types/documents/DocumentCenterTypes'

interface DocumentCenterOptions {
  adapter: DocumentCenterAdapter
  enabled: ComputedRef<boolean>
}

/** 门户提供授权与候选接口，共用业务附件的列表和详情查询。 */
export function useDocumentCenter({ adapter, enabled }: DocumentCenterOptions) {
  const login = useLoginStore()
  const client = useQueryClient()
  const businessDepartmentId = computed(() => adapter.businessDepartmentId?.() || '')
  const ready = computed(() => enabled.value && Boolean(login.authorizationKey))
  const scope = computed(() => JSON.stringify([login.authorizationKey, businessDepartmentId.value, ready.value]))
  const root = ['internal', 'document-center', adapter.cacheKey]
  const queryKey = computed(() => [...root, scope.value])
  const keywordInput = ref('')
  const filter = reactive<DocumentListFilter>({ keyword: '', projectId: '', businessType: '', page: 1, pageSize: 20 })
  const detailId = ref('')
  const listQuery = useQuery<ArchiveDocumentPage>({
    queryKey: computed(() => [...queryKey.value, 'list', { ...filter }]),
    queryFn: () => adapter.list({ ...filter }), enabled: ready, retry: false,
  })
  const detailQuery = useQuery<ArchiveDocumentView>({
    queryKey: computed(() => [...queryKey.value, 'detail', detailId.value]),
    queryFn: () => adapter.detail(detailId.value),
    enabled: computed(() => ready.value && Boolean(detailId.value)), retry: false,
  })
  const documents = computed(() => ready.value ? listQuery.data.value?.items || [] : [])
  const total = computed(() => ready.value ? listQuery.data.value?.total || 0 : 0)
  const detail = computed(() => ready.value && detailId.value === detailQuery.data.value?.document.id ? detailQuery.data.value : null)
  watch([() => filter.keyword, () => filter.projectId, () => filter.businessType],
    () => { filter.page = 1 }, { flush: 'sync' })
  watch(() => listQuery.data.value, result => {
    if (result) filter.page = Math.min(filter.page, Math.max(1, Math.ceil(result.total / filter.pageSize)))
  })

  const projectKeyword = ref('')
  const projectOptions = ref<DocumentReferenceOption[]>([])
  const projectLoading = ref(false)
  const projectError = ref('')
  let projectRequest = 0
  async function searchProjects(keyword: string) {
    projectKeyword.value = keyword.trim()
    const request = ++projectRequest
    const selected = projectOptions.value.find(project => project.id === filter.projectId)
    projectOptions.value = selected ? [selected] : []
    projectError.value = ''
    projectLoading.value = false
    if (!ready.value || !keyword.trim()) return
    projectLoading.value = true
    try {
      const result = await adapter.searchProjects(keyword)
      if (request !== projectRequest) return
      projectOptions.value = selected && !result.items.some(project => project.id === selected.id)
        ? [selected, ...result.items] : result.items
      projectError.value = result.error
    } catch (error) {
      if (request === projectRequest) projectError.value = documentErrorMessage(error)
    } finally {
      if (request === projectRequest) projectLoading.value = false
    }
  }

  function selectProject(project: DocumentReferenceOption) {
    projectRequest += 1
    projectLoading.value = false
    projectError.value = ''
    filter.projectId = project.id
    if (!projectOptions.value.some(option => option.id === project.id)) {
      projectOptions.value = [project, ...projectOptions.value]
    }
  }

  const invalidateDocumentQueries = () => void client.invalidateQueries({ queryKey: root })

  function resetFilters() {
    keywordInput.value = ''
    filter.keyword = ''
    filter.projectId = ''
    filter.businessType = ''
    filter.page = 1
    void searchProjects('')
  }

  watch(scope, (_current, previous) => {
    resetFilters()
    detailId.value = ''
    client.cancelQueries({ queryKey: [...root, previous] })
    client.removeQueries({ queryKey: [...root, previous] })
  }, { flush: 'sync' })

  function businessLinkTarget(link: DocumentBusinessLinkView) {
    return link.active && link.accessible && link.businessId ? adapter.businessLinkTarget?.(link) || '' : ''
  }

  return {
    ready, businessDepartmentId, keywordInput, filter, documents, total, resetFilters,
    applySearch: () => { filter.keyword = keywordInput.value.trim(); filter.page = 1 },
    projectKeyword, projectOptions, projectLoading, projectError, searchProjects, selectProject,
    listLoading: listQuery.isFetching, listError: computed(() => listQuery.error.value ? documentErrorMessage(listQuery.error.value) : ''),
    detailId, detail, detailLoading: detailQuery.isFetching,
    detailError: computed(() => detailQuery.error.value ? documentErrorMessage(detailQuery.error.value) : ''),
    businessLinkTarget, invalidateDocumentQueries,
    versionContentUrl: (id: string) => documentVersionContentUrl(id, businessDepartmentId.value),
  }
}

export type DocumentCenterModel = ReturnType<typeof useDocumentCenter>
