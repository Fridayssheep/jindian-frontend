<script setup lang="ts">
import ActionButton from '../../ActionButton/ActionButton.vue'
import { useFormSubmitValidation, type FormFieldErrors } from '../../../composable/useFormSubmitValidation'
import { financeDirectoryBankErrors, financeDirectoryNameErrors } from '../../../mappings/financeDirectoryValidation'
import { computed, ref, watch } from 'vue'
import { bankAccountNumberInput, financeBankAccountIssue, groupFinanceBankAccounts } from '../../../mappings/financeBankAccount'
import { FINANCE_PAYEE_TYPES, FINANCE_UNIT_CATEGORIES, isPersonalFinancePayee, maskFinanceAccountNumber } from '../../../mappings/financePayee'
import type {
  FinancePayeeBankAccount,
  FinancePayeeSelectionFields,
  FinancePayeeType,
  FinancePersonalPayee,
  FinanceUnitCategory,
  FinanceUnitPayeeOption,
} from '../../../types/finance/FinancePayee'

const props = withDefaults(defineProps<{
  fieldErrors?: FormFieldErrors
  validationScopeKey?: string
  fields: FinancePayeeSelectionFields
  applicantName?: string
  applicantPersonId?: string
  personalPayees?: readonly FinancePersonalPayee[]
  applicantPayees?: readonly FinancePersonalPayee[]
  personalAccounts?: readonly FinancePayeeBankAccount[]
  unitCategories?: ReadonlyArray<{ value: FinanceUnitCategory; label: string }>
  unitOptions?: readonly FinanceUnitPayeeOption[]
  unitAccounts?: readonly FinancePayeeBankAccount[]
  personalPayeesLoading?: boolean
  personalAccountsLoading?: boolean
  unitOptionsLoading?: boolean
  unitAccountsLoading?: boolean
  personalPayeesError?: string
  personalAccountsError?: string
  unitOptionsError?: string
  unitAccountsError?: string
  createPayeeLoading?: boolean
  createAccountLoading?: boolean
  createError?: string
  canMaintainPayees?: boolean
  canMaintainBankAccounts?: boolean
  disabled?: boolean
  readonly?: boolean
  typeDisabled?: boolean
  unitSelectionDisabled?: boolean
  accountCreationInPanel?: boolean
}>(), {
  applicantName: '', applicantPersonId: '', personalPayees: () => [], applicantPayees: () => [],
  personalAccounts: () => [], unitCategories: () => FINANCE_UNIT_CATEGORIES, unitOptions: () => [], unitAccounts: () => [],
  personalPayeesLoading: false, personalAccountsLoading: false, unitOptionsLoading: false, unitAccountsLoading: false,
  personalPayeesError: '', personalAccountsError: '', unitOptionsError: '', unitAccountsError: '',
  createPayeeLoading: false, createAccountLoading: false, createError: '', disabled: false, readonly: false, typeDisabled: false, unitSelectionDisabled: false,
  canMaintainPayees: false, canMaintainBankAccounts: false,
})

const emit = defineEmits<{
  changeType: [value: FinancePayeeType | '']
  selectPayee: [payee: FinancePersonalPayee]
  selectAccount: [account: FinancePayeeBankAccount]
  clearAccount: []
  clearPayee: []
  selectUnitObject: [option: FinanceUnitPayeeOption]
  createPayee: [input: { personId?: string; displayName: string }]
  createAccount: [input: { accountName: string; bankName: string; accountNumber: string }]
}>()

const selectionLocked = computed(() => props.disabled || props.readonly)
const personal = computed(() => isPersonalFinancePayee(props.fields.payeeType))
const applicantMode = computed(() => props.fields.payeeType === 'APPLICANT')
const applicantOptions = computed(() => props.applicantPayees)

const showCreatePayee = ref(false)
const newPayeeName = ref('')
const showCreateAccount = ref(false)
const newAccountName = ref('')
const newBankName = ref('')
const newAccountNumber = ref('')
const localError = ref('')
let pendingBasicAccountUnit = ''
const { formRoot: payeeFormRoot, fieldErrors: createPayeeErrors, validate: validatePayee, reset: resetPayeeValidation } = useFormSubmitValidation(() => financeDirectoryNameErrors(newPayeeName.value, '收款人姓名'))
const { formRoot: accountFormRoot, fieldErrors: createAccountErrors, validate: validateAccount, reset: resetAccountValidation } = useFormSubmitValidation(() => financeDirectoryBankErrors({ accountName: newAccountName.value, bankName: newBankName.value, accountNumber: newAccountNumber.value.trim() }))

