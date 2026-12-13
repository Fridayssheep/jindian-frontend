import { computed, ref, watch, type Ref } from 'vue'
import { useQuery } from 'vue-query'
import { statusLabel } from '../../labels/statusCatalog'
import { requireObligationDetail } from '../../mappings/systemLedgerResponse'
import { financePartyName } from '../../mappings/financePartyPresentation'
import type { FinanceObligationDetail, ObligationDetailAdapter, ObligationDetailSummary } from '../../types/finance/SystemLedger'
export function useObligationDetail(props: { modelValue: boolean; obligationId: string; summary?: ObligationDetailSummary | null }, dependencies: { adapter: ObligationDetailAdapter; enabled: Readonly<Ref<boolean>>; authorizationKey: Readonly<Ref<string>>; cacheKey: string; taskActionLabel?: string }) {
const authorizationKey = dependencies.authorizationKey
const requestIdentity = computed(() => JSON.stringify([props.obligationId, authorizationKey.value]))
const query = useQuery<FinanceObligationDetail & { authorizationKey: string; requestIdentity: string }, Error>({
  queryKey: computed(() => [dependencies.cacheKey, 'finance', 'obligation', props.obligationId, authorizationKey.value]),
  queryFn: async () => {
    const key = authorizationKey.value
    const identity = requestIdentity.value
    return { ...requireObligationDetail(await dependencies.adapter.readDetail(props.obligationId)), authorizationKey: key, requestIdentity: identity }
  },
  enabled: computed(() => props.modelValue && dependencies.enabled.value && Boolean(props.obligationId)),
  retry: false,
})

const detail = computed(() => dependencies.enabled.value
  && !query.error.value
  && query.data.value?.authorizationKey === authorizationKey.value
  && query.data.value.requestIdentity === requestIdentity.value
  ? query.data.value
  : undefined)
const departmentId = computed(() => detail.value?.obligation.departmentId || '')
const actorIds = computed<string[]>(() => [...new Set<string>((detail.value?.history ?? [])
  .map((item: FinanceObligationDetail['history'][number]) => item.actorId)
  .filter((id: string) => Boolean(id)))].sort())
const directoryQuery = useQuery<{ departmentName: string; actorNames: Record<string, string>; authorizationKey: string; requestIdentity: string }, Error>({
  queryKey: computed(() => [dependencies.cacheKey, 'finance', 'obligation-directory', departmentId.value, actorIds.value.join('|'), requestIdentity.value]),
  queryFn: async () => {
    const key = authorizationKey.value
    const identity = requestIdentity.value
    return { ...await dependencies.adapter.readDirectory(departmentId.value, actorIds.value), authorizationKey: key, requestIdentity: identity }
  },
  enabled: computed(() => props.modelValue && dependencies.enabled.value && Boolean(detail.value)),
  retry: false,
})
const tasks = computed<Array<{ taskId: string; projectName: string; taskName: string }>>(() => (detail.value?.taskIds ?? []).map((taskId: string) => {
  const known = props.summary?.relatedTasks?.find(item => item.taskId === taskId)
  const singleTaskMatches = detail.value?.taskIds.length === 1
  return {
    taskId,
    projectName: known?.projectName || (singleTaskMatches ? props.summary?.projectName : '') || '',
    taskName: known?.taskName || (singleTaskMatches ? props.summary?.taskName : '') || '',
  }
}))
const requestError = computed(() => query.error.value instanceof Error
  ? query.error.value.message
  : '往来责任详情暂时无法读取，请刷新后重试。')

function amount(value: number | null | undefined) {
  return `¥${Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
function stateLabel(value: string | null | undefined) {
  return value ? statusLabel('bid.financeObligation', value) : '—'
}
function counterpartyName() {
  return financePartyName(detail.value?.counterpartyDisplay)
}
function subjectName() { return financePartyName(detail.value?.subjectDisplay) }
function departmentName() {
  return visibleDirectory.value?.departmentName || props.summary?.departmentName?.trim() || '—'
}
function actorName(actorId: string) {
  return visibleDirectory.value?.actorNames?.[actorId] || '—'
}
function actionLabel(action: string) {
  const labels: Record<string, string> = {
    CREATE_OBLIGATION: '建立往来责任',
    REVOKE_OBLIGATION: '撤销误建往来',
    NET: '确认往来对抵',
    CONFIRM_DISPOSITION: '确认往来处置',
    CORRECT_ALLOCATION: '更正历史分配记录',
  }
  return labels[action] || '财务操作记录'
}
function dispositionLabel(code: string) {
  const labels: Record<string, string> = {
    EXEMPT_INCOME: '免收',
    NO_REFUND: '不退回',
    TRANSFER_PERFORMANCE: '转履约责任',
    RETURN_TO_CLIENT: '退回客户',
  }
  return labels[code] || '往来处置'
}

const visibleDirectory = computed(() => !directoryQuery.error.value && directoryQuery.data.value?.authorizationKey === authorizationKey.value && directoryQuery.data.value.requestIdentity === requestIdentity.value ? directoryQuery.data.value : undefined)
const navigationError = ref('')
watch([() => props.obligationId, () => props.modelValue, authorizationKey], () => { navigationError.value = '' }, { flush: 'sync' })
async function openTask(id: string) {
  navigationError.value = ''
  const scope = authorizationKey.value
  const obligationId = props.obligationId
  const isCurrent = () => dependencies.enabled.value && props.modelValue && scope === authorizationKey.value && obligationId === props.obligationId
  try { await dependencies.adapter.openTask(id, isCurrent) }
  catch { if (isCurrent()) navigationError.value = '关联任务暂时无法打开，请刷新后重试。' }
}
const openSuccessor = dependencies.adapter.openSuccessor
const openRequest = dependencies.adapter.openRequest
const hasInternalSession = dependencies.enabled
return { taskActionLabel: dependencies.taskActionLabel || '查看任务', navigationError, detail, tasks, query, requestError, amount, stateLabel, counterpartyName, subjectName, departmentName, actorName, actionLabel, dispositionLabel, openTask, openSuccessor, openRequest, hasInternalSession }
}
export type ObligationDetailModel = ReturnType<typeof useObligationDetail>
