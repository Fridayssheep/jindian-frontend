<script setup lang="ts">
import FinanceTaskParties from '../../../components/FinanceTaskParties/FinanceTaskParties.vue'
import { selectedBusinessDepartment } from '../../../services/http/client'
import { documentVersionContentUrl } from '../../../../../shared/services/documents/documentUpload'
import FinanceDelegatedCompletionFields from '../../../../../shared/components/finance/FinanceDelegatedCompletionFields/FinanceDelegatedCompletionFields.vue'
import { financeResponsibilityName, financeResponsibilityNames } from '../../../../../shared/mappings/financePartyPresentation'
import FinanceRegistrationColumns from '../../../../../shared/components/finance/FinanceRegistrationColumns/FinanceRegistrationColumns.vue'
import TableRowActions from '../../../../../shared/components/TableRowActions/TableRowActions.vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import ListExportButton from '../../../../../shared/components/ListExportButton/ListExportButton.vue'
import FinanceBankAccountPanel from '../../../../../shared/components/finance/FinanceBankAccountPanel/FinanceBankAccountPanel.vue'
import FinanceSubjectFields from '../../../../../shared/components/finance/FinanceSubjectFields/FinanceSubjectFields.vue'
import { financeSubjectLabel } from '../../../../../shared/mappings/financeSubjects'
import { exportFinanceRows } from '../../../../../shared/services/finance/exportFinanceRows'
import { maskFinanceAccountNumber } from '../../../../../shared/mappings/financePayee'
import { submitFormOnEnter } from '../../../../../shared/composable/useFormSubmitValidation'
import { financeListActions } from '../../../../../shared/composable/finance/useFinanceWorkspaceList'
import type { FinanceListAction } from '../../../../../shared/types/finance/FinanceModels'
import FinancePaymentConfirmation from '../../../../../shared/components/finance/FinancePaymentConfirmation/FinancePaymentConfirmation.vue'
import FinanceEvidenceUpload from '../../../../../shared/components/finance/FinanceEvidenceUpload/FinanceEvidenceUpload.vue'
import FinanceDelegationParties from '../../../../../shared/components/finance/FinanceDelegationParties/FinanceDelegationParties.vue'
import type * as apiTypesFinanceRegistrations from '../../../services/finance/registrations'
import type * as apiTypesTaskTenderTaskTypes from '../../../services/task/tenderTaskTypes'
import { computed, nextTick, reactive } from 'vue'
import FinanceRegistrationAttachments from '../../../../../shared/components/finance/FinanceRegistrationAttachments/FinanceRegistrationAttachments.vue'
import FinanceAttachmentCorrectionDialog from '../../../../../shared/components/finance/FinanceAttachmentCorrectionDialog/FinanceAttachmentCorrectionDialog.vue'
import { useFinanceAttachmentCorrection } from '../../../../../shared/composable/finance/useFinanceAttachmentCorrection'
import { removeFinanceDocumentEvidence } from '../../../services/finance/registrations'
import FinanceWorkspaceView from '../../../../../shared/pages/finance/FinanceWorkspaceView/FinanceWorkspaceView.vue'
import IncomeRegistrationForm from '../../../../../shared/components/finance/IncomeRegistrationForm/IncomeRegistrationForm.vue'
import type * as apiTypesFinanceTypes from '../../../services/finance/types'
import FinanceTaskPicker from '../../../../../shared/components/finance/FinanceTaskPicker/FinanceTaskPicker.vue'
import IncomeReviewDetails from './IncomeReviewDetails/IncomeReviewDetails.vue'
import TaskFinancialReviewLinks from '../../../components/tender/TaskFinancialReviewLinks/TaskFinancialReviewLinks.vue'
import FinanceWorkflowDialog from '../FinanceWorkflowDialog/FinanceWorkflowDialog.vue'
import ApplicantOwnershipRepairDialog from '../../../../../shared/components/finance/ApplicantOwnershipRepairDialog/ApplicantOwnershipRepairDialog.vue'
import FinanceRecordDetail from '../../../../../shared/components/finance/FinanceRecordDetail/FinanceRecordDetail.vue'
import '../../../styles/finance.scss'
import '../PaymentRequestWorkspace/PaymentRequestWorkspace.scss'
import './IncomeRegistrationWorkspace.scss'
import type { BidFinanceFlows } from '../../../services/financeWorkflowAdapter'
import { useBidIncomeRegistrationWorkspace } from '../../../composable/finance/useBidIncomeRegistrationWorkspace'
import { incomePayerAccountDisplay, incomePayeeAccountDisplay } from '../../../composable/finance/useBidIncomeRecordPresentation'

