<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from 'vue-query'
import { Close, Edit } from '@element-plus/icons-vue'
import ActionButton from '../../../../../../shared/components/ActionButton/ActionButton.vue'
import FinanceBankAccountPanel from '../../../../../../shared/components/finance/FinanceBankAccountPanel/FinanceBankAccountPanel.vue'
import type { IncomeRegistrationBankFields } from '../../../../../../shared/types/finance/IncomeRegistrationFormTypes'
import type { FormFieldErrors } from '../../../../../../shared/composable/useFormSubmitValidation'
import { listFinanceCounterpartyOptions, listPartyBankAccounts, type InternalPartyBankAccountDirectory } from '../../../../services/finance/directory'
import { internalAuthorizationKey } from '../../../../services/internalTenderQueries'
import type { CaseWorkingBondAccount, CaseWorkingChanges } from '../../../../services/task/caseWorkingDetails'

type BankChange = NonNullable<CaseWorkingChanges['bondAccount']>
const props = defineProps<{
  current: CaseWorkingBondAccount | null
  modelValue: CaseWorkingChanges['bondAccount']
  departmentId: string
  errors: FormFieldErrors
  busy: boolean
  lockedReason?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: CaseWorkingChanges['bondAccount']] }>()
const kinds = [
  { kind: 'OWNER', label: '业主及代理机构' }, { kind: 'CUSTOMER', label: '客户' }, { kind: 'AGENT', label: '品牌公司' },
] as const
const selectedPartyKey = computed(() => props.modelValue?.partyId ? `${props.modelValue.partyKind}:${props.modelValue.partyId}` : '')
const directoryMenuOpen = ref(false)
const partyQueries = kinds.map(({ kind, label }) => ({ kind, label, query: useQuery({
  queryKey: computed(() => ['internal', 'tender', 'working-account-parties', props.departmentId, kind, internalAuthorizationKey()]),
  queryFn: () => listFinanceCounterpartyOptions(kind, props.departmentId),
  enabled: computed(() => directoryMenuOpen.value && Boolean(props.departmentId)),
  retry: false,
}) }))
const directoryError = computed(() => partyQueries.find(group => group.query.error.value)?.query.error.value)
const directoryLoading = computed(() => partyQueries.some(group => group.query.isFetching.value))
const selected = computed(() => {
  const { partyKind, partyId } = props.modelValue ?? {}
  return partyKind && partyId ? { kind: partyKind, id: partyId } : null
})
const bankQuery = useQuery<InternalPartyBankAccountDirectory, Error>({
  queryKey: computed(() => ['internal', 'tender', 'working-account-cards', props.departmentId, selected.value, internalAuthorizationKey()]),
  queryFn: () => listPartyBankAccounts(selected.value!.kind, selected.value!.id, props.departmentId, 'ACTIVE'),
  enabled: computed(() => Boolean(props.departmentId && selected.value)),
  retry: false,
})
const cards = computed<InternalPartyBankAccountDirectory['accounts']>(() => bankQuery.data.value?.accounts ?? [])
const selectedCard = computed(() => cards.value.find(card => card.accountReferenceId === props.modelValue?.accountReferenceId))
const bankFields = computed<IncomeRegistrationBankFields>(() => ({
  accountName: selectedCard.value?.accountName ?? props.modelValue?.accountName ?? '',
  bankName: selectedCard.value?.bankName ?? props.modelValue?.bankName ?? '',
  maskedAccountNumber: selectedCard.value?.maskedAccountNumber ?? props.modelValue?.accountNumber ?? '',
}))

function start() {
  emit('update:modelValue', {
    partyKind: null, partyId: null, accountReferenceId: null, accountName: null, bankName: null, accountNumber: null,
    city: props.current?.city ?? null, receiptRemark: props.current?.receiptRemark ?? null,
  })
}

function update(patch: Partial<BankChange>) {
  if (props.modelValue) emit('update:modelValue', { ...props.modelValue, ...patch })
}

function chooseParty(key: string) {
  const [kind, id] = key.split(':')
  const partyKind = kinds.find(group => group.kind === kind)?.kind
  update({ partyKind: partyKind ?? null, partyId: id || null, accountReferenceId: null })
}

