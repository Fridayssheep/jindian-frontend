<script setup lang="ts">
import { statusLabel as enumStatusLabel } from '../../../../../../shared/labels/statusCatalog'
import { useLoginStore } from '../../../../../../shared/stores/login'
import { ElMessageBox } from 'element-plus'
import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import {
  expenseClaimHistory,
  listExpenseClaims,
  returnExpenseClaim,
  submitExpenseClaim,
  updateExpenseClaim,
  withdrawExpenseClaim,
  type ExpenseClaimView,
  type ExpenseDraft,
} from '../../../../services/expenseClaimApi'
import { hasInternalSession } from '../../../../services/identityaccess/sessionScope'

const props = defineProps<{ caseId: string; taskId: string }>()
const client = useQueryClient()
const login = useLoginStore()
const enabled = computed(() => hasInternalSession.value && Boolean(props.caseId))
const context = computed(() => JSON.stringify([props.caseId, props.taskId, login.authorizationKey]))

const claimsQuery = useQuery<ExpenseClaimView[], Error>({
  queryKey: computed(() => ['internal', 'finance', 'expense-claims', props.caseId, login.authorizationKey]),
  queryFn: () => listExpenseClaims(props.caseId),
  enabled,
  retry: false,
})
const panelClaims = computed<ExpenseClaimView[]>(() =>
  (claimsQuery.data.value ?? []).filter((claim: ExpenseClaimView) => claim.taskId === props.taskId))
const draft = reactive<ExpenseDraft>({
  caseId: props.caseId,
  subjectId: '',
  lines: [{ description: '', amount: 0 }],
})
const editing = ref<ExpenseClaimView | null>(null)
const returnReason = ref('')
const error = ref('')
const historyId = ref('')
const historyClaim = computed(() => panelClaims.value.find(claim => claim.id === historyId.value))
const editAllowed = computed(() => panelClaims.value.some(claim => claim.id === editing.value?.id && allows(claim, 'EDIT')))

function allows(claim: ExpenseClaimView | undefined, action: string) {
  return claim?.allowedActions?.includes(action) === true
}

const historyQuery = useQuery({
  queryKey: computed(() => ['internal', 'finance', 'expense-claim-history', historyId.value, login.authorizationKey]),
  queryFn: () => expenseClaimHistory(historyId.value),
  enabled: computed(() => enabled.value && Boolean(historyClaim.value)),
  retry: false,
})

type Operation = { run: (signal: AbortSignal) => Promise<unknown>; controller: AbortController }
const mutation = useMutation(({ run, controller }: Operation) => run(controller.signal), {
  retry: false,
  onSuccess: async (_, { controller }) => {
    if (controller.signal.aborted) return
    error.value = ''
    await Promise.all([
      client.invalidateQueries(['internal', 'finance']),
      client.invalidateQueries(['internal', 'task-flow']),
      client.invalidateQueries(['internal', 'tender']),
    ])
  },
  onError: (cause: unknown, { controller }) => {
    if (controller.signal.aborted) return
    error.value = cause instanceof Error ? cause.message : '办理失败，请刷新后重试。'
  },
})
let pending: AbortController | null = null

watch(context, () => {
  pending?.abort()
  editing.value = null
  historyId.value = ''
  returnReason.value = ''
  error.value = ''
}, { flush: 'sync' })
onScopeDispose(() => pending?.abort())

function run(action: Operation['run']) {
  if (pending && !pending.signal.aborted) return
  const controller = new AbortController()
  pending = controller
  void mutation.mutateAsync({ run: action, controller }).catch(() => {}).finally(() => {
    if (pending === controller) pending = null
  })
}

function openHistory(claim: ExpenseClaimView) {
  if (historyId.value !== claim.id) returnReason.value = ''
  historyId.value = claim.id
}

function editClaim(claim: ExpenseClaimView) {
  editing.value = claim
  Object.assign(draft, {
    caseId: claim.caseId,
    subjectId: claim.subjectId,
    counterpartyKind: claim.counterpartyKind ?? null,
    counterpartyId: claim.counterpartyId ?? null,
    lines: claim.lines.map(line => ({ ...line })),
  })
}

function saveDraft() {
  const claim = editing.value
  if (!claim || !editAllowed.value) return
  run(async signal => {
    await updateExpenseClaim(claim.id, claim.version, draft, signal)
    if (!signal.aborted) editing.value = null
  })
}

function returnSelectedClaim() {
  const claim = historyClaim.value
  const reason = returnReason.value.trim()
  if (!claim || !allows(claim, 'RETURN_FOR_EDIT') || !reason) return
  run(signal => returnExpenseClaim(claim.id, claim.version, reason, signal))
}

