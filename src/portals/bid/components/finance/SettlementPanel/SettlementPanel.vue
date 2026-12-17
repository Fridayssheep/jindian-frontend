<script setup lang="ts">
import { createUuid } from '../../../../../shared/createUuid'
import type { BidSettlementFlow } from '../../../services/settlementWorkflowAdapter'
import { ElMessageBox } from 'element-plus'
import { computed, ref, unref, watch } from 'vue'
import { useQuery } from 'vue-query'
import { useRouter } from 'vue-router'
import ResourceState from '../../../../../shared/components/ResourceState/ResourceState.vue'
import { statusLabel as enumStatusLabel } from '../../../../../shared/labels/statusCatalog'
import { resolveFinanceMappingRegistrationKindForAmountSource } from '../../../../../shared/mappings/FinanceRelationshipMapping'
import { hasInternalSession } from '../../../services/identityaccess/sessionScope'
import { getTaskRegistrationAvailability } from '../../../services/finance/taskRegistration'
import { listInternalTenderSettlementRegistrations } from '../../../services/finance/registrations'
import { previewInternalSelectedSettlement } from '../../../services/finance/settlement'
import { type InternalSettlementEventCandidate, type InternalSettlementSourceLine, type InternalSettlementObligationCandidate, type InternalSettlementSelection, type InternalSettlementWorkflowPreview, type InternalSettlementWorkflowSnapshot } from '../../../services/finance/types'

const router = useRouter()
const props = withDefaults(defineProps<{ flow: BidSettlementFlow; taskId: string; taskName?: string | null; basisReadable?: boolean; embedded?: boolean; readOnly?: boolean }>(), { basisReadable: false, embedded: false, readOnly: false })
const taskId = computed(() => props.taskId)
const { basisQuery, currentQuery, historyQuery } = props.flow
const { commands, mutation } = props.flow

const formulaCode = ref('SERVICE_FEE_PLUS_COST')
const serviceFeeInput = ref('')
const refundAmountInput = ref('')
const customerChoice = ref('')
const remark = ref('')
const snapshot = ref<InternalSettlementWorkflowSnapshot | null>(null)
const generating = ref(false)
const remarkSaveError = ref('')
watch([taskId, props.flow.authorizationKey], () => {
  snapshot.value = null
  customerChoice.value = ''
  remark.value = ''
  remarkSaveError.value = ''
  formulaCode.value = 'SERVICE_FEE_PLUS_COST'
  serviceFeeInput.value = ''
  refundAmountInput.value = ''
}, { flush: 'sync' })

const formulas = [
  { value: 'SERVICE_FEE_PLUS_COST', label: '服务费加成本', rule: '应收=服务费+成本；结算额=待结算额-应收' },
  { value: 'SERVICE_FEE_INCLUDES_COST', label: '服务费含成本', rule: '应收=服务费；实际收入=服务费-成本；结算额=待结算额-服务费' },
  { value: 'DIFFERENCE_REFUND', label: '差额退还', rule: '应收=待结算额-退还额；结算额=退还额' },
  { value: 'FULL_REFUND', label: '全额退还', rule: '应收为0；结算额为待结算额' },
]

const statusLabel = computed(() => enumStatusLabel('bid.settlementSnapshot', snapshot.value?.status, '未保存'))
const canReadBasis = computed(() => !props.readOnly && props.basisReadable)
const basis = computed(() => canReadBasis.value ? basisQuery.data.value : undefined)
const canEdit = computed(() => canReadBasis.value && (snapshot.value
  ? snapshot.value.allowedActions?.includes('EDIT') === true
  : currentQuery.isSuccess.value && basis.value?.allowedActions?.includes('CREATE_DRAFT') === true))