const props = defineProps<{ flows: BidFinanceFlows }>()
const {

  financeSubjects,
  registrationFormRoot, registrationFieldErrors, registrationFeedback, registrationTaskLink,

  actionFormRoot, actionFieldErrors, confirmationResourceIssue, allocationRowKey,
  oldBond,
  isList,
  record,
  history,
  decision,
  confirm,
  api,
  isStandaloneAction,
  displayedError,
  keyword,
  appliedKeyword,
  appliedStatus,
  appliedType,
  status,
  statusOptions,
  typeFilter,
  incomeTypeOptions,
  applyFilters,
  resetFilters,
  canCreateIncomeRecord,
  registrationContextLoading,
  router,
  base,
  records,
  filtered,
  rows,
  workbenchTitle,
  hasIncomeAction,
  open,
  incomeRecordNumber,
  incomeCaseDisplay,
  incomeProjectDisplay,
  incomeTypeLabel,
  entrustmentStatusLabel,
  incomeAmount,
  incomeApplicantDisplay,
  financeWorkflowStatusTone,
  incomeStatusLabel,
  deleteMutation,
  removeIncomeRecord,
  openApplicantRepair,
  page,
  pageSize,
  id,
  recordDialogOpen,
  isActionDialog,
  actionMode,
  recordDialogTitle,
  recordQuery,
  modeAllowed,
  incomeDetailSections,
  incomeDetailAttachments,
  attachments,
  incomeDetailEvents,
  openIncomeDetailAttachment,
  modePermissionMessage,
  lines,
  secondaryTaskName,
  viewAttachment,
  error,
  closeRecordDialog,
  mutation,
  act,
  editable,
  financeWorkflowStatusLabel,
  receiptTaskLinks,
  departmentName,
  sourceTaskId,
  form,
  sourceTask,
  canEditTaskSelection,
  incomeArrivalIssue,
  incomeTaskRequired, showIncomeTaskAssociation,
  dictionaries,
  incomeTaskClassificationPolicy,
  types,
  incomeEntrustmentControl,
  incomeTrustorId,incomeTrusteeId,incomeDelegationOptions, commissionAgentOptions,
  effectiveEntrusted,
  canChooseIncomeEntrustment,
  changeSplit,
  remitterAccountHint,
  currentRegistrationBusy, customerRemitter, remitterCustomer, remitterAccounts, selectRemitterAccount, remitterBankFields, updateRemitterFields,
  canCreateRemitterAccount, remitterCreateUnavailableReason, createRemitterAccount, receiptUsesAgentAccountDirectory, bankBindingMessage, bankBindingError, bindSavedAccount,
  incomeSplitUnavailableReason,
  incomePartyCases, incomePartyMapping, authorizedDepartmentId,
  canEditMoney,
  incomeAmountFieldLabel,
  canEditMappedAmount,
  incomeAmountInputMaximum,
  money,
  cents,
  incomeMappedAmountReference,
  chooseTask,
  clearAllocationTask,
  secondaryTaskCode,
  removeAllocation,
  allocationTotalLabel,
  allocationInterestTotalLabel,
  incomeCashEventExternal,
  applicantConfirmsIncome,
  externalIncomeHint,
  remitterRequired,
  entrustmentRequired,
  bondRefundNotice,
  receiptAccountSubjectName,
  receiptAccountPickerPlaceholder,
  accounts,
  agentAccounts,
  selectReceiptAccount,
  receiptAccountOptions,
  confirmationAccounts,
  confirmationEvidence,
  confirmationEvidenceIds,
  canUploadConfirmationEvidence,
  pickConfirmationEvidence,
  receiptAccountDisplay,
  manualReceiptAccountAllowed,
  manualReceiptAccountAvailable,
  ownReceiptAccountRequired,
  canCreateReceiptAccount,
  receiptCreateUnavailableReason,
  createReceiptAccount,
  createReceiptAccountScope,
  actions,
  file,
  modeActions,
  incomeSecondaryTaskType,
  bondRefundSource,
  bondReceiptNeedsTask,
  applicantRepairVisible,
  applicantRepairTarget,
  applicantRepairCandidatesQuery,
  applicantRepairMutation,
  applicantRepairError,
  submitApplicantRepair,
  chooser,
  taskFilter,
  selectedCase,
  childTasks,
  candidates,
  filteredSelectableChildTasks,
  cases,
  childTasksLoading,
  selectCase,
  selectTask,
  backToCases,
  refreshTaskChooser,
  duplicatedChildTaskNames,
  unresolvedChildTaskContextCount,
} = useBidIncomeRegistrationWorkspace(props)
const refundAmountsFirst = computed(() => incomeSecondaryTaskType.value === 'BOND_REFUND' || form.typeCode === 'BID_BOND_RETURN')
const attachmentCorrection = useFinanceAttachmentCorrection({
  scope: computed(() => JSON.stringify([props.flows.INCOME.authorizationKey.value, router.currentRoute.value.fullPath])),
  current: () => record.value ? { kind: 'INCOME', id: record.value.id, version: record.value.version } : null,
  rows: () => (attachments.data.value || []).map((item: apiTypesFinanceRegistrations.IncomeReceiptAttachment) => ({ ...item, filename: item.originalFilename, attachmentType: 'EVIDENCE' })),
  remove: removeFinanceDocumentEvidence,
  refresh: async () => {
    await recordQuery.refetch({ throwOnError: true })
    await nextTick()
    await attachments.refetch.value({ throwOnError: true })
    void history.refetch.value()
  },
})
const listFilters = reactive({
  get keyword() { return keyword.value }, set keyword(value: string) { keyword.value = value },
  get statusFilter() { return status.value }, set statusFilter(value: string) { status.value = value },
  get appliedKeyword() { return appliedKeyword.value }, set appliedKeyword(value: string) { appliedKeyword.value = value },
  get appliedStatus() { return appliedStatus.value }, set appliedStatus(value: string) { appliedStatus.value = value },
})
type WorkspaceRow = apiTypesFinanceTypes.InternalFinanceWorkflow & { kind: 'INCOME'; amount: number; allowedActions: string[] }
function asWorkspaceRow(row: apiTypesFinanceTypes.InternalFinanceWorkflow): WorkspaceRow {
  return { ...row, allowedActions: row.allowedActions || [], kind: 'INCOME', amount: row.actualAmount ?? row.requestedAmount }
}
const workspaceRows = computed(() => rows.value.map(asWorkspaceRow))
const drawerActions = computed(() => {
  const row = record.value
  if (actionMode.value !== 'view' || !row || row.id !== id.value || !modeAllowed.value || recordQuery.error.value || incomeArrivalIssue.value) return []
  return financeListActions(asWorkspaceRow(row), false).filter(({ action }) => {
    if (action === 'confirm') return !incomeCashEventExternal.value
    if (action === 'external-complete') return incomeCashEventExternal.value
    if (action === 'attachment') return actions.value.has('EDIT')
    return action !== 'view' && action !== 'invoice-review'
  })
})
function incomeColumnContext(row: apiTypesFinanceTypes.InternalFinanceWorkflow) {
  return {
    taskName: incomeCaseDisplay(row),
    projectName: incomeProjectDisplay(row),
    primarySubject: financeSubjectLabel(row.details, 'PRIMARY', dictionaries.items.value),
    secondarySubject: financeSubjectLabel(row.details, 'SECONDARY', dictionaries.items.value),
    incomeType: incomeTypeLabel(row),
    counterparty: financeResponsibilityName(row.partyDisplay),
    responsibilityNames: financeResponsibilityNames(row.partyDisplay),
    entrusted: entrustmentStatusLabel(row.details?.entrusted),
    applicant: incomeApplicantDisplay(row),
  }
}
function exportFilteredIncome() {
  const headers = ['收款编号', '一级投标任务', '项目', '一级财务科目', '二级财务科目', '收款业务类型', '往来方', '付款账户', '收款账户', '是否委托', '申请人', '到账金额（元）', '办理状态']
  const lines = filtered.value.map((row: apiTypesFinanceTypes.InternalFinanceWorkflow) => {
    const context = incomeColumnContext(row)
    return [incomeRecordNumber(row), context.taskName, context.projectName, context.primarySubject, context.secondarySubject, context.incomeType,
      context.counterparty, incomePayerAccountDisplay(row), incomePayeeAccountDisplay(row), context.entrusted, context.applicant,
      incomeAmount(row.actualAmount ?? row.requestedAmount), incomeStatusLabel(row.status)]
  })
  exportFinanceRows(headers, lines, '收款记录')
}
function operateList(input: Pick<FinanceListAction, 'action' | 'source'> & { record: apiTypesFinanceTypes.InternalFinanceWorkflow }) {
  if (input.action === 'invoice-review') return
  if (input.action === 'attachment') { open(input.record, 'edit'); return }
  open(input.record, input.action === 'confirm' ? 'income-confirm' : input.action, input.source || '')
}
function submitActionOnEnter(event: KeyboardEvent) {
  if (actionMode.value !== 'income-confirm') return
  void submitFormOnEnter(event, () => act('confirm'), !modeAllowed.value || mutation.isLoading.value || Boolean(confirmationResourceIssue.value))
}
</script>