watch([() => props.canMaintainPayees, () => props.canMaintainBankAccounts], ([payees, accounts]) => {
  if (!payees) { showCreatePayee.value = false; newPayeeName.value = ''; resetPayeeValidation() }
  if (!accounts) { showCreateAccount.value = false; newAccountName.value = ''; newBankName.value = ''; newAccountNumber.value = ''; resetAccountValidation() }
  localError.value = ''
})

watch([() => props.fields.payeeType, () => props.validationScopeKey, () => props.applicantPersonId], ([type]) => {
  resetPayeeValidation()
  resetAccountValidation()
  showCreatePayee.value = false
  showCreateAccount.value = false
  localError.value = ''
  if (!isPersonalFinancePayee(type)) return
  newPayeeName.value = applicantMode.value ? props.applicantName : ''
  newAccountName.value = props.fields.payeeName
})
watch(() => props.fields.personalPayeeId, () => { showCreateAccount.value = false; resetAccountValidation() })
watch([() => props.fields.payeeName, () => props.fields.personalPayeeId], ([name, payeeId]) => {
  if (!newAccountName.value || !payeeId) newAccountName.value = name
  if (payeeId) showCreatePayee.value = false
})
watch(() => props.fields.payeeAccountReferenceId, id => { if (id) showCreateAccount.value = false })
watch(() => [props.fields.payeeType, props.fields.payeeCounterpartyCategory, props.fields.payeeCounterpartyObjectId, props.fields.payeeAccountReferenceId, props.unitAccountsLoading, props.unitAccountsError, props.unitAccounts] as const,
  ([type, category, objectId, accountId, loading, error, accounts]) => {
    if (type !== 'UNIT') { pendingBasicAccountUnit = ''; return }
    const unitKey = `${category}:${objectId}`
    if (!objectId || pendingBasicAccountUnit !== unitKey) return
    if (accountId) { pendingBasicAccountUnit = ''; return }
    if (loading) return
    pendingBasicAccountUnit = ''
    if (error || category === 'OWNER') return
    if (props.fields.payeeAccountName.trim() || props.fields.payeeBankCard.trim() || props.fields.payeeBankName.trim()) return
    const basicAccount = accounts.find(account => account.accountAttribute === 'BASIC' && !financeBankAccountIssue(account))
    if (basicAccount) emit('selectAccount', basicAccount)
  })

