<script setup lang="ts">
import { financeDocumentAccept } from '../../../config/documentFormats'
import BusinessAttachmentRows from '../../../components/documents/BusinessAttachmentRows/BusinessAttachmentRows.vue'
import BusinessFileInput from '../../../components/documents/BusinessFileInput/BusinessFileInput.vue'

import { financeResponsibilityName, financeResponsibilityNames } from '../../../mappings/financePartyPresentation'
import FinanceEvidenceUpload from '../../../components/finance/FinanceEvidenceUpload/FinanceEvidenceUpload.vue'
import FinanceRegistrationColumns from '../../../components/finance/FinanceRegistrationColumns/FinanceRegistrationColumns.vue'
import ApplicantOwnershipRepairDialog from '../../../components/finance/ApplicantOwnershipRepairDialog/ApplicantOwnershipRepairDialog.vue'
import { financeApplicantName, financeBusinessType, financeRecordTasks } from '../../../mappings/financeRecordPresentation'
import type { FinanceRegistrationColumnContext } from '../../../types/finance/FinanceRegistrationColumnContext'
import ActionButton from '../../../components/ActionButton/ActionButton.vue'
import ListExportButton from '../../../components/ListExportButton/ListExportButton.vue'
import type { FinanceSubjectResources } from '../../../types/finance/FinanceSubjects'
import { financeSubjectLabel } from '../../../mappings/financeSubjects'
import { computed, ref, toRefs, shallowReactive, watch } from 'vue'
import type { BrandFinanceRecord } from '../../../types/finance/OwnLedgerApi'
import { entrustmentChoiceFromStatus, entrustmentStatusLabel } from '../../../mappings/FinanceEntrustmentStatus'
import { focusFirstFormError, submitFormOnEnter } from '../../../composable/useFormSubmitValidation'
import FinancePaymentConfirmation from '../../../components/finance/FinancePaymentConfirmation/FinancePaymentConfirmation.vue'
import FinanceInvoiceAttachments from '../../../components/finance/FinanceInvoiceAttachments/FinanceInvoiceAttachments.vue'
import FinanceAttachmentCorrectionDialog from '../../../components/finance/FinanceAttachmentCorrectionDialog/FinanceAttachmentCorrectionDialog.vue'
import { financeAttachmentType } from '../../../mappings/financeAttachmentPolicy'
import type { BrandFinanceAttachment } from '../../../types/finance/OwnLedgerApi'
import type { OwnLedgerWorkspaceModel } from '../../../composable/finance/useOwnLedgerWorkspace'
import FinanceDelegatedCompletionFields from '../../../components/finance/FinanceDelegatedCompletionFields/FinanceDelegatedCompletionFields.vue'
import FinanceWorkspaceView from '../FinanceWorkspaceView/FinanceWorkspaceView.vue'
import FinanceActionDialog from './OwnLedgerActionDialog/OwnLedgerActionDialog.vue'
import BrandFinanceRecordDrawer from './OwnLedgerRecordDrawer/OwnLedgerRecordDrawer.vue'
import FinanceRegistrationForm from './OwnLedgerRegistrationForm/OwnLedgerRegistrationForm.vue'
import BrandTaskFinanceForm from './OwnLedgerTaskForm/OwnLedgerTaskForm.vue'
import './OwnLedgerWorkspaceView.scss'
const props = defineProps<FinanceSubjectResources & { model: OwnLedgerWorkspaceModel }>()
const { clearTaskBinding, bindSourceTask, sourceDraft, writeBlockedReason, createCustomer, workspace, identity, formApplicantPersonId, formApplicantName, contextsQuery, selectedContext, kind, isForm, isEdit, sourceTaskId, assistanceTask, assistanceCreateAllowed, isList, pageHeading, records, detailQuery, selected, actionMode, actionDialogVisible, activeRecord, history, attachments, actionAttachments, confirmEvidenceIds, actionReason, actionFiles, mutationError, availableEvidence, confirmation, extraBankLines, transferTotal, allocationOptions, allocationLines, allocationTotal, addBrandAllocation, addBrandBankLine, chooseExtraAccount, bankAccounts, counterpartyCustomers, counterpartyDepartments, createdCustomer, directoryMutation, actionDialogTitle, actionConfirmText, actionConfirmDisabled, mutation, listState, recordError, recordDrawer, createRegistration, statusLabel, money, recordNumber, operateOnRecord, editRecord, cancelForm, saveRegistration, submitRegistration, openCommand, confirmCommand, chooseAccount, chooseActionFiles, openAttachment, financeWorkflowDisplayStatus, statusOptions, lookupStatusTagMeta, financeError, payeePersons, payeeAccounts, payeeUnitOptions, payeeUnitAccountContext, selectedPayeeUnitContext, createdPayee, createdPayeeAccount, payeeActionBusy, payeeActionError, onPayeeSelectionChange, createPersonalPayee, createPersonalPayeeAccount } = toRefs(shallowReactive(props.model))
const { canMaintainPayees, canMaintainBankAccounts, canMaintainUnitBankAccounts, accountSelectionRevision, payeeUnitOptionsLoading, payeeUnitOptionsError } = toRefs(shallowReactive(props.model))
const { registrationDelegationOptions, registrationDelegationLoading, registrationDelegationError } = toRefs(shallowReactive(props.model))
const { confirmationAllocationsAvailable } = toRefs(shallowReactive(props.model))
const { createOwnAccount, accountCreateScope } = toRefs(shallowReactive(props.model))
const { confirmationIssue, invoiceReviewIssue, invoiceReviewMode, uploadConfirmationEvidence } = toRefs(shallowReactive(props.model))
const { confirmationEvidenceLoading, confirmationEvidenceError, retryConfirmationEvidence } = toRefs(shallowReactive(props.model))
const { assistanceSourceTaskId, assistanceFormReady, assistanceSourceIssue, pendingPrimaryTask, sourceDraftNotice, sourceDefaultsGeneration, formScopeKey } = toRefs(shallowReactive(props.model))
const { registrationErrorTaskId } = toRefs(shallowReactive(props.model))
const workspaceRoot = ref<HTMLElement | null>(null)
watch(registrationErrorTaskId, taskId => {
  if (taskId) void focusFirstFormError(workspaceRoot.value, '[data-registration-error]')
})
const { actionFormRoot, actionFieldErrors, uploadFormRoot, uploadFieldError, allocationRowKey } = toRefs(shallowReactive(props.model))
const invoiceAttachmentCount = computed(() => props.model.attachments.data.value?.filter((item: BrandFinanceAttachment) => item.attachmentType === 'INVOICE').length || 0)
const registrationAttachmentRows = computed(() => {
  const row = selected.value
  if (!isEdit.value || !row) return []
  const isIncome = row.kind === 'INCOME'
  return (attachments.value.data.value || [])
    .filter((file: BrandFinanceAttachment) => file.attachmentType === (isIncome ? 'EVIDENCE' : 'INVOICE'))
    .map(props.model.attachmentRow)
})
const { repairTarget, repairVisible, repairCandidates, maintenanceError, maintenanceMutation, removeRecord, openApplicantRepair, submitApplicantRepair } = toRefs(shallowReactive(props.model))
const listFilters = computed(() => workspace.value[kind.value])
const entrustmentOptions = [
  { value: 'ALL', label: '全部' }, { value: 'YES', label: '是' },
  { value: 'NO', label: '否' }, { value: 'PENDING', label: '待确认' },
]
function entrustmentValue(row: BrandFinanceRecord) {
  return entrustmentChoiceFromStatus(row.details?.entrusted ?? (row.sourceType === 'TASK_ASSISTANCE' ? true : undefined))
}
function columnContext(row: BrandFinanceRecord): FinanceRegistrationColumnContext {
  const tasks = financeRecordTasks(row)
  const primary = financeSubjectLabel(row.details, 'PRIMARY', props.financeDictionaries)
  const secondary = financeSubjectLabel(row.details, 'SECONDARY', props.financeDictionaries)
  return { taskName: tasks.primary || (row.taskId ? '一级任务名称未记录' : '未关联一级任务'), projectName: tasks.project || '—', primarySubject: primary, secondarySubject: secondary,
    category: `${primary} / ${secondary}`, incomeType: financeBusinessType(row),
    counterparty: financeResponsibilityName(row.partyDisplay), responsibilityNames: financeResponsibilityNames(row.partyDisplay), remitterAccountName: String(row.details?.remitterName || '未提供'),
    entrusted: entrustmentStatusLabel(entrustmentValue(row)), applicant: financeApplicantName(row) }
}
const incomeTypeOptions = computed(() => [...new Set<string>((records.value.data.value || []).filter((row: BrandFinanceRecord) => row.allowedActions.includes('READ')).map((row: BrandFinanceRecord) => row.typeCode || ''))]
  .map(value => ({ value: value || 'UNCONFIRMED', label: financeBusinessType({ typeCode: value }) })))
