<script setup lang="ts" generic="Row extends FinanceRecordViewModel">
import { computed, onBeforeUnmount, onMounted, onUpdated, reactive, ref, watch } from 'vue'
import { Upload } from '@element-plus/icons-vue'
import type { FinanceKind, FinanceRecordViewModel, FinanceResourceState, FinanceListFilterState, FinanceRowAction, FinanceListAction } from '../../../types/finance/FinanceModels'
import FinanceStatus from './FinanceResourceState/FinanceResourceState.vue'
import { financeWorkflowDisplayStatus, statusLabel, statusOptions, statusTagMeta, type StatusDomain } from '../../../labels/statusCatalog'
import { financeListActions } from '../../../composable/finance/useFinanceWorkspaceList'
import TableRowActions from '../../../components/TableRowActions/TableRowActions.vue'
import { ListSearchPanel, type SearchField, type SearchOption, type SearchValue } from '../../../search'
import './FinanceWorkspaceView.scss'
const props = withDefaults(defineProps<{
  active: FinanceKind; records: Row[]; state: FinanceResourceState; error?: string; filterState?: FinanceListFilterState
  externalFiltering?: boolean; statusDomain?: StatusDomain; statusChoices?: { value: string; label: string }[]
  recordNumberLabel?: string; statusColumnLabel?: string; amountLabel?: string; keywordPlaceholder?: string
  showSubject?: boolean; showCounterparty?: boolean; showTime?: boolean; submitWithEdit?: boolean; canCreate?: boolean
  actionsMinWidth?: number; actionsMaxWidth?: number; wrapActions?: boolean; page?: number; pageSize?: number; total?: number; pagination?: boolean
  recordNumber?: (row: Row) => string
  localPagination?: boolean
  localFilter?: (row: Row) => boolean
  searchValues?: (row: Row) => unknown[]
  extraFilterLabel?: string
  extraFilterOptions?: readonly SearchOption[]
  extraFilterValue?: string
  appliedExtraFilter?: string
}>(), { showSubject: true, showCounterparty: true, showTime: true, submitWithEdit: true, canCreate: true, actionsMinWidth: 250, wrapActions: true, page: 1, pageSize: 10, keywordPlaceholder: '编号、主体、往来方或财务科目' })
const emit = defineEmits<{ create: [kind: FinanceKind]; open: [record: Row]; operate: [payload: { record: Row; action: FinanceRowAction; source?: FinanceListAction['source'] }]; retry: []; search: []; reset: []; 'update:page': [value: number]; 'update:pageSize': [value: number]; 'update:extraFilterValue': [value: string]; 'update:appliedExtraFilter': [value: string] }>()
const narrowMedia = window.matchMedia('(max-width: 720px)')
const narrow = ref(narrowMedia.matches)
const updateNarrow = () => { narrow.value = narrowMedia.matches }
const workspace = ref<HTMLElement>()
const fittedActionsWidth = ref(80)
let actionsObserver: ResizeObserver | undefined
function fitActionsColumn() {
  if (!props.actionsMaxWidth || !workspace.value) return
  const groups = workspace.value.querySelectorAll<HTMLElement>('.finance-workspace-fitted-actions')
  const firstCell = groups[0]?.parentElement
  if (!firstCell) { fittedActionsWidth.value = 80; return }
  const { paddingLeft, paddingRight } = getComputedStyle(firstCell)
  const widest = Math.max(...Array.from(groups, group => group.getBoundingClientRect().width))
  fittedActionsWidth.value = Math.max(80, Math.ceil(widest + parseFloat(paddingLeft) + parseFloat(paddingRight)))
}
onMounted(() => {
  narrowMedia.addEventListener('change', updateNarrow)
  if (props.actionsMaxWidth && workspace.value) {
    actionsObserver = new ResizeObserver(fitActionsColumn)
    actionsObserver.observe(workspace.value)
  }
})
onUpdated(fitActionsColumn)
onBeforeUnmount(() => {
  narrowMedia.removeEventListener('change', updateNarrow)
  actionsObserver?.disconnect()
})
const emptyFilters = (): FinanceListFilterState => ({ keyword: '', statusFilter: 'ALL', appliedKeyword: '', appliedStatus: 'ALL' })
const localFilters = reactive({ PAYMENT: emptyFilters(), INCOME: emptyFilters() })
const filters = computed(() => props.filterState || localFilters[props.active])
function field(key: keyof FinanceListFilterState) { return computed({ get: () => filters.value[key], set: (value: string) => { filters.value[key] = value } }) }
const keyword = field('keyword'), statusFilter = field('statusFilter')
const label = computed(() => props.active === 'INCOME' ? '收款' : '请款')
const domain = computed(() => props.statusDomain || (props.active === 'PAYMENT' ? 'finance.payment' : 'finance.income'))
const statusFilterOptions = computed(() => props.statusChoices || statusOptions(domain.value, ['DRAFT', 'SUBMITTED', 'RETURNED', 'FINANCE_PENDING', 'PENDING_CLAIM', 'SUPERVISOR_REVIEW', 'INVOICE_REVIEW', 'AWAITING_PAYMENT', ...(props.active === 'PAYMENT' ? ['AWAITING_EXTERNAL_PAYMENT'] : []), 'TICKET_PENDING', 'COMPLETED']))
function money(value: number) { return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function rowStatus(row: Row) {
  if (domain.value === 'brand.finance' && row.status === 'SUBMITTED' && row.allowedActions?.includes('INCOME_CONFIRM')) return '待到账确认'
  return statusLabel(domain.value, financeWorkflowDisplayStatus(row.status, row.executionRole))
}
function number(row: Row): string {
  if (props.recordNumber) return props.recordNumber(row)
  const value = row.details?.[row.kind === 'INCOME' ? 'receiptNumber' : 'applicationNumber']
  return typeof value === 'string' && value.trim() ? value.trim() : row.id
}
const visibleRecords = computed(() => props.externalFiltering ? props.records : props.records.filter(row => {
  if (!row.allowedActions?.includes('READ') || (props.localFilter && !props.localFilter(row))) return false
  const term = filters.value.appliedKeyword.trim().toLocaleLowerCase()
  return (!term || [number(row), row.id, row.subjectName, row.counterpartyName, row.typeCode, row.details?.financeCategoryName, row.details?.financeSubcategoryName, row.details?.financeCategory, row.details?.financeSubcategory, ...(props.searchValues?.(row) || [])].some(value => String(value || '').toLocaleLowerCase().includes(term)))
    && (filters.value.appliedStatus === 'ALL' || financeWorkflowDisplayStatus(row.status, row.executionRole) === filters.value.appliedStatus)
}))
const localPage = ref(1)
const localPageSize = ref(10)
const pageCount = computed(() => Math.max(1, Math.ceil(visibleRecords.value.length / localPageSize.value)))
watch(pageCount, count => { localPage.value = Math.min(localPage.value, count) })
watch(() => props.active, () => { localPage.value = 1 })
const displayedRecords = computed(() => props.localPagination
  ? visibleRecords.value.slice((localPage.value - 1) * localPageSize.value, localPage.value * localPageSize.value)
  : visibleRecords.value)
function changePage(value: number) {
  if (props.localPagination) localPage.value = value
  else emit('update:page', value)
}
function changePageSize(value: number) {
  if (props.localPagination) {
    localPageSize.value = value
    localPage.value = 1
  } else emit('update:pageSize', value)
}
function search() { localPage.value = 1; filters.value.appliedKeyword = keyword.value; filters.value.appliedStatus = statusFilter.value; emit('search') }
function reset() { keyword.value = ''; statusFilter.value = 'ALL'; search(); emit('reset') }
const searchFields = computed<SearchField[]>(() => [
  { key: 'keyword', label: '关键词筛选', type: 'text', placeholder: props.keywordPlaceholder },
  { key: 'status', label: '办理状态筛选', type: 'select', clearable: false,
    options: [{ value: 'ALL', label: '全部状态' }, ...statusFilterOptions.value.filter(item => item.value !== 'ALL')] },
  ...(props.extraFilterLabel ? [{
    key: 'business', label: props.extraFilterLabel, type: 'select' as const, clearable: false,
    options: [
      { value: 'ALL', label: props.active === 'INCOME' ? '全部收款业务类型' : '全部' },
      ...(props.extraFilterOptions ?? []).filter(option => option.value !== 'ALL'),
    ],
  }] : []),
])
const draft = computed(() => ({
  keyword: keyword.value || undefined,
  status: statusFilter.value,
  business: props.extraFilterValue,
}))
const applied = computed(() => ({
  keyword: filters.value.appliedKeyword || undefined,
  status: filters.value.appliedStatus === 'ALL' ? undefined : filters.value.appliedStatus,
  business: props.appliedExtraFilter === 'ALL' ? undefined : props.appliedExtraFilter,
}))
function editFilter(key: string, value: SearchValue | undefined) {
  const text = typeof value === 'string' ? value : ''
  if (key === 'keyword') keyword.value = text
  if (key === 'status') statusFilter.value = text || 'ALL'
  if (key === 'business') emit('update:extraFilterValue', text || 'ALL')
}
function clearFilter(key: string) {
  editFilter(key, undefined)
  if (key === 'keyword') filters.value.appliedKeyword = ''
  if (key === 'status') filters.value.appliedStatus = 'ALL'
  if (key === 'business') emit('update:appliedExtraFilter', 'ALL')
  changePage(1)
}
const actionGroups = computed(() => new Map(props.records.map(row => [row.id, financeListActions(row, props.submitWithEdit).map((item, index) => ({
  ...item,
  key: `${item.action}:${item.source || index}`,
  icon: item.emphasis === 'outline' ? Upload : undefined,
}))])))
function rowActions(row: Row) { return actionGroups.value.get(row.id) || [] }
function operate(row: Row, item: FinanceListAction) { emit('operate', { record: row, action: item.action, source: item.source }) }
</script>
<template>
  <div ref="workspace" class="brand-finance-workspace finance-registration-workspace" data-testid="shared-finance-workspace"
    :class="{ 'finance-registration-workspace--fit-actions': actionsMaxWidth }"
    :style="actionsMaxWidth ? { '--finance-actions-max-width': `${actionsMaxWidth}px` } : undefined">
    <ListSearchPanel :namespace="'finance-registration-' + active.toLowerCase()" label="财务登记筛选"
      :fields="searchFields" :draft="draft" :applied="applied" :errors="{}" :loading="state === 'loading'"
      @edit="editFilter" @query="search" @reset="reset" @clear="clearFilter">
      <template #actions>
        <slot name="list-actions" />
        <el-button v-if="canCreate" type="primary" @click="emit('create', active)">新增{{ label }}</el-button>
      </template>
    </ListSearchPanel>
    <div v-if="pagination || $slots.toolbar" class="finance-workspace-toolbar"><slot name="toolbar" /><span v-if="state !== 'error'">{{ total ?? visibleRecords.length }} 条记录</span></div>
    <FinanceStatus v-if="state !== 'ready'" :state="state" :error="error" @retry="emit('retry')" />
    <p v-if="narrow && state === 'ready'" class="finance-table-scroll-hint">左右滑动表格查看金额、往来方与操作。</p>
    <el-table v-if="state === 'ready'" :data="displayedRecords" stripe row-key="id" scrollbar-always-on empty-text="当前筛选条件下暂无财务记录。" class="real-finance-table jd-list-table">
      <el-table-column :label="recordNumberLabel || '编号'" min-width="180" :fixed="narrow ? false : 'left'"><template #default="{ row }"><el-button v-if="row.allowedActions?.includes('READ')" link type="primary" @click="emit('operate', { record: row as Row, action: 'view' })">{{ number(row) }}</el-button><span v-else>{{ number(row) }}</span></template></el-table-column>
      <el-table-column :label="statusColumnLabel || '状态'" min-width="144" :fixed="narrow ? false : 'left'"><template #default="{ row }"><el-tag :type="statusTagMeta(domain, row.status).tone" class="finance-status-tag">{{ rowStatus(row) }}</el-tag></template></el-table-column>
      <slot name="context-columns" />
      <el-table-column v-if="showSubject" prop="subjectName" label="办理主体" min-width="150" />
      <el-table-column :label="amountLabel || '金额'" min-width="150" align="right"><template #default="{ row }">{{ money(row.amount) }}</template></el-table-column>
      <el-table-column v-if="showCounterparty" prop="counterpartyName" label="往来方" min-width="150" />
      <el-table-column v-if="showTime" prop="occurredAt" label="发生时间" min-width="170" />
      <slot name="extra-columns" />
      <el-table-column label="操作" :width="actionsMaxWidth ? fittedActionsWidth : undefined"
        :min-width="actionsMaxWidth ? undefined : actionsMinWidth" :fixed="narrow ? false : 'right'">
        <template #default="{ row }">
          <TableRowActions :class="{ 'finance-workspace-fitted-actions': actionsMaxWidth }"
            :wrap="wrapActions" :actions="rowActions(row as Row)" @select="item => operate(row as Row, item)">
            <template #extra><slot name="extra-actions" :row="row as Row" /></template>
          </TableRowActions>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination v-if="pagination && state !== 'error'" :current-page="localPagination ? localPage : page" :page-size="localPagination ? localPageSize : pageSize" :page-sizes="[10, 20, 50]" :total="total ?? visibleRecords.length" layout="total, sizes, prev, pager, next" @update:current-page="changePage" @update:page-size="changePageSize" />
  </div>
</template>
