<script setup lang="ts">
import type { BidSettlementFlow } from '../../../services/settlementWorkflowAdapter'
import { computed } from 'vue'
import TenderTaskDetail from '../TenderTaskDetail/TenderTaskDetail.vue'
import DetailDrawer from '../../../../../shared/components/DetailDrawer/DetailDrawer.vue'

type TaskDetailTab = 'details' | 'operations' | 'complete' | 'review'
const taskTabLabels: Record<TaskDetailTab, string> = { details: '详情', operations: '调整与特殊处理', complete: '完成', review: '审核' }
const props = defineProps<{ settlementFlow?: BidSettlementFlow; modelValue: boolean; taskId: string; initialTab: TaskDetailTab; focused?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const drawerTitle = computed(() => `二级任务 · ${taskTabLabels[props.initialTab]}`)
</script>

<template>
  <el-dialog
    v-if="props.initialTab === 'operations' || props.initialTab === 'complete' || props.initialTab === 'review'"
    :class="{ 'task-operation-dialog': props.initialTab === 'operations', 'task-completion-dialog': props.initialTab === 'complete', 'task-review-dialog': props.initialTab === 'review' }"
    :model-value="props.modelValue"
    :title="drawerTitle"
    :width="props.initialTab === 'review' || props.initialTab === 'complete' ? 'min(1440px, 96vw)' : 'min(700px, 94vw)'"
    align-center
    destroy-on-close
    :close-on-click-modal="true"
    @close="emit('update:modelValue', false)"
  >
    <TenderTaskDetail :settlement-flow="props.settlementFlow"
      v-if="props.taskId"
      :task-id="props.taskId"
      :initial-tab="props.initialTab"
      :focused="props.focused"
      :operations-only="props.initialTab === 'operations' || props.initialTab === 'complete'"
      :review-only="props.initialTab === 'review'"
      embedded
      @close="emit('update:modelValue', false)"
    />
    <el-empty v-else description="请选择二级任务" />
  </el-dialog>
  <DetailDrawer v-else :model-value="props.modelValue" :title="drawerTitle" destroy-on-close @update:model-value="emit('update:modelValue', false)">
    <TenderTaskDetail :settlement-flow="props.settlementFlow" v-if="props.taskId" :task-id="props.taskId" :initial-tab="props.initialTab" :focused="props.focused" embedded @close="emit('update:modelValue', false)" />
    <el-empty v-else description="请选择二级任务" />
  </DetailDrawer>
</template>

<style scoped lang="scss" src="./TenderTaskDrawer.scss"></style>
