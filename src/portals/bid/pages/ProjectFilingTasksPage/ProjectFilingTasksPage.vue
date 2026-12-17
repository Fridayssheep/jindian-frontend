<script setup lang="ts">
import { ListSearchPanel, useListSearch, type SearchField } from '../../../../shared/search'
import TableRowActions from '../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { dictionaryQueryOptions, referenceQueryKeys } from '../../services/referenceQueryPolicy'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'
import { storeToRefs } from 'pinia'
import { useSessionInteractionStore } from '../../stores/sessionInteraction'
import { computed, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { withCallableQueryActions } from '../../../../shared/query/withCallableQueryActions'
import { useRoute, useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import InternalApiUnavailable from '../../components/InternalApiUnavailable/InternalApiUnavailable.vue'
import { getInternalProjectFilingTask, completeInternalProjectFilingWithNewProject, listInternalProjectFilingTasks } from '../../services/tender/filing'
import { getInternalTenderDictionaries, getInternalTenderEntrustmentDetail, type InternalTenderEntrustmentDetail, type InternalTenderDictionaryItem } from '../../services/tender/entrustments'
import { hasInternalSession, internalIdentity, internalIntegrationEnabled } from '../../services/identityaccess/sessionScope'
import { type InternalProjectFilingTask } from '../../services/task/tenderTaskTypes'
import { statusLabel as enumStatusLabel, statusOptions as enumStatusOptions, statusTagMeta } from '../../../../shared/labels/statusCatalog'

const { sessionError: internalSessionError } = storeToRefs(useSessionInteractionStore())
const route = useRoute()
const router = useRouter()
const fields = [
  { key: 'status', type: 'select', label: '建档待办状态', placeholder: '全部状态', applyOnChange: true,
    options: enumStatusOptions('bid.projectFiling', ['PENDING', 'RETURNED_FOR_SUPPLEMENT', 'COMPLETED']) },
] satisfies readonly SearchField[]
const search = useListSearch({ fields, pagination: { defaultPageSize: 20, pageSizes: [10, 20, 50] } })
const { draft, applied, errors, page, pageSize } = search
const status = computed(() => String(applied.value.status ?? ''))
const taskId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const grantsKey = computed(() => {
  const identity = internalIdentity.value
  if (!identity) return 'anonymous'
  const grants = identity.grants.map(grant => `${grant.departmentType ?? ''}\u0000${grant.departmentId ?? ''}\u0000${grant.roleCode}\u0000${grant.dataScope}`).sort()
  return JSON.stringify([identity.accountId, grants])
})

const listQuery = useQuery({
  queryKey: computed(() => ['internal', 'project-filing-tasks', 'list', page.value, pageSize.value, status.value, grantsKey.value]),
  queryFn: async () => {
    const result = await listInternalProjectFilingTasks({
      page: page.value,
      pageSize: pageSize.value,
      ...(status.value ? { status: status.value } : {}),
    })
    if (!result || !Array.isArray(result.items) || !Number.isInteger(result.total)) {
      throw new Error('后端返回的项目建档待办列表格式无效。')
    }
    return result
  },
  enabled: computed(() => hasInternalSession.value && !taskId.value),
  retry: false,
})

const detailQuery = useQuery<InternalProjectFilingTask, Error>({
  queryKey: computed(() => ['internal', 'project-filing-tasks', 'detail', taskId.value, grantsKey.value]),
  queryFn: async () => {
    const result = await getInternalProjectFilingTask(taskId.value)
    if (result.id !== taskId.value) throw new Error('后端返回的建档待办与当前页面不一致，已停止展示。')
    return result
  },
  enabled: computed(() => hasInternalSession.value && Boolean(taskId.value)),
  retry: false,
})

const rows = computed(() => listQuery.data.value?.items ?? [])
const total = computed(() => listQuery.data.value?.total ?? 0)
const loading = computed(() => taskId.value ? detailQuery.isFetching.value : listQuery.isFetching.value)
const activeError = computed(() => taskId.value ? detailQuery.error.value : listQuery.error.value)
const errorMessage = computed(() => activeError.value instanceof Error ? safeText(activeError.value.message) : '')
const permissionDenied = computed(() => errorMessage.value.includes('权限') || errorMessage.value.includes('无权'))
const selectedTask = computed(() => detailQuery.data.value)
const projectTypesQuery = withCallableQueryActions(useQuery({
  queryKey: computed(() => referenceQueryKeys.tenderDictionary('BUSINESS_CATEGORY', internalAuthorizationKey())),
  queryFn: () => getInternalTenderDictionaries('BUSINESS_CATEGORY'),
  enabled: computed(() => hasInternalSession.value && Boolean(taskId.value)),
  ...dictionaryQueryOptions,
}))
const queryClient = useQueryClient()
const canComplete = computed(() => selectedTask.value?.allowedActions?.includes('COMPLETE_NEW_PROJECT') === true)
const sourceEntrustmentQuery = useQuery<InternalTenderEntrustmentDetail, Error>({
  queryKey: computed(() => ['internal', 'tender', 'entrustment-detail', selectedTask.value?.entrustmentId || '', grantsKey.value]),
  queryFn: async () => {
    const task = selectedTask.value
    if (!task) throw new Error('建档待办尚未加载。')
    const detail = await getInternalTenderEntrustmentDetail(task.entrustmentId)
    if (detail.entrustment.id !== task.entrustmentId) throw new Error('委托详情与当前建档待办不一致，已停止创建项目。')
    return detail
  },
  enabled: computed(() => hasInternalSession.value && canComplete.value && Boolean(selectedTask.value?.entrustmentId)),
  retry: false,
})
const filingLocation = computed(() => sourceEntrustmentQuery.data.value?.latestSubmission?.details.projectLocation?.trim() || '')
const sourceLocationError = computed(() => {
  if (!canComplete.value || sourceEntrustmentQuery.isFetching.value) return ''
  if (sourceEntrustmentQuery.error.value instanceof Error) return `委托地址读取失败：${safeText(sourceEntrustmentQuery.error.value.message)}`
  if (!sourceEntrustmentQuery.data.value?.latestSubmission) return '委托没有可用的提交快照，无法读取项目所在地。'
  if (!filingLocation.value) return '委托提交快照中没有项目所在地，请返回委托确认后再完成建档。'
  return ''
})
const projectForm = ref({ standardName: '', projectType: '' })
const completionFormRef = ref<FormInstance>()
const projectFormRules: FormRules = {
  standardName: [{ required: true, message: '请填写项目标准名称', trigger: 'submit' }],
  projectType: [{ required: true, message: '请选择业务大类', trigger: 'submit' }],
}
const completeMutation = useMutation(async () => {
  const task = selectedTask.value
  if (!task) throw new Error('建档待办尚未加载。')
  if (!projectForm.value.standardName.trim() || !projectForm.value.projectType.trim()) throw new Error('项目标准名称和业务大类不能为空。')
  if (projectTypesQuery.isFetching.value || projectTypesQuery.error.value || !projectTypesQuery.data.value) throw new Error('业务大类目录尚未读取成功，请重新加载后选择。')
  if (!projectTypesQuery.data.value.some((item: InternalTenderDictionaryItem) => item.itemName === projectForm.value.projectType && item.status === 'ACTIVE')) {
    projectForm.value.projectType = ''
    throw new Error('请选择当前有效的业务大类。')
  }
  if (!filingLocation.value) throw new Error(sourceLocationError.value || '委托表单中的项目所在地尚未读取，无法创建公共项目。')
  return completeInternalProjectFilingWithNewProject(task.id, task.version, { standardName: projectForm.value.standardName.trim(), location: filingLocation.value, projectType: projectForm.value.projectType.trim() })
}, { retry: false, onSuccess: async () => {
  await Promise.all([
    queryClient.invalidateQueries(['internal', 'project-filing-tasks', 'detail', taskId.value]),
    queryClient.invalidateQueries(['internal', 'project-filing-tasks', 'list']),
  ])
} })
watch(taskId, () => {
  projectForm.value = { standardName: '', projectType: '' }
  completionFormRef.value?.clearValidate()
  completeMutation.reset()
})
const completionError = computed(() => completeMutation.error.value instanceof Error ? completeMutation.error.value.message : '')
const completing = computed(() => completeMutation.isLoading.value)


function openTask(id: string) {
  void router.push(`/filing-tasks/${encodeURIComponent(id)}`)
}

function refresh() {
  return taskId.value ? detailQuery.refetch() : listQuery.refetch()
}

async function completeWithNewProject() {
  if (!filingLocation.value) return
  const valid = await completionFormRef.value?.validate().catch(() => false)
  if (!valid) return
  await completeMutation.mutateAsync().catch(() => undefined)
}

function statusLabel(value: string): string { return enumStatusLabel('bid.projectFiling', value) }

function displayDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date)
}

