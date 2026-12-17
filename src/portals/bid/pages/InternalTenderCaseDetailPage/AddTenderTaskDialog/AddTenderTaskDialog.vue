<script setup lang="ts">
import { createUuid } from '../../../../../shared/createUuid'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { internalAuthorizationKey, isRetiredTenderTaskType } from '../../../services/internalTenderQueries'
import { computed, reactive, ref, unref, watch } from 'vue'
import { useMutation, useQuery } from 'vue-query'
import { ElMessage } from 'element-plus'
import { hasInternalSession } from '../../../services/identityaccess/sessionScope'
import type { InternalBondRefundCreation, InternalCaseTaskCreationOptions, InternalTaskCreationOption } from '../../../services/task/tenderTaskTypes'
import { createExpenseReimbursementTask } from '../../../services/expenseClaimApi'
import { createGeneralTenderTask } from '../../../services/generalTenderTaskApi'
import { addCommissionCollectionTask, addBondPaymentTask, addBondRefundTask, getBondRefundCreation, getCaseTaskCreationOptions } from '../../../services/task/creation'

const props = defineProps<{ modelValue: boolean; caseId: string; awaitingOpeningConfirmation: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; created: [taskId: string, taskType: string] }>()
const dialogVisible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})
const form = reactive({ taskName: '', taskGoal: '', attachmentRequired: false, requiredTask: true, financeRequirement: 'NONE' as 'NONE' | 'INCOME' | 'PAYMENT', financeScenarioCode: '' as '' | 'BID_SERVICE_FEE_ADVANCE', financeRelationshipRouteCode: '' as const })
const selectedTaskType = ref('')
const bondRouteCode = ref('DEPARTMENT_PAYS')
const originalPaymentEventId = ref('')
const bondSources = useQuery<InternalBondRefundCreation, Error>({
  queryKey: computed(() => ['internal', 'tender', 'bond-refund-creation', props.caseId, internalAuthorizationKey()]),
  queryFn: () => getBondRefundCreation(props.caseId),
  enabled: computed(() => props.modelValue && hasInternalSession.value && Boolean(props.caseId)
    && selectedTaskType.value === 'BOND_REFUND' && !props.awaitingOpeningConfirmation),
  retry: false,
})
const bondCandidates = computed<InternalBondRefundCreation['candidates']>(() => bondSources.data.value?.candidates ?? [])
const paymentDate = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeZone: 'Asia/Shanghai' })
const bondSourceReady = computed(() => !props.awaitingOpeningConfirmation && !bondSources.isFetching.value
  && !bondSources.error.value && !bondSources.data.value?.blockedReason
  && bondCandidates.value.some(candidate => candidate.paymentEventId === originalPaymentEventId.value))
const errorMessage = ref('')
const taskRequestKey = ref(createUuid())
const optionsQuery = useQuery<InternalCaseTaskCreationOptions, Error>({
  queryKey: computed(() => ['internal', 'tender', 'task-creation-options', props.caseId, internalAuthorizationKey()]),
  queryFn: () => getCaseTaskCreationOptions(props.caseId),
  enabled: computed(() => props.modelValue && hasInternalSession.value && Boolean(props.caseId)),
  retry: false,
})
const options = computed<InternalTaskCreationOption[]>(() => (optionsQuery.data.value?.options ?? []).filter((option: InternalTaskCreationOption) => !isRetiredTenderTaskType(option.taskType)))
const selectedOption = computed(() => options.value.find((option: InternalTaskCreationOption) => option.taskType === selectedTaskType.value))
watch(selectedTaskType, type => {
  form.taskName = type === 'GENERAL' ? '' : selectedOption.value?.taskName ?? ''
  originalPaymentEventId.value = ''
})
const canCreate = computed(() => Boolean(selectedOption.value && form.taskName.trim()
  && (selectedTaskType.value !== 'GENERAL' || form.taskGoal.trim())
  && (selectedTaskType.value !== 'BOND_REFUND' || bondSourceReady.value)))
