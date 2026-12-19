<script setup lang="ts">
import ActionButton from '../../../../../../shared/components/ActionButton/ActionButton.vue'
import TableRowActions from '../../../../../../shared/components/TableRowActions/TableRowActions.vue'
import './BrandFinanceTaskCell.scss'

defineProps<{
  label: string
  number?: string
  tooltip?: string
  linked?: boolean
  locked?: boolean
  disabled?: boolean
  viewable?: boolean
}>()
defineEmits<{ choose: []; clear: []; view: [] }>()
</script>

<template>
  <div class="brand-finance-task-cell">
    <ActionButton v-if="viewable" class="brand-finance-task-cell__value" :title="tooltip || number || label" aria-label="查看任务" @click="$emit('view')">
      {{ label }}
    </ActionButton>
    <span v-else class="brand-finance-task-cell__value" :class="{ 'is-placeholder': !linked }" :title="tooltip || number || label">
      {{ label }}
    </span>
    <TableRowActions v-if="!locked" :wrap="false">
      <ActionButton :disabled="disabled" @click="$emit('choose')">{{ linked ? '更换' : '选择' }}</ActionButton>
      <ActionButton v-if="linked" :disabled="disabled" @click="$emit('clear')">清除</ActionButton>
    </TableRowActions>
  </div>
</template>