function safeText(value: string): string {
  return value.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '内部编号')
}
</script>

<template>
  <main class="project-filing-tasks-page" data-testid="project-filing-tasks-page">
    <InternalApiUnavailable v-if="!internalIntegrationEnabled" />
    <template v-else>
      <section v-if="!hasInternalSession" class="panel filing-state-panel">
        <el-result icon="warning" title="请先连接内部后端会话" :sub-title="internalSessionError || '使用页面右上角“连接后端”登录后，读取授权范围内的项目建档待办。'" />
      </section>

      <section v-else-if="loading" class="panel filing-state-panel" aria-live="polite" data-testid="filing-loading">
        <el-skeleton :rows="6" animated />
        <p>正在读取项目建档待办…</p>
      </section>

      <section v-else-if="errorMessage" class="panel filing-state-panel" :data-testid="permissionDenied ? 'filing-forbidden' : 'filing-error'">
        <el-result
          :icon="permissionDenied ? 'warning' : 'error'"
          :title="permissionDenied ? '当前账号无权查看此建档待办' : '项目建档待办读取失败'"
          :sub-title="errorMessage"
        >
          <template #extra>
            <el-button type="primary" @click="refresh">重新加载</el-button>
          </template>
        </el-result>
      </section>

      <template v-else-if="taskId && selectedTask">
        <section class="panel filing-detail-panel" data-testid="filing-detail">
          <div class="filing-detail-title">
            <div>
              <p class="filing-eyebrow">待办编号</p>
              <h2>{{ safeText(selectedTask.code || '编号待补充') }}</h2>
            </div>
            <el-tag :type="statusTagMeta('bid.projectFiling', selectedTask.status).tone">{{ statusLabel(selectedTask.status) }}</el-tag>
          </div>
          <dl class="filing-detail-grid">
            <div><dt>关联委托标识</dt><dd>{{ safeText(selectedTask.entrustmentId) }}</dd></div>
            <div><dt>待办版本</dt><dd>第 {{ selectedTask.version }} 版</dd></div>
            <div><dt>候选项目</dt><dd>{{ selectedTask.candidateProjectId ? '已记录候选项目' : '未记录' }}</dd></div>
            <div><dt>最终关联项目</dt><dd>{{ selectedTask.finalProjectId ? '已关联项目' : '尚未关联' }}</dd></div>
            <div><dt>经办分派</dt><dd>{{ selectedTask.handlerId ? '已分派' : '未分派' }}</dd></div>
            <div><dt>创建时间</dt><dd>{{ displayDate(selectedTask.createdAt) }}</dd></div>
            <div><dt>最近更新时间</dt><dd>{{ displayDate(selectedTask.updatedAt) }}</dd></div>
            <div class="filing-reason"><dt>补充说明</dt><dd>{{ selectedTask.supplementReason ? safeText(selectedTask.supplementReason) : '暂无补充说明' }}</dd></div>
          </dl>
          <p v-if="!canComplete" class="filing-readonly-note">此页面按当前账号权限展示建档结果；同部门投标主管可办理项目关联和新建。</p>
          <section v-if="canComplete" class="filing-completion-form">
            <h3>完成建档并创建公共项目</h3>
            <p class="filing-form-hint">一级任务名称用于委托与任务关联；项目标准名称请在此单独填写。</p>
            <el-alert v-if="completionError" type="error" :title="completionError" :closable="false" show-icon />
            <el-alert v-if="sourceLocationError" type="error" :title="sourceLocationError" :closable="false" show-icon />
            <el-alert v-else-if="sourceEntrustmentQuery.isFetching.value" type="info" title="正在读取委托表单中的项目所在地…" :closable="false" show-icon />
            <el-form ref="completionFormRef" :model="projectForm" :rules="projectFormRules" label-position="top">
              <el-form-item label="项目标准名称" prop="standardName" required><el-input v-model="projectForm.standardName" maxlength="200" placeholder="单独填写公共项目名称" /></el-form-item>
              <el-form-item label="项目所在地" required><el-input :model-value="filingLocation" readonly class="is-readonly" :placeholder="sourceEntrustmentQuery.isFetching.value ? '正在读取委托地址' : '委托表单未填写项目所在地'" /></el-form-item>
              <el-form-item label="业务大类" prop="projectType" required><el-select v-model="projectForm.projectType" placeholder="选择业务大类" :loading="projectTypesQuery.isFetching.value" style="width:100%"><el-option v-for="item in projectTypesQuery.data.value || []" :key="item.itemCode" :label="item.itemName" :value="item.itemName" /></el-select></el-form-item>
              <el-alert v-if="projectTypesQuery.error.value" type="error" title="业务大类加载失败。" :closable="false" show-icon />
              <el-alert v-else-if="!projectTypesQuery.isFetching.value && !projectTypesQuery.data.value?.length" type="warning" title="当前尚未配置可选业务大类。" :closable="false" show-icon />
              <ActionButton v-if="projectTypesQuery.error.value"   @click="projectTypesQuery.refetch()">重新加载业务大类</ActionButton>
              <el-button type="primary" :loading="completing" :disabled="!filingLocation || sourceEntrustmentQuery.isFetching.value" @click="completeWithNewProject">完成建档并创建公共项目</el-button>
            </el-form>
          </section>
        </section>
      </template>

      <template v-else>
        <ListSearchPanel namespace="filing-tasks" :fields="fields"
      :draft="draft" :applied="applied" :errors="errors"
      @edit="search.edit" @query="search.apply" @reset="search.reset" @clear="search.clear" />

        <section v-if="rows.length === 0" class="panel filing-state-panel" data-testid="filing-empty">
          <el-empty :description="status ? '当前状态下没有可查看的建档待办。' : '当前授权范围内暂无项目建档待办。'" />
        </section>

        <section v-else class="panel filing-table-panel" data-testid="filing-list">
          <div class="filing-list-summary"><span>共 <strong>{{ total }}</strong> 项</span><span>数据范围由后端授权校验</span></div>
          <el-table :data="rows" row-key="id" stripe>
            <el-table-column label="待办编号" min-width="170">
              <template #default="{ row }"><el-button link type="primary" @click="openTask(row.id)">{{ safeText(row.code || '编号待补充') }}</el-button></template>
            </el-table-column>
            <el-table-column label="关联委托标识" min-width="190">
              <template #default="{ row }">{{ safeText(row.entrustmentId) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="130">
              <template #default="{ row }"><el-tag size="small" :type="statusTagMeta('bid.projectFiling', row.status).tone">{{ statusLabel(row.status) }}</el-tag></template>
            </el-table-column>
            <el-table-column label="项目关联" min-width="180">
              <template #default="{ row }">{{ row.finalProjectId ? '已关联项目' : row.candidateProjectId ? '已记录候选项目' : '尚未关联' }}</template>
            </el-table-column>
            <el-table-column label="最近更新" min-width="170">
              <template #default="{ row }">{{ displayDate(row.updatedAt) }}</template>
            </el-table-column>
            <el-table-column label="查看" width="76" fixed="right">
              <template #default="{ row }"><TableRowActions><ActionButton @click="openTask(row.id)">详情</ActionButton></TableRowActions></template>
            </el-table-column>
          </el-table>
          <div class="filing-pagination">
            <span>列表仅展示当前账号获准读取的待办</span>
            <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :page-sizes="[10, 20, 50]" :total="total" layout="total, sizes, prev, pager, next, jumper" small />
          </div>
        </section>
      </template>
    </template>
  </main>
</template>

<style scoped lang="scss" src="./ProjectFilingTasksPage.scss"></style>
