<script setup lang="ts">
import { computed, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useQuery } from 'vue-query'
import { useRoute, useRouter } from 'vue-router'
import ResourceState from '../../../../../shared/components/ResourceState/ResourceState.vue'
import TableRowActions from '../../../../../shared/components/TableRowActions/TableRowActions.vue'
import type { TableRowActionItem } from '../../../../../shared/types/ui/TableRowActions'
import { statusOptions as enumStatusOptions, statusTagMeta } from '../../../../../shared/labels/statusCatalog'
import { ListSearchPanel, isRange, useListSearch, type SearchField, type SearchValue } from '../../../../../shared/search'
import ExternalEntrustmentLinks from '../ExternalEntrustmentLinks/ExternalEntrustmentLinks.vue'
import { useSessionInteractionStore } from '../../../stores/sessionInteraction'
import { listInternalTenderEntrustments, type InternalTenderEntrustmentListParams, type InternalTenderEntrustmentPage, type InternalTenderEntrustmentRow } from '../../../services/tender/entrustments'
import { hasInternalSession } from '../../../services/identityaccess/sessionScope'
import { getInternalEntrustmentDefaults, type InternalEntrustmentDefaults } from '../../../services/identityaccess/session'
import { internalAuthorizationKey } from '../../../services/internalTenderQueries'
import { canReviewRow, display, editLabel } from '../entrustmentPresentation'

const { sessionError: internalSessionError } = storeToRefs(useSessionInteractionStore())
const route = useRoute(), router = useRouter()
const pagination = { defaultPageSize: 20, pageSizes: [10, 20, 50] }
const fields = [
  { key: 'keyword', label: '关键词', type: 'text', placeholder: '报备编号或委托名称' },
  { key: 'status', label: '状态', type: 'select', placeholder: '全部状态', applyOnChange: true,
    options: enumStatusOptions('bid.entrustment', ['SUBMITTED', 'RETURNED_FOR_SUPPLEMENT', 'ACCEPTED']) },
  { key: 'created', label: '创建时间', type: 'date-range' },
  { key: 'updated', label: '更新时间', type: 'date-range', advanced: true },
  { key: 'projectLinked', label: '项目关联状态', type: 'boolean', advanced: true,
    options: [{ value: true, label: '已关联项目' }, { value: false, label: '尚未关联项目' }] },
] satisfies readonly SearchField[]
const search = useListSearch({ fields, pagination })
const { draft, applied, errors, page, pageSize } = search
function dayBoundaries(range: SearchValue | undefined) {
  const date = isRange(range) ? range : {}
  const start = typeof date.from === 'string' ? new Date(`${date.from}T00:00:00+08:00`) : undefined
  const end = typeof date.to === 'string' ? new Date(`${date.to}T00:00:00+08:00`) : undefined
  if (end) end.setUTCDate(end.getUTCDate() + 1)
  return { from: start?.toISOString(), to: end?.toISOString() }
}
const listParams = computed<InternalTenderEntrustmentListParams>(() => {
  const { keyword, status, created, updated, projectLinked } = applied.value
  const createdBounds = dayBoundaries(created)
  const updatedBounds = dayBoundaries(updated)
  return {
    keyword: typeof keyword === 'string' ? keyword : undefined,
    status: typeof status === 'string' ? status : undefined,
    createdFrom: createdBounds.from,
    createdTo: createdBounds.to,
    updatedFrom: updatedBounds.from,
    updatedTo: updatedBounds.to,
    projectLinked: typeof projectLinked === 'boolean' ? projectLinked : undefined,
    excludeDraftAndRejected: true,
    page: page.value,
    pageSize: pageSize.value,
  }
})
function resetSearch() {
  const size = pageSize.value
  search.reset()
  pageSize.value = size
}
const entrustmentDefaultsQuery = useQuery<InternalEntrustmentDefaults, Error>({
  queryKey: computed(() => ['internal', 'tender', 'entrustment-defaults', internalAuthorizationKey()] as const),
  queryFn: () => getInternalEntrustmentDefaults(),
  enabled: computed(() => hasInternalSession.value),
  retry: false,
})
const canCreate = computed(() => !entrustmentDefaultsQuery.error.value
  && (entrustmentDefaultsQuery.data.value?.departments.length ?? 0) > 0)
const listQuery = useQuery<InternalTenderEntrustmentPage, Error>({
  queryKey: computed(() => ['internal', 'tender', 'entrustments', listParams.value, internalAuthorizationKey()] as const),
  queryFn: ({ queryKey, signal }) => listInternalTenderEntrustments(queryKey[3] as InternalTenderEntrustmentListParams, signal),
  enabled: computed(() => hasInternalSession.value),
  retry: false,
})
const rows = computed<InternalTenderEntrustmentRow[]>(() => listQuery.data.value?.items ?? [])
const total = computed(() => listQuery.data.value?.total ?? 0)
watch(() => listQuery.data.value, result => {
  if (result && result.page === page.value && result.pageSize === pageSize.value) {
    const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize))
    if (page.value > lastPage) page.value = lastPage
  }
})

