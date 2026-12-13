<script setup lang="ts">
import { bankAccountNumberInput, normalizeBankAccountNumber } from '../../../../mappings/financeBankAccount'
import { computed, onBeforeUnmount, reactive, ref, useId, watch } from 'vue'
import { submitFormOnEnter, useFormSubmitValidation } from '../../../../composable/useFormSubmitValidation'
import { financeDirectoryBankErrors } from '../../../../mappings/financeDirectoryValidation'
import type { CreateIncomeBankAccount, IncomeRegistrationBankFields } from '../../../../types/finance/IncomeRegistrationFormTypes'

const props = withDefaults(defineProps<{
  label: string
  target?: string
  unavailableReason?: string
  prefill?: IncomeRegistrationBankFields
  disabled?: boolean
  classification?: boolean
  corporateOnly?: boolean
  create?: CreateIncomeBankAccount
}>(), { classification: true })
const open = ref(false)
const reasonId = useId()
const available = computed(() => Boolean(props.create && props.target && !props.unavailableReason))
watch(available, allowed => { if (!allowed) open.value = false })
onBeforeUnmount(() => { open.value = false })
const saving = ref(false)
const error = ref('')
const draft = reactive({ accountName: '', bankName: '', accountNumber: '', accountAttribute: '', accountHolder: '' })
const { formRoot, fieldErrors, reset, validate } = useFormSubmitValidation(() =>
  financeDirectoryBankErrors({ ...draft, accountNumber: draft.accountNumber.trim() }, { classification: props.classification }))

function show() {
  if (!available.value || props.disabled || saving.value) return
  reset()
  error.value = ''
  const accountNumber = normalizeBankAccountNumber(props.prefill?.maskedAccountNumber || '')
  Object.assign(draft, {
    accountName: props.prefill?.accountName || '',
    bankName: props.prefill?.bankName || '',
    accountNumber: /^\d{8,30}$/.test(accountNumber) ? accountNumber : '',
    accountAttribute: '',
    accountHolder: '',
  })
  open.value = true
}

async function save() {
  if (!open.value || saving.value || props.disabled) return
  saving.value = true
  try {
    if (!await validate() || !open.value || props.disabled || !available.value || !props.create) return
    error.value = ''
    await props.create({
      accountName: draft.accountName.trim(),
      bankName: draft.bankName.trim(),
      maskedAccountNumber: draft.accountNumber.trim(),
      ...(props.classification ? { accountAttribute: draft.accountAttribute } : {}),
      ...(props.classification && draft.accountAttribute === 'PRIVATE_RESERVE' ? { accountHolder: draft.accountHolder.trim() } : {}),
    })
    open.value = false
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '保存银行卡失败，请稍后重试。'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="receipt-account-create">
    <el-button type="primary" plain :disabled="!available || disabled || saving" :aria-describedby="unavailableReason ? reasonId : undefined" @click="show">{{ label }}</el-button>
    <span v-if="unavailableReason" :id="reasonId" class="receipt-account-create__reason">{{ unavailableReason }}</span>
  </div>
  <el-dialog v-if="available" v-model="open" :title="label" width="min(520px, 94vw)" append-to-body destroy-on-close :close-on-click-modal="!saving" :close-on-press-escape="!saving" :show-close="!saving">
    <p class="receipt-account-create__target">保存到 {{ target }}</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
    <div ref="formRoot">
      <el-form label-position="top" :disabled="saving" @submit.prevent="save" @keydown.enter="submitFormOnEnter($event, save, saving || disabled)">
        <el-form-item label="账户名称" required data-validation-field="accountName" :error="fieldErrors.accountName">
          <el-input v-model="draft.accountName" maxlength="300" />
        </el-form-item>
        <el-form-item label="银行账号" required data-validation-field="accountNumber" :error="fieldErrors.accountNumber">
          <el-input v-model="draft.accountNumber" v-bind="bankAccountNumberInput" inputmode="numeric" placeholder="填写 8–30 位完整数字账号" />
        </el-form-item>
        <el-form-item label="开户银行" required data-validation-field="bankName" :error="fieldErrors.bankName">
          <el-input v-model="draft.bankName" maxlength="300" />
        </el-form-item>
        <el-form-item v-if="classification" label="账户类型" required data-validation-field="accountAttribute" :error="fieldErrors.accountAttribute">
          <el-select v-model="draft.accountAttribute" placeholder="选择账户类型">
            <el-option label="基本户" value="BASIC" />
            <el-option label="一般户" value="GENERAL" />
            <el-option v-if="!corporateOnly" label="私人备用金账户" value="PRIVATE_RESERVE" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="classification && draft.accountAttribute === 'PRIVATE_RESERVE'" label="私人账户持有人" required data-validation-field="accountHolder" :error="fieldErrors.accountHolder">
          <el-input v-model="draft.accountHolder" maxlength="300" />
        </el-form-item>
      </el-form>
    </div>
    <template #footer>
      <el-button :disabled="saving" @click="open = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="save">保存银行卡</el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss" src="./FinanceIncomeBankAccountCreate.scss"></style>
