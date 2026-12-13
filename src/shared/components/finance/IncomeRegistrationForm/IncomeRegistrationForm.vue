<script setup lang="ts">
import { computed, toRef } from 'vue'
import { submitFormOnEnter, type FormFieldErrors } from '../../../composable/useFormSubmitValidation'
import FinanceApplicationSummary from '../FinanceApplicationSummary/FinanceApplicationSummary.vue'
import type { FinanceApplicationInfo } from '../../../types/finance/FinanceApplicationInfo'
import FinanceIncomeAmountFields from '../FinanceIncomeAmountFields/FinanceIncomeAmountFields.vue'
import FinanceBankAccountPanel from '../FinanceBankAccountPanel/FinanceBankAccountPanel.vue'
import FinanceRegistrationActions from '../FinanceRegistrationActions/FinanceRegistrationActions.vue'
import { useIncomeRegistrationForm } from '../../../composable/finance/useIncomeRegistrationForm'
import type { CreateIncomeBankAccount, IncomeRegistrationFormFields, IncomeRegistrationFieldPatch, IncomeRegistrationBankFields } from '../../../types/finance/IncomeRegistrationFormTypes'
const props = withDefaults(defineProps<{
  applicationInfo?: FinanceApplicationInfo
  fields: IncomeRegistrationFormFields
  bankFields?: IncomeRegistrationBankFields
  bankReadonly?: boolean
  bankFieldsRequired?: boolean
  accountCreate?: CreateIncomeBankAccount
  accountCreateUnavailableReason?: string
  accountCreateTarget?: string
  accountCreateScope?: string
  accountCreateFromFields?: boolean
  accountCreateClassification?: boolean
  moneyEditable?: boolean; amountEditable?: boolean; maximum?: number; minimum?: number
  amountsFirst?: boolean
  amountLabel?: string; interestLabel?: string; remitterLabel?: string; remarkLabel?: string; remarkPlaceholder?: string
  showInterest?: boolean
  showPrincipal?: boolean; remarkEditable?: boolean
  amountAriaLabel?: string; interestAriaLabel?: string
  remitterPlaceholder?: string; remitterHint?: string; accountHint?: string; principalPrefix?: string; amountPlaceholder?: string; interestPlaceholder?: string
  businessTitle?: string; showRemitter?: boolean; remitterRequired?: boolean; receiptsTitle?: string; showActions?: boolean; showCancel?: boolean; showSave?: boolean; showSubmit?: boolean
  busy?: boolean; saveDisabled?: boolean; submitDisabled?: boolean; saveLabel?: string; submitLabel?: string
  /** 门户按自身必填规则传入未完成项；不传则不显示底部提示。 */
  missingItems?: readonly string[]
  fieldErrors?: FormFieldErrors
}>(), {
  bankFieldsRequired: true,
  accountCreateClassification: true, moneyEditable: true, amountEditable: true, minimum: 0, amountLabel: '到账金额（元，含利息）', interestLabel: '利息金额（元）',
  remitterPlaceholder: '填写实际汇款账户户名', remitterLabel: '汇款账户户名', remarkLabel: '收款说明', principalPrefix: '', businessTitle: '02 收款信息',
  showInterest: true, showPrincipal: true, remarkEditable: undefined, showRemitter: true, remitterRequired: true, receiptsTitle: '03 银行回单', showActions: true, showCancel: true, showSave: true, showSubmit: true, saveLabel: '保存草稿', submitLabel: '提交收款登记',
})
const emit = defineEmits<{ change: [patch: IncomeRegistrationFieldPatch]; bankChange: [patch: Partial<IncomeRegistrationBankFields>]; cancel: []; save: []; submit: [] }>()
const { principal, updateField } = useIncomeRegistrationForm(toRef(props, 'fields'), patch => emit('change', patch))
const canEditRemark = computed(() => props.remarkEditable ?? props.moneyEditable)
const incomeFieldOrder = computed(() => props.amountsFirst ? ['amounts', 'details'] : ['details', 'amounts'])
function money(value: number | null) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function changeBank(patch: Partial<IncomeRegistrationBankFields>) { emit('bankChange', patch) }
</script>
<template>
  <div class="shared-income-form" data-testid="shared-income-registration-form" @keydown.enter="submitFormOnEnter($event, () => emit('submit'), busy || submitDisabled || !showSubmit || !showActions)">
    <div v-if="applicationInfo || $slots.application" class="income-form-section income-form-application">
      <div class="form-divider">01 申请信息</div><FinanceApplicationSummary v-if="applicationInfo" :info="applicationInfo" /><slot name="application" />
    </div>
    <div v-if="$slots['before-income']" class="income-form-context"><slot name="before-income" /></div>
    <div class="income-form-section">
      <div class="form-divider">{{ businessTitle }}</div>
      <div v-if="$slots['before-income-fields']" class="income-form-related"><slot name="before-income-fields" /></div>
      <el-form label-position="top" class="finance-fields finance-section prototype-fields two-columns income-form-grid">
        <template v-for="section in incomeFieldOrder" :key="section">
          <div v-if="section === 'amounts'" class="income-form-amounts" :class="{ 'income-form-amounts--first': amountsFirst }">
            <FinanceIncomeAmountFields :field-errors="fieldErrors" :amount="fields.amount" :interest="fields.interestAmount" :show-interest="showInterest" :show-principal="showPrincipal" :amount-aria-label="amountAriaLabel" :interest-aria-label="interestAriaLabel" :amount-editable="amountEditable" :interest-editable="moneyEditable" :minimum="minimum" :maximum="maximum"
              :labels="{ amount: amountLabel, interest: interestLabel, principal: '本金（元）' }" :amount-text="'¥'+money(fields.amount)" :interest-text="'¥'+money(fields.interestAmount)"
              :principal-text="fields.amount == null ? '—' : principalPrefix + money(principal)" :amount-placeholder="amountPlaceholder" :interest-placeholder="interestPlaceholder"
              @update:amount="updateField('amount', $event)" @update:interest="updateField('interestAmount', $event)">
              <template v-if="$slots['amount-hint']" #amount-hint><slot name="amount-hint" /></template>
            </FinanceIncomeAmountFields>
          </div>
          <template v-else>
            <slot name="income-fields" />
            <el-form-item v-if="showRemitter" :label="remitterLabel" :required="remitterRequired" :error="fieldErrors?.remitterName" data-validation-field="remitterName">
              <template v-if="remitterHint" #label><span class="finance-account-field-label">{{ remitterLabel }}<small class="finance-account-subject-hint">{{ remitterHint }}</small></span></template>
              <el-input :model-value="fields.remitterName" :aria-label="remitterLabel" :readonly="!moneyEditable" maxlength="300" :placeholder="remitterPlaceholder" @update:model-value="updateField('remitterName', $event)" />
            </el-form-item>
            <slot name="after-remitter" />
            <FinanceBankAccountPanel v-if="bankFields || $slots['account-picker']" role="RECEIPT" :fields="bankFields"
              :field-errors="fieldErrors" :readonly="bankReadonly || !moneyEditable" :required="bankFieldsRequired && !bankReadonly && moneyEditable" :busy="busy"
              :create="moneyEditable ? accountCreate : undefined" :create-target="accountCreateTarget" :create-scope="accountCreateScope"
              :create-unavailable-reason="moneyEditable ? accountCreateUnavailableReason : undefined"
              :classification="accountCreateClassification" :create-label="accountCreateFromFields ? '保存到账户档案' : '新增收款银行卡'" @change="changeBank">
              <slot name="account-picker" />
            </FinanceBankAccountPanel>
          </template>
        </template>
        <el-form-item :label="remarkLabel" class="full-row"><el-input :model-value="fields.remark" :readonly="!canEditRemark" type="textarea" :rows="3" maxlength="2000" :placeholder="remarkPlaceholder" @update:model-value="updateField('remark', $event)" /></el-form-item>
      </el-form>
      <div v-if="$slots['after-income']" class="income-form-related"><slot name="after-income" /></div>
    </div>
    <div v-if="$slots.receipts" class="income-form-section"><div class="form-divider">{{ receiptsTitle }}</div><slot name="receipts" /></div>
    <div v-if="$slots['before-actions']" class="income-form-notes"><slot name="before-actions" /></div>
    <FinanceRegistrationActions v-if="showActions" :busy="busy" :show-cancel="showCancel" :show-save="showSave" :show-submit="showSubmit" :save-disabled="saveDisabled" :submit-disabled="submitDisabled" :save-label="saveLabel" :submit-label="submitLabel" :missing-items="missingItems" @cancel="emit('cancel')" @save="emit('save')" @submit="emit('submit')" />
  </div>
</template>
<style scoped lang="scss" src="./IncomeRegistrationForm.scss"></style>
