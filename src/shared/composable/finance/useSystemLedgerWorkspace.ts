import { computed, ref, toRefs, unref, watch } from 'vue'
import { useQuery } from 'vue-query'
import { useRoute, useRouter } from 'vue-router'
import { statusLabel as enumStatusLabel, statusTagMeta } from '../../labels/statusCatalog'
import { maskFinanceAccountNumber } from '../../mappings/financePayee'
import { taskObligationSettlementRules } from '../../mappings/taskObligationSettlement'
import type { FinanceLedgerColumnViewModel, FinanceLedgerSummaryCardViewModel } from '../../types/finance/FinanceModels'
import { emptySystemLedgerFilters, emptySystemObligationFilters } from '../../types/finance/SystemLedger'
import type { SystemLedgerEventTrace, SystemLedgerWorkspaceOptions, SystemLedgerRow, SystemLedgerOptions, SystemLedgerSearch, SystemLedgerDictionaryItem, SystemLedgerEventDetail, ObligationView, ObligationPage, ObligationRow, CounterpartyObligationSummary } from '../../types/finance/SystemLedger'

/** 两门户共享查询、筛选和详情状态；HTTP、授权范围和链接由门户适配。 */
export function useSystemLedgerWorkspace(dependencies: SystemLedgerWorkspaceOptions) {
const route = useRoute()
const router = useRouter()
const active = computed(() => (route.params.obligationId || route.query.view === 'obligations' || route.path === '/finance/ledger/obligations') ? 'entries' : 'flows')
const flowColumns = computed<FinanceLedgerColumnViewModel[]>(() => [
  { key: 'applicationNumber', label: '申请/事件编号', minWidth: 190 }, { key: 'kind', label: '请款/收款', width: 105 },
  { key: 'applicationAt', label: '申请时间', minWidth: 170 }, { key: 'amount', label: '申请金额 / 事件金额', minWidth: 230, align: 'right' },
  { key: 'paymentAccount', label: '登记付款账户', minWidth: 210 }, { key: 'receiptAccount', label: '登记收款账户', minWidth: 210 },
  { key: 'actualCashAccount', label: '实际收付款账户', minWidth: 210 },
  { key: 'taskName', label: dependencies.taskLabel, minWidth: 190 }, { key: 'category', label: flowCategoryTitle.value, minWidth: 190 },
  { key: 'status', label: '状态', minWidth: 110 }, { key: 'actions', label: '操作', width: 100, fixed: 'right', action: true, actionLabel: '查看详情' },
])
const obligationColumns: FinanceLedgerColumnViewModel[] = [
  { key: 'obligationNo', label: '往来编号', minWidth: 185 },
  { key: 'subjectName', label: '统计主体', minWidth: 150 },
  { key: 'counterpartyName', label: '责任对方', minWidth: 170 }, { key: 'taskSummary', label: dependencies.taskLabel, minWidth: 210 },
  { key: 'category', label: '款项类型 / 到款类型', minWidth: 190 }, { key: 'direction', label: '应收/应付', width: 105 },
  { key: 'createdAt', label: '往来创建时间', minWidth: 168 },
  { key: 'amount', label: '责任金额', width: 150, align: 'right' }, { key: 'remainingAmount', label: '待结金额', width: 150, align: 'right' },
  { key: 'state', label: '是否结清', minWidth: 140 }, { key: 'actions', label: '操作', width: 130, fixed: 'right', action: true, actionLabel: '查看往来' },
]
const flowSummaryCards = computed<FinanceLedgerSummaryCardViewModel[]>(() => [
  { key: 'paymentRequests', label: '请款总金额', value: summaryText('paymentRequests') },
  { key: 'confirmedPayments', label: '已确认付款', value: summaryText('confirmedPayments') },
  { key: 'incomeRequests', label: '收款总金额', value: summaryText('incomeRequests') },
  { key: 'confirmedIncome', label: '已确认收款', value: summaryText('confirmedIncome') },
])
// 待结算只对单一往来主体有意义：未选往来主体时按主体分组表展示，三张卡中的待结算留空提示，
// 选中往来主体后展示该主体“未结清应收 − 未结清应付”的带符号净额，没有往来时显示 0.00。
const obligationSummaryCards = computed<FinanceLedgerSummaryCardViewModel[]>(() => [
  { key: 'openReceivable', label: '未结清应收总额', value: obligationSummaryText('openReceivable') },
  { key: 'openPayable', label: '未结清应付总额', value: obligationSummaryText('openPayable') },
  { key: 'openAmount', label: '待结算', value: obligationSettlementText(), hint: obligationCounterpartySelected.value ? '净额 = 未结清应收 − 未结清应付' : '选择往来主体后按净额展示' },
])
const ledgerWorkspace = dependencies.workspace
const { filters, obligationFilters } = ledgerWorkspace
const { applied, page, pageSize, appliedObligationFilters, obligationPage, obligationPageSize } = toRefs(ledgerWorkspace)
if (typeof route.query.caseId === 'string') filters.caseId = route.query.caseId
if (typeof route.query.taskId === 'string') filters.taskId = route.query.taskId
if (filters.caseId || filters.taskId) applied.value = { ledgerKind: 'ALL', caseId: filters.caseId, taskId: filters.taskId }
const formError = ref('')
const obligationNumberError = ref('')
const obligationDateError = ref('')
const identityKey = dependencies.authorizationKey
watch([() => obligationFilters.obligationNo, identityKey], () => { obligationNumberError.value = '' }, { flush: 'sync' })
watch([() => obligationFilters.createdFrom, () => obligationFilters.createdTo, identityKey], () => { obligationDateError.value = '' }, { flush: 'sync' })
const enabled = computed(() => dependencies.enabled.value && active.value === 'flows')
const obligationCounterpartySelected = computed(() => Boolean(appliedObligationFilters.value.counterpartySelection))
const obligationsEnabled = computed(() => dependencies.enabled.value && active.value === 'entries')
const obligationFilterRequestIdentity = computed(() => JSON.stringify([identityKey.value, appliedObligationFilters.value]))
const obligationListRequestIdentity = computed(() => JSON.stringify([obligationFilterRequestIdentity.value, obligationPage.value, obligationPageSize.value]))
const obligationViewRequestIdentity = computed(() => JSON.stringify([obligationFilterRequestIdentity.value, obligationPageSize.value]))
const obligationView = useQuery<ObligationView & { requestIdentity: string; filterIdentity: string }, Error>({ queryKey: computed(() => [dependencies.cacheKey,'finance','obligations-view',obligationViewRequestIdentity.value]), queryFn: async () => { const requestIdentity = JSON.stringify([obligationFilterRequestIdentity.value, 1, obligationPageSize.value]); const filterIdentity = obligationFilterRequestIdentity.value; const params = { ...obligationQueryParams(appliedObligationFilters.value), page: 1, pageSize: obligationPageSize.value }; return { ...(await dependencies.adapter.readObligationView(params)), requestIdentity, filterIdentity } }, enabled: obligationsEnabled, retry: false, keepPreviousData: true })
const obligationPageQuery = useQuery<ObligationPage & { requestIdentity: string; filterIdentity: string }, Error>({ queryKey: computed(() => [dependencies.cacheKey,'finance','obligations-page',obligationListRequestIdentity.value]), queryFn: async () => { const requestIdentity = obligationListRequestIdentity.value; const filterIdentity = obligationFilterRequestIdentity.value; const params = { ...obligationQueryParams(appliedObligationFilters.value), page: obligationPage.value, pageSize: obligationPageSize.value }; return { ...(await dependencies.adapter.readObligations(params)), requestIdentity, filterIdentity } }, enabled: computed(() => obligationsEnabled.value && obligationPage.value > 1), retry: false, keepPreviousData: true })
const visibleObligationCounterparties = computed(() => !obligationView.error.value && !obligationPageQuery.error.value && dependencies.enabled.value && obligationView.data.value?.filterIdentity === obligationFilterRequestIdentity.value ? obligationView.data.value.counterparties : [])
const flowFilterRequestIdentity = computed(() => JSON.stringify([identityKey.value, applied.value]))
const flowListRequestIdentity = computed(() => JSON.stringify([identityKey.value, applied.value, page.value, pageSize.value]))
const flowViewRequestIdentity = computed(() => JSON.stringify([flowFilterRequestIdentity.value, pageSize.value]))
const ledgerView = useQuery<Awaited<ReturnType<typeof dependencies.adapter.readView>> & { authorizationKey: string; requestIdentity: string; filterIdentity: string }, Error>({
  queryKey: computed(() => [dependencies.cacheKey, 'finance', 'system-ledger-view', flowViewRequestIdentity.value]),
  queryFn: async () => {
    const authorizationKey = identityKey.value
    const requestIdentity = JSON.stringify([identityKey.value, applied.value, 1, pageSize.value])
    const filterIdentity = flowFilterRequestIdentity.value
    const result = await dependencies.adapter.readView({ ...applied.value, page: 1, pageSize: pageSize.value })
    return { ...result, authorizationKey, requestIdentity, filterIdentity }
  },
  enabled,
  retry: false,
  keepPreviousData: true,
})
const ledgerPage = useQuery<Awaited<ReturnType<typeof dependencies.adapter.readLedger>> & { authorizationKey: string; requestIdentity: string; filterIdentity: string }, Error>({
  queryKey: computed(() => [dependencies.cacheKey, 'finance', 'system-ledger-page', flowListRequestIdentity.value]),
  queryFn: async () => {
    const authorizationKey = identityKey.value
    const requestIdentity = flowListRequestIdentity.value
    const filterIdentity = flowFilterRequestIdentity.value
    const result = await dependencies.adapter.readLedger({ ...applied.value, page: page.value, pageSize: pageSize.value })
    return { ...result, authorizationKey, requestIdentity, filterIdentity }
  },
  enabled: computed(() => enabled.value && page.value > 1),
  retry: false,
  keepPreviousData: true,
})
const dictionaries = dependencies.dictionaries
const ledgerStatusOptionsByKind = ref<Record<string, SystemLedgerOptions['statuses']>>({})
watch(() => ledgerView.data.value, result => {
  if (result?.authorizationKey !== identityKey.value) return
  ledgerStatusOptionsByKind.value = { ...ledgerStatusOptionsByKind.value, ...result.options.statusesByLedgerKind }
}, { immediate: true })
const currentLedgerViewOptions = computed(() => {
  const result = ledgerView.data.value
  return result && result.authorizationKey === identityKey.value && result.filterIdentity === flowFilterRequestIdentity.value ? result.options : undefined
})
const hasCombinedStatusOptions = computed(() => {
  const available = ledgerStatusOptionsByKind.value
  return filters.ledgerKind === 'ALL'
    ? Array.isArray(available.PAYMENT) && Array.isArray(available.INCOME)
    : Array.isArray(available[filters.ledgerKind])
})
const ledgerOptions = useQuery<SystemLedgerOptions & { requestIdentity: string }, Error>({
  queryKey: computed(() => [dependencies.cacheKey, 'finance', 'system-ledger-options', filters.ledgerKind, identityKey.value]),
  queryFn: async () => { const ledgerKind = filters.ledgerKind; const requestIdentity = JSON.stringify([identityKey.value, ledgerKind]); return { ...(await dependencies.adapter.readOptions(ledgerKind)), requestIdentity } },
  enabled: computed(() => enabled.value && ledgerView.isFetched.value && !ledgerView.isFetching.value && !hasCombinedStatusOptions.value),
  retry: false,
})
const accountDropdownOpen = ref(false)
const accountOptions = useQuery({
  queryKey: computed(() => [dependencies.cacheKey, 'finance', 'system-ledger-account-options', identityKey.value]),
  queryFn: async () => {
    const authorizationKey = identityKey.value
    const { accounts, receiptAccounts } = await dependencies.adapter.readOptions()
    if (!Array.isArray(accounts) || !accounts.every(item => typeof item === 'string')
        || !Array.isArray(receiptAccounts) || !receiptAccounts.every(item => typeof item === 'string')) {
      throw new Error('账户选项暂时无法读取，请重新打开下拉框重试。')
    }
    return { accounts, receiptAccounts, authorizationKey }
  },
  enabled: computed(() => enabled.value && accountDropdownOpen.value),
  retry: false,
  staleTime: 30_000,
})
const visibleAccountOptions = computed(() => {
  const data = accountOptions.data.value
  return enabled.value && !accountOptions.error.value && data?.authorizationKey === identityKey.value ? data : undefined
})
const accountOptionsEmptyText = computed(() => accountOptions.error.value ? '账户选项暂时无法读取，请重新打开下拉框重试。' : '暂无可筛选的账户')
const visibleLedgerOptions = computed<SystemLedgerOptions | undefined>(() => {
  const options = currentLedgerViewOptions.value
  const statusesByLedgerKind = { ...ledgerStatusOptionsByKind.value, ...(options?.statusesByLedgerKind || {}) }
  const localizeOptions = (value: SystemLedgerOptions): SystemLedgerOptions => ({
    ...value,
    statuses: value.statuses.map(item => ({ ...item, label: enumStatusLabel('finance.ledger', item.code) })),
    statusesByLedgerKind: Object.fromEntries(Object.entries(value.statusesByLedgerKind).map(([kind, items]) => [kind, items.map(item => ({ ...item, label: enumStatusLabel('finance.ledger', item.code) }))])),
  })
  if (filters.ledgerKind === 'ALL' && (Array.isArray(options?.statuses) || hasCombinedStatusOptions.value)) {
    const merged = new Map<string, SystemLedgerOptions['statuses'][number]>()
    for (const kind of ['PAYMENT', 'INCOME']) for (const status of statusesByLedgerKind[kind] || []) merged.set(status.code, status)
    return localizeOptions({ ledgerKinds: options?.ledgerKinds || [{ code: 'PAYMENT', label: '请款' }, { code: 'INCOME', label: '收款' }], statuses: options?.statuses?.length ? options.statuses : [...merged.values()], statusesByLedgerKind })
  }
  if (filters.ledgerKind !== 'ALL' && Array.isArray(statusesByLedgerKind[filters.ledgerKind])) {
    return localizeOptions({ ledgerKinds: options?.ledgerKinds || [{ code: 'PAYMENT', label: '请款' }, { code: 'INCOME', label: '收款' }], statuses: statusesByLedgerKind[filters.ledgerKind], statusesByLedgerKind })
  }
  const fallback = ledgerOptions.data.value
  return !ledgerOptions.error.value && fallback?.requestIdentity === JSON.stringify([identityKey.value, filters.ledgerKind]) ? localizeOptions(fallback) : undefined
})
const flowCategoryOptions = computed<SystemLedgerDictionaryItem[]>(() => {
  const payment = dictionaries.paymentCategories.data.value || []
  const income = dictionaries.options('FIN_INCOME_ARRIVAL')
  if (filters.ledgerKind === 'PAYMENT') return payment
  if (filters.ledgerKind === 'INCOME') return income
  return [...payment, ...income]
})
const flowSubcategoryOptions = computed<SystemLedgerDictionaryItem[]>(() => {
  const parent = flowCategoryOptions.value.find(option => option.type === filters.categoryType && option.code === filters.categoryCode)
  if (!parent) return []
  return parent.type === 'FIN_INCOME_ARRIVAL'
    ? dictionaries.options('FIN_INCOME_TYPE')
    : dictionaries.options('FIN_PAYMENT_SUBCATEGORY', parent.code)
})
const flowCategorySelection = computed({
  get: () => filters.categoryType && filters.categoryCode ? JSON.stringify([filters.categoryType, filters.categoryCode]) : '',
  set: (value: string) => setCategorySelection(value, filters),
})
const flowCategoryTitle = computed(() => filters.ledgerKind === 'INCOME' ? '到款类型' : filters.ledgerKind === 'PAYMENT' ? '款项类型' : '款项类型 / 到款类型')
const flowSubcategoryTitle = computed(() => filters.ledgerKind === 'INCOME' || filters.categoryType === 'FIN_INCOME_ARRIVAL' ? '收款业务类型' : '二级分类')
const obligationCategoryOptions = computed<SystemLedgerDictionaryItem[]>(() => {
  const payment = dictionaries.paymentCategories.data.value || []
  const income = dictionaries.options('FIN_INCOME_ARRIVAL')
  if (obligationFilters.direction === 'OUTFLOW') return payment
  if (obligationFilters.direction === 'INCOME') return income
  return [...payment, ...income]
})
const obligationSubcategoryOptions = computed<SystemLedgerDictionaryItem[]>(() => {
  const parent = obligationCategoryOptions.value.find(option => option.type === obligationFilters.categoryType && option.code === obligationFilters.categoryCode)
  if (!parent) return []
  return parent.type === 'FIN_INCOME_ARRIVAL'
    ? dictionaries.options('FIN_INCOME_TYPE')
    : dictionaries.options('FIN_PAYMENT_SUBCATEGORY', parent.code)
})
const obligationCategorySelection = computed({
  get: () => obligationFilters.categoryType && obligationFilters.categoryCode ? JSON.stringify([obligationFilters.categoryType, obligationFilters.categoryCode]) : '',
  set: (value: string) => setCategorySelection(value, obligationFilters),
})
const obligationCategoryTitle = computed(() => obligationFilters.direction === 'INCOME' ? '到款类型' : obligationFilters.direction === 'OUTFLOW' ? '款项类型' : '款项类型 / 到款类型')
const obligationSubcategoryTitle = computed(() => obligationFilters.direction === 'INCOME' || obligationFilters.categoryType === 'FIN_INCOME_ARRIVAL' ? '收款业务类型' : '二级分类')
// A failed refresh must not present an older response as current authorized data.
const visibleData = computed(() => {
  if (page.value === 1) return !ledgerView.error.value && dependencies.enabled.value && ledgerView.data.value?.authorizationKey === identityKey.value && ledgerView.data.value.requestIdentity === flowListRequestIdentity.value ? ledgerView.data.value.page : undefined
  return !ledgerPage.error.value && dependencies.enabled.value && ledgerPage.data.value?.authorizationKey === identityKey.value && ledgerPage.data.value.requestIdentity === flowListRequestIdentity.value ? ledgerPage.data.value : undefined
})
const visibleSummary = computed(() => !ledgerView.error.value && !ledgerPage.error.value && dependencies.enabled.value && ledgerView.data.value?.authorizationKey === identityKey.value && ledgerView.data.value.filterIdentity === flowFilterRequestIdentity.value ? ledgerView.data.value.summary : undefined)
const visibleObligations = computed(() => {
  if (obligationPage.value === 1) return !obligationView.error.value && dependencies.enabled.value && obligationView.data.value?.requestIdentity === obligationListRequestIdentity.value ? obligationView.data.value.page : undefined
  return !obligationPageQuery.error.value && dependencies.enabled.value && obligationPageQuery.data.value?.requestIdentity === obligationListRequestIdentity.value ? obligationPageQuery.data.value : undefined
})
const visibleObligationSummary = computed(() => !obligationView.error.value && !obligationPageQuery.error.value && dependencies.enabled.value && obligationView.data.value?.filterIdentity === obligationFilterRequestIdentity.value ? obligationView.data.value.summary : undefined)
const visibleCounterpartySummary = computed(() => {
  const rows = visibleObligationSummary.value?.byCounterparty || []
  const merged = new Map<string, (typeof rows)[number]>()
  for (const row of rows) {
    const key = `${row.counterpartyKind}:${row.counterpartyId}`
    const current = merged.get(key)
    if (current) {
      current.receivable += Number(row.receivable || 0)
      current.payable += Number(row.payable || 0)
      current.openAmount += Number(row.openAmount || 0)
      current.openReceivable = Number(current.openReceivable || 0) + Number(row.openReceivable || 0)
      current.openPayable = Number(current.openPayable || 0) + Number(row.openPayable || 0)
    } else merged.set(key, { ...row })
  }
  return [...merged.values()]
})
const obligationReadError = computed(() => obligationView.error.value || obligationPageQuery.error.value)
const obligationRetryable = computed(() => {
  const cause = obligationReadError.value
  return !(cause && 'status' in cause && (cause.status === 400 || cause.status === 403))
})
const obligationError = computed(() => !obligationRetryable.value && obligationReadError.value?.message
  ? obligationReadError.value.message
  : obligationReadError.value
  ? '主体账户往来暂时无法完整读取，请刷新后重试。'
  : dictionaries.query.error.value || dictionaries.paymentCategories.error.value
    ? '主体往来分类字典暂时无法读取，分类筛选项不完整，请刷新后重试。'
    : '')
const rows = computed<SystemLedgerRow[]>(() => visibleData.value?.items ?? [])
const obligationTotal = computed(() => visibleObligations.value?.total ?? (visibleObligationSummary.value?.total ?? 0))
const total = computed(() => {
  if (ledgerView.error.value || ledgerPage.error.value || !dependencies.enabled.value) return 0
  const summaryPage = ledgerView.data.value
  if (summaryPage?.authorizationKey === identityKey.value && summaryPage.filterIdentity === flowFilterRequestIdentity.value) return summaryPage.page.total
  return visibleData.value?.total ?? 0
})
const error = computed(() => ledgerView.error.value instanceof Error ? ledgerView.error.value.message : ledgerView.error.value ? '系统流水暂时无法读取，请重试。' : ledgerPage.error.value instanceof Error ? ledgerPage.error.value.message : ledgerPage.error.value ? '系统流水暂时无法读取，请重试。' : ledgerOptions.error.value instanceof Error ? ledgerOptions.error.value.message : ledgerOptions.error.value ? '系统流水筛选项暂时无法读取，请重试。' : dictionaries.query.error.value instanceof Error ? dictionaries.query.error.value.message : dictionaries.paymentCategories.error.value instanceof Error ? dictionaries.paymentCategories.error.value.message : '')
const flowState = computed<'loading' | 'error' | 'ready'>(() => error.value ? 'error' : !visibleData.value || !visibleSummary.value || !visibleLedgerOptions.value ? 'loading' : 'ready')
const obligationState = computed<'loading' | 'error' | 'ready'>(() => obligationError.value ? 'error' : !visibleObligations.value || !visibleObligationSummary.value ? 'loading' : 'ready')
const selected = ref<SystemLedgerRow | null>(null)
const drawer = ref(false)
const routeEventId = computed(() => typeof route.query.eventId === 'string' ? route.query.eventId.trim() : '')
watch([routeEventId, identityKey, dependencies.enabled, active], () => {
  drawer.value = false
  selected.value = null
  formError.value = ''
}, { flush: 'sync' })
const selectedObligationId = ref('')
const selectedObligationContext = ref<ObligationRow | null>(null)
watch(active, () => { drawer.value = false; selected.value = null; selectedObligationId.value = ''; selectedObligationContext.value = null })
const routeObligationId = computed(() => typeof route.params.obligationId === 'string' ? route.params.obligationId : '')
const visibleObligationDetailId = computed(() => routeObligationId.value || selectedObligationId.value)
const selectedLinkedEvents = computed(() => {
  const row = selected.value
  if (!row) return []
  if (row.linkedEvents?.length) return row.linkedEvents
  if (!row.eventId) return []
  return [{
    eventId: row.eventId,
    eventType: row.eventType || '',
    eventAmount: Number(row.eventAmount || 0),
    occurredAt: row.applicationAt || '',
    eventDirection: row.eventDirection || '',
    eventStatus: row.eventStatus || '',
    accountReferenceId: row.paymentAccountReferenceId || row.receiptAccountReferenceId,
    accountName: row.paymentAccountName || row.receiptAccountName,
    bankName: row.paymentBankName || row.receiptBankName,
    maskedAccountNumber: row.paymentMaskedAccountNumber || row.receiptMaskedAccountNumber,
  }]
})
const selectedEventIds = computed(() => routeEventId.value ? [routeEventId.value] : [...new Set(selectedLinkedEvents.value.map(event => event.eventId).filter(Boolean))])
const selectedEventRequestIdentity = computed(() => JSON.stringify([identityKey.value, selectedEventIds.value]))
type SelectedEventQuery = {
  items: Array<{ eventId: string; detail?: SystemLedgerEventDetail; error?: string }>
  authorizationKey: string
  requestIdentity: string
}
const selectedEvent = useQuery<SelectedEventQuery, Error>({
  queryKey: computed(() => [dependencies.cacheKey, 'finance', 'system-ledger-event-detail', selectedEventIds.value, identityKey.value]),
  queryFn: async () => {
    const authorizationKey = identityKey.value
    const requestIdentity = selectedEventRequestIdentity.value
    const items = await Promise.all(selectedEventIds.value.map(async eventId => {
      try {
        return { eventId, detail: await dependencies.adapter.readEvent(eventId) }
      } catch (error) {
        return { eventId, error: error instanceof Error ? error.message : '财务事件详情暂时无法读取。' }
      }
    }))
    return { items, authorizationKey, requestIdentity }
  },
  enabled: computed(() => Boolean((drawer.value || routeEventId.value) && selectedEventIds.value.length && enabled.value)),
  retry: false,
})
const eventTraceEnabled = Boolean(dependencies.adapter.readEventTrace)
const eventTrace = useQuery<{ requestIdentity: string; items: Array<{ id: string; trace: SystemLedgerEventTrace }> }, Error>({
  queryKey: computed(() => [dependencies.cacheKey, 'finance', 'system-ledger-event-trace', selectedEventRequestIdentity.value]),
  queryFn: async () => {
    const requestIdentity = selectedEventRequestIdentity.value
    const ids = [...selectedEventIds.value]
    return { requestIdentity, items: await Promise.all(ids.map(async id => ({ id, trace: await dependencies.adapter.readEventTrace!(id) }))) }
  },
  enabled: computed(() => eventTraceEnabled && drawer.value && selectedEventIds.value.length > 0 && dependencies.enabled.value), retry: false,
})
function eventTraceFor(id: string) {
  return dependencies.enabled.value && !eventTrace.error.value && eventTrace.data.value?.requestIdentity === selectedEventRequestIdentity.value ? eventTrace.data.value.items.find((item: { id: string; trace: SystemLedgerEventTrace }) => item.id === id)?.trace : undefined
}
function openSource() { if (selected.value) dependencies.adapter.openSource?.(selected.value) }
const canOpenSource = computed(() => Boolean(dependencies.adapter.openSource && selected.value?.workflowId && ['PAYMENT', 'INCOME'].includes(selected.value.ledgerKind || '')))
const visibleSelectedEvents = computed<SelectedEventQuery['items']>(() => dependencies.enabled.value && selectedEvent.data.value?.authorizationKey === identityKey.value
  && selectedEvent.data.value.requestIdentity === selectedEventRequestIdentity.value
  ? selectedEvent.data.value.items
  : [])
const eventDetailsById = computed(() => {
  const details = new Map<string, SystemLedgerEventDetail>()
  for (const item of visibleSelectedEvents.value) if (item.detail) details.set(item.eventId, item.detail)
  return details
})
const eventDetailErrorsById = computed(() => {
  const errors = new Map<string, string>()
  for (const item of visibleSelectedEvents.value) if (item.error) errors.set(item.eventId, item.error)
  return errors
})
const hasEventDetailErrors = computed(() => eventDetailErrorsById.value.size > 0)
watch([routeEventId, visibleSelectedEvents], ([eventId, items]) => {
  if (!eventId || !enabled.value) return
  const item = items.find(value => value.eventId === eventId)
  if (!item) return
  if (item.error || item.detail?.eventId !== eventId) {
    formError.value = item.error || '财务流水详情与请求不一致，请刷新后重试。'
    selected.value = null
    drawer.value = false
    return
  }
  formError.value = ''
  selected.value = eventRow(item.detail)
  drawer.value = true
}, { immediate: true })
watch(identityKey, () => { drawer.value = false; selected.value = null; selectedObligationId.value = ''; selectedObligationContext.value = null; page.value = 1; ledgerStatusOptionsByKind.value = {} })
watch(flowListRequestIdentity, () => { drawer.value = false; selected.value = null })
watch(obligationListRequestIdentity, () => { selectedObligationId.value = ''; selectedObligationContext.value = null })
watch(pageSize, () => { page.value = 1 })
watch(obligationPageSize, () => { obligationPage.value = 1 })
watch([() => ledgerView.error.value, () => ledgerPage.error.value, () => ledgerOptions.error.value], values => { if (values.some(Boolean)) { drawer.value = false; selected.value = null } })

watch(() => filters.ledgerKind, (next, previous) => { if (next !== previous) filters.workflowStatus = '' })
watch(() => [filters.ledgerKind, filters.categoryType, filters.categoryCode], () => {
  if (filters.categoryType && filters.categoryCode && !flowCategoryOptions.value.some(item => item.type === filters.categoryType && item.code === filters.categoryCode)) {
    filters.categoryType = ''; filters.categoryCode = ''; filters.subcategoryCode = ''
  }
  if (filters.subcategoryCode && !flowSubcategoryOptions.value.some(item => item.code === filters.subcategoryCode)) filters.subcategoryCode = ''
})
watch(() => [obligationFilters.direction, obligationFilters.categoryType, obligationFilters.categoryCode], () => {
  if (obligationFilters.categoryType && obligationFilters.categoryCode && !obligationCategoryOptions.value.some(item => item.type === obligationFilters.categoryType && item.code === obligationFilters.categoryCode)) {
    obligationFilters.categoryType = ''; obligationFilters.categoryCode = ''; obligationFilters.subcategoryCode = ''
  }
  if (obligationFilters.subcategoryCode && !obligationSubcategoryOptions.value.some(item => item.code === obligationFilters.subcategoryCode)) obligationFilters.subcategoryCode = ''
})
watch(() => obligationFilters.subjectId, (next, previous) => {
  if (next !== previous) obligationFilters.counterpartySelection = ''
})

function search() {
  formError.value = ''
  const params: SystemLedgerSearch = { ledgerKind: filters.ledgerKind, applicantKeyword: filters.applicantKeyword.trim(), accountSelection: filters.accountSelection, receiptAccountSelection: filters.receiptAccountSelection, categoryType: filters.categoryType, categoryCode: filters.categoryCode, subcategoryCode: filters.subcategoryCode, projectName: filters.projectName.trim(), taskName: filters.taskName.trim(), projectId: filters.projectId.trim(), caseId: filters.caseId.trim(), taskId: filters.taskId.trim(), workflowStatus: filters.workflowStatus }
  const [from, to] = filters.applicationDates
  const start = from ? new Date(`${from}T00:00:00`) : undefined
  const end = to ? new Date(`${to}T00:00:00`) : undefined
  if ((start && !Number.isFinite(start.getTime())) || (end && !Number.isFinite(end.getTime())) || (start && end && start > end)) {
    formError.value = '请选择有效的申请时间范围。'
    return
  }
  if (start) params.applicationFrom = start.toISOString()
  if (end) {
    end.setDate(end.getDate() + 1)
    end.setMilliseconds(end.getMilliseconds() - 1)
    params.applicationTo = end.toISOString()
  }
  page.value = 1; applied.value = params
}
function clearFlowFilters() {
  Object.assign(filters, emptySystemLedgerFilters())
  void router.replace('/finance/ledger')
  search()
}
function refreshLedger() {
  if (active.value === 'entries') void Promise.all([unref(obligationView.refetch)(), ...(obligationPage.value > 1 ? [unref(obligationPageQuery.refetch)()] : []), unref(dictionaries.query.refetch)(), unref(dictionaries.paymentCategories.refetch)()])
  else void Promise.all([unref(ledgerView.refetch)(), ...(page.value > 1 ? [unref(ledgerPage.refetch)()] : []), ...(hasCombinedStatusOptions.value ? [] : [unref(ledgerOptions.refetch)()]), unref(dictionaries.query.refetch)(), unref(dictionaries.paymentCategories.refetch)()])
}
async function detail(row: SystemLedgerRow) {
  const authorizationKey = identityKey.value
  if (routeEventId.value) {
    const { eventId: _eventId, ...query } = route.query
    await router.replace({ path: route.path, query })
  }
  if (!enabled.value || identityKey.value !== authorizationKey) return
  selected.value = row
  drawer.value = true
}
function eventRow(event: SystemLedgerEventDetail): SystemLedgerRow {
  const incoming = event.direction === 'INCOME'
  const outgoing = event.direction === 'OUTFLOW'
  return {
    rowId: `event:${event.eventId}`, rowKind: 'EVENT', ledgerKind: incoming ? 'INCOME' : outgoing ? 'PAYMENT' : null,
    workflowId: null, eventId: event.eventId, eventType: event.eventType, applicationNumber: null,
    sourceId: event.sourceId || null, applicationAt: null, applicantAccountId: null,
    workflowStatus: null, workflowStatusLabel: null, requestedAmount: null, eventAmount: event.amount,
    subjectId: event.subjectId || '', subjectName: event.subjectName, projectId: null, projectName: null,
    caseId: event.caseId || null, taskId: event.taskId || null, taskName: null,
    paymentAccountReferenceId: null, paymentAccountName: outgoing ? event.accountName || null : null,
    paymentBankName: outgoing ? event.bankName || null : null,
    paymentMaskedAccountNumber: outgoing ? event.maskedAccountNumber || null : null,
    receiptAccountReferenceId: null, receiptAccountName: incoming ? event.accountName || null : null,
    receiptBankName: incoming ? event.bankName || null : null,
    receiptMaskedAccountNumber: incoming ? event.maskedAccountNumber || null : null,
    categoryType: null, categoryCode: null, subcategoryCode: null,
    eventDirection: event.direction, eventStatus: event.bankTransactionStatus || null,
    actualCashAccount: incoming || outgoing ? account(event) : '无本方实际收付',
    linkedEvents: [{
      eventId: event.eventId, eventType: event.eventType, eventAmount: event.amount,
      occurredAt: event.occurredAt || '', eventDirection: event.direction,
      eventStatus: event.bankTransactionStatus || '', accountReferenceId: null,
      accountName: event.accountName || null, bankName: event.bankName || null,
      maskedAccountNumber: event.maskedAccountNumber || null,
    }],
  }
}
function eventDetailError(eventId: string) { return eventDetailErrorsById.value.get(eventId) || '' }
function eventDetailFor(eventId: string) { return eventDetailsById.value.get(eventId) }
function eventBankStatusLabel(eventId: string) {
  const event = eventDetailFor(eventId)
  return event ? bankStatusLabel(event) : '未提供'
}
function linkedEventBankStatusCode(event: SystemLedgerRow['linkedEvents'][number]) {
  return eventDetailFor(event.eventId)?.bankTransactionStatus || event.eventStatus || null
}
function linkedEventBankStatusLabel(event: SystemLedgerRow['linkedEvents'][number]) {
  const code = linkedEventBankStatusCode(event)
  return code ? enumStatusLabel('finance.bankTransaction', code) : '状态待确认'
}
function linkedEventBankStatusTone(event: SystemLedgerRow['linkedEvents'][number]) {
  return statusTagMeta('finance.bankTransaction', linkedEventBankStatusCode(event)).tone
}
function retryEventDetails() { void unref(selectedEvent.refetch)(); if (eventTraceEnabled) void unref(eventTrace.refetch)() }
function setCategorySelection(value: string, target: { categoryType: string; categoryCode: string; subcategoryCode: string }) {
  if (!value) { target.categoryType = ''; target.categoryCode = ''; target.subcategoryCode = ''; return }
  try {
    const parsed = JSON.parse(value) as unknown
    if (Array.isArray(parsed) && typeof parsed[0] === 'string' && typeof parsed[1] === 'string') {
      target.categoryType = parsed[0]; target.categoryCode = parsed[1]; target.subcategoryCode = ''
    }
  } catch {
    target.categoryType = ''; target.categoryCode = ''; target.subcategoryCode = ''
  }
}
function openObligation(value: string | ObligationRow) {
  const row = typeof value === 'string' ? null : value
  selectedObligationContext.value = row
  selectedObligationId.value = row?.obligation.id || String(value)
}
function closeObligationDetail(open: boolean) {
  if (open) return
  selectedObligationId.value = ''
  selectedObligationContext.value = null
  if (routeObligationId.value) {
    const { view: _view, ...query } = route.query
    void router.replace({ path: '/finance/ledger/obligations', query })
  }
}
function systemLedgerRow(value: unknown) { return value as SystemLedgerRow }
function obligationLedgerRow(value: unknown) { return value as ObligationRow }
function dateText(value: string | null | undefined, timeZone?: string) { return value ? new Date(value).toLocaleString('zh-CN', { hour12: false, timeZone }) : '—' }
function money(value: number) { return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function summaryText(metric: 'paymentRequests' | 'confirmedPayments' | 'incomeRequests' | 'confirmedIncome') { const value = visibleSummary.value?.[metric]; return value == null ? '—' : money(Number(value)) }
function statusLabel(status: string | null) {
  if (!status) return '—'
  return enumStatusLabel('finance.ledger', status)
}
function flowTypeLabel(kind: string | null, direction?: string | null) { return kind === 'PAYMENT' ? '请款' : kind === 'INCOME' ? '收款' : direction === 'NON_CASH' ? '非现金事实' : direction === 'INCOME' ? '收款' : direction === 'OUTFLOW' ? '请款' : '独立事件' }
function flowAmount(row: SystemLedgerRow) {
  const eventAmount = row.eventAmount !== null
    ? Number(row.eventAmount)
    : (row.linkedEvents || []).reduce((sum, event) => sum + Number(event.eventAmount || 0), 0) || null
  return [row.requestedAmount, eventAmount].filter((amount): amount is number => amount !== null).map(money).join(' / ') || '—'
}
function actualCashAccount(row: SystemLedgerRow) {
  if (row.actualCashAccount) return row.actualCashAccount
  const events = row.linkedEvents?.filter(event => event.eventDirection === 'INCOME' || event.eventDirection === 'OUTFLOW') || []
  if (events.length > 1) return '多笔银行流水，详见明细'
  const event = events[0]
  return event ? flowAccount([event.accountName, event.maskedAccountNumber, event.bankName]) : '尚未确认'
}
function flowAccount([name, number, bank]: Array<string | null>) {
  return [name, maskFinanceAccountNumber(number), bank].filter(Boolean).join(' / ') || '未提供'
}
function flowStatusLabel(row: SystemLedgerRow) {
  if (row.workflowStatus) return statusLabel(row.workflowStatus)
  if (row.eventId) return enumStatusLabel('finance.ledger', 'CONFIRMED')
  return row.eventStatus ? statusLabel(row.eventStatus) : '状态待确认'
}
function flowStatusCode(row: SystemLedgerRow) { return row.workflowStatus || (row.eventId ? 'CONFIRMED' : row.eventStatus) }
function flowCategoryLabel(row: SystemLedgerRow) {
  if (!row.categoryType || !row.categoryCode) return '未提供'
  const categoryType = row.categoryType
  const subcategoryType = row.categoryType === 'FIN_INCOME_ARRIVAL' ? 'FIN_INCOME_TYPE' : 'FIN_PAYMENT_SUBCATEGORY'
  const category = dictionaries.label(categoryType, row.categoryCode)
  const subcategory = row.subcategoryCode ? dictionaries.label(subcategoryType, row.subcategoryCode) : ''
  return subcategory ? `${category} / ${subcategory}` : category
}
function flowApplicationNumber(row: SystemLedgerRow) { return row.applicationNumber || row.eventId || row.workflowId || row.rowId }
function linkedEventText(row: SystemLedgerRow) {
  const count = row.linkedEvents?.length || 0
  if (count > 1) return `已关联 ${count} 条财务事件`
  if (count === 1) return row.linkedEvents[0].eventId
  return row.eventId || '尚无已确认事件'
}
function account(row: SystemLedgerEventDetail) {
  if(row.bankTransactions?.length) return row.bankTransactions.length===1
    ? flowAccount([row.bankTransactions[0].accountName, row.bankTransactions[0].maskedAccountNumber, row.bankTransactions[0].bankName])
    : `${row.bankTransactions.length} 笔银行流水，详见明细`
  return flowAccount([row.accountName || null, row.maskedAccountNumber || null, row.bankName || null])
}
function bankStatusLabel(row:SystemLedgerEventDetail) { return row.bankTransactionStatus ? enumStatusLabel('finance.bankTransaction', row.bankTransactionStatus) : '未提供' }
function obligationMoney(value: number) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function obligationCurrencyAmount(value: number | undefined) { return value === undefined ? '—' : obligationMoney(value) }
function obligationStateLabel(state: string) { return enumStatusLabel('bid.financeObligation', state) }
function obligationSummaryText(metric: 'openReceivable' | 'openPayable') { const value = visibleObligationSummary.value?.[metric]; return value == null ? '—' : money(Number(value)) }
function signedMoney(value: number) { const amount = Number(value || 0); const text = money(Math.abs(amount)); return amount > 0 ? `+${text}` : amount < 0 ? `-${text}` : text }
function obligationSettlementValue() {
  const summary = visibleObligationSummary.value
  if (!summary || !obligationCounterpartySelected.value) return undefined
  return Number(summary.openReceivable || 0) - Number(summary.openPayable || 0)
}
function obligationSettlementText() { const value = obligationSettlementValue(); return value == null ? '—' : signedMoney(value) }
function counterpartySettlementValue(row: CounterpartyObligationSummary) { return Number(row.openReceivable || 0) - Number(row.openPayable || 0) }
function counterpartySettlementText(row: CounterpartyObligationSummary) { return signedMoney(counterpartySettlementValue(row)) }
function counterpartySettlementTone(row: CounterpartyObligationSummary) { const value = counterpartySettlementValue(row); return value > 0 ? 'receivable' : value < 0 ? 'payable' : '' }
function obligationCategoryLabel(row: { categoryType?: string | null; categoryCode?: string | null; subcategoryCode?: string | null }) {
  if (!row.categoryType || !row.categoryCode) return '未提供'
  const bond = taskObligationSettlementRules.BOND_REFUND.ledgerCategory
  if (row.categoryType === bond.categoryType && row.categoryCode === bond.categoryCode
    && row.subcategoryCode === bond.subcategoryCode) {
    return `${bond.parentLabel} / ${bond.childLabel}`
  }
  const subcategoryType = row.categoryType === 'FIN_INCOME_ARRIVAL' ? 'FIN_INCOME_TYPE' : 'FIN_PAYMENT_SUBCATEGORY'
  const parent = dictionaries.label(row.categoryType, row.categoryCode)
  const child = row.subcategoryCode ? dictionaries.label(subcategoryType, row.subcategoryCode) : ''
  return child ? `${parent} / ${child}` : parent
}
function obligationTaskLabels(row: Pick<ObligationRow, 'relatedTasks' | 'projectName' | 'taskName'>) {
  const source = row.relatedTasks?.length
    ? row.relatedTasks
    : [{ taskId: null, projectName: row.projectName, taskName: row.taskName }]
  const seen = new Set<string>()
  return source.flatMap(task => {
    const label = [task.projectName, task.taskName].filter(Boolean).join(' / ')
    if (!label) return []
    const key = task.taskId || label
    if (seen.has(key)) return []
    seen.add(key)
    return [label]
  })
}
function obligationTaskSummary(row: Pick<ObligationRow, 'relatedTasks' | 'projectName' | 'taskName'>) {
  const labels = obligationTaskLabels(row)
  return labels.length > 1 ? `已关联 ${labels.length} 项任务` : labels[0] || '未关联任务'
}
function obligationTaskTooltip(row: Pick<ObligationRow, 'relatedTasks' | 'projectName' | 'taskName'>) {
  return obligationTaskLabels(row).join('；')
}
function obligationQueryParams(filters: typeof appliedObligationFilters.value): Record<string, string | undefined> {
  const { counterpartySelection, ...params } = filters
  if (!counterpartySelection) return params
  try {
    const selectedCounterparty = JSON.parse(counterpartySelection) as unknown
    if (Array.isArray(selectedCounterparty) && typeof selectedCounterparty[0] === 'string' && typeof selectedCounterparty[1] === 'string') {
      return { ...params, counterpartyKind: selectedCounterparty[0], counterpartyId: selectedCounterparty[1] }
    }
  } catch {
    // Ignore a stale or malformed dropdown value and keep the rest of the filters usable.
  }
  return params
}
function counterpartyKindLabel(kind: string, subjectType?: string | null) {
  if (kind === 'SUBJECT') return ({ TENDER_COMPANY: '经营主体', INTERNAL_DEPARTMENT: '部门核算主体', AGENT: '承揽方／品牌公司', CUSTOMER: '客户', OTHER: '其他主体' } as Record<string, string>)[subjectType || ''] || '主体档案'
  return ({ CUSTOMER: '客户', DEPARTMENT: '部门' } as Record<string, string>)[kind] || '往来单位'
}
function applyObligationFilters(filters = { ...obligationFilters }) {
  obligationPage.value = 1
  if (JSON.stringify(filters) === JSON.stringify(appliedObligationFilters.value)) return
  appliedObligationFilters.value = { ...filters }
}
function obligationSearch() {
  const obligationNo = obligationFilters.obligationNo?.trim() || ''
  if (obligationNo && !/^WL[0-9]{12}$/.test(obligationNo)) {
    obligationNumberError.value = '往来编号格式无效，请输入 WL 开头的完整编号（如 WL202611130001）。'
    return
  }
  obligationNumberError.value = ''
  const { createdFrom, createdTo } = obligationFilters
  if (createdFrom && createdTo && createdFrom > createdTo) {
    obligationDateError.value = '往来创建时间的起始日期不能晚于结束日期。'
    return
  }
  applyObligationFilters({ ...obligationFilters, obligationNo })
}
function clearObligationFilters() {
  obligationNumberError.value = ''
  obligationDateError.value = ''
  const cleared = emptySystemObligationFilters()
  Object.assign(obligationFilters, cleared)
  applyObligationFilters(cleared)
}

return { actualCashAccount, accountDropdownOpen, accountOptions, visibleAccountOptions, accountOptionsEmptyText, obligationNumberError, obligationDateError, obligationRetryable, eventTraceEnabled, eventTrace, eventTraceFor, openSource, canOpenSource, route, router, active, flowColumns, obligationColumns, flowSummaryCards, obligationSummaryCards, ledgerWorkspace, formError, identityKey, enabled, obligationCounterpartySelected, obligationsEnabled, obligationFilterRequestIdentity, obligationListRequestIdentity, obligationViewRequestIdentity, obligationView, obligationPageQuery, visibleObligationCounterparties, flowFilterRequestIdentity, flowListRequestIdentity, flowViewRequestIdentity, ledgerView, ledgerPage, dictionaries, ledgerStatusOptionsByKind, currentLedgerViewOptions, hasCombinedStatusOptions, ledgerOptions, visibleLedgerOptions, flowCategoryOptions, flowSubcategoryOptions, flowCategorySelection, flowCategoryTitle, flowSubcategoryTitle, obligationCategoryOptions, obligationSubcategoryOptions, obligationCategorySelection, obligationCategoryTitle, obligationSubcategoryTitle, visibleData, visibleSummary, visibleObligations, visibleObligationSummary, visibleCounterpartySummary, obligationError, rows, obligationTotal, total, error, flowState, obligationState, selected, drawer, selectedObligationId, selectedObligationContext, routeObligationId, visibleObligationDetailId, selectedLinkedEvents, selectedEventIds, selectedEventRequestIdentity, selectedEvent, visibleSelectedEvents, eventDetailsById, eventDetailErrorsById, hasEventDetailErrors, search, clearFlowFilters, refreshLedger, detail, eventDetailError, eventDetailFor, eventBankStatusLabel, linkedEventBankStatusCode, linkedEventBankStatusLabel, linkedEventBankStatusTone, retryEventDetails, setCategorySelection, openObligation, closeObligationDetail, systemLedgerRow, obligationLedgerRow, dateText, money, summaryText, statusLabel, flowTypeLabel, flowAmount, flowAccount, flowStatusLabel, flowStatusCode, flowCategoryLabel, flowApplicationNumber, linkedEventText, account, bankStatusLabel, obligationMoney, obligationCurrencyAmount, obligationStateLabel, obligationSummaryText, signedMoney, obligationSettlementValue, obligationSettlementText, counterpartySettlementValue, counterpartySettlementText, counterpartySettlementTone, obligationCategoryLabel, obligationTaskLabels, obligationTaskSummary, obligationTaskTooltip, obligationQueryParams, counterpartyKindLabel, applyObligationFilters, obligationSearch, clearObligationFilters, filters, obligationFilters, applied, page, pageSize, appliedObligationFilters, obligationPage, obligationPageSize, taskLabel: dependencies.taskLabel }
}
export type SystemLedgerWorkspaceModel = ReturnType<typeof useSystemLedgerWorkspace>
