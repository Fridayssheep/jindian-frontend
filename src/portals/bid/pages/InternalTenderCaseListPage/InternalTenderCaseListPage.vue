<script setup lang="ts">
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import { useBidWorkspace } from '../../services/useBidWorkspace'
import { storeToRefs } from 'pinia'
import { useSessionInteractionStore } from '../../stores/sessionInteraction'
import { ListSearchPanel, useListSearch, useRouteSearchPersistence } from '../../../../shared/search'
import { computed, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import { internalAuthorizationKey, useInternalTenderCasesQuery, mapInternalTenderCaseOverview, tenderDictionaryLabel, tenderTypeLabel } from '../../services/internalTenderQueries'
import { hasInternalSession, internalIntegrationEnabled } from '../../services/identityaccess/sessionScope'
import { type InternalTenderCaseOverview, type TenderCaseDetail } from '../../services/task/tenderTaskTypes'
import { getTenderCaseDetail, renameInternalTenderCase } from '../../services/task/tenderTasks'
import { withCallableQueryActions } from '../../../../shared/query/withCallableQueryActions'
import { useFormSubmitValidation } from '../../../../shared/composable/useFormSubmitValidation'
import InternalApiUnavailable from '../../components/InternalApiUnavailable/InternalApiUnavailable.vue'
import TableRowActions from '../../../../shared/components/TableRowActions/TableRowActions.vue'
import type { TableRowActionItem } from '../../../../shared/types/ui/TableRowActions'
import { tenderCasePagination, useTenderCaseSearchFields } from './tenderCaseSearch'

const { sessionError: internalSessionError } = storeToRefs(useSessionInteractionStore())
const router = useRouter()
const { cases: listState } = storeToRefs(useBidWorkspace())
const { fields, form: tenderFormDictionaryQuery, type: tenderTypeDictionaryQuery } = useTenderCaseSearchFields()
const search = useListSearch({
  fields, state: listState, pagination: tenderCasePagination, persistence: useRouteSearchPersistence('tenders'),
})
const { page, pageSize, draft, applied, errors } = search
type CaseRowAction = TableRowActionItem & { key: 'details' | 'rename' }
type CaseListRow = (typeof rows.value)[number]
const queryClient = useQueryClient()
const params = computed(() => ({
  page: page.value,
  pageSize: pageSize.value,
  ...search.params.value,
}))
const dictionariesPending = computed(() =>
  Boolean(applied.value.form && tenderFormDictionaryQuery.isLoading.value ||
    applied.value.type && tenderTypeDictionaryQuery.isLoading.value))
const casesQuery = useInternalTenderCasesQuery(params, computed(() => !dictionariesPending.value))
const tenderFormItems = computed(() => tenderFormDictionaryQuery.data.value ?? [])
const tenderTypeItems = computed(() => tenderTypeDictionaryQuery.data.value ?? [])
const hasConditions = computed(() => Object.keys(applied.value).length > 0)
const rows = computed(() => (casesQuery.data.value?.items ?? []).map((item: InternalTenderCaseOverview) => ({
  ...mapInternalTenderCaseOverview(item),
  caseName: item.caseName,
  tenderTypeCode: item.tenderTypeCode,
  tenderFormCode: item.tenderFormCode,
  registrationCompanyName: item.registrationCompanyName,
  plannedWorkPoints: item.plannedWorkPoints,
  allowedActions: item.allowedActions ?? [],
})))
const total = computed(() => casesQuery.data.value?.total ?? 0)
watch(casesQuery.data, (result) => {
  if (result?.page === page.value && result.pageSize === pageSize.value) {
    const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize))
    if (page.value > lastPage) page.value = lastPage
  }
})
const loading = computed(() => dictionariesPending.value || casesQuery.isFetching.value)
const hasError = computed(() => Boolean(casesQuery.error.value))
const errorMessage = computed(() => casesQuery.error.value instanceof Error ? casesQuery.error.value.message : '')
const permissionDenied = computed(() => errorMessage.value.includes('没有权限') || errorMessage.value.includes('无权'))

function applySearch() {
  if (search.apply() === 'unchanged' && !dictionariesPending.value) void refresh()
}

function resetSearch() {
  const alreadyAtDefault = !hasConditions.value && page.value === 1 && pageSize.value === tenderCasePagination.defaultPageSize
  search.reset()
  if (alreadyAtDefault) void refresh()
}

function openCase(id: string) {
  router.push(`/tenders/${encodeURIComponent(id)}`)
}

