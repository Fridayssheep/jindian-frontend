<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BusinessAttachmentRows from '../../../documents/BusinessAttachmentRows/BusinessAttachmentRows.vue'
import { Upload } from '@element-plus/icons-vue'
import type { FormFieldErrors } from '../../../../composable/useFormSubmitValidation'
import { bankAccountNumberInput, financeBankAccountIssue, financeBankAccountTypeLabel } from '../../../../mappings/financeBankAccount'
import FinanceBankAccountFields from '../../FinanceBankAccountFields/FinanceBankAccountFields.vue'
import { maskFinanceAccountNumber } from '../../../../mappings/financePayee'
import type { FinanceBankTransactionDraft, FinanceConfirmationAccount, FinanceConfirmationEvidence } from '../../../../types/finance/FinancePaymentConfirmation'

const props = withDefaults(defineProps<{
  line: FinanceBankTransactionDraft
  evidenceIds: string[]
  accounts: FinanceConfirmationAccount[]
  evidence: FinanceConfirmationEvidence[]
  subjectName: string
  first?: boolean
  allowManualAccount?: boolean
  dateValueFormat?: string
  accountsLoading?: boolean
  evidenceLoading?: boolean
  inlineUpload?: boolean
  kind?: 'PAYMENT' | 'INCOME'
  fieldErrors?: FormFieldErrors
  fieldPrefix?: string
}>(), { first: false, allowManualAccount: false, dateValueFormat: 'YYYY-MM-DDTHH:mm:ss', accountsLoading: false, evidenceLoading: false, inlineUpload: false, kind: 'PAYMENT', fieldPrefix: 'bankTransactions.0' })
const emit = defineEmits<{
  change: [patch: Partial<FinanceBankTransactionDraft>]
  selectAccount: [id: string]
  manualAccount: []
  updateEvidence: [ids: string[]]
  removeEvidence: [id: string]
  replaceEvidence: [id: string]
}>()
const documentEvidenceRows = computed(() => props.evidence.filter(item => item.contentUrl).map(item => ({ ...item, id: item.attachmentId, name: item.filename })))
const selectedAccount = computed(() => {
  const candidate = props.accounts.find(item => item.accountReferenceId === props.line.accountReferenceId)
  return candidate && !financeBankAccountIssue(candidate) ? candidate : undefined
})
const selectedAccountId = computed(() => selectedAccount.value?.accountReferenceId || '')
const unavailableAccount = computed(() => Boolean(props.line.accountReferenceId) && !selectedAccount.value)
const snapshot = computed(() => {
  const account = selectedAccount.value
  return {
    accountName: account?.accountName || (props.allowManualAccount ? props.line.accountName : ''),
    bankName: account?.bankName || (props.allowManualAccount ? props.line.bankName : ''),
    maskedAccountNumber: maskFinanceAccountNumber(account?.maskedAccountNumber || (props.allowManualAccount ? props.line.maskedAccountNumber : '')),
  }
})
const snapshotFilled = computed(() => Object.values(snapshot.value).some(Boolean))
/** 上传面板默认收起；凭证读取完成且确实为空时才自动展开，避免加载期间误展开。 */
const uploadOpen = ref(false)
let uploadAutoOpened = false
watch([() => props.evidenceLoading, () => props.evidence.length], ([loading, count]) => {
  if (count > 0) {
    if (uploadAutoOpened) { uploadOpen.value = false; uploadAutoOpened = false }
    return
  }
  if (!loading) { uploadOpen.value = true; uploadAutoOpened = true }
}, { immediate: true })
function closeUploadOnSelect(visible: boolean) { if (visible) uploadOpen.value = false }
/** 同名凭证（例如同一文件重复上传）追加序号，避免下拉出现无法区分的重复项。 */
function evidenceOptionLabel(item: FinanceConfirmationEvidence) {
  const sameName = props.evidence.filter(candidate => candidate.filename === item.filename)
  if (sameName.length < 2) return item.filename
  const order = sameName.findIndex(candidate => candidate.attachmentId === item.attachmentId) + 1
  return `${item.filename}（第 ${order} 份）`
}
function selectAccount(id: string | null | undefined) {
  const referenceId = id || ''
  emit('change', { accountReferenceId: referenceId })
  emit('selectAccount', referenceId)
}
</script>

