<script setup lang="ts">
defineProps<{ modelValue?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string | number] }>()
const types = [
  { key: 'BASIC', label: '基本户' },
  { key: 'GENERAL', label: '一般户' },
  { key: 'PRIVATE_RESERVE', label: '私人备用金账户' },
]
</script>

<template>
  <div class="account-type-navigation">
    <span>账户类型</span>
    <el-tabs class="account-type-tabs" :model-value="modelValue" aria-label="账户类型" @update:model-value="emit('update:modelValue', $event)">
      <el-tab-pane v-for="type in types" :key="type.key" :name="type.key" :label="type.label" />
    </el-tabs>
  </div>
</template>

<style scoped lang="scss" src="./AccountTypeNavigation.scss"></style>
