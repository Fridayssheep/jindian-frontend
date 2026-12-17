<script setup lang="ts">
import { createUuid } from '../../../../../shared/createUuid'
import TableRowActions from '../../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { computed, reactive, ref, unref, watch } from 'vue'
import { useQuery, useQueryClient } from 'vue-query'
import { ElMessage } from 'element-plus'
import { hasInternalSession } from '../../../services/identityaccess/sessionScope'
import { internalAuthorizationKey } from '../../../services/internalTenderQueries'
import { getTaskLedger, type TaskLedger, type Obligation } from '../../../services/tenderSettlementApi'
import { taskFinanceQueryKey } from '../../../services/finance/taskContext'
import { listDispositionRequests, saveDispositionRequest, actOnDispositionRequest, dispositionLabel, financeRequestError, type DispositionRequest } from '../../../services/financeDispositionApi'
import { useFormSubmitValidation } from '../../../../../shared/composable/useFormSubmitValidation'
import './TaskFinancialExceptionPanel.scss'

const props = withDefaults(defineProps<{ taskId: string; taskType?: string; canReadLedger?: boolean; mode?: 'application' | 'review' | 'history' }>(), { mode: 'application', canReadLedger: false })
const emit = defineEmits<{ reviewable: [value: boolean] }>()
const client = useQueryClient()
const requests = useQuery<DispositionRequest[], Error>({ queryKey: computed(() => ['internal', 'finance', 'disposition-requests', props.taskId, internalAuthorizationKey()]), queryFn: () => listDispositionRequests(props.taskId), enabled: computed(() => hasInternalSession.value && !!props.taskId), retry: false })
const readLedger = computed(() => hasInternalSession.value && !!props.taskId && props.mode === 'application' && props.canReadLedger)
const ledger = useQuery<TaskLedger, Error>({ queryKey: computed(() => taskFinanceQueryKey('settlement-ledger', props.taskId)), queryFn: () => getTaskLedger(props.taskId), enabled: readLedger, retry: false })
const rows = computed<DispositionRequest[]>(() => requests.data.value || [])
const actionable = (row: DispositionRequest) => row.allowedActions.some(action => ['APPROVE', 'CONFIRM', 'RETURN'].includes(action))
const supportsApproval = (row: DispositionRequest) => row.code === 'NO_REFUND' || row.code === 'EXEMPT_INCOME' && row.obligations.length > 0
const code = computed(() => props.taskType === 'COMMISSION_COLLECTION' ? 'EXEMPT_INCOME' : 'NO_REFUND')
const bookedCommission = computed(() => ledger.data.value?.obligations.some((row: Obligation) => row.direction === 'INCOME' && row.state === 'OPEN' && row.remainingAmount > 0))
const canPropose = computed(() => readLedger.value && !ledger.error.value && ['COMMISSION_COLLECTION', 'BOND_REFUND'].includes(props.taskType || '') && ledger.data.value?.allowedActions.includes('PROPOSE_DISPOSITION') && (props.taskType !== 'COMMISSION_COLLECTION' || bookedCommission.value))
const form = reactive({ reason: '' })
const showForm = ref(false), editId = ref<string | null>(null), editVersion = ref(0), selectedId = ref<string | null>(null)
const selected = computed(() => rows.value.find(row => row.id === selectedId.value))
const edited = computed(() => rows.value.find(row => row.id === editId.value))
function canEdit(row: DispositionRequest) {
  return props.mode === 'application' && row.code !== 'TRANSFER_PERFORMANCE' && row.allowedActions.includes('EDIT')
}
const canSaveDraft = computed(() => editId.value ? Boolean(edited.value && canEdit(edited.value)) : canPropose.value)
const canSubmitForm = computed(() => canSaveDraft.value && (!editId.value || edited.value?.allowedActions.includes('SUBMIT')))
const requestKey = ref(createUuid()), reviewKey = ref(createUuid()), opinion = ref(''), error = ref(''), busy = ref(false), returning = ref(false)
const { formRoot, fieldErrors, validate, reset } = useFormSubmitValidation(() => ({ reason: showForm.value && !form.reason.trim() ? '请填写申请原因' : '', opinion: returning.value && !opinion.value.trim() ? '请填写退回原因' : '' }))
watch([() => props.taskId, internalAuthorizationKey], () => { showForm.value = false; selectedId.value = null; editId.value = null; error.value = ''; opinion.value = ''; form.reason = ''; requestKey.value = createUuid(); reviewKey.value = createUuid(); reset() })
watch(rows, values => {
  emit('reviewable', values.some(actionable))
  if (props.mode === 'review' && !selected.value) selectedId.value = (values.find(actionable) || values[0])?.id || null
}, { immediate: true })
watch(() => form.reason, () => { requestKey.value = createUuid() })
watch(opinion, () => { reviewKey.value = createUuid() })
function money(amount: number) { return Number(amount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function label(row: DispositionRequest) { return row.code === 'EXEMPT_INCOME' ? '已入账委托金减免' : dispositionLabel(row.code) }
function edit(row?: DispositionRequest) {
  if (busy.value || (row ? !canEdit(row) : !canPropose.value)) return
  error.value = ''; showForm.value = true; returning.value = false; editId.value = row?.id || null; editVersion.value = row?.version || 0
  form.reason = row?.reason || ''; requestKey.value = createUuid(); reset()
}
async function updated(row: DispositionRequest) {
  selectedId.value = row.id; opinion.value = ''; error.value = ''; reviewKey.value = createUuid()
  await Promise.all([client.invalidateQueries(['internal', 'finance']), client.invalidateQueries(['internal', 'income']), client.invalidateQueries(['internal', 'task-flow']), client.invalidateQueries(['internal', 'tender'])])
  ElMessage.success('任务资金申请已更新')
}
async function save(submit: boolean) {
  const canSave = submit ? canSubmitForm : canSaveDraft
  if (busy.value || !canSave.value) return
  const identity = internalAuthorizationKey(), taskId = props.taskId
  returning.value = false
  if ((submit && !(await validate())) || busy.value || !canSave.value || !showForm.value
      || identity !== internalAuthorizationKey() || taskId !== props.taskId) return
  busy.value = true; error.value = ''
  try {
    const row = await saveDispositionRequest(editId.value, { taskId, code: edited.value?.code || code.value, reason: form.reason.trim(), versions: {}, version: editVersion.value, requestKey: requestKey.value, newObligation: null }, submit)
    if (identity !== internalAuthorizationKey() || taskId !== props.taskId) return
    editId.value = row.id; editVersion.value = row.version; requestKey.value = createUuid(); if (submit) showForm.value = false
    await updated(row)
  } catch (cause) { if (identity === internalAuthorizationKey() && taskId === props.taskId) error.value = financeRequestError(cause, '任务资金申请保存失败，请重试或刷新') } finally { busy.value = false }
}
async function act(action: 'approve' | 'confirm' | 'return' | 'withdraw') {
  const row = selected.value
  if (!row || busy.value || !row.allowedActions.includes(action.toUpperCase()) || !supportsApproval(row) && ['approve', 'confirm'].includes(action)) return
  returning.value = action === 'return'; showForm.value = false
  if (!(await validate()) || busy.value) return
  const identity = internalAuthorizationKey(), taskId = props.taskId
  busy.value = true; error.value = ''
  try {
    const result = await actOnDispositionRequest(row.id, action, row.version, opinion.value.trim(), reviewKey.value)
    if (identity === internalAuthorizationKey() && taskId === props.taskId) await updated(result)
  } catch (cause) { if (identity === internalAuthorizationKey() && taskId === props.taskId) error.value = financeRequestError(cause, '任务资金申请办理失败，请重试或刷新') } finally { busy.value = false }
}
function selectRow(row: DispositionRequest) { selectedId.value = row.id; opinion.value = ''; error.value = ''; returning.value = false; reviewKey.value = createUuid(); reset() }
function refresh() { void unref(requests.refetch)(); if (readLedger.value) void unref(ledger.refetch)() }
</script>

<template>
  <section ref="formRoot" class="task-financial-exception-panel" :data-testid="mode === 'history' ? 'task-financial-exception-history' : 'task-financial-exception-panel'">
    <div class="exception-heading"><h3>{{ mode === 'application' ? '任务资金例外办理' : mode === 'review' ? '任务资金申请审核' : '任务资金申请记录' }}</h3><div class="button-group"><el-button v-if="canPropose" :disabled="busy" @click="edit()">{{ taskType === 'COMMISSION_COLLECTION' ? '申请减免已入账委托金' : '申请不退回' }}</el-button><el-button :disabled="busy" @click="refresh">刷新</el-button></div></div>
    <p v-if="taskType === 'BOND_REFUND'">暂未退回的保证金继续保留待收余额；确定不再退回时，提交原因并经主管审批、独立财务核销。</p>
    <el-alert v-if="error || requests.error.value || (readLedger && ledger.error.value)" type="error" :title="error || financeRequestError(requests.error.value || (readLedger ? ledger.error.value : null), '任务资金申请加载失败，请刷新重试')" :closable="false" />
    <el-skeleton v-if="requests.isLoading.value" :rows="2" animated />
    <el-table v-else-if="rows.length" :data="rows" @row-click="selectRow">
      <el-table-column label="申请事项"><template #default="{ row }">{{ label(row) }}</template></el-table-column>
      <el-table-column label="金额"><template #default="{ row }">{{ money(row.amount) }}</template></el-table-column>
      <el-table-column label="状态"><template #default="{ row }">{{ dispositionLabel(row.state) }}</template></el-table-column>
      <el-table-column label="操作" width="200"><template #default="{ row }"><TableRowActions><ActionButton @click.stop="selectRow(row)">{{ mode === 'review' ? '查看申请' : '查看' }}</ActionButton><ActionButton v-if="canEdit(row)" @click.stop="edit(row)">{{ row.allowedActions.includes('SUBMIT') ? '修改重提' : '修改' }}</ActionButton></TableRowActions></template></el-table-column>
    </el-table>
    <p v-else-if="!requests.error.value">本任务暂无资金例外申请。</p>
    <el-form v-if="showForm && canSaveDraft" class="exception-form" label-position="top" :disabled="busy">
      <h4>{{ editId ? '修改申请' : '发起申请' }}</h4>
      <el-alert type="info" :title="(edited?.code || code) === 'NO_REFUND' ? '系统按原保证金支付的剩余本金确定本次不退回金额；先由主管审批，再由独立财务核销。' : '仅减免已经入账且尚未收清的委托金；不产生实际收款。'" :closable="false" />
      <el-form-item label="申请原因" required :error="fieldErrors.reason"><el-input v-model="form.reason" type="textarea" :rows="3" maxlength="2000" aria-label="申请原因" /></el-form-item>
      <div class="exception-actions button-group"><el-button :disabled="busy" @click="save(false)">保存草稿</el-button><el-button v-if="canSubmitForm" type="primary" :loading="busy" @click="save(true)">提交申请</el-button><el-button :disabled="busy" @click="showForm = false">取消</el-button></div>
    </el-form>
    <section v-if="selected" class="exception-detail">
      <div class="exception-heading"><h4>{{ label(selected) }} · {{ dispositionLabel(selected.state) }}</h4><el-button :disabled="busy" @click="selectedId = null">关闭详情</el-button></div>
      <p>申请原因：{{ selected.reason || '尚未填写' }}</p>
      <el-alert v-if="selected.code === 'TRANSFER_PERFORMANCE'" type="info" title="转履约保证金功能已停用；历史申请可查看，并按权限撤回或退回。" :closable="false" />
      <el-alert v-else-if="selected.code === 'EXEMPT_INCOME' && !selected.obligations.length" type="warning" title="该历史申请没有已入账应收，仅可按权限撤回或退回；请在来源任务核对现有资金记录后继续办理。" :closable="false" />
      <el-alert v-if="selected.state === 'PENDING_SUPERVISOR'" type="info" title="待主管审批；审批通过后仍需独立财务核销，当前不会产生收付款流水。" :closable="false" />
      <el-descriptions v-if="selected.noRefundSource" :column="2" border><el-descriptions-item label="本次冻结本金">{{ money(selected.amount) }}</el-descriptions-item><el-descriptions-item label="原支付本金">{{ money(selected.noRefundSource.principalAmount) }}</el-descriptions-item><el-descriptions-item label="申请时剩余责任">{{ money(selected.noRefundSource.obligationBalance) }}</el-descriptions-item><el-descriptions-item label="主管审批时间">{{ selected.noRefundSource.approvedAt || '尚未审批' }}</el-descriptions-item></el-descriptions>
      <el-table v-if="selected.code !== 'NO_REFUND' && selected.obligations.length" :data="selected.obligations"><el-table-column label="原始金额"><template #default="{ row }">{{ money(row.amount) }}</template></el-table-column><el-table-column label="已收付金额"><template #default="{ row }">{{ money(row.amount - row.remainingAmount) }}</template></el-table-column><el-table-column label="本次处置余额"><template #default="{ row }">{{ money(row.remainingAmount) }}</template></el-table-column></el-table>
      <el-form v-if="mode === 'review' ? actionable(selected) : mode === 'application' && selected.allowedActions.includes('WITHDRAW')" label-position="top" :disabled="busy"><el-form-item :label="mode === 'review' ? '审核意见' : '撤回说明'" :error="fieldErrors.opinion"><el-input v-model="opinion" type="textarea" maxlength="2000" :placeholder="mode === 'review' ? '填写审核意见；退回必须说明原因' : '填写撤回说明（选填）'" :aria-label="mode === 'review' ? '处置审核意见' : '处置撤回说明'" /></el-form-item></el-form>
      <div class="exception-actions button-group">
        <el-button v-if="mode === 'review' && supportsApproval(selected) && selected.allowedActions.includes('APPROVE')" type="primary" :loading="busy" @click="act('approve')">主管审批通过</el-button>
        <el-button v-if="mode === 'review' && supportsApproval(selected) && selected.allowedActions.includes('CONFIRM')" type="primary" :loading="busy" @click="act('confirm')">{{ selected.code === 'NO_REFUND' ? '财务确认核销' : '确认处理' }}</el-button>
        <el-button v-if="mode === 'review' && selected.allowedActions.includes('RETURN')" :disabled="busy" @click="act('return')">退回申请</el-button>
        <el-button v-if="mode === 'application' && selected.allowedActions.includes('WITHDRAW')" :disabled="busy" @click="act('withdraw')">撤回申请</el-button>
      </div>
      <h4>申请与审核记录</h4><ul><li v-for="history in selected.history" :key="history.id">{{ dispositionLabel(history.action) }} · {{ history.occurredAt }}<span v-if="history.reason"> · {{ history.reason }}</span></li></ul>
    </section>
  </section>
</template>
