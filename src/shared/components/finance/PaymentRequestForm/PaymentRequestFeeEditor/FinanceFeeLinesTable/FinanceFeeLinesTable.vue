<script setup lang="ts" generic="T extends { remark: string; amount: number }">
import TableRowActions from '../../../../TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../ActionButton/ActionButton.vue'
import { createFormRowKey, type FormFieldErrors } from '../../../../../composable/useFormSubmitValidation'
const rowKey = createFormRowKey()
withDefaults(defineProps<{
  fieldErrors?: FormFieldErrors
  lines: T[]
  tableClass?: string
  border?: boolean
  fit?: boolean
  tableLayout?: 'auto' | 'fixed'
  indexWidth?: number
  remarkLabel: string
  remarkPlaceholder?: string
  remarkMaxLength?: number
  remarkReadonly?: boolean
  remarkMinWidth?: number
  amountLabel: string
  amountWidth?: number
  removable?: boolean
  removeDisabled?: boolean
  removeLabel?: string
  removeTone?: 'primary' | 'danger'
}>(), { fit: true, tableLayout: 'fixed', indexWidth: 66, remarkMinWidth: 320, amountWidth: 220, removable: true, removeDisabled: false, removeLabel: '移除', removeTone: 'danger' })
const emit = defineEmits<{
  updateLine: [index: number, patch: Partial<Pick<T, 'remark' | 'amount'>>]
  remove: [index: number]
}>()
</script>

<template>
  <el-table :data="lines" :row-key="rowKey" :class="tableClass" :border="border" :fit="fit" :table-layout="tableLayout">
    <el-table-column type="index" label="序号" :width="indexWidth" />
    <slot name="before-remark" />
    <el-table-column :label="remarkLabel" :min-width="remarkMinWidth"><template #default="{ row, $index }"><el-form-item class="finance-cell-validation" :error="fieldErrors?.[`feeLines.${$index}.remark`]" :data-validation-field="`feeLines.${$index}.remark`"><el-input :model-value="row.remark" :readonly="remarkReadonly" :disabled="remarkReadonly" :placeholder="remarkPlaceholder" :maxlength="remarkMaxLength" @update:model-value="emit('updateLine', $index, { remark: $event })" /></el-form-item></template></el-table-column>
    <slot name="before-amount" />
    <el-table-column :label="amountLabel" :width="amountWidth" align="right"><template #default="{ row, $index }"><el-form-item class="finance-cell-validation" :error="fieldErrors?.[`feeLines.${$index}.amount`]" :data-validation-field="`feeLines.${$index}.amount`"><slot name="amount" :row="(row as T)" :index="$index"><el-input-number :model-value="row.amount" :min="0" :precision="2" :controls="false" @update:model-value="emit('updateLine', $index, { amount: $event })" /></slot></el-form-item></template></el-table-column>
    <el-table-column v-if="removable" label="操作" width="100" align="center"><template #default="{ $index }"><TableRowActions><ActionButton :type="removeTone" :disabled="removeDisabled" @click="emit('remove', $index)">{{ removeLabel }}</ActionButton></TableRowActions></template></el-table-column>
  </el-table>
</template>

<style scoped lang="scss" src="./FinanceFeeLinesTable.scss"></style>
