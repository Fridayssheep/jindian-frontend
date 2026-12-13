<script setup lang="ts">
import { computed } from 'vue'
import './OwnLedgerActionDialog.scss'

const props = withDefaults(defineProps<{
  modelValue: boolean
  title: string
  confirmText?: string
  width?: string
  loading?: boolean
  confirmDisabled?: boolean
}>(), {
  confirmText: '确认',
  width: 'min(760px, calc(100vw - 32px))',
  loading: false,
  confirmDisabled: false,
})

const emit = defineEmits<{ 'update:modelValue': [value: boolean]; confirm: []; cancel: [] }>()
const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})
function cancel() {
  emit('cancel')
  visible.value = false
}
</script>

<template>
  <el-dialog
    v-model="visible"
    class="brand-finance-action-dialog"
    :title="title"
    :width="width"
    align-center
    :close-on-click-modal="true"
    destroy-on-close
  >
    <div class="brand-finance-action-dialog__body"><slot /></div>
    <template #footer>
      <slot name="footer" :cancel="cancel" :loading="loading">
        <el-button @click="cancel">取消</el-button>
        <el-button type="primary" :loading="loading" :disabled="confirmDisabled" @click="emit('confirm')">{{ confirmText }}</el-button>
      </slot>
    </template>
  </el-dialog>
</template>
