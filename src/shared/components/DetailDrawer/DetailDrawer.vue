<script setup lang="ts">
import './DetailDrawer.scss'

const props = withDefaults(defineProps<{
  modelValue: boolean
  title: string
  size?: string
  destroyOnClose?: boolean
  closeLabel?: string
}>(), {
  size: 'min(1120px, 92vw)',
  destroyOnClose: false,
  closeLabel: '关闭',
})

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

function updateVisible(value: boolean) {
  if (value !== props.modelValue) emit('update:modelValue', value)
}

function requestClose() { emit('update:modelValue', false) }
</script>

<template>
  <el-drawer
    :model-value="props.modelValue"
    class="detail-drawer"
    :title="title"
    :size="size"
    :destroy-on-close="destroyOnClose"
    :close-on-click-modal="true"
    @update:model-value="updateVisible"
  >
    <div class="detail-drawer__content"><slot /></div>
    <template #footer>
      <slot name="footer"><el-button @click="requestClose">{{ closeLabel }}</el-button></slot>
    </template>
  </el-drawer>
</template>