const filteredRows = computed(() => (records.value.data.value || []).filter((row: BrandFinanceRecord) => {
  if (!row.allowedActions.includes('READ')) return false
  const filters = listFilters.value
  const statusMatches = filters.appliedStatus === 'ALL' || financeWorkflowDisplayStatus.value(row.status, row.executionRole) === filters.appliedStatus || filters.appliedStatus === 'SUPERVISOR_REVIEW' && row.status === 'SUBMITTED'
  if (!statusMatches) return false
  if (kind.value === 'PAYMENT' && filters.appliedEntrusted !== 'ALL') {
    const entrusted = entrustmentValue(row)
    if (filters.appliedEntrusted !== (entrusted === true ? 'YES' : entrusted === false ? 'NO' : 'PENDING')) return false
  }
  if (kind.value === 'INCOME' && filters.appliedType !== 'ALL' && (row.typeCode || 'UNCONFIRMED') !== filters.appliedType) return false
  const context = columnContext(row), tasks = financeRecordTasks(row)
  const search = [recordNumber.value(row), row.subjectName, context.counterparty, context.responsibilityNames, context.remitterAccountName, context.category, tasks.primary, tasks.secondary, tasks.project].join(' ').toLocaleLowerCase('zh-CN')
  return !filters.appliedKeyword.trim() || search.includes(filters.appliedKeyword.trim().toLocaleLowerCase('zh-CN'))
}))
const listRows = computed(() => filteredRows.value.slice((listFilters.value.page - 1) * listFilters.value.pageSize, listFilters.value.page * listFilters.value.pageSize)
  .map((row: BrandFinanceRecord) => row.kind === 'PAYMENT' ? { ...row, amount: row.requestedAmount } : row))
