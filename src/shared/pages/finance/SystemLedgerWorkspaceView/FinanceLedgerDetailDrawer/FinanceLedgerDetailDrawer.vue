<script setup lang="ts">
import DetailDrawer from '../../../../components/DetailDrawer/DetailDrawer.vue'

withDefaults(defineProps<{ modelValue: boolean; title: string; size?: string; destroyOnClose?: boolean }>(), {
  size: 'min(720px, 100%)',
  destroyOnClose: false,
})
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
</script>

<template>
  <DetailDrawer
    :model-value="modelValue"
    :title="title"
    :size="size"
    :destroy-on-close="destroyOnClose"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <slot />
  </DetailDrawer>
</template>