const loading = computed(() => listQuery.isFetching.value)
const error = computed(() => listQuery.error.value?.message ?? '')
function load() { return listQuery.refetch.value() }

function projectProgress(row: InternalTenderEntrustmentRow): string {
  if (row.projectId) return '已关联项目'
  if (row.status === 'ACCEPTED') return '待项目库建档'
  if (row.projectInputMode === 'NEW_PROJECT_DECLARATION') return '申报新增项目'
  return '尚未关联'
}
function open(id: string) { router.push({ path: `/entrustments/${encodeURIComponent(id)}`, query: route.query }) }
type EntrustmentRowActionKey = 'open' | 'edit'
function entrustmentRowActions(row: InternalTenderEntrustmentRow): Array<TableRowActionItem & { key: EntrustmentRowActionKey }> {
  const actions: Array<TableRowActionItem & { key: EntrustmentRowActionKey }> = []
  actions.push(canReviewRow(row)
    ? { key: 'open', label: '审核', emphasis: 'primary' }
    : { key: 'open', label: '查看', emphasis: 'secondary' })
  const label = editLabel(row)
  if (label) actions.push({ key: 'edit', label, emphasis: 'outline' })
  return actions
}
function edit(id: string) { router.push(`/entrustments/${encodeURIComponent(id)}/edit`) }
function runEntrustmentRowAction(row: InternalTenderEntrustmentRow, action: TableRowActionItem & { key: EntrustmentRowActionKey }) {
  if (action.key === 'edit') return edit(row.id)
  open(row.id)
}
</script>

<template>
  <div class="entrustment-page">
    <el-result v-if="!hasInternalSession" icon="warning" title="请先连接内部后端会话" :sub-title="internalSessionError || '使用右上角“连接后端”登录后读取授权范围内的委托。'" />
    <template v-else>
      <ListSearchPanel namespace="entrustments" label="投标委托筛选"
        :fields="fields" :draft="draft" :applied="applied" :errors="errors" :loading="loading"
        @edit="search.edit" @query="search.apply" @reset="resetSearch" @clear="search.clear">
        <template #actions>
          <ExternalEntrustmentLinks />
          <el-button v-if="canCreate" type="primary" @click="router.push('/entrustments/new')">新建委托</el-button>
        </template>
      </ListSearchPanel>
      <ResourceState :loading="loading" :error="error" :empty="!rows.length" empty-description="暂无委托记录" @retry="load">
        <div class="entrust-table">
          <el-table class="jd-list-table" :data="rows" border size="small" row-key="id" height="530" @row-dblclick="open($event.id)">
            <el-table-column label="报备编号" min-width="170"><template #default="{ row }"><el-button link type="primary" @click="open(row.id)">{{ row.code }}</el-button></template></el-table-column>
            <el-table-column label="投标任务名称" min-width="260">
              <template #default="{ row }">
                <el-button v-if="row.linkedCaseId" class="entrust-linked-task-name" link type="primary" @click="router.push(`/tenders/${encodeURIComponent(row.linkedCaseId)}`)">{{ row.linkedCaseName || '投标任务名称待补充' }}</el-button>
                <div v-else class="entrust-unbound-task">
                  <span class="jd-list-secondary">暂无可查看的投标任务</span>
                  <span v-if="row.declaredProjectName" class="jd-list-secondary">委托申报：{{ row.declaredProjectName }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="关联项目" min-width="260" show-overflow-tooltip><template #default="{ row }">{{ row.projectId ? (row.projectNameSnapshot || '项目名称待补充') : projectProgress(row) }}</template></el-table-column>
            <el-table-column label="来源" width="116"><template #default="{ row }">{{ row.submissionSource === 'EXTERNAL' ? '客户报备' : '内部委托' }}</template></el-table-column>
            <el-table-column label="状态" width="110"><template #default="{ row }"><el-tag size="small" :type="statusTagMeta('bid.entrustment', row.status).tone">{{ statusTagMeta('bid.entrustment', row.status).label }}</el-tag></template></el-table-column>
            <el-table-column label="创建时间" min-width="180"><template #default="{ row }">{{ display(row.createdAt) }}</template></el-table-column>
            <el-table-column label="更新时间" min-width="180"><template #default="{ row }">{{ display(row.updatedAt) }}</template></el-table-column>
            <el-table-column label="操作" width="240" fixed="right"><template #default="{ row }"><TableRowActions :actions="entrustmentRowActions(row)" @select="action => runEntrustmentRowAction(row, action)" /></template></el-table-column>
          </el-table>
          <div class="pagination-row jd-list-pagination"><el-pagination v-model:current-page="page" v-model:page-size="pageSize" :page-sizes="[10,20,50]" layout="total,sizes,prev,pager,next,jumper" :total="total" small /></div>
        </div>
      </ResourceState>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./EntrustmentRecords.scss"></style>
