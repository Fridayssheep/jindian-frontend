<script setup lang="ts">
const props = withDefaults(defineProps<{ loading: boolean; error: string; empty?: boolean; emptyDescription?: string }>(), {
  emptyDescription: '暂无数据',
})
defineEmits<{ retry: [] }>()
</script>
<template>
  <div v-if="loading" class="panel resource-state" aria-live="polite"><el-skeleton :rows="8" animated /><p class="muted">正在加载，请稍候…</p></div>
  <div v-else-if="error" class="panel resource-state"><el-result icon="error" title="加载失败" :sub-title="error || '暂时无法加载，请稍后重试。'"><template #extra><el-button @click="$emit('retry')">重试</el-button></template></el-result></div>
  <div v-else-if="empty" class="panel"><el-empty :description="props.emptyDescription" /></div><slot v-else />
</template>
