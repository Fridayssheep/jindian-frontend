<script setup lang="ts">
import { ListSearchPanel, type SearchField, type SearchValue } from '../../../../shared/search'
import TableRowActions from '../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { useBidWorkspace } from '../../services/useBidWorkspace'
import { storeToRefs } from 'pinia'
import { useSessionInteractionStore } from '../../stores/sessionInteraction'
import { computed, ref, toRefs, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useInternalTenderTasksQuery, mapInternalTenderTaskOverview, sortTenderTasksByProcess, type InternalTenderTaskListItem } from '../../services/internalTenderQueries'
import { hasInternalSession, internalIntegrationEnabled } from '../../services/identityaccess/sessionScope'
import { useTenderTaskDeadlines, tenderTaskDeadline } from '../../services/tenderTaskDeadline'
import InternalApiUnavailable from '../../components/InternalApiUnavailable/InternalApiUnavailable.vue'
import { statusOptions, tenderTaskStatusTag } from '../../../../shared/labels/statusCatalog'

const { sessionError: internalSessionError } = storeToRefs(useSessionInteractionStore())
const router = useRouter()
const { page, pageSize, status, caseId } = toRefs(useBidWorkspace().tasks)
const params = computed(() => ({
  page: page.value,
  pageSize: pageSize.value,
  ...(status.value ? { status: status.value } : {}),
  ...(caseId.value.trim() ? { caseId: caseId.value.trim() } : {}),
}))
const tasksQuery = useInternalTenderTasksQuery(params)

const rows = computed(() => sortTenderTasksByProcess<InternalTenderTaskListItem>((tasksQuery.data.value?.items ?? []).map(mapInternalTenderTaskOverview)))
const deadlines = useTenderTaskDeadlines(computed(() => rows.value.map(row => row.caseId)))
const caseOptions = computed(() => {
  const seen = new Set<string>()
  return rows.value
    .filter((row: InternalTenderTaskListItem) => row.caseId && !seen.has(row.caseId) && seen.add(row.caseId))
    .map((row: InternalTenderTaskListItem) => ({ caseId: row.caseId, caseCode: row.caseCode || row.caseId, projectName: row.projectName || row.caseName || '未提供' }))
})
const total = computed(() => tasksQuery.data.value?.total ?? 0)
const loading = computed(() => hasInternalSession.value && tasksQuery.isFetching.value)
const errorMessage = computed(() => tasksQuery.error.value instanceof Error ? safeText(tasksQuery.error.value.message) : '')
const permissionDenied = computed(() => errorMessage.value.includes('权限') || errorMessage.value.includes('无权'))

const taskStatusOptions = statusOptions('bid.tenderTask', ['PENDING', 'IN_PROGRESS', 'SUBMITTED', 'COMPLETED', 'RETURNED', 'PAUSED'])

const fields = computed<SearchField[]>(() => [
  { key: 'caseId', type: 'select', label: '投标任务筛选', placeholder: '选择投标任务', filterable: true,
    options: caseOptions.value.map(item => ({ value: item.caseId, label: item.caseCode + ' · ' + item.projectName })) },
  { key: 'status', type: 'select', label: '任务状态', placeholder: '全部状态',
    options: taskStatusOptions },

])
const searchInputs = { caseId, status }
const searchValues = computed(() => Object.fromEntries(
  Object.entries(searchInputs).map(([key, field]) => [key, field.value || undefined]),
))
function editFilter(key: string, value: SearchValue | undefined) {
  if (key in searchInputs) searchInputs[key as keyof typeof searchInputs].value = typeof value === 'string' ? value : ''
}
function resetFilters() {
  for (const field of Object.values(searchInputs)) field.value = ''
  page.value = 1
}

watch([status, caseId, pageSize], () => { page.value = 1 })

function retry() {
  void tasksQuery.refetch()
}

function openTask(row: InternalTenderTaskListItem) {
  void router.push({ path: `/tenders/${encodeURIComponent(row.caseId)}`, query: { taskId: row.id } })
}

function displayDate(value: string | null): string {
  if (!value) return '—'
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

function safeText(value: string): string {
  return value.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '内部编号')
}

function taskTypeLabel(value: string): string {
  const labels: Record<string, string> = {
    BID_DOCUMENT: '标书制作',
    OPENING_RESULT: '开标结果登记',
    RESULT_HANDOVER: '结果移交',
    GENERAL: '其他任务',
    BOND_PAYMENT: '保证金/保函费支付',
    BOND_REFUND: '保证金退回登记',
    COMMISSION_COLLECTION: '委托金收取',
  }
  return labels[value] || '其他任务'
}
</script>