function chooseCard(reference: string) {
  update({ accountReferenceId: reference || null, accountName: null, bankName: null, accountNumber: null })
}

function applyFields(fields: Partial<IncomeRegistrationBankFields>) {
  update({ accountName: fields.accountName ?? bankFields.value.accountName, bankName: fields.bankName ?? bankFields.value.bankName,
    accountNumber: fields.maskedAccountNumber ?? bankFields.value.maskedAccountNumber })
}
</script>

<template>
  <fieldset class="working-bank-account">
    <legend>保证金／保函费账户（选填）</legend>
    <p v-if="lockedReason" class="working-bank-lock">{{ lockedReason }}</p>
    <template v-if="!modelValue">
      <p v-if="modelValue === undefined && current">{{ [current.accountName, current.bankName, current.maskedAccountNumber].filter(Boolean).join(' · ') || '账户资料待补充' }}</p>
      <p v-else>未记录</p>
      <div v-if="!lockedReason" class="button-group">
        <ActionButton :icon="Edit" @click="start">{{ current && modelValue === undefined ? '更换账户' : '填写账户' }}</ActionButton>
        <ActionButton v-if="modelValue === undefined && current" :icon="Close" @click="emit('update:modelValue', null)">清空账户</ActionButton>
        <ActionButton v-if="modelValue === null" @click="emit('update:modelValue', undefined)">撤销清空</ActionButton>
      </div>
    </template>
    <template v-else>
      <FinanceBankAccountPanel role="RECEIPT" :fields="bankFields" :readonly="Boolean(modelValue.accountReferenceId || lockedReason)"
        :busy="busy" :required="!modelValue.accountReferenceId && !lockedReason" :field-errors="errors"
        :labels="{ accountName: '账户名称', maskedAccountNumber: '银行账号', bankName: '开户银行' }" @change="applyFields">
        <el-form-item label="实际收款主体">
          <el-select :model-value="selectedPartyKey" :loading="directoryLoading" placeholder="可选，可直接手填账号"
            aria-label="实际收款主体" :disabled="Boolean(lockedReason)" clearable filterable @visible-change="directoryMenuOpen = $event" @change="chooseParty">
            <el-option-group v-for="group in partyQueries" :key="group.kind" :label="group.label">
              <el-option v-for="party in group.query.data.value ?? []" :key="party.objectId" :label="party.name" :value="`${group.kind}:${party.objectId}`" />
            </el-option-group>
          </el-select>
        </el-form-item>
        <el-form-item label="已有银行卡">
          <el-select :model-value="modelValue.accountReferenceId || ''" :disabled="!selected || Boolean(lockedReason)" :loading="bankQuery.isFetching.value"
            aria-label="已有银行卡" placeholder="选择收款主体后可选档案账户" clearable @change="chooseCard">
            <el-option v-for="card in cards" :key="card.accountReferenceId" :value="card.accountReferenceId"
              :label="`${card.accountName} / ${card.bankName} / ${card.maskedAccountNumber}`" />
          </el-select>
        </el-form-item>
        <el-alert v-if="directoryError || bankQuery.error.value" type="warning" :closable="false" title="账户目录暂不可用，可以手填或重新选择。" />
      </FinanceBankAccountPanel>
      <div class="working-bank-extra">
        <el-form-item label="所在城市"><el-input :model-value="modelValue.city || ''" maxlength="120" :readonly="Boolean(lockedReason)" @update:model-value="update({ city: $event })" /></el-form-item>
        <el-form-item label="回单备注"><el-input :model-value="modelValue.receiptRemark || ''" maxlength="300" :readonly="Boolean(lockedReason)" @update:model-value="update({ receiptRemark: $event })" /></el-form-item>
      </div>
      <ActionButton v-if="!lockedReason" @click="emit('update:modelValue', undefined)">取消账户修改</ActionButton>
    </template>
  </fieldset>
</template>

<style scoped lang="scss" src="./CaseWorkingBankAccount.scss"></style>
