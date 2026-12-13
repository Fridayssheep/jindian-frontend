<script setup lang="ts">
export interface TaskNodeSummaryRow {
  id: string
  code: string
  name: string
  statusLabel: string
}

const props = withDefaults(defineProps<{
  rows: TaskNodeSummaryRow[]
  layout: 'detail' | 'progress'
  emptyText?: string
}>(), {
  emptyText: '暂无任务。',
})
</script>

<template>
  <div class="task-node-summary-table" data-testid="task-node-summary-table">
    <el-table :data="props.rows" row-key="id" :max-height="props.layout === 'progress' ? 250 : undefined" :empty-text="props.emptyText">
      <template v-if="props.layout === 'detail'">
        <el-table-column prop="code" label="任务编号" min-width="160" />
        <el-table-column label="任务名称" min-width="180">
          <template #default="{ row }">
            <slot name="name" :row="row">{{ row.name }}</slot>
          </template>
        </el-table-column>
        <el-table-column prop="statusLabel" label="任务状态" min-width="140" />
      </template>
      <template v-else>
        <el-table-column label="节点" min-width="180">
          <template #default="{ row }">
            <slot name="name" :row="row">{{ row.name }}</slot>
          </template>
        </el-table-column>
        <el-table-column prop="code" label="编号" min-width="140" />
        <el-table-column prop="statusLabel" label="进度" width="130" />
      </template>
    </el-table>
  </div>
</template>

<style scoped lang="scss" src="./TaskNodeSummaryTable.scss"></style>