<template>
  <div class="internal-task-list-page" data-testid="internal-task-list">
    <InternalApiUnavailable v-if="!internalIntegrationEnabled" />
    <template v-else>
    <header class="task-list-heading">
      <div v-if="hasInternalSession && !loading && !errorMessage" class="task-list-total">
        <strong>{{ total }}</strong>
        <span>项任务</span>
      </div>
    </header>

    <ListSearchPanel namespace="subtasks" :fields="fields"
        :draft="searchValues" :applied="searchValues" :errors="{}" :loading="loading"
        @edit="editFilter" @query="retry" @reset="resetFilters" @clear="key => editFilter(key, undefined)">
      </ListSearchPanel>

    <section v-if="!hasInternalSession" class="panel task-state-panel">
      <el-result icon="warning" title="请先连接内部后端会话" :sub-title="internalSessionError || '使用页面右上角“连接后端”登录后，才能读取授权范围内的任务。'" />
    </section>

    <section v-else-if="loading" class="panel task-state-panel" aria-live="polite" data-testid="task-list-loading">
      <el-skeleton :rows="7" animated />
      <p class="task-state-caption">正在读取任务列表…</p>
    </section>

    <section v-else-if="errorMessage" class="panel task-state-panel" :data-testid="permissionDenied ? 'task-list-forbidden' : 'task-list-error'">
      <el-result
        :icon="permissionDenied ? 'warning' : 'error'"
        :title="permissionDenied ? '当前账号无权读取任务列表' : '任务列表暂时无法读取'"
        :sub-title="errorMessage"
      >
        <template #extra>
          <el-button type="primary" @click="retry">重新加载</el-button>
        </template>
      </el-result>
    </section>

    <section v-else-if="rows.length === 0" class="panel task-state-panel" data-testid="task-list-empty">
        <el-empty :description="status ? '当前状态下没有可查看的任务' : '当前账号暂无被分配的二级任务'" />
    </section>

    <section v-else class="panel task-list-table-panel" data-testid="internal-task-table">
      <el-table :data="rows" row-key="id" border stripe>
        <el-table-column label="任务名称 / 类型" min-width="220" fixed>
          <template #default="{ row }">
            <el-button class="task-name-link" data-testid="internal-task-open" link type="primary" @click="openTask(row)">
              {{ safeText(row.name) }}
            </el-button>
            <div class="task-type-caption">{{ row.code }} · {{ taskTypeLabel(row.type) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="所属投标任务" min-width="230">
          <template #default="{ row }">
            <button class="table-link task-case-link" type="button" @click="router.push(`/tenders/${encodeURIComponent(row.caseId)}`)">
              {{ safeText(row.caseCode || row.caseId) }}
            </button>
            <div class="task-type-caption">{{ safeText(row.caseName || '未提供投标任务名称') }}</div>
            <div class="task-type-caption">项目：{{ safeText(row.projectName || '未提供') }}</div>
          </template>
        </el-table-column>
        <el-table-column label="负责人" min-width="110">
          <template #default="{ row }">{{ safeText(row.responsibleName || '未提供') }}</template>
        </el-table-column>
        <el-table-column label="执行人" min-width="110">
          <template #default="{ row }">{{ safeText(row.executorName || '未分配') }}</template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }"><el-tag size="small" :type="tenderTaskStatusTag(row.statusCode, Boolean(row.executorAccountId) && !row.assignmentPending, row.deleted, row.applicability).tone">{{ row.statusLabel }}</el-tag></template>
        </el-table-column>
        <el-table-column label="任务要求" width="105">
          <template #default="{ row }">
            <el-tag v-if="row.required" size="small" type="warning">必需</el-tag>
            <span v-else class="task-muted">非必需</span>
          </template>
        </el-table-column>
        <el-table-column label="开始时间" min-width="118">
          <template #default="{ row }">{{ displayDate(row.plannedStartAt) }}</template>
        </el-table-column>
        <el-table-column label="结束时间" min-width="118">
          <template #default="{ row }">{{ displayDate(row.plannedEndAt) }}<div v-if="tenderTaskDeadline(row.type, deadlines.data.value?.[row.caseId])">业务截止：{{ displayDate(tenderTaskDeadline(row.type, deadlines.data.value?.[row.caseId])) }}</div></template>
        </el-table-column>
        <el-table-column label="实际完成" min-width="118">
          <template #default="{ row }">{{ displayDate(row.completedAt) }}</template>
        </el-table-column>
        <el-table-column label="阻塞情况" width="108">
          <template #default="{ row }">
            <el-tag v-if="row.blocked" size="small" type="danger">已阻塞</el-tag>
            <span v-else class="task-muted">未阻塞</span>
          </template>
        </el-table-column>
        <el-table-column label="查看" width="76" fixed="right">
          <template #default="{ row }"><TableRowActions>
            <ActionButton @click="openTask(row)">详情</ActionButton>
          </TableRowActions></template>
        </el-table-column>
      </el-table>
      <div class="task-list-pagination">
        <span>任务信息来自已授权的投标任务与二级任务读取接口</span>
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50]"
          :total="total"
          layout="total, sizes, prev, pager, next, jumper"
          small
        />
      </div>
    </section>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./InternalTenderTaskListPage.scss"></style>
