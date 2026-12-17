<script setup lang="ts">
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import TableRowActions from '../../../../shared/components/TableRowActions/TableRowActions.vue'
import { computed, ref, unref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { ElMessage } from 'element-plus'
import { bindTaskFinanceRegistration, listTaskFinanceBindingCandidates } from '../../services/finance/registrations'
import { getInternalTaskFinanceContext, taskFinanceQueryKey } from '../../services/finance/taskContext'
import type { InternalFinanceWorkflow, InternalTaskFinanceContext } from '../../services/finance/types'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'
import { hasInternalSession } from '../../services/identityaccess/sessionScope'
import { statusLabel } from '../../../../shared/labels/statusCatalog'
import { financeResponsibilityNames } from '../../../../shared/mappings/financePartyPresentation'
import { entrustmentStatusLabel } from '../../../../shared/mappings/FinanceEntrustmentStatus'
const props = defineProps<{ taskId: string; showEdit?: boolean; bindingKind?: 'INCOME' | 'PAYMENT' }>()
const context = useQuery<InternalTaskFinanceContext, Error>({ queryKey: computed(() => taskFinanceQueryKey('task-context', props.taskId)), queryFn: () => getInternalTaskFinanceContext(props.taskId), enabled: computed(() => hasInternalSession.value && !!props.taskId), retry: false })
const records = computed<InternalTaskFinanceContext['records']>(() => context.data.value?.records ?? [])
const hasRecordedEntrustment = computed(() => records.value.some(row => typeof row.details?.entrusted === 'boolean'))
const client = useQueryClient()
const bindingOpen = ref(false)
const selectedRecordId = ref('')
const bindingError = ref('')
const bindingLabel = computed(() => props.bindingKind === 'PAYMENT' ? '请款' : '收款')
const candidateQuery = useQuery<InternalFinanceWorkflow[], Error>({
  queryKey: computed(() => ['internal', 'finance', 'task-binding-candidates', props.taskId, props.bindingKind, internalAuthorizationKey()]),
  queryFn: () => props.bindingKind ? listTaskFinanceBindingCandidates(props.bindingKind, props.taskId) : Promise.resolve([]),
  enabled: computed(() => hasInternalSession.value && bindingOpen.value && !!props.bindingKind),
  staleTime: 0,
  retry: false,
})
const candidates = computed<InternalFinanceWorkflow[]>(() => candidateQuery.data.value ?? [])
const selectedRecord = computed(() => candidates.value.find(record => record.id === selectedRecordId.value))
const bind = useMutation(
  (input: { taskId: string; kind: 'INCOME' | 'PAYMENT'; record: InternalFinanceWorkflow }) =>
    bindTaskFinanceRegistration(input.kind, input.record.id, input.taskId, input.record.version),
  { retry: false },
)
watch(() => [props.taskId, props.bindingKind, internalAuthorizationKey()], () => { bindingOpen.value = false })

function openBinding() {
  selectedRecordId.value = ''
  bindingError.value = ''
  bindingOpen.value = true
}

function retryCandidates() {
  void unref(candidateQuery.refetch)()
}

function candidateLabel(record: InternalFinanceWorkflow): string {
  const number = record.details?.applicationNumber || record.details?.receiptNumber || '登记编号待生成'
  const status = statusLabel(record.kind === 'PAYMENT' ? 'finance.payment' : 'finance.income', record.status)
  const amount = Number(record.requestedAmount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${number} · ${status} · ${amount} 元 · ${financeResponsibilityNames(record.partyDisplay)}`
}

async function bindSelected() {
  if (!selectedRecord.value || !props.bindingKind || bind.isLoading.value || candidateQuery.isFetching.value) return
  bindingError.value = ''
  try {
    await bind.mutateAsync({ taskId: props.taskId, kind: props.bindingKind, record: selectedRecord.value })
  } catch (error) {
    bindingError.value = error instanceof Error ? error.message : '绑定失败，请刷新后重试。'
    selectedRecordId.value = ''
    await client.invalidateQueries(['internal', 'finance', 'task-binding-candidates', props.taskId])
    return
  }
  bindingOpen.value = false
  ElMessage.success('财务登记已绑定到当前任务。')
  await client.invalidateQueries(['internal', 'finance'])
}
</script>
<template>
  <ActionButton v-if="props.bindingKind" @click="openBinding">绑定已有{{ bindingLabel }}</ActionButton>
  <el-dialog v-if="props.bindingKind" v-model="bindingOpen" :title="`绑定已有${bindingLabel}`" width="min(640px, 92vw)" append-to-body :close-on-click-modal="!bind.isLoading.value" :close-on-press-escape="!bind.isLoading.value" :show-close="!bind.isLoading.value">
    <el-alert v-if="bindingError || candidateQuery.error.value" type="error" :title="bindingError || candidateQuery.error.value?.message || '登记读取失败'" :closable="false" show-icon />
    <el-skeleton v-if="candidateQuery.isFetching.value && !candidates.length" :rows="2" animated />
    <el-empty v-else-if="!candidateQuery.error.value && !candidates.length" :description="`当前没有可绑定的${bindingLabel}登记`" :image-size="56" />
    <el-form v-else-if="candidates.length" label-position="top">
      <el-form-item :label="`${bindingLabel}登记`" required>
        <el-select v-model="selectedRecordId" filterable :placeholder="`选择同一投标任务下的${bindingLabel}登记`" :disabled="bind.isLoading.value || candidateQuery.isFetching.value">
          <el-option v-for="record in candidates" :key="record.id" :label="candidateLabel(record)" :value="record.id" />
        </el-select>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button v-if="candidateQuery.error.value" @click="retryCandidates">重新读取</el-button>
      <el-button :disabled="bind.isLoading.value" @click="bindingOpen = false">取消</el-button>
      <el-button type="primary" :loading="bind.isLoading.value" :disabled="!selectedRecord || candidateQuery.isFetching.value || !!candidateQuery.error.value" @click="bindSelected">确认绑定</el-button>
    </template>
  </el-dialog>
  <el-alert v-if="context.error.value" type="error" title="已绑定记录读取失败，请刷新任务后重试" :closable="false" />
  <el-table v-else-if="records.length" :data="records" aria-label="当前任务已关联登记">
    <el-table-column label="已关联登记"><template #default="{ row }">{{ row.details?.receiptNumber || row.details?.applicationNumber || row.id }}</template></el-table-column>
    <el-table-column label="方向"><template #default="{ row }">{{ row.kind === 'PAYMENT' ? '请款' : '收款' }}</template></el-table-column>
    <el-table-column label="责任对方"><template #default="{ row }">{{ financeResponsibilityNames(row.partyDisplay) }}</template></el-table-column>
    <el-table-column v-if="hasRecordedEntrustment" label="本笔是否委托"><template #default="{ row }">{{ entrustmentStatusLabel(row.details?.entrusted) }}</template></el-table-column>
    <el-table-column prop="requestedAmount" label="申请金额（元）" />
    <el-table-column label="状态"><template #default="{ row }">{{ statusLabel(row.kind === 'INCOME' ? 'finance.income' : 'finance.payment', row.status) }}</template></el-table-column>
    <el-table-column label="操作" width="110">
      <template #default="{ row }">
        <router-link v-slot="{ href, navigate }" custom :to="{ path: row.kind === 'PAYMENT' ? '/finance/payment-requests' : '/finance/income-registrations', query: { record: row.id, action: showEdit && row.allowedActions?.includes('EDIT') ? 'edit' : 'view' } }">
          <TableRowActions><ActionButton tag="a" :href="href" @click="navigate">{{ showEdit && row.allowedActions?.includes('EDIT') ? '修改登记' : '查看登记' }}</ActionButton></TableRowActions>
        </router-link>
      </template>
    </el-table-column>
  </el-table>
</template>
