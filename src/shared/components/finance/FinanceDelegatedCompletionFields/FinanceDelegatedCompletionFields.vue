<script setup lang="ts">
import './FinanceDelegatedCompletionFields.scss'

defineProps<{ kind?: 'PAYMENT' | 'INCOME'; applicantConfirms?: boolean; invoiceMode?: string | null }>()
</script>

<template>
  <div class="finance-delegated-completion">
    <el-alert v-if="applicantConfirms" title="请核实受托方的收款凭证及到账结果。原申请人确认后建立正式往来并推进关联任务。" type="info" :closable="false" show-icon />
    <el-alert v-else :title="kind === 'INCOME' ? '请核实受托方的收款凭证及到账结果。财务确认后建立正式往来并推进关联任务，本方不登记银行收入。' : invoiceMode === 'PAID_BEFORE_INVOICE' ? '请根据受托方的付款完成通知确认委托履行。确认后进入待补票，票据审核通过后建立正式往来，本方不登记银行支出。' : '请根据受托方的付款完成通知确认委托履行。确认成功后建立正式往来，本方不登记银行支出。'" type="info" :closable="false" show-icon />
  </div>
</template>