function pickPayee(value: string | number | undefined) {
  if (!value && !applicantMode.value) { emit('clearPayee'); return }
  const candidates = applicantMode.value ? applicantOptions.value : props.personalPayees
  const payee = candidates.find(item => item.payeeId === String(value || ''))
  if (payee) emit('selectPayee', payee)
}
function pickAccount(value: string | number | undefined) {
  if (!value) { emit('clearAccount'); return }
  const account = (personal.value ? props.personalAccounts : props.unitAccounts)
    .find(item => item.accountReferenceId === String(value || ''))
  if (account) emit('selectAccount', account)
}
function pickUnitObject(value: string | number | undefined) {
  if (!value) { pendingBasicAccountUnit = ''; emit('clearPayee'); return }
  const option = props.unitOptions.find(item => unitOptionKey(item) === String(value || ''))
  if (option) {
    pendingBasicAccountUnit = `${option.category}:${option.objectId}`
    emit('selectUnitObject', option)
  }
}
function openCreatePayee() {
  if (!props.canMaintainPayees || selectionLocked.value) return
  resetPayeeValidation()
  localError.value = ''
  showCreatePayee.value = true
  newPayeeName.value = applicantMode.value ? props.applicantName : ''
}
async function submitCreatePayee() {
  if (!props.canMaintainPayees || selectionLocked.value || props.createPayeeLoading || !showCreatePayee.value) return
  if (applicantMode.value && !props.applicantPersonId) { localError.value = '无法确认原申请人的人员身份，请刷新后重试。'; return }
  const scope = props.validationScopeKey
  if (!await validatePayee() || scope !== props.validationScopeKey || !props.canMaintainPayees || selectionLocked.value || props.createPayeeLoading || !showCreatePayee.value) return
  localError.value = ''
  emit('createPayee', { ...(applicantMode.value ? { personId: props.applicantPersonId } : {}), displayName: newPayeeName.value.trim() })
}
function openCreateAccount() {
  if (!props.canMaintainBankAccounts || selectionLocked.value) return
  resetAccountValidation()
  localError.value = ''
  showCreateAccount.value = true
  newAccountName.value = props.fields.payeeName || props.fields.payeeAccountName
  newBankName.value = props.fields.payeeBankName
  newAccountNumber.value = ''
}
async function submitCreateAccount() {
  if (!props.canMaintainBankAccounts || selectionLocked.value || props.createAccountLoading || !showCreateAccount.value) return
  if (!props.fields.personalPayeeId) { localError.value = '请先选择或新建个人收款档案。'; return }
  const scope = props.validationScopeKey, payee = props.fields.personalPayeeId
  if (!await validateAccount() || scope !== props.validationScopeKey || payee !== props.fields.personalPayeeId || !props.canMaintainBankAccounts || selectionLocked.value || props.createAccountLoading || !showCreateAccount.value) return
  localError.value = ''
  emit('createAccount', { accountName: newAccountName.value.trim(), bankName: newBankName.value.trim(), accountNumber: newAccountNumber.value.trim() })
}
function inlineEnter(event: KeyboardEvent, submit: () => Promise<void>) {
  if (event.isComposing || !(event.target instanceof HTMLInputElement)) return
  event.preventDefault()
  event.stopPropagation()
  void submit()
}
const payeeSelectLabel = computed(() => applicantMode.value ? '本人收款档案' : '个人收款档案')
const payeeEmptyText = computed(() => {
  if (props.personalPayeesError) return props.personalPayeesError
  if (!applicantMode.value) return '暂无可用个人收款档案，可手填本笔账户。'
  if (!props.canMaintainPayees) return '暂无可用收款档案，请联系本部门财务维护后重新选择。'
  return applicantMode.value ? '未找到原申请人的个人收款档案，请先新建本人档案。' : '当前范围暂无个人收款档案，可先新建。'
})
const accountEmptyText = computed(() => props.personalAccountsError || (!applicantMode.value ? '暂无有效个人银行卡，可手填本笔账户。'
  : props.canMaintainBankAccounts ? '该收款人尚未维护有效个人卡，请先新增个人卡。' : '暂无有效个人银行卡，请联系本部门财务维护后重新选择。'))
const personalAccountGroups = computed(() => groupFinanceBankAccounts(props.personalAccounts))
const unitAccountGroups = computed(() => groupFinanceBankAccounts(props.unitAccounts))
const selectedUnitOptionKey = computed(() => props.fields.payeeCounterpartyCategory && props.fields.payeeCounterpartyObjectId
  ? `${props.fields.payeeCounterpartyCategory}:${props.fields.payeeCounterpartyObjectId}` : '')
function unitOptionKey(option: FinanceUnitPayeeOption) { return `${option.category}:${option.objectId}` }
function unitCategoryLabel(category: FinanceUnitCategory) {
  return props.unitCategories.find(item => item.value === category)?.label || category
}
</script>