<template>
  <el-form label-position="top" class="finance-confirmation-fields">
    <el-form-item :label="kind === 'INCOME' ? '实际到账金额（元）' : '实际付款金额（元）'" required :error="fieldErrors?.[`${fieldPrefix}.amount`]" :data-validation-field="`${fieldPrefix}.amount`">
      <el-input-number :model-value="line.amount" :min="fieldErrors === undefined ? 0.01 : undefined" :precision="2" :controls="false" @update:model-value="emit('change', { amount: $event ?? 0 })" />
    </el-form-item>
    <el-form-item :label="kind === 'INCOME' ? '实际到账时间' : '实际付款时间'" required :error="fieldErrors?.[`${fieldPrefix}.occurredAt`]" :data-validation-field="`${fieldPrefix}.occurredAt`">
      <el-date-picker :model-value="line.occurredAt" type="datetime" :value-format="dateValueFormat" :clearable="false" @update:model-value="emit('change', { occurredAt: $event || '' })" />
    </el-form-item>
    <el-form-item class="finance-confirmation-wide" :required="!allowManualAccount" :error="fieldErrors?.[`${fieldPrefix}.accountReferenceId`]" :data-validation-field="`${fieldPrefix}.accountReferenceId`">
      <template #label><span class="finance-confirmation-account-label">{{ kind === 'INCOME' ? '实际收款账户' : '实际付款账户' }}<small>主体：{{ subjectName }}</small></span></template>
      <el-select :model-value="selectedAccountId" :aria-label="kind === 'INCOME' ? '实际收款账户' : '实际付款账户'" :clearable="allowManualAccount" filterable :loading="accountsLoading" :placeholder="allowManualAccount ? '选择账号快捷填入下方信息' : '选择当前单据可用账户'" @update:model-value="selectAccount">
        <el-option v-for="item in accounts" :key="item.accountReferenceId" :value="item.accountReferenceId" :disabled="!!financeBankAccountIssue(item)" :label="`${item.accountName} · ${maskFinanceAccountNumber(item.maskedAccountNumber)} · ${item.bankName} · ${financeBankAccountTypeLabel(item)}${financeBankAccountIssue(item) ? `（${financeBankAccountIssue(item)}）` : ''}`" />
      </el-select>
      <small v-if="unavailableAccount" class="finance-confirmation-account-issue">原账户已不可用，请重新选择有效账户。</small>
    </el-form-item>
    <FinanceBankAccountFields v-if="allowManualAccount" :account-name="line.accountName" :bank-card="line.maskedAccountNumber" :bank-name="line.bankName"
      :labels="first ? { accountName: '实际账户户名', bankCard: '实际银行卡号', bankName: '实际开户银行' } : { accountName: '账户户名', bankCard: '银行卡号', bankName: '开户银行' }"
      @update:account-name="emit('change', { accountName: $event })" @update:bank-card="emit('change', { maskedAccountNumber: $event })" @update:bank-name="emit('change', { bankName: $event })" @input="emit('manualAccount')" />
    <template v-else>
      <div v-if="snapshotFilled" class="finance-confirmation-account-snapshot finance-confirmation-wide" :aria-label="first ? '实际收付账户资料' : '本笔实际收付账户资料'">
        <div><span>账户户名</span><strong>{{ snapshot.accountName || '未填写' }}</strong></div>
        <div><span>开户银行</span><strong>{{ snapshot.bankName || '未填写' }}</strong></div>
        <div><span>收付账号</span><strong>{{ snapshot.maskedAccountNumber || '未填写' }}</strong></div>
      </div>
    </template>
    <div class="finance-confirmation-evidence finance-confirmation-wide">
      <el-form-item :label="kind === 'INCOME' ? '到账凭证' : '付款凭证'" required :error="fieldErrors?.[`${fieldPrefix}.evidenceAttachmentIds`]" :data-validation-field="`${fieldPrefix}.evidenceAttachmentIds`">
        <el-select :model-value="evidenceIds.filter(id => evidence.some(item => item.attachmentId === id))" multiple filterable collapse-tags collapse-tags-tooltip :max-collapse-tags="2" placeholder="选择已上传的银行回单或支付凭证" @visible-change="closeUploadOnSelect" @update:model-value="emit('updateEvidence', $event)">
          <el-option v-for="item in evidence" :key="item.attachmentId" :value="item.attachmentId" :label="evidenceOptionLabel(item)" />
        </el-select>
        <small v-if="evidence.length" class="finance-confirmation-evidence-hint">可复用已上传回单。申请票据和合同不能作为实际收付凭证。</small>
        <small v-else-if="evidenceLoading" class="finance-confirmation-evidence-hint">正在读取凭证…</small>
        <slot v-else name="empty-evidence">
          <small class="finance-confirmation-evidence-hint">{{ kind === 'INCOME' && !$slots.upload ? '当前无可用到账凭证，请退回申请人补充银行回单。' : '尚无实际收付凭证，请上传银行回单或支付凭证。' }}</small>
        </slot>
        <BusinessAttachmentRows v-if="first" :files="documentEvidenceRows" label="文件柜版本凭证"
          @remove="emit('removeEvidence', $event)" @replace="emit('replaceEvidence', $event)" />
      </el-form-item>
      <div v-if="$slots.upload && inlineUpload" class="finance-confirmation-upload-inline"><slot name="upload" /></div>
      <div v-else-if="$slots.upload" class="finance-confirmation-upload-panel">
        <el-button class="finance-confirmation-upload-trigger" :icon="Upload" @click="uploadOpen = !uploadOpen">{{ uploadOpen ? '收起上传' : evidence.length ? '补充实际收付凭证' : '上传实际收付凭证' }}</el-button>
        <div v-if="uploadOpen" class="finance-confirmation-upload-body"><slot name="upload" /></div>
      </div>
    </div>
    <details class="finance-confirmation-bank-details finance-confirmation-wide" :open="Boolean(line.bankTransactionReference || line.counterpartyName || line.counterpartyMaskedAccountNumber)">
      <summary>补充银行流水信息（选填）</summary>
      <div class="finance-confirmation-fields">
        <el-form-item label="银行流水号"><el-input :model-value="line.bankTransactionReference" @update:model-value="emit('change', { bankTransactionReference: $event })" /></el-form-item>
        <el-form-item label="对方户名"><el-input :model-value="line.counterpartyName" @update:model-value="emit('change', { counterpartyName: $event })" /></el-form-item>
        <el-form-item label="对方脱敏账号"><el-input :model-value="line.counterpartyMaskedAccountNumber" v-bind="bankAccountNumberInput" @update:model-value="emit('change', { counterpartyMaskedAccountNumber: $event })" /></el-form-item>
      </div>
    </details>
  </el-form>
</template>
<style scoped lang="scss" src="./FinanceBankTransactionFields.scss"></style>