const renameOpen = ref(false)
const renameTarget = ref<{ id: string; code: string } | null>(null)
const renameName = ref('')
const renameError = ref('')
const renameInitialized = ref(false)
const renameAuthorizationKey = ref('')
const renameDetailsQuery = withCallableQueryActions(useQuery<TenderCaseDetail, Error>({
  queryKey: computed(() => ['internal', 'tender', 'case-rename', renameTarget.value?.id || '', internalAuthorizationKey()]),
  queryFn: () => {
    const target = renameTarget.value
    if (!target) throw new Error('请先选择要修改的投标任务。')
    return getTenderCaseDetail(target.id)
  },
  enabled: computed(() => renameOpen.value && hasInternalSession.value && Boolean(renameTarget.value)),
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  onSuccess: (details: TenderCaseDetail) => {
    if (!renameOpen.value || renameInitialized.value || details.caseInfo.caseId !== renameTarget.value?.id
      || renameAuthorizationKey.value !== internalAuthorizationKey()) return
    renameName.value = details.caseInfo.caseName || details.caseInfo.projectName || ''
    renameInitialized.value = true
  },
  retry: false,
}))
const renameDetails = computed<TenderCaseDetail | null>(() => renameDetailsQuery.data.value ?? null)
const renameAllowed = computed(() => renameDetails.value?.caseInfo.caseId === renameTarget.value?.id
  && renameDetails.value?.allowedActions.includes('RENAME_CASE') === true)
const renameReadError = computed(() => renameDetailsQuery.error.value instanceof Error ? renameDetailsQuery.error.value.message
  : !renameDetailsQuery.isFetching.value && !renameAllowed.value ? '当前任务不允许修改名称，请刷新后重试。' : '')
const { formRoot: renameFormRoot, fieldErrors: renameFieldErrors, validate: validateRename, reset: resetRenameValidation } = useFormSubmitValidation(() => ({
  taskName: !renameName.value.trim() ? '请输入投标任务名称。' : renameName.value.trim().length > 300 ? '投标任务名称不能超过300字。' : '',
}))
watch(() => internalAuthorizationKey(), () => { renameOpen.value = false }, { flush: 'sync' })
const renameMutation = useMutation((input: { caseId: string; expectedVersion: number; taskName: string; authorizationKey: string }) => {
  if (input.authorizationKey !== internalAuthorizationKey()) throw new Error('当前登录身份已变化，请重新打开任务后操作。')
  return renameInternalTenderCase(input.caseId, { expectedVersion: input.expectedVersion, taskName: input.taskName })
})

function caseRowActions(row: CaseListRow): CaseRowAction[] {
  return [
    { key: 'details', label: '详情', emphasis: 'secondary' },
    ...(row.allowedActions.includes('RENAME_CASE') ? [{ key: 'rename' as const, label: '修改名称', disabled: renameMutation.isLoading.value }] : []),
  ]
}

function runCaseRowAction(row: CaseListRow, action: CaseRowAction) {
  if (action.key === 'details') { openCase(row.id); return }
  if (!row.allowedActions.includes('RENAME_CASE') || renameMutation.isLoading.value) return
  renameTarget.value = { id: row.id, code: row.code }
  renameName.value = row.caseName || row.projectName || ''
  renameError.value = ''
  renameInitialized.value = false
  renameAuthorizationKey.value = internalAuthorizationKey()
  resetRenameValidation()
  renameOpen.value = true
}

async function saveRename() {
  if (renameMutation.isLoading.value || renameDetailsQuery.isFetching.value || !renameInitialized.value || !renameAllowed.value || renameReadError.value) return
  renameError.value = ''
  if (!await validateRename() || renameMutation.isLoading.value) return
  const details = renameDetails.value
  const authorizationKey = renameAuthorizationKey.value
  if (!details || !renameTarget.value || authorizationKey !== internalAuthorizationKey()) return
  try {
    await renameMutation.mutateAsync({ caseId: renameTarget.value.id, expectedVersion: details.caseInfo.version, taskName: renameName.value.trim(), authorizationKey })
    if (authorizationKey !== internalAuthorizationKey()) return
    renameOpen.value = false
    ElMessage.success('投标任务名称已修改')
    await queryClient.invalidateQueries(['internal', 'tender'])
  } catch (cause) {
    if (authorizationKey === internalAuthorizationKey()) renameError.value = cause instanceof Error ? cause.message : '修改投标任务名称失败，请稍后重试。'
  }
}

function refresh() {
  return casesQuery.refetch()
}

</script>