const canGenerate = computed(() => !props.readOnly && snapshot.value?.allowedActions.includes('GENERATE'))
const canReopen = computed(() => !props.readOnly && snapshot.value?.allowedActions.includes('REOPEN'))
const canConfirmZero = computed(() => !props.readOnly && snapshot.value?.allowedActions.includes('CONFIRM_ZERO'))
const busy = computed(() => mutation.isLoading.value || generating.value)
const fee = computed(() => amountInput(serviceFeeInput.value))
const refund = computed(() => amountInput(refundAmountInput.value))
const showBasisState = computed(() => canReadBasis.value && (!snapshot.value || canEdit.value))
const basisError = computed(() => currentQuery.error.value?.message
  || (showBasisState.value ? basisQuery.error.value?.message : '') || '')
const actionError = computed(() => remarkSaveError.value || mutation.error.value?.message || '')
const internalExpenseReason = '员工报销或直接费用属于内部支出，不纳入客户结算'
const hasBasisRows = computed(() => !!(basis.value?.events.length || basis.value?.obligations.length))
const unresolvedBasis = computed(() => [...(basis.value?.events || []), ...(basis.value?.obligations || [])]
  .filter(row => row.exclusionReason && row.exclusionReason !== internalExpenseReason))
const eligibleObligations = computed<InternalSettlementObligationCandidate[]>(() => (basis.value?.obligations || [])
  .filter((row: InternalSettlementObligationCandidate) => !row.exclusionReason && row.counterpartySubjectId && row.state === 'OPEN' && row.remainingAmount > 0))
const eligibleEvents = computed<InternalSettlementEventCandidate[]>(() => (basis.value?.events || [])
  .filter((row: InternalSettlementEventCandidate) => !row.exclusionReason && row.counterpartySubjectId))
const customerOptions = computed(() => {
  const customers = new Map<string, string>()
  for (const row of eligibleObligations.value) {
    if (!row.counterpartySubjectId) continue
    const name = row.counterpartyDisplay?.name || customers.get(row.counterpartySubjectId) || ''
    customers.set(row.counterpartySubjectId, name)
  }
  for (const row of eligibleEvents.value) {
    if (row.counterpartySubjectId && !customers.has(row.counterpartySubjectId)) customers.set(row.counterpartySubjectId, '')
  }
  return Array.from(customers, ([id, name], index) => ({ id, name: name || `往来方 ${index + 1}` }))
})
const selectedCustomer = computed({
  get: () => customerOptions.value.length === 1 ? customerOptions.value[0].id
    : customerOptions.value.some(option => option.id === customerChoice.value) ? customerChoice.value : '',
  set: (value: string) => { customerChoice.value = value },
})
const selectedEvents = computed(() => eligibleEvents.value.filter(row => row.counterpartySubjectId === selectedCustomer.value))
const selectedObligations = computed(() => eligibleObligations.value.filter(row => row.counterpartySubjectId === selectedCustomer.value))
const selectedEventIds = computed(() => new Set(selectedEvents.value.map(row => row.eventId)))
const basisSummary = computed(() => {
  if (!selectedCustomer.value || unresolvedBasis.value.length) return null
  let commission = 0
  let bondDifference = 0
  for (const row of selectedEvents.value) {
    const cents = Math.round(row.amount * 100)
    if (row.direction === 'INCOME' && row.component === 'COMMISSION') commission += cents
    if (row.direction === 'INCOME' && [row.eventType, row.sourceType].includes('BID_BOND_RETURN_ACTUAL')) bondDifference += cents
    if (row.direction === 'OUTFLOW' && [row.eventType, row.sourceType].includes('BID_BOND_PAYMENT')) bondDifference -= cents
  }
  const cost = selectedObligations.value.filter(row => row.component === 'COST')
    .reduce((sum, row) => sum + Math.round(row.remainingAmount * 100), 0)
  return { commission: commission / 100, cost: cost / 100, bondDifference: bondDifference / 100 }
})
const latestHistory = computed(() => {
  const rows: InternalSettlementWorkflowSnapshot[] = historyQuery.data.value || []
  return rows.filter(row => row.id !== snapshot.value?.id)
})

