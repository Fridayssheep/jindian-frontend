<script setup lang="ts">
import { normalizeBankAccountNumber } from '../../../mappings/financeBankAccount'
import type { FormFieldErrors } from '../../../composable/useFormSubmitValidation'
type Field = 'accountName' | 'bankCard' | 'bankName'
const defaultValidationKeys = { accountName: 'payeeAccountName', bankCard: 'payeeBankCard', bankName: 'payeeBankName' }
const props = withDefaults(defineProps<{
  fieldErrors?: FormFieldErrors
  accountName: string
  bankCard: string
  bankName: string
  labels: { accountName: string; bankCard: string; bankName: string }
  placeholders?: { accountName?: string; bankCard?: string; bankName?: string }
  maxLengths?: { accountName?: number; bankName?: number }
  readonly?: boolean
  required?: boolean | Partial<Record<Field, boolean>>
  validationKeys?: Partial<Record<Field, string>>
}>(), { readonly: false, required: true })
const emit = defineEmits<{
  'update:accountName': [value: string]
  'update:bankCard': [value: string]
  'update:bankName': [value: string]
  input: []
}>()
function update(field: 'accountName' | 'bankCard' | 'bankName', value: string) {
  if (field === 'accountName') emit('update:accountName', value)
  else if (field === 'bankCard') emit('update:bankCard', value)
  else emit('update:bankName', value)
  emit('input')
}

function formatBankCard(value: string) {
  const number = normalizeBankAccountNumber(value)
  return /^\d+$/.test(number) ? number.replace(/\d{4}(?=\d)/g, '$& ') : number
}

function formatBankCardInput(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement) || (event instanceof InputEvent && event.isComposing)) return
  const { value, selectionStart, selectionEnd } = input
  const formatted = formatBankCard(value)
  if (value === formatted || selectionStart === null || selectionEnd === null) return

  // Map the selection by the characters it follows, independent of the spaces in the typed text.
  const grouped = formatted.includes(' ')
  const formattedPosition = (position: number) => {
    const prefix = value.slice(0, position)
    const length = normalizeBankAccountNumber(prefix).length
    const index = grouped && length > 0 ? length + Math.floor((length - 1) / 4) : length
    return formatted[index] === ' ' && /\s$/.test(prefix) ? index + 1 : index
  }
  input.value = formatted
  input.setSelectionRange(formattedPosition(selectionStart), formattedPosition(selectionEnd))
}

function skipBankCardSeparator(event: InputEvent) {
  const input = event.target
  if (!(input instanceof HTMLInputElement) || event.isComposing) return
  const { value, selectionStart: cursor, selectionEnd } = input
  if (cursor === null || cursor !== selectionEnd) return

  if (event.inputType === 'deleteContentBackward' && value[cursor - 1] === ' ') {
    input.setSelectionRange(cursor - 1, cursor - 1)
  } else if (event.inputType === 'deleteContentForward' && value[cursor] === ' ') {
    input.setSelectionRange(cursor + 1, cursor + 1)
  }
}
</script>

<template>
  <el-form-item v-for="field in (['accountName', 'bankCard', 'bankName'] as const)" :key="field"
    :label="labels[field]" :required="typeof required === 'boolean' ? required : required[field] ?? true"
    :error="fieldErrors?.[validationKeys?.[field] ?? defaultValidationKeys[field]]" :data-validation-field="validationKeys?.[field] ?? defaultValidationKeys[field]">
    <el-input v-if="field === 'bankCard'" :model-value="bankCard"
      :readonly="readonly" :disabled="readonly" :placeholder="placeholders?.bankCard"
      :formatter="formatBankCard" :parser="normalizeBankAccountNumber"
      @beforeinput="skipBankCardSeparator" @input.capture="formatBankCardInput" @compositionend.capture="formatBankCardInput"
      @update:model-value="update('bankCard', $event)" />
    <el-input v-else :model-value="props[field]"
      :readonly="readonly" :disabled="readonly" :placeholder="placeholders?.[field]" :maxlength="maxLengths?.[field]"
      @update:model-value="update(field, $event)" />
  </el-form-item>
</template>