<template>
  <FinanceAttachmentCorrectionDialog :model="attachmentCorrection" />
  <div class="real-finance-page income-workflow-page" :class="{ 'finance-page real-finance-form-page': !isList || isStandaloneAction }">
    <el-alert v-if="displayedError && !(isList && !isStandaloneAction && displayedError === records.error.value?.message)" :title="displayedError" type="error" :closable="false" />
    <template v-if="isList&&!isStandaloneAction">
      <TaskFinancialReviewLinks />
      <!-- @vue-generic {WorkspaceRow} -->
      <FinanceWorkspaceView active="INCOME" :can-create="canCreateIncomeRecord" :records="workspaceRows" :state="records.error.value ? 'error' : records.isLoading.value ? 'loading' : 'ready'" :error="records.error.value?.message"
        :filter-state="listFilters" external-filtering :status-choices="statusOptions" :submit-with-edit="false" :record-number="incomeRecordNumber"
        record-number-label="收款编号" status-column-label="办理状态" amount-label="到账金额（元）" keyword-placeholder="收款编号、汇款户名或投标任务"
        :show-subject="false" :show-counterparty="false" :show-time="false" :actions-max-width="420" pagination v-model:page="page" v-model:page-size="pageSize" :total="filtered.length"
        extra-filter-label="收款业务类型筛选" :extra-filter-options="incomeTypeOptions"
        v-model:extra-filter-value="typeFilter" v-model:applied-extra-filter="appliedType"
        @search="applyFilters" @reset="resetFilters" @retry="records.refetch()" @create="canCreateIncomeRecord && router.push(`${base}/new`)" @operate="operateList">
        <template #list-actions><ListExportButton :disabled="Boolean(records.error.value)" @click="exportFilteredIncome" /></template>
        <template #context-columns><!-- @vue-generic {WorkspaceRow} -->
          <FinanceRegistrationColumns kind="INCOME" task-label="一级投标任务" counterparty-label="往来方"
            :payer-account="incomePayerAccountDisplay" :payee-account="incomePayeeAccountDisplay"
            :context="incomeColumnContext" />
        </template>
        <template #extra-actions="{ row }"><ActionButton v-if="hasIncomeAction(row, 'REPAIR_APPLICANT')"  type="warning" @click="openApplicantRepair(row)">修复申请人</ActionButton><ActionButton v-if="hasIncomeAction(row, 'DELETE')"  type="danger" :loading="deleteMutation.isLoading.value" @click="removeIncomeRecord(row)">删除</ActionButton></template>
      </FinanceWorkspaceView>
    </template>
    <FinanceWorkflowDialog v-if="!isList || id" v-model="recordDialogOpen" :modal="isActionDialog" :presentation="actionMode==='view'?'drawer':'dialog'" :compact="['submit','approve','return'].includes(actionMode)" :title="recordDialogTitle"
      :drawer-actions="drawerActions" @drawer-action="record && operateList({ record, ...$event })">
    <template v-if="isActionDialog && actionMode==='view'">
      <el-skeleton v-if="recordQuery.isLoading.value" :rows="6" animated />
      <el-empty v-else-if="!record || !modeAllowed" description="记录不存在或无权查看" />
      <FinanceRecordDetail
        v-else
        :record-type="workbenchTitle"
        :record-number="incomeRecordNumber(record)"
        :status-label="incomeStatusLabel(record.status)"
        :status-tone="financeWorkflowStatusTone('INCOME',record.status)"
        :amount-label="record.actualAmount==null?'登记金额':'实际到账金额'"
        :amount="incomeAmount(record.actualAmount??record.requestedAmount)"
        :sections="incomeDetailSections"
        :return-reason="record.returnReason"
        show-attachments
        :attachments="incomeDetailAttachments" :business-department-id="selectedBusinessDepartment()"
        :attachments-loading="attachments.isLoading.value"
        :attachment-error="attachments.error.value?.message||''"
        show-events
        :events="incomeDetailEvents"
        :events-loading="history.isLoading.value"
        :events-error="history.error.value ? '办理记录读取失败，请关闭详情后重试。' : ''"
        @open-attachment="openIncomeDetailAttachment"
        @remove-attachment="attachmentCorrection.open('REMOVE', $event)" @replace-attachment="attachmentCorrection.open('REPLACE', $event)"
      />
    </template>
    <template v-else-if="isActionDialog && actionMode !== 'view'">
      <el-skeleton v-if="recordQuery.isLoading.value" :rows="5" animated />
      <el-empty v-else-if="!record" description="记录不存在或无权办理" />
      <section v-else ref="actionFormRoot" class="finance-action-dialog" v-loading="mutation.isLoading.value" @keydown.enter="submitActionOnEnter">
        <el-alert v-if="incomeArrivalIssue" :title="incomeArrivalIssue" type="error" :closable="false" />
        <el-alert v-if="!modeAllowed" :title="modePermissionMessage" type="warning" :closable="false" />
        <template v-else>
          <div class="finance-action-summary">
            <div class="finance-action-summary-amount"><span>到账金额</span><strong>¥{{incomeAmount(record.actualAmount??record.requestedAmount)}}</strong></div>
            <el-descriptions :column="3" border>
              <el-descriptions-item label="收款编号">{{incomeRecordNumber(record)}}</el-descriptions-item>
              <el-descriptions-item label="当前状态">{{incomeStatusLabel(record.status)}}</el-descriptions-item>
              <el-descriptions-item label="办理主体">{{record.subjectName||'—'}}</el-descriptions-item>
              <el-descriptions-item label="申请人">{{incomeApplicantDisplay(record)}}</el-descriptions-item>
              <el-descriptions-item label="一级投标任务">{{incomeCaseDisplay(record)}}</el-descriptions-item>
              <el-descriptions-item label="项目名称">{{incomeProjectDisplay(record)}}</el-descriptions-item>
              <el-descriptions-item label="收款业务类型">{{incomeTypeLabel(record)}}</el-descriptions-item>
              <el-descriptions-item label="付款账户">{{ incomePayerAccountDisplay(record) }}</el-descriptions-item>
              <el-descriptions-item label="收款账户">{{record.accountName||'—'}} · {{record.bankName||'—'}} · {{record.maskedAccountNumber||'—'}}</el-descriptions-item>
            </el-descriptions>
            <div v-if="record.returnReason" class="finance-action-return-reason"><strong>退回原因</strong><span>{{record.returnReason}}</span></div>
          </div>

          <div v-if="lines(record).length" class="finance-action-lines">
            <div class="form-divider">关联任务</div>
            <div v-for="(line,index) in lines(record)" :key="line.lineId||line.taskId||index" class="finance-action-line">
              <span>{{index+1}}</span><strong>{{line.caseName||line.caseCode||'未关联一级任务'}}</strong><span>{{secondaryTaskName(line.taskId,line.taskName)||'未关联二级任务'}}</span><span>{{line.projectName||'—'}}</span><b>¥{{incomeAmount(line.amount||0)}}</b>
            </div>
          </div>

          <div v-if="actionMode==='submit'" class="finance-action-fields"><div class="form-divider">提交收款登记</div></div>
          <FinanceDelegatedCompletionFields v-if="actionMode==='external-complete' && modeAllowed" kind="INCOME" :applicant-confirms="applicantConfirmsIncome" />
          <div v-else-if="actionMode==='approve'" class="finance-action-fields">
            <div class="form-divider">部门审核</div>
            <el-form label-position="top"><el-form-item label="审核意见（选填）"><el-input v-model="decision.reason" type="textarea" :rows="3" maxlength="1000" /></el-form-item></el-form>
          </div>
          <div v-else-if="actionMode==='return'" class="finance-action-fields">
            <div class="form-divider">退回补充</div>
            <el-form label-position="top"><el-form-item label="退回原因（必填）" :error="actionFieldErrors.reason" data-validation-field="reason"><el-input v-model="decision.reason" type="textarea" :rows="3" maxlength="1000" /></el-form-item></el-form>
          </div>
          <div v-else-if="actionMode==='income-confirm'" class="finance-action-fields">
            <el-alert v-if="attachments.error.value" title="到账凭证读取失败，请重新读取。" type="error" :closable="false" /><ActionButton v-if="attachments.error.value" @click="attachments.refetch.value()">重新读取凭证</ActionButton>
            <FinancePaymentConfirmation :field-errors="actionFieldErrors" kind="INCOME" :confirmation="confirm" :lines="[]" :first-evidence-ids="confirmationEvidenceIds" :allow-multiple="false"
              :accounts="receiptAccountOptions" :evidence="confirmationEvidence" :subject-name="receiptAccountSubjectName" :evidence-loading="attachments.isFetching.value"
              :requested-amount="money(record.requestedAmount)" :transfer-total="money(confirm.amount)" inline-upload
              :accounts-loading="confirmationAccounts.isFetching.value" :accounts-error="confirmationAccounts.error.value?.message || ''"
              @retry-accounts="confirmationAccounts.refetch.value()" @change="Object.assign(confirm, $event)" @update-first-evidence="confirmationEvidenceIds = $event"
              @remove-evidence="attachmentCorrection.open('REMOVE', $event)" @replace-evidence="attachmentCorrection.open('REPLACE', $event)">
              <template v-if="canUploadConfirmationEvidence" #upload>
                <FinanceEvidenceUpload :busy="mutation.isLoading.value" :filename="file?.name" :retry="Boolean(error)" button-label="+ 上传到账凭证" @select="pickConfirmationEvidence" @retry="act('upload')" />
              </template>
            </FinancePaymentConfirmation>

          </div>
        </template>
        <el-alert v-if="error" :title="error" type="error" :closable="false" />
        <div v-if="registrationFeedback" data-income-operation-error tabindex="0">
          <el-alert :title="registrationFeedback" type="error" :closable="false" show-icon>
            <RouterLink v-if="registrationTaskLink" :to="registrationTaskLink" custom v-slot="{ href, navigate }">
              <ActionButton tag="a" :href="href" @click="navigate">查看关联任务</ActionButton>
            </RouterLink>
          </el-alert>
        </div>
        <div class="finance-actions button-group">
          <el-button @click="closeRecordDialog">关闭</el-button>
          <el-button v-if="modeAllowed&&actionMode==='submit'" type="primary" :disabled="!!incomeArrivalIssue" :loading="mutation.isLoading.value" @click="act('submit')">确认提交登记</el-button>
          <el-button v-if="modeAllowed&&actionMode==='approve'" type="primary" :loading="mutation.isLoading.value" @click="act('review')">审核通过</el-button>
          <el-button v-if="modeAllowed&&actionMode==='external-complete'" type="primary" :disabled="mutation.isLoading.value" :loading="mutation.isLoading.value" @click="act('external-complete')">确认委托收款完成</el-button>
          <el-button v-if="modeAllowed&&actionMode==='return'" type="warning" :disabled="mutation.isLoading.value" :loading="mutation.isLoading.value" @click="act('return')">确认退回</el-button>
          <el-button v-if="modeAllowed&&actionMode==='income-confirm'" type="primary" :loading="mutation.isLoading.value" :disabled="!!confirmationResourceIssue || mutation.isLoading.value" @click="act('confirm')">确认实际到账</el-button>
        </div>
      </section>
    </template>
    <template v-else>
    <section ref="registrationFormRoot" v-if="id ? Boolean(record) : !isList && canCreateIncomeRecord" v-loading="currentRegistrationBusy" class="finance-form request-form finance-record-workspace income-record-workspace" :class="{ 'is-editing': editable && actionMode === 'edit', 'has-record': Boolean(id) }">
      <header v-if="id&&record" class="finance-record-heading"><div><span class="finance-record-kicker">收款登记</span><h1>{{incomeRecordNumber(record)}}</h1></div><span class="finance-record-status">{{financeWorkflowStatusLabel('INCOME',record.status)}}</span></header>
      <nav v-if="id&&receiptTaskLinks.length" class="finance-record-task-context" aria-label="关联二级任务"><span>关联任务</span><div><el-button v-for="item in receiptTaskLinks" :key="item.taskId" link type="primary" @click="router.push(`/tasks/${encodeURIComponent(item.taskId)}`)">{{secondaryTaskName(item.taskId,item.taskName)}} · 查看</el-button></div></nav>
      <IncomeRegistrationForm :field-errors="registrationFieldErrors" :application-info="{ applicationDate: record?.details.applicationDate ? new Date(String(record.details.applicationDate)).toLocaleDateString('zh-CN') : '保存时系统记录', applicantName: record ? incomeApplicantDisplay(record) : api.internalIdentity.value?.displayName?.trim() || '姓名未记录', organizationLabel: '所属部门', organizationName: departmentName }" class="prototype-form-card prototype-income-form-card" :fields="form" :show-remitter="false" :bank-fields="bondRefundNotice ? undefined : form" :receipts-title="incomeCashEventExternal ? '03 外部到账凭证' : '03 银行回单'" :money-editable="canEditMoney" :amount-editable="canEditMappedAmount"
        :amounts-first="refundAmountsFirst" :amount-label="incomeAmountFieldLabel" :interest-label="refundAmountsFirst ? '其中利息（元）' : undefined"
        :maximum="incomeAmountInputMaximum" :remitter-hint="remitterAccountHint" principal-prefix="¥"
        remitter-placeholder="填写汇款账户户名" remark-label="备注（选填）" amount-placeholder="请输入到款金额" interest-placeholder="请输入利息金额" :busy="currentRegistrationBusy" :show-cancel="true" :show-save="editable && !oldBond && (!id || actionMode === 'edit')"
        :show-submit="!id || actionMode === 'edit' && modeAllowed && actions.has('SUBMIT') && !oldBond" :save-label="id ? '保存修改' : '保存草稿'" :submit-label="id ? '提交收款' : '确认提交登记'"
        :save-disabled="!!incomeArrivalIssue || !!id && !!sourceTaskId && sourceTask.isFetching.value || incomeSecondaryTaskType === 'BOND_REFUND' && bondRefundSource.isFetching.value" :submit-disabled="!!incomeArrivalIssue"
        @cancel="closeRecordDialog" @save="act('save')" @submit="act('submit')"
        :account-hint="incomeCashEventExternal ? '上传凭证后提交财务确认' : '请填写本次实际到账的账户信息'"
        :bank-readonly="!manualReceiptAccountAllowed && !canCreateReceiptAccount" :bank-fields-required="manualReceiptAccountAllowed" :account-create="canCreateReceiptAccount ? createReceiptAccount : undefined"
        :account-create-unavailable-reason="receiptCreateUnavailableReason" :account-create-classification="!receiptUsesAgentAccountDirectory" :account-create-target="receiptAccountSubjectName" :account-create-scope="createReceiptAccountScope" account-create-from-fields
        @change="Object.assign(form, $event)" @bank-change="Object.assign(form, $event)">

        <template #before-income>
          <el-alert v-if="bankBindingMessage" :title="bankBindingMessage" :type="bankBindingError ? 'warning' : 'info'" :closable="false" show-icon>
            <el-button v-if="bankBindingError" @click="bindSavedAccount">重试绑定</el-button>
          </el-alert>
          <FinanceTaskParties v-for="caseId in canEditMoney ? incomePartyCases : []" :key="caseId" :case-id="caseId" :show-case="incomePartyCases.length > 1" :department-id="authorizedDepartmentId" :mapping="incomePartyMapping" />
          <el-alert v-if="incomeCashEventExternal" type="info" :title="externalIncomeHint" :closable="false" /><el-alert v-if="incomeArrivalIssue" type="error" :title="incomeArrivalIssue" :closable="false" /><el-alert v-if="sourceTask.error.value" type="error" :title="sourceTask.error.value.message" :closable="false" /><el-alert v-if="oldBond" type="info" title="此单为历史保证金退回登记，保留原支付事件关联。" :closable="false" /></template>
        <template v-if="showIncomeTaskAssociation" #before-income-fields>
          <div class="prototype-detail-title prototype-detail-title-with-hint"><span>{{form.split?'收款分账':incomeTaskRequired?'关联任务（必填）':'关联任务（选填）'}}</span><small>{{form.split?'分账金额与利息合计须分别与到款金额一致':'无任务收款仅限本方营收及利息；保存后不能改绑项目。关联任务会重新核对科目、委托和账户。'}}</small></div>
          <el-form label-position="top">
            <el-form-item v-if="form.linkedTask&&!bondRefundNotice" label="是否分账">
              <el-radio-group v-if="canEditTaskSelection" :model-value="form.split" @change="changeSplit($event as boolean)"><el-radio :value="true" :disabled="!!incomeSplitUnavailableReason">是</el-radio><el-radio :value="false">否</el-radio></el-radio-group>
              <el-input v-else :model-value="form.split?'是':'否'" readonly disabled />
              <small v-if="incomeSplitUnavailableReason" class="field-help">{{ incomeSplitUnavailableReason }}</small>
            </el-form-item>
            <el-form-item :error="registrationFieldErrors.allocations" data-validation-field="allocations" tabindex="0"><el-table :data="form.allocations" :row-key="allocationRowKey" class="prototype-expense-table" table-layout="fixed" empty-text="尚未关联任务">
              <el-table-column label="序号" width="58"><template #default="{ $index }">{{ $index + 1 }}</template></el-table-column>
              <el-table-column label="一级任务" min-width="300"><template #default="{ row, $index }"><el-form-item :error="registrationFieldErrors[`allocations.${$index}.caseId`]" :data-validation-field="`allocations.${$index}.caseId`"><div class="finance-task-picker"><div class="finance-task-picker-main"><span :class="{ 'is-placeholder': !row.caseId }">{{ row.caseName || row.caseCode || '请选择一级任务' }}</span></div><div class="finance-task-picker-actions"><ActionButton v-if="canEditTaskSelection"   @click="chooseTask($index, 'PRIMARY')">{{ row.caseId ? '更换' : '选择' }}</ActionButton><ActionButton v-if="row.caseId && canEditTaskSelection" class="finance-task-picker-clear"   @click="clearAllocationTask($index, 'PRIMARY')">清除</ActionButton></div></div></el-form-item></template></el-table-column>
              <!-- 二级任务列必须容纳“名称（序号）+ 任务编号”的单行宽度及框外按钮（440px）：列宽不足时浏览器会从后续只读列抢宽，挤掉一级任务负责人和项目名称。 -->
              <el-table-column label="二级任务" min-width="440"><template #default="{ row, $index }"><el-form-item :error="registrationFieldErrors[`allocations.${$index}.taskId`]" :data-validation-field="`allocations.${$index}.taskId`"><div class="finance-task-picker"><div class="finance-task-picker-main"><span :class="{ 'is-placeholder': !row.taskId }">{{ secondaryTaskName(row.taskId,row.taskName) || '请选择二级任务' }}<small v-if="secondaryTaskCode(row.taskId)" class="finance-task-code">{{ secondaryTaskCode(row.taskId) }}</small></span></div><div class="finance-task-picker-actions"><ActionButton v-if="canEditTaskSelection" @click="chooseTask($index, 'SECONDARY')">{{ row.taskId ? '更换' : '选择' }}</ActionButton><ActionButton v-if="row.taskId && canEditTaskSelection" class="finance-task-picker-clear"   @click="clearAllocationTask($index, 'SECONDARY')">清除</ActionButton></div></div></el-form-item></template></el-table-column>
              <el-table-column label="一级任务负责人" min-width="140"><template #default="{ row }"><el-input :model-value="row.responsibleName||'未记录'" readonly disabled /></template></el-table-column>
              <el-table-column label="项目名称" min-width="150"><template #default="{ row }"><el-input :model-value="row.projectName||'未记录'" readonly disabled /></template></el-table-column>
              <el-table-column v-if="!form.split && !refundAmountsFirst" label="收款金额（元）" width="150" align="right"><template #default><el-form-item :error="registrationFieldErrors.amount"><el-input-number v-if="canEditMappedAmount" v-model="form.amount" :max="incomeAmountInputMaximum" :precision="2" :controls="false" placeholder="填写本次收款金额" aria-label="任务收款金额" /><el-input v-else :model-value="money(form.amount)" readonly disabled /></el-form-item></template></el-table-column>
              <el-table-column v-if="form.split" label="分账金额（元）" width="150" align="right"><template #default="{ row, $index }"><el-form-item :error="registrationFieldErrors[`allocations.${$index}.amount`]" :data-validation-field="`allocations.${$index}.amount`"><el-input-number v-if="editable" v-model="row.amount" :min="0" :precision="2" :controls="false" /><el-input v-else :model-value="money(row.amount)" readonly disabled /></el-form-item></template></el-table-column>
              <el-table-column v-if="form.split&&((form.interestAmount??0)>0||form.allocations.some(line=>(line.interestAmount??0)!==0))" label="其中利息（元）" width="150" align="right"><template #default="{ row, $index }"><el-form-item :error="registrationFieldErrors[`allocations.${$index}.interestAmount`]" :data-validation-field="`allocations.${$index}.interestAmount`"><el-input-number v-if="editable" v-model="row.interestAmount" :min="0" :precision="2" :controls="false" /><el-input v-else :model-value="money(row.interestAmount)" readonly disabled /></el-form-item></template></el-table-column>
              <el-table-column v-if="form.split&&canEditTaskSelection" label="操作" width="100" align="center"><template #default="{ $index }"><TableRowActions><ActionButton type="danger" @click="removeAllocation($index)">移除明细</ActionButton></TableRowActions></template></el-table-column>
            </el-table></el-form-item>
          </el-form>
          <el-button v-if="canEditTaskSelection&&(form.split||!form.allocations.length)" class="prototype-add-expense" :disabled="!authorizedDepartmentId" @click="chooseTask()">{{form.split?'＋ 新增分账任务':'＋ 选择任务'}}</el-button>
          <el-form v-if="form.split || !refundAmountsFirst"><el-form-item :error="registrationFieldErrors.allocationTotal" data-validation-field="allocationTotal" tabindex="0"><div class="real-finance-detail-total prototype-total">{{allocationTotalLabel}}<span v-if="allocationInterestTotalLabel">　{{allocationInterestTotalLabel}}</span></div></el-form-item></el-form>
        </template>
        <template #income-fields><FinanceSubjectFields registration-kind="RECEIPT" :selection="financeSubjects.selection" :dictionaries="dictionaries.items.value" :loading="dictionaries.query.isLoading.value" :resource-error="dictionaries.query.error.value ? '财务科目未加载成功，请刷新后重试' : ''" :readonly="!canEditMoney" :disabled="incomeTaskClassificationPolicy?.accountingSubjectPolicy?.control === 'FIXED_BY_TASK'" :allowed-pairs="incomeTaskClassificationPolicy?.accountingSubjectPolicy?.choices" :field-errors="registrationFieldErrors" @change="Object.assign(financeSubjects.selection, $event)" /><el-form-item label="收款业务类型"><el-input :model-value="types[form.typeCode] || '业务类型未记录'" readonly disabled /></el-form-item>
        </template>
        <template #after-remitter>
          <FinanceBankAccountPanel :create-scope="createReceiptAccountScope" role="PAYMENT" class="full-row" :fields="remitterBankFields"
            :readonly="!canEditMoney || !!form.remitterAccountReferenceId"
            :labels="{ accountName: '汇款账户户名', maskedAccountNumber: '付款银行卡号', bankName: '汇款账户开户银行' }"
            :placeholders="{ accountName: '填写汇款账户户名', maskedAccountNumber: '8–30 位数字，可粘贴带空格的账号' }"
            :required="{ accountName: remitterRequired, maskedAccountNumber: false, bankName: false }"
            :validation-keys="{ accountName: 'remitterName', maskedAccountNumber: 'remitterBankCard', bankName: 'remitterBankName' }"
            :field-errors="{ accountName: registrationFieldErrors.remitterName, maskedAccountNumber: registrationFieldErrors.remitterBankCard }"
            :create="canCreateRemitterAccount ? createRemitterAccount : undefined" :create-target="remitterCustomer?.nameSnapshot || (remitterCustomer ? '本任务客户' : '')"
            :create-unavailable-reason="remitterCreateUnavailableReason" :classification="false"
            :busy="currentRegistrationBusy" @change="updateRemitterFields">
            <div v-if="customerRemitter" class="finance-account-field-label">
              <strong>实际汇款账户</strong>
              <small v-if="canEditMoney" class="finance-account-subject-hint">{{ remitterAccountHint }}</small>
            </div>
            <el-form-item v-if="customerRemitter && canEditMoney" class="full-row">
              <template #label>
                <span class="finance-account-field-label">从客户账套选卡（选填）
                  <small v-if="remitterCustomer" class="finance-account-subject-hint">账套候选：{{ remitterCustomer.nameSnapshot }}</small>
                </span>
              </template>
              <el-select :model-value="form.remitterAccountReferenceId" aria-label="从客户账套选卡（选填）" clearable filterable
                :placeholder="remitterCustomer ? '按回单选择对应银行卡' : '关联同一客户的任务后可选卡'"
                :disabled="!remitterCustomer && !form.remitterAccountReferenceId" :loading="remitterAccounts.isLoading.value" @update:model-value="selectRemitterAccount">
                <el-option v-for="account in remitterAccounts.data.value?.accounts || []" :key="account.accountReferenceId"
                  :value="account.accountReferenceId" :label="`${account.accountName} / ${account.bankName} / ${maskFinanceAccountNumber(account.maskedAccountNumber)}`" />
              </el-select>
              <small v-if="remitterAccounts.error.value" class="field-help">客户账套账号未能加载，可按回单手填。</small>
              <ActionButton v-if="form.remitterAccountReferenceId" :disabled="currentRegistrationBusy" @click="selectRemitterAccount()">改为手填</ActionButton>
            </el-form-item>
            <small v-else-if="!customerRemitter" class="finance-account-subject-hint">{{ remitterAccountHint }}</small>
          </FinanceBankAccountPanel>
          <template v-if="incomeSecondaryTaskType === 'BOND_REFUND'">
            <el-form-item label="汇款账户所在城市"><el-input v-model="form.remitterBankCity" maxlength="120" :readonly="!canEditMoney" /></el-form-item>
            <el-form-item label="回单备注"><el-input v-model="form.receiptRemark" maxlength="2000" :readonly="!canEditMoney" /></el-form-item>
          </template>
        <el-form-item v-if="form.linkedTask && incomeEntrustmentControl.visible" label="是否委托" :required="entrustmentRequired" :error="registrationFieldErrors.entrusted" data-validation-field="entrusted" class="full-row">
          <el-radio-group :model-value="bondReceiptNeedsTask ? null : effectiveEntrusted" :disabled="bondReceiptNeedsTask || !canChooseIncomeEntrustment" aria-label="本笔是否委托" @update:model-value="form.entrusted=$event"><el-radio :value="true">是</el-radio><el-radio :value="false">否</el-radio></el-radio-group>
          <small v-if="bondReceiptNeedsTask" class="field-help">选择保证金回收任务后，从原支付记录读取委托状态和收款主体。</small>
          <small v-if="canChooseIncomeEntrustment && incomeSecondaryTaskType==='COMMISSION_COLLECTION'" class="field-help">{{ incomeEntrustmentControl.note }}</small>
        </el-form-item>
        <template v-if="form.linkedTask && !bondReceiptNeedsTask && effectiveEntrusted===true">

          <FinanceDelegationParties :field-errors="registrationFieldErrors" v-model:principal-id="incomeTrustorId" v-model:agent-id="incomeTrusteeId" :options="incomeDelegationOptions"
            :principal-disabled="form.typeCode === 'BID_COMMISSION_INCOME'" :agent-options="commissionAgentOptions" :disabled="!canEditMoney || bondRefundNotice" />
        </template>
        </template>
        <template v-if="incomeMappedAmountReference" #amount-hint><small class="mapped-amount-reference">{{ incomeMappedAmountReference }}</small></template>
        <template v-if="!bondRefundNotice" #account-picker>        <el-form-item class="full-row" :required="ownReceiptAccountRequired" data-validation-field="accountReferenceId" :error="registrationFieldErrors.accountReferenceId">
          <template #label><span class="finance-account-field-label">{{ manualReceiptAccountAvailable ? '收款账号（选填）' : '收款账号' }}<small class="finance-account-subject-hint">{{ bondReceiptNeedsTask ? '请先选择保证金回收任务' : `主体：${receiptAccountSubjectName}` }}</small></span></template>
          <el-select v-if="canEditMoney" :model-value="form.accountReferenceId" :disabled="Boolean(receiptAccountPickerPlaceholder)" clearable filterable :placeholder="receiptAccountPickerPlaceholder || (ownReceiptAccountRequired ? '选择本次到账的收款账号' : '选择账号快捷填入下方信息')" :loading="accounts.isLoading.value||agentAccounts.isLoading.value" @update:model-value="selectReceiptAccount"><el-option v-for="a in receiptAccountOptions" :key="a.accountReferenceId" :value="a.accountReferenceId" :label="`${a.accountName} / ${a.bankName} / ${maskFinanceAccountNumber(a.maskedAccountNumber)}`" /></el-select>
          <el-input v-else :model-value="receiptAccountDisplay" readonly disabled />
          <el-text v-if="manualReceiptAccountAllowed && canEditMoney" size="small" type="info">可手填本次到账账户。{{ canCreateReceiptAccount ? '需要复用时，点击“保存到账户档案”。' : '' }}</el-text>
          <el-text v-else-if="canCreateReceiptAccount && ownReceiptAccountRequired" size="small" type="info">可选已有收款账号，或填写下方三项后保存到账户档案。</el-text>
        </el-form-item>
