<script setup lang="ts">
import type { TaskOverviewDisplay } from '../../../types/tasks/TaskDisplayTypes'
withDefaults(defineProps<TaskOverviewDisplay>(), { progressLabel: '任务进度' })
</script>

<template>
  <section class="case-detail-overview panel" data-testid="shared-task-overview">
    <div class="case-detail-overview-top">
      <div>
        <div class="case-detail-code">{{ code }}</div>
        <h2>{{ title }}</h2>
        <p><el-tag size="small" :type="statusTone">{{ statusLabel }}</el-tag></p>
      </div>
      <div v-if="$slots.responsible" class="case-overview-responsible" data-testid="task-overview-responsible"><slot name="responsible" /></div>
      <div v-if="$slots.outcome" class="case-overview-outcome" data-testid="task-overview-outcome"><slot name="outcome" /></div>
      <div class="case-overview-progress">
        <span>{{ progressLabel }}</span>
        <strong>{{ progress }}<small>%</small></strong>
        <el-progress :percentage="progress" :stroke-width="6" :show-text="false" />
      </div>
    </div>
    <div v-if="metrics.length" class="case-detail-metrics">
      <div v-for="metric in metrics" :key="metric.label"><span>{{ metric.label }}</span><strong>{{ metric.value }}</strong></div>
    </div>
  </section>
</template>

<style scoped lang="scss" src="./TaskOverview.scss"></style>
