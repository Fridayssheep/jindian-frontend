<script setup lang="ts">
import type { ButtonProps } from 'element-plus'
import './ActionButton.scss'

defineOptions({ inheritAttrs: false })
const props = defineProps<{
  type?: ButtonProps['type']
  icon?: ButtonProps['icon']
  disabled?: boolean
  loading?: boolean
  iconOnly?: boolean
}>()
</script>

<template>
  <el-button
    v-bind="$attrs"
    class="action-button"
    :class="{ 'action-button--icon': iconOnly }"
    :type="props.type"
    :plain="Boolean(props.type && props.type !== 'default')"
    :icon="icon"
    :disabled="disabled"
    :loading="loading"
    @click.stop
  ><slot /></el-button>
</template>