<template>
  <main class="internal-case-list-page">
    <InternalApiUnavailable v-if="!internalIntegrationEnabled" />
    <template v-else>
    <el-result
      v-if="!hasInternalSession"
      icon="warning"
      title="请先连接内部后端会话"
      :sub-title="internalSessionError || '登录后读取授权范围内的投标任务。'"
    />

    <template v-else>
      <ListSearchPanel
        namespace="tenders" label="投标任务筛选" :fields="fields" :draft="draft" :applied="applied"
        :errors="errors" :loading="loading"
        @edit="search.edit" @query="applySearch" @reset="resetSearch" @clear="search.clear"
      >
        <template #actions>
          <el-button type="primary" @click="router.push('/tenders/new')">新建投标任务</el-button>
        </template>
      </ListSearchPanel>

      <section v-if="loading" class="panel case-list-state" aria-live="polite" data-testid="case-loading">
        <el-skeleton :rows="7" animated />
        <p>正在读取授权范围内的投标任务…</p>
      </section>

      <el-result
        v-else-if="hasError && permissionDenied"
        data-testid="case-forbidden"
        icon="warning"
        title="当前账号无权查看投标任务"
        :sub-title="errorMessage || '请联系管理员核对投标任务读取权限。'"
      />

      <el-result
        v-else-if="hasError"
        data-testid="case-error"
        icon="error"
        title="投标任务读取失败"
        :sub-title="errorMessage || '读取投标任务时发生错误，请稍后重试。'"
      >
        <template #extra><el-button type="primary" @click="refresh">重新加载</el-button></template>
      </el-result>

      <section v-else-if="rows.length === 0" class="panel case-list-empty" data-testid="case-empty">
        <el-empty :description="hasConditions ? '没有符合当前筛选条件的投标任务。' : '当前授权范围内暂无投标任务。'">
          <el-button v-if="hasConditions" @click="resetSearch">清除筛选条件</el-button>
        </el-empty>
        <div class="case-pagination jd-list-pagination"><span>共 {{ total }} 个投标任务</span></div>
      </section>

      <section v-else class="panel case-list-panel">
        <el-table class="jd-list-table" :data="rows" stripe row-key="id" data-testid="case-list-table">
          <el-table-column label="投标任务名称 / 编号" min-width="260">
            <template #default="{ row }">
              <div data-testid="case-row" class="case-primary-cell">
                <el-button data-testid="case-open-link" link type="primary" @click="openCase(row.id)">{{ row.caseName || row.projectName || '名称待补充' }}</el-button>
                <span class="case-code jd-list-secondary">{{ row.code || '投标任务编号待补充' }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="投标形式" min-width="120"><template #default="{ row }">{{ tenderDictionaryLabel(tenderFormItems, row.tenderFormCode) }}</template></el-table-column>
          <el-table-column label="报名公司" min-width="180"><template #default="{ row }">{{ row.registrationCompanyName || '—' }}</template></el-table-column>
          <el-table-column label="投标类型" min-width="170"><template #default="{ row }">{{ tenderTypeLabel(tenderTypeItems, row.tenderTypeCode) }}</template></el-table-column>
          <el-table-column label="计划工分" width="105"><template #default="{ row }">{{ row.plannedWorkPoints ?? '—' }}</template></el-table-column>
          <el-table-column label="负责人" min-width="115">
            <template #default="{ row }">{{ row.responsibleName || '未提供姓名' }}</template>
          </el-table-column>
          <el-table-column label="开标结果" width="130">
            <template #default="{ row }"><el-tag size="small" :type="row.awardTag.tone">{{ row.awardTag.label }}</el-tag></template>
          </el-table-column>
          <el-table-column label="任务进度" min-width="210">
            <template #default="{ row }">
              <div class="case-progress-value">{{ row.completedTasks }} / {{ row.totalTasks }} 项已完成 <span>{{ row.overallCompletionPercent }}%</span></div>
              <el-progress :percentage="row.overallCompletionPercent" :stroke-width="5" :show-text="false" />
              <div class="case-progress-caption jd-list-secondary">{{ row.inProgressTasks }} 项进行中 · {{ row.notStartedTasks }} 项未开始</div>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="180" fixed="right">
            <template #default="{ row }"><TableRowActions :actions="caseRowActions(row)" @select="action => runCaseRowAction(row, action)" /></template>
          </el-table-column>
        </el-table>
        <div class="case-pagination jd-list-pagination">
          <span>共 {{ total }} 个投标任务</span>
          <el-pagination
            v-model:current-page="page"
            v-model:page-size="pageSize"
            :page-sizes="tenderCasePagination.pageSizes"
            :total="total"
            layout="sizes, prev, pager, next, jumper"
            small
          />
        </div>
      </section>
    </template>
    </template>
    <el-dialog v-model="renameOpen" title="修改投标任务名称" width="520px" align-center>
      <div ref="renameFormRoot">
        <p class="case-rename-context">任务编号：{{ renameTarget?.code || '未提供' }}</p>
        <el-alert v-if="renameReadError || renameError" :title="renameReadError || renameError" type="error" :closable="false" show-icon />
        <ActionButton v-if="renameReadError || renameError"   :loading="renameDetailsQuery.isFetching.value" @click="renameDetailsQuery.refetch()">重新加载任务</ActionButton>
        <el-form label-position="top" @submit.prevent="saveRename">
          <el-form-item label="投标任务名称" required :error="renameFieldErrors.taskName">
            <el-input v-model="renameName" aria-label="投标任务名称" maxlength="300" :disabled="renameDetailsQuery.isFetching.value || renameMutation.isLoading.value || !renameInitialized || !renameAllowed" @keyup.enter="saveRename" />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <el-button @click="renameOpen = false">取消</el-button>
        <el-button type="primary" :loading="renameMutation.isLoading.value" :disabled="renameDetailsQuery.isFetching.value || !renameInitialized || !renameAllowed || !!renameReadError" @click="saveRename">保存</el-button>
      </template>
    </el-dialog>
  </main>
</template>

<style scoped lang="scss" src="./InternalTenderCaseListPage.scss"></style>