watch(() => currentQuery.data.value, value => {
  const previous = snapshot.value
  snapshot.value = value ?? null
  if (!value || !canEdit.value || generating.value || (previous?.id === value.id && previous?.version === value.version)) return
  remark.value = value.preview.remark || ''
  formulaCode.value = value.formulaCode
  const calculation = value.preview.calculations[value.formulaCode]
  if (value.formulaCode === 'SERVICE_FEE_PLUS_COST') serviceFeeInput.value = calculation ? String(Math.round((calculation.receivable - value.preview.costTotal) * 100) / 100) : ''
  else if (value.formulaCode === 'SERVICE_FEE_INCLUDES_COST') serviceFeeInput.value = calculation ? String(calculation.receivable) : ''
  else serviceFeeInput.value = ''
  refundAmountInput.value = value.formulaCode === 'DIFFERENCE_REFUND' && calculation ? String(calculation.settlementAmount) : ''
  customerChoice.value = value.preview.counterpartySubjectId || ''
}, { immediate: true })

function amountInput(value: string): number | null {
  const text = value.trim()
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(text)) return null
  const parsed = Number(text)
  return Number.isFinite(parsed) ? parsed : null
}
function requestId(): string { return createUuid() }
function money(value: number | null | undefined): string {
  return value == null ? '—' : Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function componentLabel(value: string | null | undefined): string { return ({ COMMISSION: '委托金', ADVANCE_SERVICE_FEE: '预收服务费', INCOME: '其他往来净额', COST: '成本' } as Record<string, string>)[value || ''] || '待核对' }
function directionLabel(value: string | null | undefined): string { return ({ INCOME: '收款', OUTFLOW: '付款' } as Record<string, string>)[value || ''] || '—' }
function obligationDirectionLabel(value: string): string { return ({ INCOME: '应收', OUTFLOW: '应付' } as Record<string, string>)[value] || '待核对' }
function componentAmountLabel(row: InternalSettlementObligationCandidate): string {
  if (row.componentAmount == null) return row.exclusionReason ? '不参与计算' : '历史未记录'
  return `${row.componentAmount > 0 ? '+' : ''}${money(row.componentAmount)}`
}
function eventSourceLabel(row: InternalSettlementEventCandidate | InternalSettlementSourceLine): string {
  return enumStatusLabel('finance.eventType', row.eventType, '')
    || enumStatusLabel('finance.eventType', row.sourceType, '')
    || '其他财务流水'
}
const basisTaskNames = computed(() => {
  const names = new Map<string, string>()
  for (const row of basis.value?.events || []) if (row.taskId && row.taskName) names.set(row.taskId, row.taskName)
  return names
})
function eventTaskLabel(row: InternalSettlementEventCandidate | InternalSettlementSourceLine): string {
  if (row.taskName) return row.taskName
  if (row.taskId) return basisTaskNames.value.get(row.taskId) || '任务名称待核对'
  return '未关联任务'
}
function settlementLabel(value: number | null | undefined): string {
  if (value == null) return '未计算'
  if (value > 0) return '应付往来方'
  if (value < 0) return '应收往来方'
  return '结清，无收付'
}
const requiresFee = computed(() => ['SERVICE_FEE_PLUS_COST', 'SERVICE_FEE_INCLUDES_COST'].includes(formulaCode.value))
const selectionHint = computed(() => {
  if (unresolvedBasis.value.length) return '请先核对下方异常来源'
  if (customerOptions.value.length > 1 && !selectedCustomer.value) return '请选择本次结算客户'
  if (requiresFee.value && fee.value == null) return '请填写服务费，最多两位小数'
  if (formulaCode.value === 'DIFFERENCE_REFUND' && refund.value == null) return '请填写退还金额，最多两位小数'
  return ''
})
const liveSelection = computed<InternalSettlementSelection | null>(() => {
  if (!taskId.value || !canEdit.value || busy.value || basisError.value || selectionHint.value
    || basisQuery.isFetching.value || currentQuery.isFetching.value
    || (!selectedEvents.value.length && !selectedObligations.value.length)) return null
  return {
    taskId: taskId.value,
    eventIds: [...selectedEventIds.value],
    obligations: selectedObligations.value.map(row => ({ obligationId: row.obligationId, version: row.version })),
    formulaCode: formulaCode.value,
    serviceFee: requiresFee.value ? fee.value : null,
    costAmount: null,
    refundAmount: formulaCode.value === 'DIFFERENCE_REFUND' ? refund.value : null,
  }
})
const debouncedSelection = ref<InternalSettlementSelection | null>(null)
watch([liveSelection, props.flow.authorizationKey], ([selected], _, onCleanup) => {
  debouncedSelection.value = null
  if (!selected) return
  const timer = setTimeout(() => { debouncedSelection.value = selected }, 350)
  onCleanup(() => clearTimeout(timer))
}, { immediate: true, flush: 'sync' })
const livePreview = useQuery<InternalSettlementWorkflowPreview, Error>({
  queryKey: computed(() => ['internal', 'finance', 'settlement-live-preview', props.flow.authorizationKey.value,
    snapshot.value?.version, debouncedSelection.value]),
  queryFn: () => {
    if (!debouncedSelection.value) throw new Error('请先填写本次结算依据和金额')
    return previewInternalSelectedSettlement(debouncedSelection.value)
  },
  enabled: computed(() => Boolean(props.flow.authorizationKey.value && debouncedSelection.value)),
  retry: false,
  cacheTime: 0,
})
const activePreview = computed<InternalSettlementWorkflowPreview | null | undefined>(() => {
  if (!canEdit.value) return snapshot.value?.preview
  if (!debouncedSelection.value || livePreview.isFetching.value || livePreview.error.value) return null
  return livePreview.data.value
})
const formulaResult = computed(() => activePreview.value?.calculations[canEdit.value ? formulaCode.value : (snapshot.value?.formulaCode ?? activePreview.value.formulaCode)])
const settlementRegistrationKind = computed(() => snapshot.value?.status === 'CONFIRMED' && formulaResult.value
  ? resolveFinanceMappingRegistrationKindForAmountSource('APPROVED_SETTLEMENT_NET_AMOUNT', formulaResult.value.settlementAmount, 'TENDER_SETTLEMENT')
  : undefined)
const registrationDepartmentId = computed(() => snapshot.value?.departmentId || '')
const registrationAvailabilityQuery = useQuery({
  queryKey: computed(() => ['internal', 'finance', 'settlement-registration-availability', taskId.value,
    registrationDepartmentId.value, snapshot.value?.id, snapshot.value?.version, props.flow.authorizationKey.value]),
  queryFn: async () => {
    const requestedTaskId = taskId.value
    const departmentId = registrationDepartmentId.value
    const subjectId = snapshot.value?.subjectId
    const registrationKind = settlementRegistrationKind.value
    const rows = await getTaskRegistrationAvailability([requestedTaskId], departmentId)
    const availability = rows.find(row => row.taskId === requestedTaskId)
    if (availability?.selectable || availability?.recordId || !registrationKind) return availability ?? null

    // 任务账簿与登记单分别授权。有权读取原单时，可从财务列表精确核对本案。
    const kind = registrationKind === 'PAYMENT' ? 'PAYMENT' : 'INCOME'
    const records = await listInternalTenderSettlementRegistrations(kind, requestedTaskId, departmentId)
    const matches = records.filter(row => row.subjectId === subjectId)
    const record = matches.length === 1 ? matches[0] : undefined
    return record ? { taskId: requestedTaskId, selectable: false, ...availability, recordKind: kind, recordId: record.id, recordStatus: record.status } : availability ?? null
  },
  enabled: computed(() => hasInternalSession.value && !!settlementRegistrationKind.value && !!registrationDepartmentId.value),
  retry: false,
})
const registrationAvailability = computed(() => registrationAvailabilityQuery.error.value
  ? null : registrationAvailabilityQuery.data.value)
const canCreateSettlementRegistration = computed(() => !props.readOnly && !!settlementRegistrationKind.value
  && !registrationAvailabilityQuery.isFetching.value && registrationAvailability.value?.selectable === true)
const linkedRegistration = computed(() => {
  const row = registrationAvailability.value
  return settlementRegistrationKind.value && row?.recordId && row.recordKind ? row : null
})
const linkedRegistrationMessage = computed(() => {
  const row = linkedRegistration.value
  if (row?.recordStatus === 'COMPLETED') {
    return row.recordKind === 'PAYMENT' ? '结算请款已完成，可查看原登记。' : '结算收款已到账，可查看原登记。'
  }
  return '已有关联的结算登记，请继续办理原单。'
})
function continueToSettlementRegistration() {
  if (!canCreateSettlementRegistration.value) return
  void router.push({
    path: settlementRegistrationKind.value === 'PAYMENT' ? '/finance/payment-requests/new' : '/finance/income-registrations/new',
    query: { taskId: taskId.value },
  })
}
function openLinkedSettlementRegistration() {
  const row = linkedRegistration.value
  if (!row) return
  void router.push({
    path: row.recordKind === 'PAYMENT' ? '/finance/payment-requests' : '/finance/income-registrations',
    query: { record: row.recordId, action: 'view' },
  })
}
async function refresh(): Promise<void> {
  // 任一查询失败都要在页面上给出原因，不能让 Promise.all 的 rejection 冒泡成未处理错误。
  await Promise.all([
    ...(canReadBasis.value ? [basisQuery.refetch()] : []), currentQuery.refetch(),
    ...(settlementRegistrationKind.value ? [registrationAvailabilityQuery.refetch()] : []),
  ].map(request => request.catch(() => undefined)))
}
async function generate(): Promise<void> {
  if (busy.value || unresolvedBasis.value.length) return
  const selected = canEdit.value ? debouncedSelection.value : null
  let draft = snapshot.value
  if (!formulaResult.value || (canEdit.value ? !selected : !canGenerate.value)) return
  generating.value = true
  remarkSaveError.value = ''
  try {
    if (selected) {
      const body = { ...selected, remark: remark.value.trim() || null, version: draft?.version ?? 0, idempotencyKey: requestId(), requestId: requestId() }
      draft = draft ? await commands.save(draft.id, body) : await commands.create(body)
      if ((draft.preview.remark || null) !== body.remark) {
        remarkSaveError.value = '服务端未保存本次结算备注，请保留输入并在服务更新后重试。'
        return
      }
    }
    if (!draft) return
    await commands.generate(draft.id, { version: draft.version, idempotencyKey: requestId(), requestId: requestId() })
  } catch {
    // 保存或生成失败时，保留原草稿并显示服务端原因。
  } finally {
    generating.value = false
  }
}
async function reopenSettlement(): Promise<void> {
  const current = snapshot.value
  if (!current || !canReopen.value || busy.value) return
  try {
    await ElMessageBox.confirm('退回后将保留原结算依据和金额供修改，重新生成后才能继续办理收付款。', '退回结算', {
      type: 'warning',
      confirmButtonText: '确认退回',
      cancelButtonText: '取消',
    })
  } catch { return }
  if (snapshot.value?.id !== current.id || snapshot.value?.version !== current.version || busy.value) return
  unref(mutation.reset)()
  try {
    await commands.reopen(current.id, { version: current.version, idempotencyKey: requestId(), requestId: requestId() })
  } catch { /* request error appears beside the form */ }
}
async function confirmZero(): Promise<void> {
  if (!snapshot.value || busy.value) return
  try {
    // 命令会刷新 currentQuery；以刷新结果为准，避免随后返回的命令快照覆盖新读取的展示资料。
    await commands.confirmZero(snapshot.value.id, { version: snapshot.value.version, idempotencyKey: requestId(), requestId: requestId() })
  } catch { /* request error appears beside the form */ }
}
</script>

<template>
  <ResourceState :loading="(showBasisState && basisQuery.isLoading.value) || currentQuery.isLoading.value" :error="basisError" :empty="!canEdit && !activePreview" empty-description="暂无可查看的结算结果" @retry="refresh">
    <main class="settlement-workspace" :class="{ 'settlement-workspace--embedded': props.embedded }">
      <header class="workspace-heading panel">
        <div class="panel-heading">
          <h1>{{ basis?.taskName || props.taskName || '投标任务结算' }}</h1>
          <div v-if="snapshot || hasBasisRows" class="status-chip" :class="`status-${snapshot?.status || 'NEW'}`">{{ readOnly ? '已完成' : statusLabel }}</div>
        </div>
        <template v-if="canEdit && customerOptions.length">
          <label v-if="customerOptions.length > 1" class="settlement-customer">结算客户
            <el-select v-model="selectedCustomer" :disabled="busy" placeholder="请选择客户">
              <el-option v-for="option in customerOptions" :key="option.id" :label="option.name" :value="option.id" />
            </el-select>
          </label>
          <div class="formula-row">
            <label>结算方式<el-select v-model="formulaCode" :disabled="busy"><el-option v-for="formula in formulas" :key="formula.value" :label="formula.label" :value="formula.value" /></el-select></label>
            <label v-if="requiresFee">服务费<el-input v-model="serviceFeeInput" :disabled="busy" inputmode="decimal" placeholder="输入金额" /></label>
            <label v-if="formulaCode === 'DIFFERENCE_REFUND'">退还金额<el-input v-model="refundAmountInput" :disabled="busy" inputmode="decimal" placeholder="输入金额" /></label>
            <div class="formula-rule">{{ formulas.find(item => item.value === formulaCode)?.rule }}</div>
          </div>
        </template>
        <div v-if="activePreview && !canEdit" class="totals-grid">
          <div><span>委托金及预收服务费</span><strong>{{ money(activePreview.commissionTotal) }}</strong></div>
          <div><span>其他往来净额</span><strong>{{ money(activePreview.incomeTotal) }}</strong></div>
          <div><span>成本</span><strong>{{ money(activePreview.costTotal) }}</strong></div>
          <div><span>待结算额</span><strong>{{ money(activePreview.pendingSettlementAmount) }}</strong></div>
        </div>
        <div v-if="formulaResult || (canEdit && customerOptions.length)" class="result-breakdown" aria-live="polite">
          <div><span>应收</span><strong>{{ money(formulaResult?.receivable) }}</strong></div>
          <div><span>实际收入</span><strong>{{ money(formulaResult?.actualIncome) }}</strong></div>
          <div class="emphasis"><span>{{ canEdit ? '实时结算额' : '本次结算额' }}</span><strong><template v-if="formulaResult">{{ money(Math.abs(formulaResult.settlementAmount)) }} · {{ settlementLabel(formulaResult.settlementAmount) }}</template><template v-else>—</template></strong></div>
        </div>
        <p v-if="canEdit && customerOptions.length && !formulaResult" role="status">
          {{ selectionHint || (debouncedSelection && livePreview.error.value?.message) || (busy ? '正在生成结算结果' : '正在试算结算金额') }}
        </p>
        <label v-if="canEdit && customerOptions.length" class="settlement-remark">结算备注
          <el-input v-model="remark" type="textarea" :rows="2" :disabled="busy" placeholder="选填" />
        </label>
        <div v-else-if="snapshot?.preview.remark" class="settlement-remark"><strong>结算备注</strong><span>{{ snapshot.preview.remark }}</span></div>
        <div v-if="(canEdit && customerOptions.length) || canGenerate" class="actions">
          <el-button type="primary" :loading="busy" :disabled="!formulaResult || unresolvedBasis.length > 0" @click="generate">生成结算结果</el-button>
        </div>
      </header>

      <el-alert v-if="snapshot?.confirmationOpinion" :title="snapshot.confirmationOpinion" :type="snapshot.status === 'RETURNED' ? 'warning' : 'info'" :closable="false" />
      <el-alert v-if="snapshot?.status === 'SUBMITTED'" type="warning" title="这是旧流程遗留记录。请经办人生成结算结果后，再到请款/收款页面按 Mapping 办理；主管审核只保留计划，责任确认完成后才建立往来。" :closable="false" />
      <el-alert v-if="actionError" :title="`操作未完成：${actionError}`" type="error" :closable="false" />

      <section v-if="canEdit && !hasBasisRows" class="panel basis-panel">
        <div class="panel-heading"><h2>当前没有待结算的流水或客户往来</h2><el-button :loading="basisQuery.isFetching.value" @click="refresh">刷新依据</el-button></div>
      </section>

      <section v-if="canEdit && hasBasisRows" class="panel basis-panel">
        <div class="panel-heading"><div><h2>核对结算依据</h2><p>本次纳入该客户的全部未结往来。委托金按已确认收入汇总，投标成本按客户未结成本汇总，保证金差额为实际收回减去支出。</p></div><el-button :loading="basisQuery.isFetching.value" :disabled="busy" @click="refresh">刷新依据</el-button></div>
        <el-alert v-if="unresolvedBasis.length" type="error" title="存在不能安全归类或核对的来源，当前结算不能提交" :description="unresolvedBasis.map(row => row.exclusionReason).filter(Boolean).join('；')" :closable="false" />
        <div class="basis-summary result-breakdown" aria-label="结算依据汇总">
          <div><span>待结算委托金</span><strong>{{ money(basisSummary?.commission) }}</strong></div>
          <div><span>投标成本</span><strong>{{ money(basisSummary?.cost) }}</strong></div>
          <div><span>保证金差额</span><strong>{{ money(basisSummary?.bondDifference) }}</strong></div>
        </div>
        <h3>已确认的实际流水</h3>
        <el-table :data="basis?.events || []" row-key="eventId" stripe>
          <el-table-column label="纳入" width="64"><template #default="{ row }"><el-checkbox :model-value="selectedEventIds.has(row.eventId)" disabled aria-label="纳入结算" /></template></el-table-column>
          <el-table-column label="发生时间" prop="confirmedAt" min-width="170" />
          <el-table-column label="方向" width="84"><template #default="{ row }">{{ directionLabel(row.direction) }}</template></el-table-column>
          <el-table-column label="来源" min-width="150"><template #default="{ row }">{{ eventSourceLabel(row) }}</template></el-table-column>
          <el-table-column label="任务" min-width="160"><template #default="{ row }">{{ eventTaskLabel(row) }}</template></el-table-column>
          <el-table-column label="结算分量" width="100"><template #default="{ row }">{{ row.exclusionReason === internalExpenseReason ? '付款记录' : componentLabel(row.component) }}</template></el-table-column>
          <el-table-column label="金额" width="160"><template #default="{ row }">{{ money(row.amount) }}</template></el-table-column>
          <el-table-column label="不可选原因" min-width="220"><template #default="{ row }">{{ row.exclusionReason === internalExpenseReason ? '客户成本已按对应的未结往来汇总。' : row.exclusionReason || '—' }}</template></el-table-column>
        </el-table>
      </section>

      <section v-if="activePreview" class="panel result-panel">
        <details :open="!canEdit">
          <summary>结算来源明细</summary>
          <div class="chosen-sources">
            <div><strong>纳入结算流水 {{ activePreview.sourceLines.length }} 笔</strong><span>{{ activePreview.sourceLines.map(row => money(row.amount)).join('、') || '无' }}</span></div>
            <div><strong>纳入往来 {{ activePreview.obligationLines.length }} 笔</strong><span>按下方来源明细核对各分量金额。</span></div>
          </div>
          <el-table :data="activePreview.obligationLines" row-key="obligationId" stripe data-testid="settlement-result-obligations">
            <el-table-column label="往来编号" min-width="165"><template #default="{ row }">{{ row.obligationNo || '往来编号未返回' }}</template></el-table-column>
            <el-table-column label="责任任务" prop="taskName" min-width="160" />
            <el-table-column label="往来方向" width="95"><template #default="{ row }">{{ obligationDirectionLabel(row.direction) }}</template></el-table-column>
            <el-table-column label="纳入余额" width="145"><template #default="{ row }">{{ money(row.remainingAmount) }}</template></el-table-column>
            <el-table-column label="来源分量" width="140"><template #default="{ row }">{{ componentLabel(row.component) }}</template></el-table-column>
            <el-table-column label="分量计入金额" width="160"><template #default="{ row }">{{ componentAmountLabel(row) }}</template></el-table-column>
            <el-table-column label="成本付款信息" min-width="170">
              <template #default="{ row }">
                <template v-if="row.component === 'COST'">
                  <div>付款方 {{ row.costPayment?.payerName || '未记录' }}</div>
                  <div>收款方 {{ row.costPayment?.payeeName || '未记录' }}</div>
                </template>
                <span v-else>—</span>
              </template>
            </el-table-column>
          </el-table>
          <p class="source-amount-hint">正负号表示计入对应分量的增减；历史未记录的计入金额保留原结算结果。</p>
        </details>
        <el-alert v-if="canCreateSettlementRegistration" type="info" title="结算依据已生成；请经办人到财务协同创建对应请款或收款登记。主管审核只保留计划，责任确认完成后才建立净额往来并核销来源。" :closable="false" />
        <el-alert v-else-if="linkedRegistration" type="info" :title="linkedRegistrationMessage" :closable="false" />
        <el-alert v-else-if="!readOnly && settlementRegistrationKind && !registrationAvailabilityQuery.isFetching.value" type="warning" :title="registrationAvailability?.disabledReason || '暂时无法确认结算登记状态，请刷新后重试。'" :closable="false" />
        <el-alert v-if="!readOnly && snapshot?.status === 'CONFIRMED' && formulaResult?.settlementAmount === 0" type="warning" title="净额为零；仍需财务明确确认无收付后，结算任务才会完成" :closable="false" />
        <div v-if="canReopen || canCreateSettlementRegistration || linkedRegistration || canConfirmZero" class="actions button-group">
          <el-button v-if="canReopen" :disabled="busy" @click="reopenSettlement">退回结算</el-button>
          <el-button v-if="canCreateSettlementRegistration" type="primary" :disabled="busy" @click="continueToSettlementRegistration">{{ settlementRegistrationKind === 'PAYMENT' ? '前往财务协同创建结算请款' : '前往财务协同创建结算收款登记' }}</el-button>
          <el-button v-if="linkedRegistration" @click="openLinkedSettlementRegistration">{{ linkedRegistration.recordKind === 'PAYMENT' ? '查看原请款登记' : '查看原收款登记' }}</el-button>
          <el-button v-if="canConfirmZero" type="success" :loading="busy" @click="confirmZero">财务确认无收付</el-button>
        </div>
        <el-alert v-if="snapshot?.status === 'FINANCE_CONFIRMED'" type="success" title="财务已确认无收付，系统将按结算前置条件自动更新任务状态" :closable="false" />
        <div v-if="snapshot" class="history-block"><h3>结算办理记录</h3><div class="snapshot-line">版本 {{ snapshot.version }} · {{ statusLabel }} · {{ snapshot.occurredAt }}</div><div v-for="row in latestHistory" :key="row.id" class="snapshot-line">版本 {{ row.version }} · {{ enumStatusLabel('bid.settlementSnapshot', row.status) }} · {{ row.occurredAt }}<span v-if="row.confirmationOpinion"> · {{ row.confirmationOpinion }}</span><span v-if="row.preview.remark"> · 备注 {{ row.preview.remark }}</span></div></div>
      </section>
    </main>
  </ResourceState>

</template>

<style scoped lang="scss" src="./SettlementPanel.scss"></style>
