<script setup lang="ts">
import type { FinanceApplicationInfo } from '../../../types/finance/FinanceApplicationInfo'
defineProps<{ info: FinanceApplicationInfo }>()
</script>

<template>
  <div class="finance-info-summary" aria-label="申请信息">
    <div><span>申请日期</span><strong>{{ info.applicationDate || '保存时系统记录' }}</strong></div>
    <div><span>申请人员</span><strong>{{ info.applicantName || '姓名未记录' }}</strong></div>
    <div><span>{{ info.organizationLabel }}</span><strong>{{ info.organizationName || '—' }}</strong></div>
    <div v-if="info.registrationNumber"><span>{{ info.registrationNumberLabel || '登记编号' }}</span><strong>{{ info.registrationNumber }}</strong></div>
  </div>
</template>

<style scoped lang="scss" src="./FinanceApplicationSummary.scss"></style>
