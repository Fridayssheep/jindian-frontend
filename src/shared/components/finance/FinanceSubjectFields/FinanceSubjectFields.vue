<script setup lang="ts">
import { computed } from 'vue'
import { financeSubjectIsLeaf, financeSubjectDirectionAllowed } from '../../../mappings/financeSubjects'
import type { FinanceSubjectDictionaryItem, FinanceSubjectSelection } from '../../../types/finance/FinanceSubjects'
import type { FormFieldErrors } from '../../../composable/useFormSubmitValidation'
import './FinanceSubjectFields.scss'

const props = defineProps<{ selection: FinanceSubjectSelection; dictionaries: readonly FinanceSubjectDictionaryItem[]; loading?: boolean; resourceError?: string; readonly?: boolean; disabled?: boolean; registrationKind?: 'PAYMENT' | 'RECEIPT' | 'INCOME'; allowedPairs?: readonly { primary: string; secondary: string }[]; fieldErrors?: FormFieldErrors }>()
const emit = defineEmits<{ change: [selection: FinanceSubjectSelection] }>()
const active = (item: FinanceSubjectDictionaryItem) => item.status === 'ACTIVE' && !item.historical
const primaryOptions = computed(() => props.dictionaries.filter(item => item.type === 'FIN_PAYMENT_CATEGORY' && active(item) && financeSubjectDirectionAllowed(item.code, '', props.registrationKind) && (!props.allowedPairs?.length || props.allowedPairs.some(pair => pair.primary === item.code))))
const selectedPrimary = computed(() => props.dictionaries.find(item => item.type === 'FIN_PAYMENT_CATEGORY' && [item.code, item.name, item.legacyValue].includes(props.selection.primaryCode)))
const secondaryOptions = computed(() => props.dictionaries.filter(item => item.type === 'FIN_PAYMENT_SUBCATEGORY' && item.parentCode === selectedPrimary.value?.code && active(item) && (item.code !== 'CURRENT_ACCOUNT_01' || props.allowedPairs?.some(pair => pair.primary === 'CURRENT_ACCOUNT' && pair.secondary === 'CURRENT_ACCOUNT_01')) && financeSubjectDirectionAllowed(item.parentCode || '', item.code, props.registrationKind) && (!props.allowedPairs?.length || props.allowedPairs.some(pair => pair.primary === item.parentCode && pair.secondary === item.code))))
const selectedSecondary = computed(() => props.dictionaries.find(item => item.type === 'FIN_PAYMENT_SUBCATEGORY' && [item.code, item.name, item.legacyValue].includes(props.selection.secondaryCode)))
const snapshotName = (name: string) => /[\u3400-\u9fff]/.test(name) ? name : '财务科目名称待确认'
const primaryName = computed(() => props.readonly && /[\u3400-\u9fff]/.test(props.selection.primaryName) ? props.selection.primaryName : selectedPrimary.value?.name || (props.selection.primaryCode ? snapshotName(props.selection.primaryName) : '未记录'))
const secondaryName = computed(() => props.readonly && /[\u3400-\u9fff]/.test(props.selection.secondaryName) ? props.selection.secondaryName : selectedSecondary.value?.name || (props.selection.secondaryCode ? snapshotName(props.selection.secondaryName) : '未记录'))
const secondaryRequired = computed(() => selectedPrimary.value?.secondaryRequired ?? !financeSubjectIsLeaf(selectedPrimary.value?.code || props.selection.primaryCode))
function choosePrimary(value: string) {
  if (value === (selectedPrimary.value?.code || props.selection.primaryCode)) return
  emit('change', { primaryCode: value, primaryName: primaryOptions.value.find(item => item.code === value)?.name || '', secondaryCode: '', secondaryName: '' })
}
function chooseSecondary(value: string) {
  emit('change', { ...props.selection, secondaryCode: value, secondaryName: secondaryOptions.value.find(item => item.code === value)?.name || '' })
}
</script>
<template>
  <el-form-item label="一级财务科目" required :error="fieldErrors?.financeCategory" data-validation-field="financeCategory" class="finance-subject-field">
    <el-input v-if="readonly" :model-value="primaryName" aria-label="一级财务科目" readonly />
    <el-select v-else :model-value="selectedPrimary?.code || selection.primaryCode" aria-label="一级财务科目" filterable clearable :loading="loading" :disabled="disabled || loading || !!resourceError" placeholder="请选择一级财务科目" no-data-text="暂无可选的一级财务科目，请联系管理员维护" @update:model-value="choosePrimary($event || '')">
      <el-option v-if="selection.primaryCode && !primaryOptions.some(item => item.code === selectedPrimary?.code)" :value="selection.primaryCode" :label="primaryName + '（已不可选用）'" disabled />
      <el-option v-for="item in primaryOptions" :key="item.code" :value="item.code" :label="item.name" />
    </el-select>
    <small v-if="resourceError" class="finance-subject-error">{{ resourceError }}</small>
  </el-form-item>
  <el-form-item :required="secondaryRequired" label="二级财务科目" :error="fieldErrors?.financeSubcategory" data-validation-field="financeSubcategory" class="finance-subject-field">
    <el-input v-if="readonly || !secondaryRequired" :model-value="!secondaryRequired ? '无二级科目' : secondaryName" aria-label="二级财务科目" readonly />
    <el-select v-else :model-value="selectedSecondary?.code || selection.secondaryCode" aria-label="二级财务科目" filterable clearable :disabled="disabled || !selection.primaryCode || loading || !!resourceError" :loading="loading" placeholder="请选择二级财务科目" no-data-text="当前一级财务科目下暂无可选科目，请联系管理员维护" @update:model-value="chooseSecondary($event || '')">
      <el-option v-if="selection.secondaryCode && !secondaryOptions.some(item => item.code === selectedSecondary?.code)" :value="selectedSecondary?.code || selection.secondaryCode" :label="secondaryName + '（请核对）'" disabled />
      <el-option v-for="item in secondaryOptions" :key="item.code" :value="item.code" :label="item.name" />
    </el-select>
  </el-form-item>
</template>