const createMutation = useMutation(async () => {
  if (!selectedOption.value) throw new Error('请选择当前模板允许新增的任务类型')
  const taskName = form.taskName.trim()
  if (selectedTaskType.value === 'EXPENSE_REIMBURSEMENT') return createExpenseReimbursementTask(props.caseId, taskRequestKey.value, taskName)
  if (selectedTaskType.value === 'COMMISSION_COLLECTION') return addCommissionCollectionTask(props.caseId, taskRequestKey.value, taskName)
  if (selectedTaskType.value === 'BOND_PAYMENT') return addBondPaymentTask(props.caseId, taskRequestKey.value, bondRouteCode.value, taskName)
  if (selectedTaskType.value === 'BOND_REFUND') {
    if (!originalPaymentEventId.value) throw new Error('请选择本次回收对应的原保证金支付')
    return addBondRefundTask(props.caseId, taskRequestKey.value, originalPaymentEventId.value, taskName)
  }
  if (selectedTaskType.value === 'GENERAL') return createGeneralTenderTask(props.caseId, { ...form, taskName })
  throw new Error('当前模板没有配置该任务类型的新增流程')
}, {
  retry: false,
  onSuccess: result => {
    ElMessage.success(selectedTaskType.value === 'EXPENSE_REIMBURSEMENT'
      ? '业务成本报销二级任务已创建，请先分配执行人。'
      : `“${form.taskName.trim()}”已创建，可在二级任务列表中分配执行人和安排时间。`)
    emit('created', result.taskId, selectedTaskType.value)
    emit('update:modelValue', false)
  },
})

watch(() => props.modelValue, open => {
  if (!open) return
  taskRequestKey.value = createUuid()
  selectedTaskType.value = ''
  Object.assign(form, { taskName: '', taskGoal: '', attachmentRequired: false, requiredTask: true, financeRequirement: 'NONE', financeScenarioCode: '', financeRelationshipRouteCode: '' })
  bondRouteCode.value = 'DEPARTMENT_PAYS'
  originalPaymentEventId.value = ''
  errorMessage.value = ''
  void unref(optionsQuery.refetch)()
})

function close() {
  emit('update:modelValue', false)
}
watch(() => form.financeRequirement, requirement => {
  form.financeScenarioCode = requirement === 'INCOME' ? 'BID_SERVICE_FEE_ADVANCE' : ''
})
async function submit() {
  if (createMutation.isLoading.value || !canCreate.value) return
  errorMessage.value = ''
  try { await createMutation.mutateAsync() }
  catch (error) { errorMessage.value = error instanceof Error ? error.message : '任务创建失败，请刷新后重试。' }
}
</script>

