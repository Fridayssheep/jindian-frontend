<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import DetailDrawer from '../../../../../shared/components/DetailDrawer/DetailDrawer.vue'
import TableRowActions from '../../../../../shared/components/TableRowActions/TableRowActions.vue'
import type { FinanceListAction } from '../../../../../shared/types/finance/FinanceModels'
import './FinanceWorkflowDialog.scss'

const props = defineProps<{
  modal: boolean
  modelValue: boolean
  title: string
  presentation?: 'dialog' | 'drawer'
  compact?: boolean
  drawerActions?: FinanceListAction[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'drawer-action': [action: FinanceListAction]
}>()

const dialogVisible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})
const drawerVisible = ref(props.modelValue)
watch(() => props.modelValue, value => { drawerVisible.value = value })
const presentation = computed(() => props.presentation || 'dialog')
const footerActions = computed(() => props.drawerActions?.map(item => ({
  ...item,
  key: `${item.action}:${item.source || ''}`,
})) || [])
// 等抽屉完成退场过渡后再清理路由，避免外层条件先卸载抽屉。
function finishDrawerClose() {
  emit('update:modelValue', false)
}
</script>

<template>
  <DetailDrawer
    v-if="modal && presentation === 'drawer'"
    :model-value="drawerVisible"
    :title="title"
    destroy-on-close
    @update:model-value="finishDrawerClose"
  >
    <div class="finance-workflow-record-body"><slot /></div>
    <template #footer>
      <TableRowActions class="finance-workflow-drawer-actions" :actions="footerActions" @select="emit('drawer-action', $event)">
        <ActionButton @click="finishDrawerClose">关闭</ActionButton>
      </TableRowActions>
    </template>
  </DetailDrawer>
  <el-dialog
    v-else-if="modal"
    v-model="dialogVisible"
    class="finance-workflow-record-dialog"
    :title="title"
    width="min(1160px, calc(100vw - 32px))"
    align-center
    :close-on-click-modal="true"
  >
    <div class="finance-workflow-record-body" :class="{ 'finance-workflow-record-body--compact': compact }"><slot /></div>
  </el-dialog>
  <div v-else class="finance-workflow-content"><slot /></div>
</template>
