<script setup lang="ts">
import type { FormFieldErrors } from '../../../composable/useFormSubmitValidation'
withDefaults(defineProps<{
  fieldErrors?: FormFieldErrors
  amount: number | null
  interest: number | null
  principalText: string
  labels: { amount: string; interest: string; principal: string }
  showInterest?: boolean
  showPrincipal?: boolean
  amountAriaLabel?: string
  interestAriaLabel?: string
  amountEditable?: boolean
  interestEditable?: boolean
  minimum?: number
  maximum?: number
  amountText?: string
  interestText?: string
  amountPlaceholder?: string
  interestPlaceholder?: string
}>(), { showInterest: true, showPrincipal: true, amountEditable: true, interestEditable: true, minimum: 0 })
const emit = defineEmits<{
  'update:amount': [value: number | null]
  'update:interest': [value: number | null]
}>()
</script>

<template>
  <el-form-item :label="labels.amount" required :error="fieldErrors?.amount" data-validation-field="amount">
    <el-input-number v-if="amountEditable" :model-value="amount" :min="fieldErrors ? undefined : minimum" :max="maximum" :placeholder="amountPlaceholder" :aria-label="amountAriaLabel" :precision="2" :controls="false" @update:model-value="emit('update:amount', $event ?? null)" />
    <el-input v-else :model-value="amountText" readonly disabled />
    <slot name="amount-hint" />
  </el-form-item>
  <el-form-item v-if="showInterest" :label="labels.interest" :error="fieldErrors?.interestAmount" data-validation-field="interestAmount">
    <el-input-number v-if="interestEditable" :model-value="interest" :min="fieldErrors ? undefined : 0" :max="fieldErrors ? undefined : amount ?? undefined" :placeholder="interestPlaceholder" :aria-label="interestAriaLabel" :precision="2" :controls="false" @update:model-value="emit('update:interest', $event ?? null)" />
    <el-input v-else :model-value="interestText" readonly disabled />
  </el-form-item>
  <el-form-item v-if="showPrincipal" :label="labels.principal"><el-input :model-value="principalText" readonly disabled /></el-form-item>
</template>
