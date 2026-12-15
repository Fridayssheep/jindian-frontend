<script setup lang="ts">
import { createUuid } from '../../../../../shared/createUuid'
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import ResourceState from '../../../../../shared/components/ResourceState/ResourceState.vue'
import { financeWorkflowDisplayStatus, statusLabel } from '../../../../../shared/labels/statusCatalog'
import { useLoginStore } from '../../../../../shared/stores/login'
import { completeOperationsPayment, getOperationsDocumentEvidence, getOperationsPayment, isOperationsBondPayment, type CompleteOperationsPayment, type OperationsPayment } from '../../../services/operationsApi'
import { operationsKeys, operationsQueryOptions } from '../../../services/operationsQueries'

const props = defineProps<{ paymentId: string; projectId: string; taskId: string }>()
const emit = defineEmits<{ close: [] }>()
const login = useLoginStore(), client = useQueryClient()
const visible = ref(true)
// 不确定的网络结果重试时保留同一请求键；金额、主体和账户不由完成命令覆盖。
const completionKey = createUuid()
const payment = useQuery<OperationsPayment, Error>({ queryKey: computed(() => operationsKeys.payment(login.authorizationKey, props.paymentId)),
  queryFn: () => getOperationsPayment(props.paymentId), ...operationsQueryOptions, staleTime: 0 })
const matching = computed(() => Boolean(payment.data.value && isOperationsBondPayment(payment.data.value, props.projectId, props.taskId)))
const row = computed<OperationsPayment | undefined>(() => matching.value && !payment.error.value ? payment.data.value : undefined)
const documentEvidence = useQuery({ queryKey: computed(() => [...operationsKeys.payment(login.authorizationKey, props.paymentId), 'document-evidence', row.value?.version]),
  queryFn: () => getOperationsDocumentEvidence(props.paymentId), enabled: matching, ...operationsQueryOptions, staleTime: 0 })
const evidenceReady = computed(() => !documentEvidence.isFetching.value && !documentEvidence.error.value)
const canComplete = computed(() => Boolean(row.value?.allowedActions.includes('EXTERNAL_PAYMENT_COMPLETE')))
const confirm = useMutation(async (input: CompleteOperationsPayment & { scope: string }) => {
  const latest = await getOperationsPayment(input.id)
  if (login.authorizationKey !== input.scope) throw new Error('登录授权已变化，请重新打开申请。')
  if (!isOperationsBondPayment(latest, props.projectId, props.taskId)) throw new Error('申请来源与当前监理任务不一致，请重新打开申请。')
  if (latest.version !== input.version) throw new Error('申请版本已变化，请核对刷新后的申请再确认。')
  if (!latest.allowedActions.includes('EXTERNAL_PAYMENT_COMPLETE')) throw new Error('当前申请不允许确认代付，请核对负责人及办理状态。')
  return completeOperationsPayment({ id: input.id, version: input.version, completionKey: input.completionKey })
}, {
  retry: false,
  onSuccess: (result, input) => {
    if (login.authorizationKey !== input.scope) return
    client.setQueryData(operationsKeys.payment(input.scope, input.id), result)
    void client.invalidateQueries(operationsKeys.all(input.scope))
    ElMessage.success('品牌代付完成已由后端确认。')
    visible.value = false
  },
  onError: (_error, input) => {
    if (login.authorizationKey === input.scope) void client.invalidateQueries(operationsKeys.payment(input.scope, input.id))
  },
})
const message = (error: unknown) => error instanceof Error ? error.message : ''
function submit() {
  if (!visible.value || !row.value || !canComplete.value || !evidenceReady.value || confirm.isLoading.value || payment.isFetching.value) return
  confirm.mutate({ id: row.value.id, version: row.value.version, completionKey, scope: login.authorizationKey })
}
</script>
<template>
  <el-dialog v-model="visible" title="品牌代付申请" width="min(760px, 94vw)" :close-on-click-modal="true" @closed="emit('close')">
    <div>
    <ResourceState :loading="payment.isLoading.value" :error="message(payment.error.value)" @retry="payment.refetch.value()">
      <el-alert v-if="payment.data.value && !matching" title="申请来源与当前任务不一致，无法办理。" type="error" :closable="false" />
      <template v-if="row">
        <el-descriptions :column="1">
          <el-descriptions-item label="代付品牌">{{ row.counterpartyName || '名称未提供' }}</el-descriptions-item>
          <el-descriptions-item label="申请人">{{ row.applicantName || '姓名未提供' }}</el-descriptions-item>
          <el-descriptions-item label="申请金额">{{ row.requestedAmount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }} 元</el-descriptions-item>
          <el-descriptions-item label="状态">{{ statusLabel('finance.payment', financeWorkflowDisplayStatus(row.status, row.executionRole)) }}</el-descriptions-item>
          <el-descriptions-item label="登记账户">{{ [row.accountName, row.bankName, row.maskedAccountNumber].filter(Boolean).join(' · ') || '未提供账户摘要' }}</el-descriptions-item>
        </el-descriptions>
        <h3>申请附件</h3>
        <ResourceState :loading="documentEvidence.isLoading.value" :error="message(documentEvidence.error.value)" @retry="documentEvidence.refetch.value()">
          <p v-if="!documentEvidence.isFetching.value && !documentEvidence.data.value?.length">该申请暂无附件。</p>
          <ul v-else class="operations-attachments" aria-label="文件柜版本凭证"><li v-for="file in documentEvidence.data.value" :key="file.attachmentId"><a :href="file.contentUrl" :download="file.originalFilename">{{ file.originalFilename }}</a></li></ul>
        </ResourceState>
        <template v-if="canComplete">
          <el-alert title="请核实实际品牌代付事实后确认。确认后由系统记录办理结果，运营不登记本方银行流水。" type="warning" :closable="false" />
        </template>
        <p v-else role="status">当前申请没有确认代付的允许动作，请核对当前负责人和办理进度。</p>
      </template>
    </ResourceState>
    <el-alert v-if="confirm.error.value" :title="message(confirm.error.value)" type="error" :closable="false" />
    </div>
    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
      <el-button v-if="canComplete" type="primary" :loading="confirm.isLoading.value" :disabled="payment.isFetching.value || !evidenceReady" @click="submit">确认品牌代付完成</el-button>
    </template>
  </el-dialog>
</template>
<style scoped lang="scss" src="./OperationsPaymentDetails.scss"></style>
