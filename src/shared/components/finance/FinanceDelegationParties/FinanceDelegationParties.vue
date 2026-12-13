<script setup lang="ts">
import type { FormFieldErrors } from '../../../composable/useFormSubmitValidation'
type SubjectOption = { subjectId: string; subjectName: string; disabled?: boolean }
defineProps<{
  fieldErrors?: FormFieldErrors
  principalId: string; agentId: string
  options: readonly SubjectOption[]
  agentOptions?: readonly SubjectOption[]
  disabled?: boolean
  principalDisabled?: boolean
}>()
const emit = defineEmits<{
  'update:principalId': [value: string]
  'update:agentId': [value: string]
}>()
</script>
<template>
  <el-form-item label="委托方" required :error="fieldErrors?.principalId" data-validation-field="principalId"><el-select :model-value="principalId" filterable clearable :disabled="disabled || principalDisabled" placeholder="请选择委托方" @update:model-value="emit('update:principalId', $event || '')"><el-option v-for="item in options" :key="item.subjectId" :value="item.subjectId" :label="item.subjectName" /></el-select></el-form-item>
  <el-form-item label="受托方" required :error="fieldErrors?.agentId" data-validation-field="agentId"><el-select :model-value="agentId" filterable clearable :disabled="disabled" placeholder="请选择受托方" @update:model-value="emit('update:agentId', $event || '')"><el-option v-for="item in agentOptions ?? options" :key="item.subjectId" :value="item.subjectId" :label="item.subjectName" :disabled="item.disabled" /></el-select></el-form-item>
</template>
