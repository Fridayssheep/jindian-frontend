<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import FinanceBankAccountPanel from '../../../../components/finance/FinanceBankAccountPanel/FinanceBankAccountPanel.vue'
import type { CreateIncomeBankAccount } from '../../../../types/finance/IncomeRegistrationFormTypes'
import type { BrandBankAccount } from '../../../../types/finance/OwnLedgerApi'
import { maskFinanceAccountNumber } from '../../../../mappings/financePayee'

const props = defineProps<{
  selected?: BrandBankAccount; scope?: string; subjectName?: string; disabled?: boolean
  create?: CreateIncomeBankAccount; corporateOnly?: boolean
}>()
const blank = () => ({ accountName: '', maskedAccountNumber: '', bankName: '' })
const draft = reactive(blank())
watch([() => props.scope, () => props.selected?.accountReferenceId], () => Object.assign(draft, blank()))
const fields = computed(() => props.selected ? {
  accountName: props.selected.accountName, maskedAccountNumber: maskFinanceAccountNumber(props.selected.maskedAccountNumber),
  bankName: props.selected.bankName,
} : draft)
</script>
<template>
  <FinanceBankAccountPanel role="PAYMENT" :fields="fields" :readonly="!!selected || !create || disabled"
    :required="false" :busy="disabled" management-path="/account-sets?section=BANK" management-label="管理本方账户" management-new-tab
    :create="disabled ? undefined : create" :create-target="subjectName" :create-scope="scope" :corporate-only="corporateOnly"
    :create-unavailable-reason="create && selected ? '该银行卡已入档，已选作本次付款账户。' : ''"
    @change="Object.assign(draft, $event)">
    <slot />
  </FinanceBankAccountPanel>
</template>