<template>
  <el-dialog v-model="dialogVisible" title="新增二级任务" width="min(720px, 94vw)" :close-on-click-modal="!createMutation.isLoading.value" :close-on-press-escape="!createMutation.isLoading.value" :show-close="!createMutation.isLoading.value" destroy-on-close @close="close">
    <el-alert v-if="errorMessage" type="error" :title="errorMessage" :closable="false" show-icon />
    <el-alert v-if="optionsQuery.error.value" type="error" :title="optionsQuery.error.value.message || '读取模板新增规则失败'" :closable="false" show-icon />
    <el-form class="add-tender-task-form" label-position="top" :disabled="createMutation.isLoading.value">
      <el-form-item label="任务类型" required>
        <el-select v-model="selectedTaskType" :loading="optionsQuery.isFetching.value" placeholder="选择模板允许新增的任务类型">
          <el-option v-for="option in options" :key="option.taskType" :label="option.taskName" :value="option.taskType">
            <span>{{ option.taskName }}</span>
            <span class="task-option-meta">默认 {{ option.defaultInstanceCount }} 项 · 已有 {{ option.existingDefaultInstanceCount + option.additionalInstanceCount }} 项（追加 {{ option.additionalInstanceCount }}）</span>
          </el-option>
        </el-select>
      </el-form-item>
      <el-form-item v-if="selectedOption" label="任务名称" required>
        <el-input v-model="form.taskName" maxlength="300" show-word-limit placeholder="填写任务名称" />
      </el-form-item>
      <el-empty v-if="!optionsQuery.isFetching.value && !optionsQuery.error.value && !options.length" description="当前案卷没有可追加的任务类型" :image-size="60" />

      <template v-if="selectedTaskType === 'GENERAL'">
        <el-form-item label="是否必须完成"><el-switch v-model="form.requiredTask" /></el-form-item>
        <el-form-item label="任务目标" required><el-input v-model="form.taskGoal" type="textarea" :rows="3" maxlength="2000" show-word-limit placeholder="说明需要完成的工作" /></el-form-item>
        <el-form-item label="财务要求"><el-select v-model="form.financeRequirement"><el-option label="普通任务" value="NONE" /><el-option label="需要收款" value="INCOME" /><el-option label="需要付款" value="PAYMENT" /></el-select></el-form-item>
        <p v-if="form.financeRequirement !== 'NONE'">分配执行人后，可在任务办理区新建或绑定对应登记。</p>
        <el-form-item v-if="form.financeRequirement === 'INCOME'" label="收款业务"><el-input model-value="提前收取服务费" readonly /><small>预收最终服务费，结算时按对应方式抵扣已收部分。</small></el-form-item>
        <p v-else-if="form.financeRequirement === 'PAYMENT'">财务科目、付款对象和委托方式在请款登记时填写。</p>
      </template>
      <template v-else-if="selectedTaskType === 'BOND_PAYMENT'">
        <el-form-item label="付款责任路线" required><el-select v-model="bondRouteCode"><el-option label="本部门承担" value="DEPARTMENT_PAYS" /><el-option label="承揽品牌承担" value="AGENT_PAYS" /></el-select></el-form-item>
        <el-alert type="info" title="本任务办理一批保证金或保函费，来源金额可带入请款，申请金额由经办按本批实际金额填写。" :closable="false" />
      </template>
      <template v-else-if="selectedTaskType === 'BOND_REFUND'">
        <el-alert v-if="props.awaitingOpeningConfirmation" type="warning" title="请先确认开标结果，再追加保证金回收任务。" :closable="false" />
        <el-alert v-else-if="bondSources.isFetching.value" type="info" title="正在读取原保证金支付。" :closable="false" />
        <el-alert v-else-if="bondSources.error.value" type="error" :title="bondSources.error.value.message || '原保证金支付读取失败，请重试。'" :closable="false">
          <ActionButton @click="unref(bondSources.refetch)()">重新读取</ActionButton>
        </el-alert>
        <el-alert v-else-if="bondSources.data.value?.blockedReason" type="warning" :title="bondSources.data.value.blockedReason" :closable="false" />
        <el-alert v-else-if="!bondCandidates.length" type="info" title="当前案卷暂无可回收的原保证金支付。" :closable="false" />
        <el-form-item v-else label="原保证金支付" required>
          <el-select v-model="originalPaymentEventId" placeholder="选择本次回收对应的原保证金支付">
            <el-option v-for="source in bondCandidates" :key="source.paymentEventId" :value="source.paymentEventId"
              :label="`${paymentDate.format(new Date(source.paidAt))} · 剩余可退 ${source.outstandingPrincipal} 元 · ${source.paymentEventId}`" />
          </el-select>
        </el-form-item>
      </template>
      <template v-else-if="selectedTaskType === 'EXPENSE_REIMBURSEMENT'">
        <el-alert type="info" title="创建二级任务后，请先分配执行人，再登记报销单。提交申请不建往来，达到责任确认终点后建立客户成本应收。" :closable="false" show-icon />
      </template>
    </el-form>
    <template #footer>
      <el-button :disabled="createMutation.isLoading.value" @click="close">取消</el-button>
      <el-button type="primary" :loading="createMutation.isLoading.value" :disabled="!canCreate" @click="submit">创建任务</el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss" src="./AddTenderTaskDialog.scss"></style>
