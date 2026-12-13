<script setup lang="ts">
import ActionButton from '../../../../components/ActionButton/ActionButton.vue'
defineProps<{ state: 'loading' | 'empty' | 'error' | 'readonly'; error?: string; emptyText?: string }>()
const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <div v-if="state === 'loading'" class="finance-status" role="status">正在加载财务信息…</div>
  <el-alert v-else-if="state === 'error'" class="finance-status" type="error" :title="error || '财务信息暂时无法加载，请刷新后重试。'" :closable="false"><ActionButton @click="emit('retry')">重试</ActionButton></el-alert>
  <el-empty v-else-if="state === 'empty'" class="finance-status" :description="emptyText || '当前范围内暂无财务记录。'" />
  <el-alert v-else-if="state === 'readonly'" class="finance-status" type="info" title="当前账号只有查看权限。" :closable="false" />
</template>

<style scoped lang="scss" src="./FinanceResourceState.scss"></style>