<template>
  <div class="finance-payee-selector" data-testid="finance-payee-selector">
    <el-form-item label="收款对象类型" required :error="fieldErrors?.payeeType" data-validation-field="payeeType" class="full-row">
      <el-radio-group :model-value="fields.payeeType" :disabled="selectionLocked || typeDisabled" @update:model-value="emit('changeType', $event as FinancePayeeType | '')">
        <el-radio v-for="item in FINANCE_PAYEE_TYPES" :key="item.value" :value="item.value">{{ item.label }}</el-radio>
      </el-radio-group>
    </el-form-item>

    <template v-if="personal">
      <el-form-item :label="payeeSelectLabel" :required="applicantMode" :error="fieldErrors?.personalPayeeId" data-validation-field="personalPayeeId">
        <el-select :model-value="fields.personalPayeeId" filterable :clearable="!applicantMode" :disabled="selectionLocked || createAccountLoading"
          :loading="personalPayeesLoading" :placeholder="applicantMode ? '选择原申请人的收款档案' : '选择现有个人收款档案'"
          @update:model-value="pickPayee">
          <el-option v-for="payee in (applicantMode ? applicantOptions : personalPayees)" :key="payee.payeeId"
            :value="payee.payeeId" :label="`${payee.displayName}${payee.personCode ? ' · ' + payee.personCode : ''}`" />
          <template #empty>{{ payeeEmptyText }}</template>
        </el-select>
        <p v-if="applicantMode && !fields.personalPayeeId" class="finance-payee-selector__hint">本人收款须使用原申请人的档案；{{ canMaintainPayees ? '未找到时可先补建。' : '未找到时请联系本部门财务维护。' }}</p>
        <p v-if="personalPayeesError" class="finance-payee-selector__error">{{ personalPayeesError }}</p>
        <div v-if="!fields.personalPayeeId" class="finance-payee-selector__create">
          <ActionButton v-if="canMaintainPayees && !showCreatePayee"  type="primary" :disabled="selectionLocked || !applicantPersonId && applicantMode" @click="openCreatePayee">新建{{ applicantMode ? '本人' : '个人' }}收款档案</ActionButton>
          <div v-else-if="canMaintainPayees && showCreatePayee" ref="payeeFormRoot" class="finance-payee-selector__create-form button-layout" data-testid="inline-payee-form" @keydown.enter="inlineEnter($event, submitCreatePayee)">
            <el-form-item label="收款人姓名" required :error="createPayeeErrors.name" data-validation-field="name"><el-input v-model="newPayeeName" maxlength="200" :disabled="applicantMode || selectionLocked || createPayeeLoading" :placeholder="applicantMode ? '原申请人姓名' : '填写个人姓名'" /></el-form-item>
            <el-button type="primary" :loading="createPayeeLoading" :disabled="selectionLocked || applicantMode && !applicantPersonId" @click="submitCreatePayee">保存档案</el-button>
            <el-button :disabled="createPayeeLoading" @click="showCreatePayee = false">取消</el-button>
          </div>
        </div>
      </el-form-item>

      <el-form-item label="个人银行卡" :required="applicantMode" :error="fieldErrors?.payeeAccountReferenceId" data-validation-field="payeeAccountReferenceId">
        <el-select :model-value="fields.payeeAccountReferenceId" filterable clearable :disabled="selectionLocked || !fields.personalPayeeId"
          :loading="personalAccountsLoading" placeholder="选择该收款人的有效个人卡" @update:model-value="pickAccount">
          <el-option-group v-for="group in personalAccountGroups" :key="group.attribute" :label="group.label">
            <el-option v-for="account in group.accounts" :key="account.accountReferenceId" :value="account.accountReferenceId"
              :label="`${account.accountName} · ${account.bankName} · ${maskFinanceAccountNumber(account.maskedAccountNumber)}`" />
          </el-option-group>
          <template #empty>{{ accountEmptyText }}</template>
        </el-select>
        <p v-if="personalAccountsError" class="finance-payee-selector__error">{{ personalAccountsError }}</p>
        <div v-if="applicantMode && !accountCreationInPanel" class="finance-payee-selector__create">
          <ActionButton v-if="canMaintainBankAccounts && !showCreateAccount"  type="primary" :disabled="selectionLocked || !fields.personalPayeeId" @click="openCreateAccount">新增个人银行卡</ActionButton>
          <div v-else-if="canMaintainBankAccounts && showCreateAccount" ref="accountFormRoot" class="finance-payee-selector__create-form finance-payee-selector__create-form--account button-layout" data-testid="inline-payee-account-form" @keydown.enter="inlineEnter($event, submitCreateAccount)">
            <el-form-item label="个人卡户名" required :error="createAccountErrors.accountName" data-validation-field="accountName"><el-input v-model="newAccountName" :disabled="selectionLocked || createAccountLoading" maxlength="300" placeholder="个人卡户名" /></el-form-item>
            <el-form-item label="开户银行" required :error="createAccountErrors.bankName" data-validation-field="bankName"><el-input v-model="newBankName" :disabled="selectionLocked || createAccountLoading" maxlength="300" placeholder="开户银行" /></el-form-item>
            <el-form-item label="完整银行卡号" required :error="createAccountErrors.accountNumber" data-validation-field="accountNumber"><el-input v-model="newAccountNumber" :disabled="selectionLocked || createAccountLoading" v-bind="bankAccountNumberInput" inputmode="numeric" placeholder="完整银行卡号（8–30 位数字）" /></el-form-item>
            <el-button type="primary" :loading="createAccountLoading" :disabled="selectionLocked || !fields.personalPayeeId" @click="submitCreateAccount">保存个人卡</el-button>
            <el-button :disabled="createAccountLoading" @click="showCreateAccount = false">取消</el-button>
          </div>
          <p class="finance-payee-selector__hint">此银行卡保存于该收款人的档案，用于向其付款；不会作为本方付款账户。页面仅显示银行卡尾号，新增时须填写完整账号。</p>
        </div>
        <p v-else-if="!applicantMode" class="finance-payee-selector__hint">可选择档案中的银行卡，也可手填本笔账户。</p>
      </el-form-item>
    </template>

    <template v-else-if="fields.payeeType === 'UNIT'">
      <el-form-item label="收款单位" :error="fieldErrors?.payeeCounterpartyObjectId" data-validation-field="payeeCounterpartyObjectId">
        <el-select :model-value="selectedUnitOptionKey" filterable clearable :disabled="selectionLocked || unitSelectionDisabled || createAccountLoading"
          :loading="unitOptionsLoading" placeholder="按名称搜索并选择收款单位" @update:model-value="pickUnitObject">
          <el-option v-for="item in unitOptions" :key="unitOptionKey(item)" :value="unitOptionKey(item)"
            :label="`${item.name}${item.departmentName ? ' · ' + item.departmentName : ''}`">
            {{ `${item.name}${item.departmentName ? ' · ' + item.departmentName : ''} · ${unitCategoryLabel(item.category)}` }}
          </el-option>
          <template #empty>{{ unitOptionsError || '当前范围没有可选单位，可手填本笔账户。' }}</template>
        </el-select>
        <p v-if="unitOptionsError" class="finance-payee-selector__error">{{ unitOptionsError }}</p>
      </el-form-item>
      <el-form-item label="单位收款账户（选填）" :error="fieldErrors?.payeeAccountReferenceId" data-validation-field="payeeAccountReferenceId">
        <el-select :model-value="fields.payeeAccountReferenceId" filterable clearable :disabled="selectionLocked || !fields.payeeCounterpartyObjectId"
          :loading="unitAccountsLoading" placeholder="可选已维护账户；也可在下方填写本笔账户" @update:model-value="pickAccount">
          <template v-if="fields.payeeCounterpartyCategory === 'OWNER'">
            <el-option v-for="account in unitAccounts" :key="account.accountReferenceId" :value="account.accountReferenceId"
              :label="`${account.accountName} · ${account.bankName} · ${maskFinanceAccountNumber(account.maskedAccountNumber)}`" />
          </template>
          <template v-else>
            <el-option-group v-for="group in unitAccountGroups" :key="group.attribute" :label="group.label">
              <el-option v-for="account in group.accounts" :key="account.accountReferenceId" :value="account.accountReferenceId"
                :label="`${account.accountName} · ${account.bankName} · ${maskFinanceAccountNumber(account.maskedAccountNumber)}`" />
            </el-option-group>
          </template>
          <template #empty>{{ unitAccountsError || '该单位暂无已维护账户，可在下方填写本笔账户。' }}</template>
        </el-select>
        <p v-if="unitAccountsError" class="finance-payee-selector__error">{{ unitAccountsError }}</p>
        <p class="finance-payee-selector__hint">已维护账户可直接选择；一次性收款或未维护的账户可在下方填写户名、完整账号和开户行。</p>
      </el-form-item>
    </template>

    <p v-if="localError || createError" class="finance-payee-selector__error full-row">{{ localError || createError }}</p>
  </div>
</template>

<style scoped lang="scss" src="./FinancePayeeSelector.scss"></style>