watch(() => listFilters.value.pageSize, () => { listFilters.value.page = 1 })
watch(() => filteredRows.value.length, count => { listFilters.value.page = Math.min(listFilters.value.page, Math.max(1, Math.ceil(count / listFilters.value.pageSize))) })
function applyFilters() {
  const filters = listFilters.value
  filters.appliedKeyword = filters.keyword.trim(); filters.appliedStatus = filters.statusFilter
  filters.appliedEntrusted = filters.entrustedFilter; filters.appliedType = filters.typeFilter; filters.page = 1
}
function resetFilters() {
  Object.assign(listFilters.value, { keyword: '', statusFilter: 'ALL', entrustedFilter: 'ALL', typeFilter: 'ALL' })
  applyFilters()
}
function exportPayments() {
  const rows = filteredRows.value.map((row: BrandFinanceRecord) => {
    const context = columnContext(row)
    return [recordNumber.value(row), context.taskName, context.projectName, context.category, context.responsibilityNames, context.entrusted, context.applicant, money.value(row.requestedAmount), statusLabel.value(financeWorkflowDisplayStatus.value(row.status, row.executionRole))]
  })
  props.model.exportFinanceRows(['请款编号', '一级任务', '项目', '财务科目类型', '责任对方', '是否委托', '申请人', '申请金额（元）', '办理状态'], rows, '请款记录')
}
function selectProof(file: File) {
  actionFiles.value = [file]
  void uploadConfirmationEvidence.value()
}
const actionAttachmentRows = computed(() => (actionAttachments.value.data.value || []).map(props.model.attachmentRow))
function openInvoiceAttachment(id: string) {
  const item = props.model.actionAttachments.data.value?.find((item: BrandFinanceAttachment) => item.attachmentId === id)
  if (item) props.model.openAttachment(item, true)
}
</script>
<template>
  <FinanceAttachmentCorrectionDialog :model="model.attachmentCorrection" />
  <div ref="workspaceRoot" class="brand-finance-page">
    <el-skeleton v-if="contextsQuery.isLoading.value" :rows="8" animated />
    <el-result v-else-if="contextsQuery.error.value" icon="error" title="品牌主体核验失败" :sub-title="financeError(contextsQuery.error.value)"><template #extra><el-button type="primary" @click="contextsQuery.refetch.value()">重新核验</el-button></template></el-result>
    <template v-else>
    <el-alert v-if="writeBlockedReason && !actionDialogVisible" :title="writeBlockedReason" type="warning" :closable="false" show-icon />
    <div v-if="mutationError && !actionDialogVisible" :data-registration-error="registrationErrorTaskId ? '' : undefined" :tabindex="registrationErrorTaskId ? 0 : undefined">
      <el-alert class="brand-finance-error" :title="mutationError" type="error" show-icon closable @close="mutationError = ''; registrationErrorTaskId = ''">
        <template v-if="registrationErrorTaskId" #default><slot name="registration-error-task" :task-id="registrationErrorTaskId" /></template>
      </el-alert>
    </div>
    <div v-if="!isList && !isForm" class="brand-finance-heading"><h1>{{ pageHeading }}</h1></div>


    <template v-if="isForm">
      <el-alert v-if="sourceDraftNotice" :title="sourceDraftNotice" type="warning" :closable="false" show-icon />
      <template v-if="sourceTaskId || selected?.sourceType === 'TASK_ASSISTANCE'">
        <el-skeleton v-if="!assistanceFormReady" :rows="6" animated />
        <el-alert v-else-if="isEdit && !selected?.allowedActions.includes('EDIT')" title="当前记录没有修改权限，请返回记录详情查看可办动作。" type="warning" :closable="false" />
        <BrandTaskFinanceForm :finance-dictionaries="financeDictionaries" :finance-dictionaries-loading="financeDictionariesLoading" :finance-dictionaries-error="financeDictionariesError" v-else :key="`${formScopeKey}:${assistanceSourceTaskId}:${sourceDefaultsGeneration}`" :kind="kind" :source-task-id="assistanceSourceTaskId" :source-issue="assistanceSourceIssue" :initial-draft="sourceDraft" :subject-id="selectedContext?.subjectId || ''" :subject-name="selectedContext?.subjectName || ''" :task="assistanceTask.data.value" :record="isEdit ? selected : null" :accounts="bankAccounts.data.value || []" :accounts-loading="bankAccounts.isFetching.value" :account-error="bankAccounts.error.value ? financeError(bankAccounts.error.value) : ''" :account-selection-revision="accountSelectionRevision" :loading="mutation.isLoading.value"
          :invoice-attachment-count="invoiceAttachmentCount" :uploaded-attachments="registrationAttachmentRows" :invoice-attachments-loading="attachments.isFetching.value" :invoice-attachments-error="attachments.error.value ? financeError(attachments.error.value) : ''"
          :applicant-name="formApplicantName" :applicant-person-id="formApplicantPersonId"
          :create-own-account="createOwnAccount" :account-create-scope="accountCreateScope"
          :can-maintain-payees="canMaintainPayees" :can-maintain-bank-accounts="canMaintainBankAccounts" :can-maintain-unit-bank-accounts="canMaintainUnitBankAccounts"
          :personal-payees="payeePersons.data.value || []" :personal-accounts="payeeAccounts.data.value || []" :unit-payee-options="payeeUnitOptions" :unit-payee-accounts="selectedPayeeUnitContext?.accounts || []"
          :personal-payees-loading="payeePersons.isLoading.value" :personal-accounts-loading="payeeAccounts.isLoading.value" :unit-payee-options-loading="payeeUnitOptionsLoading" :unit-payee-accounts-loading="payeeUnitAccountContext.isLoading.value"
          :personal-payees-error="payeePersons.error.value?.message || ''" :personal-accounts-error="payeeAccounts.error.value?.message || ''" :unit-payee-options-error="payeeUnitOptionsError" :unit-payee-accounts-error="payeeUnitAccountContext.error.value?.message || ''"
          :created-payee="createdPayee" :created-payee-account="createdPayeeAccount" :payee-action-busy="payeeActionBusy" :payee-action-error="payeeActionError"
          @save="saveRegistration" @submit="submitRegistration" @cancel="cancelForm" @payee-change="onPayeeSelectionChange" @create-payee="createPersonalPayee" @create-payee-account="createPersonalPayeeAccount"
          @remove-attachment="model.attachmentCorrection.open('REMOVE', $event)" @replace-attachment="model.attachmentCorrection.open('REPLACE', $event)">
          <template v-if="$slots['task-binding']" #task-binding="slotProps"><slot name="task-binding" v-bind="slotProps" :task-id="assistanceSourceTaskId || undefined" :pending-primary-task="null" :locked="isEdit" :bind-task="bindSourceTask" :clear-task="clearTaskBinding" /></template>
          <template v-if="$slots['task-binding']" #task-columns="slotProps"><slot name="task-binding" :receipt-amount-editable="false" :update-receipt-amount="undefined" v-bind="slotProps" :task-id="assistanceSourceTaskId || undefined" :pending-primary-task="null" :receipt-amount="undefined" :locked="isEdit" :bind-task="bindSourceTask" :clear-task="clearTaskBinding" /></template>
        </BrandTaskFinanceForm>
      </template>
      <FinanceRegistrationForm :finance-dictionaries="financeDictionaries" :finance-dictionaries-loading="financeDictionariesLoading" :finance-dictionaries-error="financeDictionariesError" :key="formScopeKey" :initial-draft="sourceDraft"
        v-else-if="!isEdit || selected"
        :kind="kind"
        :mode="isEdit ? 'EDIT' : 'CREATE'"
        :pending-project-name="pendingPrimaryTask?.projectName"
        :record="selected"
        :applicant-name="formApplicantName"
        :applicant-person-id="formApplicantPersonId"
        :subject-name="selectedContext?.subjectName || ''"
        :subject-id="selectedContext?.subjectId || ''"
        :delegation-options="registrationDelegationOptions"
        :delegation-options-loading="registrationDelegationLoading"
        :delegation-options-error="registrationDelegationError"
        :invoice-attachment-count="invoiceAttachmentCount"
        :uploaded-attachments="registrationAttachmentRows"
        :invoice-attachments-loading="attachments.isFetching.value"
        :invoice-attachments-error="attachments.error.value ? financeError(attachments.error.value) : ''"
        :accounts="bankAccounts.data.value || []"
        :create-own-account="createOwnAccount"
        :account-create-scope="accountCreateScope"
        :customers="counterpartyCustomers.data.value || []"
        :departments="counterpartyDepartments.data.value || []"
        :counterparties-loading="counterpartyCustomers.isLoading.value || counterpartyDepartments.isLoading.value"
        :counterparty-error="counterpartyCustomers.error.value || counterpartyDepartments.error.value ? financeError(counterpartyCustomers.error.value || counterpartyDepartments.error.value) : ''"
        :created-customer="createdCustomer"
        :accounts-loading="bankAccounts.isLoading.value"
        :accounts-error="bankAccounts.error.value ? financeError(bankAccounts.error.value) : ''"
        :account-selection-revision="accountSelectionRevision"
        :loading="mutation.isLoading.value || directoryMutation.isLoading.value"
        :can-maintain-payees="canMaintainPayees" :can-maintain-bank-accounts="canMaintainBankAccounts" :can-maintain-unit-bank-accounts="canMaintainUnitBankAccounts"
          :personal-payees="payeePersons.data.value || []"
        :personal-accounts="payeeAccounts.data.value || []"
        :unit-payee-options="payeeUnitOptions"
        :unit-payee-accounts="selectedPayeeUnitContext?.accounts || []"
        :personal-payees-loading="payeePersons.isLoading.value"
        :personal-accounts-loading="payeeAccounts.isLoading.value"
        :unit-payee-options-loading="payeeUnitOptionsLoading"
        :unit-payee-accounts-loading="payeeUnitAccountContext.isLoading.value"
        :personal-payees-error="payeePersons.error.value?.message || ''"
        :personal-accounts-error="payeeAccounts.error.value?.message || ''"
        :unit-payee-options-error="payeeUnitOptionsError"
        :unit-payee-accounts-error="payeeUnitAccountContext.error.value?.message || ''"
        :created-payee="createdPayee"
        :created-payee-account="createdPayeeAccount"
        :payee-action-busy="payeeActionBusy"
        :payee-action-error="payeeActionError"
        @remove-attachment="model.attachmentCorrection.open('REMOVE', $event)" @replace-attachment="model.attachmentCorrection.open('REPLACE', $event)"
        @save="saveRegistration"
        @submit="submitRegistration"
        @cancel="cancelForm"
        @clear-pending-primary="clearTaskBinding"
        @create-customer="createCustomer"
        @payee-change="onPayeeSelectionChange"
        @create-payee="createPersonalPayee"
        @create-payee-account="createPersonalPayeeAccount"
      >
        <template v-if="$slots['task-binding']" #task-binding="slotProps"><slot name="task-binding" :receipt-amount-editable="false" :update-receipt-amount="undefined" v-bind="slotProps" :task-id="undefined" :pending-primary-task="pendingPrimaryTask" :locked="isEdit" :bind-task="bindSourceTask" :clear-task="clearTaskBinding" /></template>
        <template v-if="$slots['task-binding']" #task-columns="slotProps"><slot name="task-binding" :receipt-amount-editable="false" :update-receipt-amount="undefined" v-bind="slotProps" :task-id="undefined" :pending-primary-task="pendingPrimaryTask" :receipt-amount="undefined" :locked="isEdit" :bind-task="bindSourceTask" :clear-task="clearTaskBinding" /></template>
      </FinanceRegistrationForm>
      <el-skeleton v-else-if="detailQuery.isLoading.value" :rows="10" animated />
      <el-alert v-if="bankAccounts.error.value" :title="financeError(bankAccounts.error.value)" type="error" show-icon />
    </template>

    <template v-if="isList">
    <!-- @vue-generic {BrandFinanceRecord} -->
    <FinanceWorkspaceView :key="formScopeKey" status-domain="brand.finance" :filter-state="listFilters" external-filtering :active="kind"
      :records="listRows" :state="listState" :error="financeError(records.error.value)"
      :record-number="recordNumber" :record-number-label="kind === 'PAYMENT' ? '请款编号' : '收款编号'"
      status-column-label="办理状态" :amount-label="kind === 'PAYMENT' ? '申请金额（元）' : '到账金额（元）'"
      :keyword-placeholder="kind === 'PAYMENT' ? '请款编号、往来方、财务科目或任务' : '收款编号、汇款户名或任务'"
      :show-subject="false" :show-counterparty="false" :show-time="false" :submit-with-edit="kind === 'INCOME'"
      :actions-min-width="420" pagination v-model:page="listFilters.page" v-model:page-size="listFilters.pageSize" :total="filteredRows.length"
      @create="createRegistration" @operate="operateOnRecord" @retry="() => records.refetch()"
      :extra-filter-label="kind === 'PAYMENT' ? '是否委托筛选' : '收款业务类型筛选'"
      :extra-filter-options="kind === 'PAYMENT' ? entrustmentOptions : incomeTypeOptions"
      :extra-filter-value="kind === 'PAYMENT' ? listFilters.entrustedFilter : listFilters.typeFilter"
      :applied-extra-filter="kind === 'PAYMENT' ? listFilters.appliedEntrusted : listFilters.appliedType"
      @update:extra-filter-value="kind === 'PAYMENT' ? listFilters.entrustedFilter = $event : listFilters.typeFilter = $event"
      @update:applied-extra-filter="kind === 'PAYMENT' ? listFilters.appliedEntrusted = $event : listFilters.appliedType = $event"
      @search="applyFilters" @reset="resetFilters">
      <template v-if="kind === 'PAYMENT'" #list-actions><ListExportButton :disabled="listState !== 'ready'" @click="exportPayments" /></template>
      <template #context-columns><!-- @vue-generic {BrandFinanceRecord} --><FinanceRegistrationColumns :kind="kind" task-label="一级任务" :context="columnContext" /></template>
      <template #extra-actions="{ row }">
        <ActionButton v-if="row.allowedActions.includes('REPAIR_APPLICANT')" type="warning" @click="openApplicantRepair(row)">修复申请人</ActionButton>
        <ActionButton v-if="row.allowedActions.includes('DELETE')" type="danger" :loading="maintenanceMutation.isLoading.value" @click="removeRecord(row)">删除</ActionButton>
      </template>
    </FinanceWorkspaceView>
    <el-alert v-if="maintenanceError && !repairVisible" :title="maintenanceError" type="error" :closable="false" />
    <ApplicantOwnershipRepairDialog v-model="repairVisible" :record-number="repairTarget ? recordNumber(repairTarget) : ''" :candidates="repairCandidates.data.value || []" :loading="repairCandidates.isFetching.value" :saving="maintenanceMutation.isLoading.value" :error="maintenanceError || (repairCandidates.error.value ? financeError(repairCandidates.error.value) : '')" @submit="submitApplicantRepair" />
    <BrandFinanceRecordDrawer
      v-if="isList"
      :finance-dictionaries="financeDictionaries"
      v-model="recordDrawer"
      :record="selected" :business-department-id="selectedContext?.departmentId"
      :loading="detailQuery.isLoading.value"
      :record-error="detailQuery.error.value ? recordError : ''"
      :applicant-name="identity.data.value?.displayName || ''"
      :attachments="attachments.data.value || []"
      :attachments-loading="attachments.isLoading.value"
      :attachments-error="attachments.error.value ? financeError(attachments.error.value) : ''"
      :history="history.data.value || []"
      :history-loading="history.isLoading.value"
      :history-error="history.error.value ? financeError(history.error.value) : ''"
      :busy="mutation.isLoading.value || maintenanceMutation.isLoading.value"
      @delete="removeRecord"
      @repair="openApplicantRepair"
      @edit="editRecord"
      @action="(action, row, source) => openCommand(row, action, source)"
      @attachment="openAttachment"
      @remove-attachment="model.attachmentCorrection.open('REMOVE', $event)" @replace-attachment="model.attachmentCorrection.open('REPLACE', $event)"
    />
    </template>
    <FinanceActionDialog v-model="actionDialogVisible" :title="actionDialogTitle" :confirm-text="actionConfirmText" :confirm-disabled="actionConfirmDisabled" :loading="mutation.isLoading.value" :width="actionMode === 'confirm' ? 'min(900px, calc(100vw - 32px))' : undefined" @confirm="confirmCommand()">
      <div v-if="activeRecord" class="brand-finance-action-summary">
        <div><span>登记编号</span><strong>{{ recordNumber(activeRecord) }}</strong></div>
        <div><span>当前状态</span><strong>{{ statusLabel(financeWorkflowDisplayStatus(activeRecord.status, activeRecord.executionRole)) }}</strong></div>
        <div><span>申请金额</span><strong>¥{{ money(activeRecord.requestedAmount) }}</strong></div>
      </div>

      <div ref="actionFormRoot" @keydown.enter="submitFormOnEnter($event, () => confirmCommand(actionMode === 'invoice-review' ? true : undefined), actionConfirmDisabled)">
      <template v-if="actionMode === 'submit'"></template>
      <template v-else-if="actionMode === 'approve'">
        <el-alert :title="activeRecord?.executionRole === 'DELEGATED_PAYMENT' ? '主管审核仅确认业务与往来计划。审核后由原发起人确认委托完成，本方无需财务付款确认；先款后票仍须完成补票审核。' : '主管审核仅确认业务与往来计划。实际收付款由本方财务继续核实，责任确认完成后才建立正式往来。'" type="info" :closable="false" />
        <FinanceInvoiceAttachments :business-department-id="selectedContext?.departmentId" v-if="activeRecord?.kind === 'PAYMENT' && activeRecord.invoiceMode === 'INVOICE_FIRST'" :attachments="actionAttachments.data.value || []"
          :loading="actionAttachments.isFetching.value" :error="actionAttachments.error.value ? financeError(actionAttachments.error.value) : ''"
          @retry="actionAttachments.refetch.value()" @open="openInvoiceAttachment"
          @remove="model.attachmentCorrection.open('REMOVE', $event)" @replace="model.attachmentCorrection.open('REPLACE', $event)" />
        <el-form label-position="top"><el-form-item label="审核意见（选填）"><el-input v-model="actionReason" type="textarea" :rows="3" maxlength="1000" /></el-form-item></el-form>
      </template>
      <template v-else-if="actionMode === 'return' && !invoiceReviewMode">
        <el-form label-position="top"><el-form-item label="退回原因（必填）" :error="actionFieldErrors.reason" data-validation-field="reason"><el-input v-model="actionReason" type="textarea" :rows="3" maxlength="1000" /></el-form-item></el-form>
      </template>
      <template v-else-if="invoiceReviewMode">
        <FinanceInvoiceAttachments :business-department-id="selectedContext?.departmentId" :attachments="actionAttachments.data.value || []" :loading="actionAttachments.isFetching.value"
          :error="actionAttachments.error.value ? financeError(actionAttachments.error.value) : ''" :awaiting-supplement="activeRecord?.status === 'TICKET_PENDING'"
          @retry="actionAttachments.refetch.value()" @open="openInvoiceAttachment"
          @remove="model.attachmentCorrection.open('REMOVE', $event)" @replace="model.attachmentCorrection.open('REPLACE', $event)" />
        <el-form label-position="top"><el-form-item :label="actionMode === 'return' ? '退回原因（必填）' : '审核意见（退回必填）'" :error="actionFieldErrors.reason" data-validation-field="reason"><el-input v-model="actionReason" type="textarea" :rows="3" maxlength="1000" placeholder="退回时必填" /></el-form-item></el-form>
      </template>
      <template v-else-if="actionMode === 'external-complete'">
        <FinanceDelegatedCompletionFields :kind="activeRecord?.kind" :invoice-mode="activeRecord?.invoiceMode" />
      </template>
      <template v-else-if="actionMode === 'attachment'">
        <template v-if="activeRecord?.kind === 'INCOME'">
          <p v-if="actionAttachments.isFetching.value" role="status">正在读取已关联回单…</p>
          <el-alert v-else-if="actionAttachments.error.value" title="已关联回单读取失败" type="error" :closable="false">
            <ActionButton @click="actionAttachments.refetch.value()">重新读取回单</ActionButton>
          </el-alert>
          <div v-if="actionAttachments.data.value?.length" aria-label="已关联回单" role="group">
            <p>已关联回单</p>
            <BusinessAttachmentRows :files="actionAttachmentRows" @remove="model.attachmentCorrection.open('REMOVE', $event)" @replace="model.attachmentCorrection.open('REPLACE', $event)" />
          </div>
        </template>
        <FinanceInvoiceAttachments v-else-if="activeRecord?.status === 'TICKET_PENDING'" :business-department-id="selectedContext?.departmentId"
          :attachments="actionAttachments.data.value || []" :loading="actionAttachments.isFetching.value"
          :error="actionAttachments.error.value ? financeError(actionAttachments.error.value) : ''" awaiting-supplement
          @retry="actionAttachments.refetch.value()" @open="openInvoiceAttachment"
          @remove="model.attachmentCorrection.open('REMOVE', $event)" @replace="model.attachmentCorrection.open('REPLACE', $event)" />
        <el-form label-position="top"><el-form-item :label="activeRecord?.kind === 'INCOME' ? (model.canUseSavedReceipt.value ? '追加到账回单（选填）' : '选择到账回单') : activeRecord?.status === 'TICKET_PENDING' ? '选择申请票据' : '选择实际付款凭证'" :required="!model.canUseSavedReceipt.value" :error="actionFieldErrors['upload.file']" data-validation-field="upload.file"><BusinessFileInput multiple :disabled="mutation.isLoading.value" :accept="financeDocumentAccept" @select="chooseActionFiles" /></el-form-item></el-form>
        <div v-if="actionFiles.length" class="brand-finance-action-files"><div v-for="(file,index) in actionFiles" :key="`${file.name}-${index}`" class="brand-finance-action-file"><span class="brand-finance-action-file-name">{{ file.name }}</span><ActionButton type="danger" :disabled="mutation.isLoading.value" @click="actionFiles.splice(index,1)">移除</ActionButton></div></div>
      </template>
      <template v-else-if="actionMode === 'confirm'">
      <el-alert v-if="confirmationEvidenceError" :title="confirmationEvidenceError" type="error" :closable="false"><el-button :loading="confirmationEvidenceLoading" @click="retryConfirmationEvidence">重新读取凭证</el-button></el-alert>
      <p v-if="activeRecord?.executionRole === 'ENTRUSTED_PAYMENT'" class="finance-confirmation-responsibility-hint">{{ activeRecord?.invoiceMode === 'PAID_BEFORE_INVOICE' ? '本方受托付款：确认实际支出后进入待补票，票据审核通过后建立对委托方的应收往来。' : '本方受托付款：确认实际支出后建立对委托方的应收往来。' }}</p>
      <FinancePaymentConfirmation :field-errors="actionFieldErrors" date-value-format="YYYY-MM-DDTHH:mm" :confirmation="confirmation" :lines="extraBankLines" inline-upload :first-evidence-ids="confirmEvidenceIds"
        :accounts="bankAccounts.data.value || []" :evidence="availableEvidence" :evidence-loading="confirmationEvidenceLoading" :subject-name="selectedContext?.subjectName || ''"
        :requested-amount="activeRecord ? money(activeRecord.requestedAmount) : ''" :transfer-total="money(transferTotal)"
        :kind="activeRecord?.kind" :expected-amount="Number(activeRecord?.requestedAmount)" :validation-message="confirmationIssue"
        :accounts-loading="bankAccounts.isFetching.value" :accounts-error="bankAccounts.error.value ? financeError(bankAccounts.error.value) : ''" @retry-accounts="bankAccounts.refetch.value()"
        @change="Object.assign(confirmation, $event)" @change-line="(index, patch) => Object.assign(extraBankLines[index], patch)"
        @select-account="chooseAccount" @select-line-account="(index, id) => chooseExtraAccount(extraBankLines[index], id)"
        @update-first-evidence="confirmEvidenceIds = $event" @update-line-evidence="(index, ids) => extraBankLines[index].evidenceAttachmentIds = ids"
        @add-line="addBrandBankLine" @remove-line="extraBankLines.splice($event, 1)"
        @remove-evidence="model.attachmentCorrection.open('REMOVE', $event)" @replace-evidence="model.attachmentCorrection.open('REPLACE', $event)">
        <template v-if="activeRecord?.allowedActions.includes('ATTACH') && financeAttachmentType(activeRecord) === 'PAYMENT_PROOF'" #upload>
          <div ref="uploadFormRoot"><FinanceEvidenceUpload :busy="mutation.isLoading.value" :filename="actionFiles[0]?.name" :error="uploadFieldError['upload.file']" :retry="Boolean(mutationError) && !confirmationEvidenceError" @select="selectProof" @retry="uploadConfirmationEvidence" /></div>
        </template>
        <template v-if="activeRecord?.kind === 'INCOME'" #empty-evidence>
          <div v-if="!confirmationEvidenceError">
            <small>当前无可用到账凭证，请退回申请人补充银行回单。</small>
            <ActionButton v-if="activeRecord?.allowedActions.includes('INCOME_RETURN')" type="warning" :disabled="mutation.isLoading.value"
              @click="activeRecord && openCommand(activeRecord, 'return', 'income-confirm')">退回补充回单</ActionButton>
          </div>
        </template>
        <template v-if="confirmationAllocationsAvailable" #allocations>
        <el-divider content-position="left">系统流水核销的往来</el-divider>
        <p>{{ activeRecord?.invoiceMode === 'PAID_BEFORE_INVOICE' ? '本次确认保存实际付款及已选责任核销；本单待新建的责任在补票审核通过后建立。' : '确认后按登记计划建立并核销往来；需要核销同一往来方的已有责任时，在此选择。' }}</p>
        <el-form><div v-for="(line,index) in allocationLines" :key="allocationRowKey(line)" class="brand-allocation-line">
          <el-form-item :error="actionFieldErrors[`allocations.${index}.obligationId`]" :data-validation-field="`allocations.${index}.obligationId`"><el-select v-model="line.obligationId" placeholder="选择未结清往来责任" filterable>
            <el-option v-for="item in allocationOptions" :key="item.id" :value="item.id" :label="`${item.obligationNo || '往来编号未返回'} · ${item.counterpartyName} · 余额 ${money(item.remainingAmount)}`" />
          </el-select></el-form-item>
          <el-form-item :error="actionFieldErrors[`allocations.${index}.amount`]" :data-validation-field="`allocations.${index}.amount`"><el-input-number v-model="line.amount" :precision="2" :controls="false" /></el-form-item>
          <ActionButton type="danger" @click="allocationLines.splice(index,1)">移除</ActionButton>
        </div>
        <el-form-item :error="actionFieldErrors.allocationTotal" data-validation-field="allocationTotal" tabindex="0"><div class="brand-bank-line-footer"><span>往来分配合计：{{ money(allocationTotal) }}</span><el-button @click="addBrandAllocation">添加往来责任</el-button></div></el-form-item></el-form>
        </template>
      </FinancePaymentConfirmation>
      </template>
      <el-alert v-if="writeBlockedReason || mutationError" class="brand-finance-action-error" :title="writeBlockedReason || mutationError" type="error" show-icon :closable="false" />
      </div>
      <template #footer="{ cancel }">
        <el-button @click="cancel">取消</el-button>
        <template v-if="actionMode === 'invoice-review'">
          <el-button :loading="mutation.isLoading.value" :disabled="mutation.isLoading.value || !!invoiceReviewIssue" @click="confirmCommand(false)">退回补充</el-button>
          <el-button type="primary" :loading="mutation.isLoading.value" :disabled="!!invoiceReviewIssue" @click="confirmCommand(true)">审核通过</el-button>
        </template>
        <el-button v-else type="primary" :loading="mutation.isLoading.value" :disabled="actionConfirmDisabled" @click="confirmCommand()">{{ actionConfirmText }}</el-button>
      </template>
    </FinanceActionDialog>
    </template>
  </div>
</template>