</template>
        <template #receipts><FinanceRegistrationAttachments :busy="mutation.isLoading.value" :error="registrationFieldErrors.receipts"
          :files="file ? [file] : []" :attachments="(attachments.data.value || []).map((a: apiTypesFinanceRegistrations.IncomeReceiptAttachment) => ({ ...a, id: a.attachmentId, name: a.originalFilename, businessDepartmentId: selectedBusinessDepartment(), contentUrl: documentVersionContentUrl(a.documentVersionId, selectedBusinessDepartment()) }))"
          :editable="!oldBond && (!id || editable && actions.has('ATTACH'))" :empty-text="!editable ? '未提供银行回单' : ''"
          @select="file = $event[0] || null" @remove-pending="file = null" @remove="attachmentCorrection.open('REMOVE', $event)" @replace="attachmentCorrection.open('REPLACE', $event)"
          @preview="id => { const attachment = attachments.data.value?.find((a: apiTypesFinanceRegistrations.IncomeReceiptAttachment) => a.attachmentId === id); if (attachment) viewAttachment(attachment, true) }"
          @download="id => { const attachment = attachments.data.value?.find((a: apiTypesFinanceRegistrations.IncomeReceiptAttachment) => a.attachmentId === id); if (attachment) viewAttachment(attachment, false) }" /></template>
        <template v-if="registrationFeedback" #before-actions>
          <div data-income-operation-error tabindex="0">
            <el-alert :title="registrationFeedback" type="error" :closable="false" show-icon>
              <RouterLink v-if="registrationTaskLink" :to="registrationTaskLink" custom v-slot="{ href, navigate }">
                <ActionButton tag="a" :href="href" @click="navigate">查看关联任务</ActionButton>
              </RouterLink>
            </el-alert>
          </div>
        </template>
      </IncomeRegistrationForm>
      <IncomeReviewDetails v-if="id&&record&&actionMode!=='edit'" :record="record" :events="history.data.value||[]" :actions="modeActions" :delegated-income="applicantConfirmsIncome" :decision="decision" :confirm="confirm" :current-actor-name="api.internalIdentity.value?.displayName||'当前办理人'" />
      <el-alert v-if="record?.returnReason" :title="record.returnReason" type="warning" :closable="false" />
      <div v-if="actionMode==='return'&&modeAllowed" class="finance-section">
        <div class="form-divider">退回补充</div>
        <el-form label-position="top"><el-form-item label="退回原因（必填）" :error="actionFieldErrors.reason" data-validation-field="reason"><el-input v-model="decision.reason" type="textarea" maxlength="1000" :rows="3" placeholder="说明需要补充或更正的内容" /></el-form-item></el-form>
      </div>
      <el-alert v-if="id&&actionMode!=='view'&&!modeAllowed" :title="modePermissionMessage" type="warning" :closable="false" />

    </section>
    <el-skeleton v-else-if="id && recordQuery.isLoading.value" :rows="8" animated />
    <el-empty v-else-if="id" description="记录不存在或无权查看" />
    <el-skeleton v-else-if="!isList && registrationContextLoading" :rows="8" animated />
    <el-empty v-else-if="!isList && !displayedError" description="当前部门没有新增收款权限" />
    </template>
    </FinanceWorkflowDialog>
    <ApplicantOwnershipRepairDialog
      v-model="applicantRepairVisible"
      :record-number="applicantRepairTarget ? incomeRecordNumber(applicantRepairTarget) : ''"
      :candidates="applicantRepairCandidatesQuery.data.value||[]"
      :loading="applicantRepairCandidatesQuery.isLoading.value"
      :saving="applicantRepairMutation.isLoading.value"
      :error="applicantRepairError||applicantRepairCandidatesQuery.error.value?.message||''"
      @submit="submitApplicantRepair"
    />
    <!-- @vue-generic {apiTypesTaskTenderTaskTypes.InternalTenderCaseOverview, apiTypesTaskTenderTaskTypes.InternalTenderWorkTaskRow} -->
    <FinanceTaskPicker
      v-model="chooser" v-model:keyword="taskFilter" :secondary="!!selectedCase" project-layout append-to-body
      :cases="candidates" :tasks="filteredSelectableChildTasks" :active-case="selectedCase"
      :project-tasks="childTasks.filter(task => task.caseId === selectedCase?.caseId && task.departmentId === selectedCase?.departmentId)"
      :cases-loading="cases.isLoading.value" :tasks-loading="childTasksLoading"
      :refreshing="selectedCase ? childTasksLoading : cases.isFetching.value"
      :error="cases.error.value?.message" show-case-responsible
      empty-task-text="当前收款没有适用的二级任务"
      @select-case="selectCase" @select-task="selectTask" @back="backToCases" @refresh="refreshTaskChooser" @closed="backToCases"
    >
      <template #secondary-hint>
        <div v-if="duplicatedChildTaskNames.length" class="finance-task-duplicate-hint">该一级任务下有同名二级任务：{{duplicatedChildTaskNames.join('、')}}。名称后的（1）（2）按下方列表顺序编号，请对照二级任务编号选择。</div>
        <el-alert type="info" :closable="false" title="仅显示适用于当前收款登记的二级任务。" />
        <el-alert v-if="unresolvedChildTaskContextCount" type="warning" :closable="false" title="部分任务财务场景未能识别，暂不可选择。" />
      </template>
      <template #task-name="{ row }">{{ secondaryTaskName(row.taskId, row.taskName) }}</template>
    </FinanceTaskPicker>
  </div>
</template>
