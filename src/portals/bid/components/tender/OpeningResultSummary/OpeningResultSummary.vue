<script setup lang="ts">
import { computed, useId } from 'vue'
import type { InternalTenderCaseResultRevision } from '../../../services/task/tenderTaskTypes'

const props = defineProps<{ result: InternalTenderCaseResultRevision }>()
const headingId = useId()
const formattedAwardAmount = computed(() => props.result.awardAmount == null
  ? '—'
  : `${props.result.awardAmount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 元`)
</script>

<template>
  <section class="opening-result-summary" :aria-labelledby="headingId">
    <header class="opening-result-summary__heading">
      <h3 :id="headingId">已确认开标结果</h3>
      <el-tag size="small" :type="result.awarded ? 'success' : 'info'">{{ result.awarded ? '中标' : '未中标' }}</el-tag>
      <span>第 {{ result.resultVersion }} 版</span>
    </header>
    <dl v-if="result.awarded || result.resultNote?.trim()" class="opening-result-summary__fields">
      <template v-if="result.awarded">
        <div><dt>中标金额</dt><dd>{{ formattedAwardAmount }}</dd></div>
        <div><dt>实施部门</dt><dd>{{ result.implementationDepartmentId?.trim() || '—' }}</dd></div>
        <div><dt>监理总监</dt><dd>{{ result.supervisionDirector?.trim() || '—' }}</dd></div>
        <div><dt>拟派监理</dt><dd>{{ result.proposedSupervisors?.trim() || '—' }}</dd></div>
        <div class="opening-result-summary__wide"><dt>金额文字描述</dt><dd>{{ result.awardAmountText?.trim() || '—' }}</dd></div>
      </template>
      <div v-if="result.resultNote?.trim()" class="opening-result-summary__wide"><dt>结果说明</dt><dd>{{ result.resultNote }}</dd></div>
    </dl>
  </section>
</template>

<style scoped lang="scss" src="./OpeningResultSummary.scss"></style>
