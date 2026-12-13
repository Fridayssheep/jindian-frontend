<script setup lang="ts" generic="Action extends TableRowActionItem">
import type { TableRowActionItem } from '../../types/ui/TableRowActions'
import ActionButton from '../ActionButton/ActionButton.vue'
import './TableRowActions.scss'

const props = withDefaults(defineProps<{ actions?: Action[]; wrap?: boolean }>(), { actions: () => [], wrap: true })
const emit = defineEmits<{ select: [action: Action] }>()
function buttonType(item: Action) {
  if (item.emphasis === 'negative') return 'warning'
  if (item.tone && item.tone !== 'primary' && item.tone !== 'info') return item.tone
  if (item.emphasis === 'primary' || item.emphasis === 'outline') return item.tone || 'primary'
  return undefined
}
</script>

<template>
  <div class="table-row-actions" :class="{ 'table-row-actions--no-wrap': !props.wrap }" @click.stop>
    <ActionButton
      v-for="item in props.actions"
      :key="item.key"
      :type="buttonType(item)"
      :icon="item.icon"
      :title="item.title"
      :class="`table-row-actions__${!item.emphasis || item.emphasis === 'default' ? 'secondary' : item.emphasis}`"
      :disabled="item.disabled"
      :loading="item.loading"
      @click="emit('select', item)"
    >{{ item.label }}</ActionButton>
    <slot />
    <span class="table-row-actions__extra"><slot name="extra" /></span>
  </div>
</template>
