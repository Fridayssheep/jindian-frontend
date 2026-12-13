<script setup lang="ts" generic="Row extends TaskDisplayRow">
import type { TaskDisplayRow } from '../../../types/tasks/TaskDisplayTypes'
withDefaults(defineProps<{
  rows: Row[]
  emptyText?: string
  nameLabel?: string
  actionsWidth?: number
  hideTimeRange?: boolean
  columnWidths?: { name?: number; executor?: number; status?: number; completedAt?: number }
}>(), {
  emptyText: '暂无任务。', nameLabel: '任务名称', actionsWidth: 180,
})
</script>
<template>
  <div class="secondary-task-table" data-testid="shared-secondary-task-table">
    <el-table :data="rows" row-key="id" stripe :empty-text="emptyText">
      <el-table-column :label="nameLabel" :min-width="columnWidths?.name ?? 220">
        <template #default="{ row }">
          <slot name="name" :row="(row as Row)">
            <strong class="secondary-task-name">{{ row.name }}</strong>
            <small v-if="row.code" class="secondary-task-code">{{ row.code }}</small>
            <p v-if="row.description" class="secondary-task-description">{{ row.description }}</p>
          </slot>
        </template>
      </el-table-column>
      <el-table-column label="执行人" :width="columnWidths?.executor ?? 120"><template #default="{ row }">{{ row.executor || '未提供' }}</template></el-table-column>
      <el-table-column label="办理状态" :min-width="columnWidths?.status ?? 150">
        <template #default="{ row }"><el-tag size="small" :type="row.statusTone">{{ row.statusLabel }}</el-tag><div v-if="$slots['status-detail']" class="secondary-task-status-detail"><slot name="status-detail" :row="(row as Row)" /></div></template>
      </el-table-column>
      <slot name="extra-columns" />
      <el-table-column v-if="!hideTimeRange" label="开始 / 结束时间" min-width="190"><template #default="{ row }">{{ row.timeRange || '未提供' }}</template></el-table-column>
      <el-table-column label="完成时间" :min-width="columnWidths?.completedAt ?? 160"><template #default="{ row }">{{ row.completedAt || '未提供' }}</template></el-table-column>
      <el-table-column v-if="$slots.actions" label="操作" :width="actionsWidth"><template #default="{ row }"><slot name="actions" :row="(row as Row)" /></template></el-table-column>
    </el-table>
  </div>
</template>
<style scoped lang="scss" src="./SecondaryTaskTable.scss"></style>