async function withdrawClaim(claim: ExpenseClaimView) {
  const initialContext = context.value
  try {
    const result = await ElMessageBox.prompt('撤销原因将保存在报销办理历史中。', '撤销未付申请', {
      inputPlaceholder: '请填写撤销原因',
      inputValidator: (value: string) => Boolean(value?.trim()) || '请填写撤销原因',
      confirmButtonText: '确认撤销',
      cancelButtonText: '取消',
      type: 'warning',
    })
    if (context.value !== initialContext || !panelClaims.value.some(current =>
      current.id === claim.id && current.version === claim.version && allows(current, 'WITHDRAW'))) return
    run(signal => withdrawExpenseClaim(claim.id, claim.version, result.value.trim(), signal))
  } catch (cause) {
    if (context.value === initialContext && cause !== 'cancel' && cause !== 'close') {
      error.value = '无法打开撤销操作，请刷新后重试。'
    }
  }
}

function actionLabel(action: string) {
  return ({
    DRAFT_CREATED: '创建草稿',
    DRAFT_UPDATED: '修改费用说明',
    SUBMITTED: '正式提交',
    RETURNED: '退回修改',
    WITHDRAWN: '撤销未付报销',
    PAYMENT_CONFIRMED: '财务确认支付',
    PAYMENT_CORRECTED: '财务追加更正',
  } as Record<string, string>)[action] ?? '报销办理'
}

function stateLabel(state: string) {
  return enumStatusLabel('bid.expenseClaim', state)
}
</script>

<template>
  <section
    v-if="panelClaims.length"
    class="panel case-expense-claim-panel"
    data-testid="task-expense-claim"
  >
    <header class="case-expense-heading">
      <div>
        <h3>历史报销申请</h3>
      </div>
      <el-tag size="small" type="info">不阻塞一级任务结束</el-tag>
    </header>

    <el-alert v-if="error" :title="error" type="error" :closable="false" />

    <el-table :data="panelClaims" empty-text="暂无报销申请">
      <el-table-column prop="amount" label="申请金额" />
      <el-table-column label="收款对象"><template #default="{ row }">{{ row.recipientNameSnapshot || (row.counterpartyId ? `历史往来 ${row.counterpartyId}` : '当前申请员工') }}</template></el-table-column>
      <el-table-column label="申请状态">
        <template #default="{ row }">{{ stateLabel(row.state) }}</template>
      </el-table-column>
      <el-table-column label="办理">
        <template #default="{ row }">
          <el-button @click="openHistory(row)">办理历史</el-button>
          <el-button v-if="allows(row, 'EDIT')" @click="editClaim(row)">修改申请</el-button>
          <el-button v-if="allows(row, 'SUBMIT')" :disabled="mutation.isLoading.value" @click="run(signal => submitExpenseClaim(row.id, row.version, signal))">正式提交</el-button>
          <el-button v-if="allows(row, 'WITHDRAW')" :disabled="mutation.isLoading.value" @click="withdrawClaim(row)">撤销未付申请</el-button>
        </template>
      </el-table-column>
    </el-table>

    <details v-if="historyClaim" open class="case-expense-history">
      <summary>报销办理历史</summary>
      <div v-if="allows(historyClaim, 'RETURN_FOR_EDIT')" class="case-expense-return">
        <el-input v-model="returnReason" placeholder="填写财务退回原因" />
        <el-button :disabled="mutation.isLoading.value || !returnReason.trim()" @click="returnSelectedClaim">财务退回修改</el-button>
      </div>
      <p v-for="event in historyQuery.data.value || []" :key="event.id">
        {{ event.occurredAt }} · {{ actionLabel(event.action) }} · {{ event.reason || '已保存' }}
      </p>
    </details>

    <el-form v-if="editAllowed" class="case-expense-form" label-position="top">
      <el-alert type="info" :closable="false" title="报销款支付给申请员工本人；员工付款与客户成本责任分别记录，责任确认后建立客户成本应收，结算时只计入一次。" :description="`本申请员工：${editing?.recipientNameSnapshot || '未记录'}`" />
      <el-form-item v-if="editing?.counterpartyId" label="历史收款往来"><el-input :model-value="editing.counterpartyId" readonly /></el-form-item>
      <div v-for="(line, index) in draft.lines" :key="index" class="case-expense-line">
        <el-input v-model="line.description" placeholder="费用说明" />
        <el-input-number v-model="line.amount" :min="0.01" :precision="2" />
        <el-button v-if="draft.lines.length > 1" @click="draft.lines.splice(index, 1)">移除此项</el-button>
      </div>
      <div class="case-expense-actions button-group">
        <el-button @click="draft.lines.push({ description: '', amount: 0 })">增加费用项</el-button>
        <el-button type="primary" :loading="mutation.isLoading.value" @click="saveDraft">保存草稿</el-button>
      </div>
    </el-form>
  </section>
</template>

<style scoped lang="scss" src="./CaseExpenseClaimPanel.scss"></style>
