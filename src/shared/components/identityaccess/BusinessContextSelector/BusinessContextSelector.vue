<script setup lang="ts">
import type { BusinessContext } from '../../../types/identityaccess/businessContext'

const props = withDefaults(defineProps<{
  contexts: BusinessContext[]
  modelValue: string
  label?: string
  placeholder?: string
  disabled?: boolean
  loading?: boolean
}>(), {
  label: '业务部门',
  placeholder: '请选择业务部门',
  disabled: false,
  loading: false,
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const departmentTypeLabel: Record<string, string> = { BRAND: '品牌', BID: '投标', OPERATIONS_CENTER: '运营中心' }
const dutyLabel: Record<string, string> = { BID_STAFF: '经办', BID_SUPERVISOR: '主管', FINANCE: '财务' }
function typeLabel(value: string): string { return departmentTypeLabel[value] || '部门类型待确认' }
function dutiesLabel(context: BusinessContext): string {
  const labels = (context.duties || []).map(duty => dutyLabel[duty] || duty)
  return labels.length ? labels.join(' / ') : '职责待确认'
}
function change(value: string): void { emit('update:modelValue', value) }
</script>

<template>
  <el-select :model-value="modelValue" class="business-context-selector" :aria-label="label" :placeholder="placeholder" :disabled="disabled" :loading="loading" filterable @change="change">
    <el-option v-for="context in contexts" :key="context.departmentId" :value="context.departmentId" :label="`${context.departmentName} · ${context.subjectName}`">
      <div class="business-context-option">
        <span>{{ context.departmentName }} · {{ context.subjectName }}</span>
        <small>{{ typeLabel(context.departmentType) }} · {{ dutiesLabel(context) }}</small>
      </div>
    </el-option>
  </el-select>
</template>

<style scoped lang="scss" src="./BusinessContextSelector.scss"></style>
