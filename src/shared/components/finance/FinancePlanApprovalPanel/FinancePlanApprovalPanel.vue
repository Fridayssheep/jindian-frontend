<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { financeCompletion, type FinancePlanRecord, type FinancePlanAction, type FinanceDemoRole } from '../../../services/finance/financePlanLifecycle'
import { statusLabel } from '../../../labels/statusCatalog'
const props = defineProps<{ record: FinancePlanRecord; role: FinanceDemoRole; loading?: boolean; error?: string }>()
const emit = defineEmits<{ role: [value: FinanceDemoRole]; command: [value: { action: FinancePlanAction; note: string }] }>()
const note = ref('')
watch(() => props.record.status, () => { note.value = '' })
const definition = computed(() => props.record.mode === 'DELEGATED_PAYMENT' && props.record.completionAuthority === 'TASK_OWNER'
  ? { ...financeCompletion.DELEGATED_PAYMENT, label: '当前任务负责人确认委托完成' } : financeCompletion[props.record.mode])
const displayStatus = computed(() => props.record.status === 'AWAITING_PAYMENT' && props.record.mode === 'DELEGATED_PAYMENT'
  ? props.record.completionAuthority === 'TASK_OWNER' ? 'AWAITING_TASK_OWNER' : 'AWAITING_EXTERNAL_PAYMENT' : props.record.status)
const labels: Partial<Record<FinancePlanAction, string>> = { SUBMIT: '提交主管审核', APPROVE: '主管审核通过', RETURN: '退回补充' }
</script>
<template>
  <section class="finance-plan-approval" data-testid="finance-plan-approval">
    <p>合成案例演练；职责切换只影响本页演练，不改变真实登录权限。</p>
    <label>演练职责<select :value="role" :disabled="loading" aria-label="演练职责" @change="emit('role', ($event.target as HTMLSelectElement).value as FinanceDemoRole)"><option value="STAFF">{{ record.completionAuthority === 'TASK_OWNER' && record.status === 'AWAITING_PAYMENT' ? '当前任务负责人' : '原发起人' }}</option><option value="SUPERVISOR">主管</option><option value="FINANCE">财务</option></select></label>
    <p>当前节点：<strong>{{ statusLabel('finance.plan', displayStatus) }}</strong></p>
    <p>{{ record.purpose === 'CLEAR_EXISTING' ? '本次只处理原往来，不重复建立新往来。' : '审核过程中仅保留计划；责任确认成功后一次建立正式往来。' }}</p>
    <p>{{ definition.label }}；{{ record.mode === 'DELEGATED_PAYMENT' || record.mode === 'EXTERNAL_RECEIPT' || record.mode === 'OFFSET' ? '本方不新增银行收付。' : '只记录本方实际收付。' }}</p>
    <label>{{ definition.evidence }}<textarea v-model="note" aria-label="财务确认依据" maxlength="2000" :disabled="loading" /></label>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="finance-plan-actions"><el-button v-for="action in record.allowedActions" :key="action" :loading="loading" :type="action === 'RETURN' ? 'default' : 'primary'" @click="emit('command', { action, note })">{{ action === 'SUBMIT' && record.mode === 'OFFSET' ? '提交抵账核对' : labels[action] || definition.label }}</el-button></div>
    <p v-if="!record.allowedActions.length">当前职责没有可办理动作，请按本方流程继续。</p>
  </section>
</template>
<style scoped lang="scss" src="./FinancePlanApprovalPanel.scss"></style>
