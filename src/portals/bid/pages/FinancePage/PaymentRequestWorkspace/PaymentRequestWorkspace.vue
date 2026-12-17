<script setup lang="ts">
import FinanceTaskParties from '../../../components/FinanceTaskParties/FinanceTaskParties.vue'
import { selectedBusinessDepartment } from '../../../services/http/client'
import { financeDocumentAccept } from '../../../../../shared/config/documentFormats'
import type { BusinessAttachmentFile } from '../../../../../shared/services/documents/businessFileSelection'
import BusinessFileInput from '../../../../../shared/components/documents/BusinessFileInput/BusinessFileInput.vue'
import { financePartyName, financeResponsibilityNames } from '../../../../../shared/mappings/financePartyPresentation'
import FinanceRegistrationColumns from '../../../../../shared/components/finance/FinanceRegistrationColumns/FinanceRegistrationColumns.vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import ListExportButton from '../../../../../shared/components/ListExportButton/ListExportButton.vue'
import { submitFormOnEnter } from '../../../../../shared/composable/useFormSubmitValidation'
import { financeListActions } from '../../../../../shared/composable/finance/useFinanceWorkspaceList'
import type { FinanceListAction } from '../../../../../shared/types/finance/FinanceModels'
import FinancePaymentConfirmation from '../../../../../shared/components/finance/FinancePaymentConfirmation/FinancePaymentConfirmation.vue'
import FinanceInvoiceAttachments from '../../../../../shared/components/finance/FinanceInvoiceAttachments/FinanceInvoiceAttachments.vue'
import { financeAttachmentType } from '../../../../../shared/mappings/financeAttachmentPolicy'
import { correctedFinanceEvidenceSelection } from '../../../../../shared/mappings/financeDocumentEvidence'
import FinanceDelegatedCompletionFields from '../../../../../shared/components/finance/FinanceDelegatedCompletionFields/FinanceDelegatedCompletionFields.vue'
import { computed, nextTick, reactive, unref } from 'vue'
import FinanceEvidenceUpload from '../../../../../shared/components/finance/FinanceEvidenceUpload/FinanceEvidenceUpload.vue'
import FinanceWorkspaceView from '../../../../../shared/pages/finance/FinanceWorkspaceView/FinanceWorkspaceView.vue'
import PaymentRequestForm from '../../../../../shared/components/finance/PaymentRequestForm/PaymentRequestForm.vue'
import FinancePayeeSelector from '../../../../../shared/components/finance/FinancePayeeSelector/FinancePayeeSelector.vue'
import PaymentAccountPanel from './PaymentAccountPanel/PaymentAccountPanel.vue'

import type { PaymentReceiptAttachment } from '../../../services/finance/registrations'
import type { InternalFinanceWorkflow } from '../../../services/finance/types'
import type { InternalTenderCaseOverview, InternalTenderWorkTaskRow } from '../../../services/task/tenderTaskTypes'
import FinanceTaskPicker from '../../../../../shared/components/finance/FinanceTaskPicker/FinanceTaskPicker.vue'
import '../../../styles/finance.scss'
import './PaymentRequestWorkspace.scss'
import FinanceRecordDetail from '../../../../../shared/components/finance/FinanceRecordDetail/FinanceRecordDetail.vue'
import FinanceAttachmentCorrectionDialog from '../../../../../shared/components/finance/FinanceAttachmentCorrectionDialog/FinanceAttachmentCorrectionDialog.vue'
import { useFinanceAttachmentCorrection } from '../../../../../shared/composable/finance/useFinanceAttachmentCorrection'
import { removeFinanceDocumentEvidence } from '../../../services/finance/registrations'
import ObligationDetailDrawer from '../../../components/ObligationDetailDrawer/ObligationDetailDrawer.vue'
import FinanceRegistrationRelationshipEditor from './FinanceRegistrationRelationshipEditor/FinanceRegistrationRelationshipEditor.vue'
import FinanceWorkflowDialog from '../FinanceWorkflowDialog/FinanceWorkflowDialog.vue'
import ApplicantOwnershipRepairDialog from '../../../../../shared/components/finance/ApplicantOwnershipRepairDialog/ApplicantOwnershipRepairDialog.vue'
import type { BidFinanceFlows } from '../../../services/financeWorkflowAdapter'
import { useBidPaymentRequestWorkspace } from '../../../composable/finance/useBidPaymentRequestWorkspace'
import { paymentPayeeAccountDisplay, paymentPayerAccountDisplay } from '../../../composable/finance/paymentList'

const props = defineProps<{ flows: BidFinanceFlows }>()
const {
  registrationFormRoot, registrationFieldErrors, registrationError, actionFormRoot, actionFieldErrors, confirmationResourceIssue, validationScopeKey,
  paymentPayeeBindingIssue,
  recordId,
  kind,
  isListMode,
  isRecordEditMode,
  linkedBusinessTasks,
  taskId,
  money,
  record,
  obligationSummaryQuery,
  enumStatusLabel,
  openObligationDetail,
  linkedObligationIds,
  creating,
  delegatedApplicantConfirmed,
  onBehalfOfAccountIdRequired,
  isStandaloneAction,
  error,
  hasInternalSession,
  keyword,
  appliedKeyword,
  appliedStatusFilter,
  statusFilter,
  paymentStatusOptions,
  entrustedFilter,
  appliedEntrustedFilter,
  applyFilters,
  resetFilters,
  recordsQuery,
  exportFilteredPayments,
  canCreatePaymentRequest,
  internalIdentity,
  router,
  filteredRows,
  viewMode,
  base,
  rows,
  pageTitle,
  hasRowAction,
  openRecord,
  recordNumberDisplay,
  caseDisplay,
  projectDisplay,
  paymentTypeDisplay,
  paymentCounterpartyDisplay,
  entrustedStatusDisplay,
  applicantDisplay,
  dictionaries,
  financeWorkflowStatusTone,
  statusLabel,
  openApplicantRepair,
  deleteMutation,
  removePaymentRecord,
  page,
  pageSize,
  recordDialogOpen,
  isActionDialog,
  actionMode,
  recordDialogTitle,
  persistedPaymentTaskContextIssue,
  taskRelationshipsQuery,
  recordQuery,
  modeAllowed,
  financeDetailSections,
  financeDetailAttachments,
  paymentHistory,
  paymentDetailEvents,
  paymentAttachments,
  documentEvidence,
  openPaymentDetailAttachment,
  modePermissionMessage,
  primaryCaseName,
  decision,
  downloadPaymentAttachment,
  file,
  confirmation,
  paymentAccountSubjectName,
  selectConfirmationAccount,
  accountsQuery,
  updateManualConfirmationAccount,
  firstBankEvidenceIds,
  bankEvidenceOptions,
  canUploadCurrentAttachment,
  mutation,
  act,
  extraBankLines,
  selectExtraBankAccount,
  updateManualExtraBankAccount,
  transferTotal,
  addBankLine,
  busyError,
  closeRecordDialog,
  form,
  paymentContextQuery,
  paymentDepartmentName,
  paymentPartyCases, paymentPartyMapping,
  singleBondPaymentTask,
  bondUsesOwnerFallback,
  bondPayeeDefaultIssue, bondActualPayee,
  saveTaskDefault, canSaveTaskDefault, taskDefaultCandidate,
  bondPaymentTypeNeedsUpdate,
  bondPrincipalTask,
  taskQuery,
  openTaskChooser,
  clearFeeTask,
  removeFeeLine,
  paymentEntrustmentControl,
  projectCostPayment,
  paymentEntrustedChoice,
  paymentEntrustmentCanSelect,
  paymentDelegationParties,
  delegatedReimbursement,
  paymentAccountPanel,
  payeeAccountCreate, payeeAccountCreateUnavailableReason, payeeUsesDepartmentAccount, payeeAccountScope, payeeManagementPath,
  accountBindingNotice, accountBindingSaving,
  retryAccountBinding,
  canRetryAccountBinding,
  registrationRelationshipTask,
  caseOwnerParty,
  activeSubject,
  registrationRelationshipPrerequisiteError,
  isEditableForm,
  chooseBondTrustee,
  bondTrusteeBrand,
  bondTrusteeOptions,
  bondBrandsQuery,
  taskClassificationPolicy,
  financeCategories,
  financeSubcategories,
  departmentExpenseSelectable,
  setDepartmentExpense,
  paymentRequiresInvoice,
  paymentMappedAmountEntry,
  paymentAmountLocked,
  singleTaskPaymentRegistration,
  canEditPaymentTaskSelection,
  snapshotQuery,
  uploadedIds,
  changePayeeType,
  selectedExpenseClaim,
  settlementCustomerName,
  submitRequiresSourceReview,
  originalApplicantPersonId,
  originalApplicantName,
  payeePersonsQuery,
  applicantPayees,
  payeeAccountsQuery,
  unitPayeeOptionsQuery,
  originalCommissionAccount,
  unitPayeeAccountsQuery,
  selectPayeeAccount,
  selectPersonalPayee,
  clearPayeeAccount,
  selectPayeeUnitObject,
  createPersonalPayee,
  clearPayeeObject,
  editManualPayeeAccount,
  canMaintainPayees, canMaintainBankAccounts,
  payeeCreationBusy,
  payeeCreationError,
  cancelForm,
  createSubmitBusy,
  createAndSubmit,
  recordTaskLinks,
  businessTypeNames,
  taskOwnerParticipant,
  attachmentTypeForMode,
  hasDraftRelationship,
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
  selectableCases,
  filteredSelectableChildTasks,
  selectableTasksQuery,
  childTasksLoading,
  chooseCase,
  chooseChildTask,
  refreshTaskChooser,
  unresolvedChildTaskContextCount,
  obligationDetailVisible,
  selectedObligationId,
} = useBidPaymentRequestWorkspace(props)
const attachmentCorrection = useFinanceAttachmentCorrection({
  scope: computed(() => JSON.stringify([props.flows.PAYMENT.authorizationKey.value, router.currentRoute.value.fullPath])),
  current: () => record.value ? { kind: 'PAYMENT', id: record.value.id, version: record.value.version } : null,
  rows: () => paymentAttachments.data.value || [],
  remove: removeFinanceDocumentEvidence,
  refresh: async (_kind, id, correction) => {
    const scope = props.flows.PAYMENT.authorizationKey.value
    const route = router.currentRoute.value.fullPath
    const mode = actionMode.value
    const first = [...firstBankEvidenceIds.value]
    const other = extraBankLines.value.map(line => ({ line, ids: [...line.evidenceAttachmentIds] }))
    await recordQuery.refetch({ throwOnError: true })
    await nextTick()
    await Promise.all([paymentAttachments.refetch.value({ throwOnError: true }), documentEvidence.refetch.value({ throwOnError: true })])
    await nextTick()
    if (correction && props.flows.PAYMENT.authorizationKey.value === scope && router.currentRoute.value.fullPath === route
      && record.value?.id === id && actionMode.value === mode && (mode === 'payment-confirm' || mode === 'income-confirm')) {
      const validIds = new Set(bankEvidenceOptions.value.map(item => item.attachmentId))
      firstBankEvidenceIds.value = correctedFinanceEvidenceSelection(first, validIds, correction)
      other.forEach(({ line, ids }) => {
        if (extraBankLines.value.includes(line)) line.evidenceAttachmentIds = correctedFinanceEvidenceSelection(ids, validIds, correction)
      })
    }
    void recordsQuery.refetch()
    void paymentHistory.refetch.value()
  },
})
const listFilters = reactive({
  get keyword() { return keyword.value }, set keyword(value: string) { keyword.value = value },
  get statusFilter() { return statusFilter.value }, set statusFilter(value: string) { statusFilter.value = value },
  get appliedKeyword() { return appliedKeyword.value }, set appliedKeyword(value: string) { appliedKeyword.value = value },
  get appliedStatus() { return appliedStatusFilter.value }, set appliedStatus(value: string) { appliedStatusFilter.value = value },
})
type WorkspaceRow = InternalFinanceWorkflow & { kind: 'PAYMENT'; amount: number; allowedActions: string[] }
function asWorkspaceRow(row: InternalFinanceWorkflow): WorkspaceRow {
  return { ...row, allowedActions: row.allowedActions || [], kind: 'PAYMENT', amount: row.requestedAmount }
}
const workspaceRows = computed(() => rows.value.map(asWorkspaceRow))
const drawerActions = computed(() => {
  const row = record.value
  if (actionMode.value !== 'view' || !row || row.id !== recordId.value || !modeAllowed.value || recordQuery.error.value) return []
  return financeListActions(asWorkspaceRow(row), false).filter(({ action }) => action !== 'view')
})
function operateList(input: Pick<FinanceListAction, 'action' | 'source'> & { record: InternalFinanceWorkflow }) {
  const action = input.action === 'confirm' ? 'payment-confirm' : input.action === 'attachment'
    ? financeAttachmentType(input.record) === 'PAYMENT_PROOF' ? 'payment-confirm' : 'invoice-upload' : input.action
  openRecord(input.record, action, input.source || '')
}
function openInvoiceAttachment(id: string) {
  const item = paymentAttachments.data.value?.find((item: PaymentReceiptAttachment) => item.attachmentId === id)
  if (item) downloadPaymentAttachment(item)
}
function caseLinkId(row: WorkspaceRow) {
  if (row.caseId) return row.caseId
  const lines = Array.isArray(row.details?.feeLines) ? row.details.feeLines as Array<Record<string, unknown>> : []
  const line = lines.find(item => typeof item.caseId === 'string' && item.caseId.trim())
  return typeof line?.caseId === 'string' ? line.caseId : ''
}
function openCase(row: WorkspaceRow) {
  const caseId = caseLinkId(row)
  if (caseId) void router.push(`/tenders/${encodeURIComponent(caseId)}`)
}
function onPaymentProofPicked(selectedFile: BusinessAttachmentFile) {
  file.value = selectedFile
  void act('upload')
}
function onInvoicePicked(files: BusinessAttachmentFile[]) {
  if (mutation.isLoading.value || createSubmitBusy.value || !files[0]) return
  file.value = files[0]
  void createAndSubmit(false)
}
function submitActionOnEnter(event: KeyboardEvent) {
  if (actionMode.value !== 'payment-confirm') return
  void submitFormOnEnter(event, () => act('confirm'), !modeAllowed.value || mutation.isLoading.value || Boolean(confirmationResourceIssue.value))
}
</script>

<template>
  <FinanceAttachmentCorrectionDialog :model="attachmentCorrection" />
  <section v-if="recordId && !isListMode && !isRecordEditMode" class="finance-association-summary">
    <div class="summary-head"><strong>关联信息摘要</strong></div>
    <div class="summary-grid"><span>所属二级任务<strong>{{ linkedBusinessTasks.map(item => item.taskName || item.taskId).join('、') || taskId || '—' }}</strong></span><span>本申请金额<strong>{{ money(record?.requestedAmount || 0) }}</strong></span><span>实际支付<strong>{{ record?.status === 'COMPLETED' ? '已确认' : '未确认' }}</strong></span></div>
    <div v-if="obligationSummaryQuery.isLoading.value" class="summary-empty">正在加载关联往来…</div>
    <div v-else-if="!obligationSummaryQuery.data.value?.length" class="summary-empty">尚未建立明确往来，退回补充后可继续完善。</div>
    <div v-for="item in obligationSummaryQuery.data.value || []" :key="item.obligation.id" class="summary-row"><span>应{{ item.obligation.direction === 'INCOME' ? '收' : '付' }} {{ money(item.obligation.amount) }} · {{ enumStatusLabel('bid.financeObligation', item.obligation.state) }}</span><span>当前余额 {{ money(item.obligation.remainingAmount) }}</span><ActionButton @click="openObligationDetail(item.obligation.id)">查看往来详情</ActionButton></div>
    <div class="summary-actions"><ActionButton @click="taskId && openObligationDetail(linkedObligationIds[0] || '')" :disabled="!linkedObligationIds.length">查看往来</ActionButton></div>
  </section>
  <div class="real-finance-page" :class="{ 'finance-page real-finance-form-page': creating || !isListMode || isStandaloneAction }">
    <el-alert v-if="error && !(isListMode && error === recordsQuery.error.value?.message)" type="error" :title="error" :closable="false" show-icon class="real-finance-error" />
    <el-alert v-if="!hasInternalSession" type="warning" title="请先连接内部后端会话。" :closable="false" show-icon />
    <el-alert v-if="paymentPayeeBindingIssue && !isActionDialog" type="error" :title="paymentPayeeBindingIssue" :closable="false" show-icon />
    <template v-if="isListMode && !creating && !isStandaloneAction">
      <!-- @vue-generic {WorkspaceRow} -->
      <FinanceWorkspaceView active="PAYMENT" :can-create="canCreatePaymentRequest" :records="workspaceRows" :state="recordsQuery.error.value ? 'error' : recordsQuery.isLoading.value ? 'loading' : 'ready'" :error="recordsQuery.error.value?.message"
        :filter-state="listFilters" external-filtering :status-choices="paymentStatusOptions" :submit-with-edit="false" :record-number="recordNumberDisplay"
        record-number-label="请款编号" status-column-label="办理状态" amount-label="申请金额（元）" keyword-placeholder="请款编号、主体、往来方、款项类型或任务"
        :show-subject="false" :show-counterparty="false" :show-time="false" :actions-min-width="420" pagination v-model:page="page" v-model:page-size="pageSize" :total="filteredRows.length"
        extra-filter-label="是否委托筛选" :extra-filter-options="[{ value: 'YES', label: '是' }, { value: 'NO', label: '否' }, { value: 'PENDING', label: '待确认' }]"
        v-model:extra-filter-value="entrustedFilter" v-model:applied-extra-filter="appliedEntrustedFilter"
        @search="applyFilters" @reset="resetFilters" @retry="unref(recordsQuery.refetch)()" @create="canCreatePaymentRequest && router.push(`${base}/new`)" @operate="operateList">
        <template #list-actions><ListExportButton :disabled="Boolean(recordsQuery.error.value)" @click="exportFilteredPayments" /></template>
        <template #context-columns><!-- @vue-generic {WorkspaceRow} -->
          <FinanceRegistrationColumns kind="PAYMENT" task-label="一级投标任务" category-label="款项类型" counterparty-label="往来方"
            :payer-account="paymentPayerAccountDisplay" :payee-account="paymentPayeeAccountDisplay"
            :context="row => ({ taskName: caseDisplay(row), projectName: projectDisplay(row), category: paymentTypeDisplay(row), counterparty: paymentCounterpartyDisplay(row), responsibilityNames: financeResponsibilityNames(row.partyDisplay), entrusted: entrustedStatusDisplay(row.details?.entrusted), applicant: applicantDisplay(row) })">
            <template #task="{ row }"><button v-if="caseLinkId(row)" class="table-link" type="button" @click="openCase(row)">{{ caseDisplay(row) }}</button><div v-else>{{ caseDisplay(row) }}</div></template>
          </FinanceRegistrationColumns>
        </template>
        <template #extra-actions="{ row }"><ActionButton v-if="hasRowAction(row, 'REPAIR_APPLICANT')"  type="warning" @click="openApplicantRepair(row)">修复申请人</ActionButton><ActionButton v-if="hasRowAction(row, 'DELETE')"  type="danger" :loading="deleteMutation.isLoading.value" @click="removePaymentRecord(row)">删除</ActionButton></template>
      </FinanceWorkspaceView>
    </template>
    <FinanceWorkflowDialog
      v-if="hasInternalSession && (recordId || creating || !isListMode)"
      v-model="recordDialogOpen"
      :modal="isActionDialog"
      :presentation="actionMode === 'view' ? 'drawer' : 'dialog'"
      :compact="['submit', 'approve', 'invoice-review', 'return'].includes(actionMode)"
      :title="recordDialogTitle"
      :drawer-actions="drawerActions"
      @drawer-action="record && operateList({ record, ...$event })"
    >
    <el-alert v-if="persistedPaymentTaskContextIssue" type="warning" :title="persistedPaymentTaskContextIssue" :closable="false" show-icon>
      <span v-if="taskRelationshipsQuery.error.value">{{ taskRelationshipsQuery.error.value.message }}</span>
      <el-button :loading="taskRelationshipsQuery.isFetching.value" @click="unref(taskRelationshipsQuery.refetch)()">重新加载任务财务信息</el-button>
    </el-alert>
    <template v-if="isActionDialog && actionMode === 'view'">
      <el-alert v-if="paymentPayeeBindingIssue" type="error" :title="paymentPayeeBindingIssue" :closable="false" show-icon />
      <el-skeleton v-if="recordId && recordQuery.isLoading.value" :rows="6" animated />
      <el-empty v-else-if="!record || !modeAllowed" description="记录不存在或无权查看" />
      <FinanceRecordDetail
        v-else
        record-type="请款登记"
        :record-number="recordNumberDisplay(record)"
        :status-label="statusLabel(record.status, record.executionRole)"
        :status-tone="financeWorkflowStatusTone('PAYMENT', record.status)"
        amount-label="申请金额"
        :amount="money(record.requestedAmount)"
        :sections="financeDetailSections"
        :return-reason="record.returnReason"
        :show-attachments="true"
        :attachments="financeDetailAttachments" :business-department-id="selectedBusinessDepartment()"
        :attachments-loading="paymentAttachments.isLoading.value"
        :attachment-error="paymentAttachments.error.value?.message || ''"
        show-events
        :events="paymentDetailEvents"
        :events-loading="paymentHistory.isLoading.value"
        :events-error="paymentHistory.error.value ? '办理记录读取失败，请关闭详情后重试。' : ''"
        @open-attachment="openPaymentDetailAttachment"
        @remove-attachment="attachmentCorrection.open('REMOVE', $event)" @replace-attachment="attachmentCorrection.open('REPLACE', $event)"
      >
        <template v-if="record.relationshipResponsibilities?.length" #supplement>
          <section class="finance-record-detail-extra">
            <h3>登记关系与往来责任</h3>
            <el-table :data="record.relationshipResponsibilities" size="small">
              <el-table-column label="往来编号" min-width="165"><template #default="{ row }">{{ row.obligationId ? row.obligationNo || '往来编号未返回' : '尚未建立往来' }}</template></el-table-column>
              <el-table-column label="责任主体" min-width="150"><template #default="{ row }">{{ row.responsibilitySubjectName || '历史未记录' }}</template></el-table-column>
              <el-table-column label="责任对方" min-width="170"><template #default="{ row }">{{ row.obligationId ? financePartyName(row.counterpartyDisplay) : row.counterpartyName || '历史未记录' }}</template></el-table-column>
              <el-table-column label="方向" width="90"><template #default="{ row }">{{ row.direction === 'INCOME' ? '应收' : row.direction === 'OUTFLOW' ? '应付' : '未记录' }}</template></el-table-column>
              <el-table-column label="责任金额（元）" width="145" align="right"><template #default="{ row }">{{ money(Number(row.amount || 0)) }}</template></el-table-column>
            </el-table>
          </section>
        </template>
      </FinanceRecordDetail>
    </template>
    <template v-else-if="isActionDialog && actionMode !== 'view'">
      <el-skeleton v-if="recordId && recordQuery.isLoading.value" :rows="5" animated />
      <el-empty v-else-if="!record" description="记录不存在或无权办理" />
      <section v-else ref="actionFormRoot" class="finance-action-dialog" @keydown.enter="submitActionOnEnter">
        <el-alert v-if="!modeAllowed" type="warning" :title="modePermissionMessage" :closable="false" />
        <template v-if="modeAllowed || ['invoice-review', 'return'].includes(actionMode) && record.allowedActions?.includes('INVOICE_REVIEW') || actionMode === 'approve' && record.allowedActions?.includes('APPROVE') && record.invoiceMode === 'INVOICE_FIRST'">
          <div class="finance-action-summary">
            <div class="finance-action-summary-amount">
              <span>{{ '申请金额' }}</span>
              <strong>¥{{ money(record.requestedAmount) }}</strong>
            </div>
            <el-descriptions :column="3" border>
              <el-descriptions-item :label="'请款编号'">{{ recordNumberDisplay(record) }}</el-descriptions-item>
              <el-descriptions-item label="当前状态">{{ statusLabel(record.status, record.executionRole) }}</el-descriptions-item>
              <el-descriptions-item label="办理主体">{{ record.subjectName || '—' }}</el-descriptions-item>
              <el-descriptions-item label="申请人">{{ applicantDisplay(record) }}</el-descriptions-item>
              <el-descriptions-item label="一级投标任务">{{ caseDisplay(record) }}</el-descriptions-item>
              <el-descriptions-item label="项目名称">{{ projectDisplay(record) }}</el-descriptions-item>
              <el-descriptions-item label="款项类型">{{ paymentTypeDisplay(record) }}</el-descriptions-item>
              <el-descriptions-item label="往来方">{{ paymentCounterpartyDisplay(record) }}</el-descriptions-item>
              <el-descriptions-item label="申请日期">{{ String(record.details?.applicationDate || (record.occurredAt ? new Date(record.occurredAt).toLocaleDateString('zh-CN') : '—')) }}</el-descriptions-item>
            </el-descriptions>
            <div v-if="record.returnReason" class="finance-action-return-reason"><strong>退回原因</strong><span>{{ record.returnReason }}</span></div>
          </div>

          <div v-if="Array.isArray(record.details?.feeLines) && (record.details.feeLines as any[]).length" class="finance-action-lines">
            <div class="form-divider">费用明细</div>
            <div v-for="(line,index) in (record.details.feeLines as any[])" :key="index" class="finance-action-line">
              <span>{{ index + 1 }}</span><strong>{{ primaryCaseName(line) }}</strong><span>{{ String(line.projectName || '—') }}</span><span>{{ String(line.remark || '—') }}</span><b>¥{{ money(line.amount || 0) }}</b>
            </div>
          </div>

          <div v-if="actionMode === 'submit'" class="finance-action-fields">
            <div class="form-divider">提交{{ pageTitle }}</div>
          </div>

          <div v-else-if="actionMode === 'approve'" class="finance-action-fields">
            <div class="form-divider">部门审核</div>
            <FinanceInvoiceAttachments :business-department-id="selectedBusinessDepartment()" v-if="record.invoiceMode === 'INVOICE_FIRST'" :attachments="paymentAttachments.data.value || []" :loading="paymentAttachments.isFetching.value" :error="paymentAttachments.error.value?.message"
              @retry="paymentAttachments.refetch.value()" @open="openInvoiceAttachment"
              @remove="attachmentCorrection.open('REMOVE', $event)" @replace="attachmentCorrection.open('REPLACE', $event)" />
            <el-form label-position="top"><el-form-item label="审核意见（选填）"><el-input v-model="decision.reason" type="textarea" :rows="3" maxlength="1000" /></el-form-item></el-form>
          </div>

          <div v-else-if="actionMode === 'invoice-upload'" class="finance-action-fields">
            <div class="form-divider">补充票据</div>
            <FinanceInvoiceAttachments :business-department-id="selectedBusinessDepartment()" :attachments="paymentAttachments.data.value || []" :loading="paymentAttachments.isFetching.value" :error="paymentAttachments.error.value?.message"
              awaiting-supplement @retry="paymentAttachments.refetch.value()" @remove="attachmentCorrection.open('REMOVE', $event)" @replace="attachmentCorrection.open('REPLACE', $event)"
              @open="openInvoiceAttachment" />
            <el-form label-position="top" class="finance-fields">
              <el-form-item label="发票 / 票据文件" :error="actionFieldErrors['upload.file']" data-validation-field="upload.file" required><BusinessFileInput :disabled="mutation.isLoading.value" :accept="financeDocumentAccept" button-label="+ 上传票据" @select="file = $event[0] || null" /></el-form-item>
            </el-form>
          </div>

          <div v-else-if="actionMode === 'invoice-review'" class="finance-action-fields">
            <div class="form-divider">票据审核</div>
            <FinanceInvoiceAttachments :business-department-id="selectedBusinessDepartment()" :attachments="paymentAttachments.data.value || []" :loading="paymentAttachments.isFetching.value" :error="paymentAttachments.error.value?.message"
              :awaiting-supplement="record.status === 'TICKET_PENDING'" @retry="paymentAttachments.refetch.value()" @remove="attachmentCorrection.open('REMOVE', $event)" @replace="attachmentCorrection.open('REPLACE', $event)"
              @open="openInvoiceAttachment" />
            <el-form label-position="top"><el-form-item label="审核意见（选填）"><el-input v-model="decision.reason" type="textarea" :rows="3" maxlength="1000" /></el-form-item></el-form>
          </div>

          <div v-else-if="actionMode === 'return'" class="finance-action-fields">
            <div class="form-divider">退回补充</div>
            <FinanceInvoiceAttachments :business-department-id="selectedBusinessDepartment()" v-if="record.allowedActions?.includes('INVOICE_REVIEW')" :attachments="paymentAttachments.data.value || []" :loading="paymentAttachments.isFetching.value" :error="paymentAttachments.error.value?.message"
              :awaiting-supplement="record.status === 'TICKET_PENDING'" @retry="paymentAttachments.refetch.value()" @open="openInvoiceAttachment"
              @remove="attachmentCorrection.open('REMOVE', $event)" @replace="attachmentCorrection.open('REPLACE', $event)" />
            <el-form label-position="top"><el-form-item label="退回原因（必填）" :error="actionFieldErrors['reason']" data-validation-field="reason"><el-input v-model="decision.reason" type="textarea" :rows="3" maxlength="1000" /></el-form-item></el-form>
          </div>

          <div v-else-if="actionMode === 'external-complete'" class="finance-action-fields">
            <FinanceDelegatedCompletionFields :invoice-mode="record.invoiceMode" />
            <el-form v-if="onBehalfOfAccountIdRequired" label-position="top"><el-form-item label="原申请人"><el-input :model-value="record.applicantName || '原申请人姓名未记录'" readonly disabled /></el-form-item><el-form-item :error="actionFieldErrors['completion.applicantConfirmed']" data-validation-field="completion.applicantConfirmed"><el-checkbox v-model="delegatedApplicantConfirmed">我确认代原申请人办理本次委托完成确认</el-checkbox></el-form-item></el-form>
          </div>
          <div v-else-if="actionMode === 'payment-confirm' || actionMode === 'income-confirm'" class="finance-action-fields">
            <el-alert v-if="paymentAttachments.error.value" title="付款凭证读取失败，请重新读取。" type="error" :closable="false" /><ActionButton v-if="paymentAttachments.error.value" @click="paymentAttachments.refetch.value()">重新读取凭证</ActionButton>
            <el-alert v-if="documentEvidence.error.value" title="文件柜凭证读取失败，请重试。" type="error" :closable="false" /><ActionButton v-if="documentEvidence.error.value" @click="documentEvidence.refetch.value()">重新读取文件柜凭证</ActionButton>
            <FinancePaymentConfirmation :field-errors="actionFieldErrors" :confirmation="confirmation" :lines="extraBankLines" :first-evidence-ids="firstBankEvidenceIds"
              :accounts="accountsQuery.data.value || []" :evidence="bankEvidenceOptions" :subject-name="paymentAccountSubjectName" :evidence-loading="paymentAttachments.isFetching.value || documentEvidence.isFetching.value" inline-upload
              :requested-amount="money(record.requestedAmount)" :transfer-total="money(transferTotal)"
              :expected-amount="Number(record.requestedAmount)" :kind="actionMode === 'income-confirm' ? 'INCOME' : 'PAYMENT'"
              :accounts-loading="accountsQuery.isFetching.value" :accounts-error="accountsQuery.error.value?.message || ''" @retry-accounts="accountsQuery.refetch.value()"
              @change="Object.assign(confirmation, $event)" @change-line="(index, patch) => Object.assign(extraBankLines[index], patch)"
              @select-account="selectConfirmationAccount" @select-line-account="(index, id) => selectExtraBankAccount(extraBankLines[index], id)"
              @manual-account="updateManualConfirmationAccount" @manual-line-account="index => updateManualExtraBankAccount(extraBankLines[index])"
              @update-first-evidence="firstBankEvidenceIds = $event" @update-line-evidence="(index, ids) => extraBankLines[index].evidenceAttachmentIds = ids"
              @add-line="addBankLine" @remove-line="extraBankLines.splice($event, 1)"
              @remove-evidence="attachmentCorrection.open('REMOVE', $event)" @replace-evidence="attachmentCorrection.open('REPLACE', $event)">
              <template v-if="canUploadCurrentAttachment" #upload>
                <FinanceEvidenceUpload :busy="mutation.isLoading.value" :filename="file?.name" :error="actionFieldErrors['upload.file']" :retry="Boolean(busyError)" @select="onPaymentProofPicked" @retry="act('upload')" />
              </template>
            </FinancePaymentConfirmation>
          </div>
        </template>

        <el-alert v-if="busyError" type="error" :title="busyError" :closable="false" />
        <div class="finance-actions button-group">
          <el-button @click="closeRecordDialog">关闭</el-button>
          <el-button v-if="modeAllowed && actionMode === 'submit'" type="primary" :loading="mutation.isLoading.value" :disabled="!!persistedPaymentTaskContextIssue || taskQuery.isFetching.value" @click="submitRequiresSourceReview ? openRecord(record, 'edit') : act('submit')">{{ submitRequiresSourceReview ? '核对并提交请款' : '确认提交' + pageTitle }}</el-button>
          <el-button v-if="actionMode === 'approve' && record.allowedActions?.includes('APPROVE')" type="primary" :disabled="!modeAllowed" :loading="mutation.isLoading.value" @click="act('approve')">审核通过</el-button>
          <el-button v-if="modeAllowed && actionMode === 'invoice-upload'" type="primary" :disabled="mutation.isLoading.value" :loading="mutation.isLoading.value" @click="act('upload')">上传补充票据</el-button>
          <el-button v-if="actionMode === 'invoice-review' && record.allowedActions?.includes('INVOICE_REVIEW')" type="primary" :disabled="!modeAllowed" :loading="mutation.isLoading.value" @click="act('invoice-review')">票据审核通过</el-button>
          <el-button v-if="modeAllowed && actionMode === 'return'" type="warning" :disabled="mutation.isLoading.value" :loading="mutation.isLoading.value" @click="act('return')">确认退回</el-button>
          <el-button v-if="modeAllowed && actionMode === 'external-complete'" type="primary" :loading="mutation.isLoading.value" :disabled="mutation.isLoading.value" @click="act('external-complete')">确认委托完成</el-button>
          <el-button v-if="modeAllowed && actionMode === 'payment-confirm'" type="primary" :loading="mutation.isLoading.value" :disabled="!!confirmationResourceIssue || mutation.isLoading.value" @click="act('confirm')">确认实际付款</el-button>
          <el-button v-if="modeAllowed && actionMode === 'income-confirm'" type="primary" :loading="mutation.isLoading.value" :disabled="!!confirmationResourceIssue || mutation.isLoading.value" @click="act('confirm')">确认实际到账</el-button>
        </div>
      </section>
    </template>
    <template v-else>
    <div v-if="isStandaloneAction" class="finance-action-workspace-heading"><h1>{{ recordDialogTitle }}</h1></div>
    <section v-if="recordId && isListMode && !isRecordEditMode" class="finance-association-summary">
      <div class="summary-head"><strong>关联信息摘要</strong></div>
      <div class="summary-grid"><span>所属二级任务<strong>{{ linkedBusinessTasks.map(item => item.taskName || item.taskId).join('、') || taskId || '—' }}</strong></span><span>本申请金额<strong>{{ money(record?.requestedAmount || 0) }}</strong></span><span>实际支付<strong>{{ record?.status === 'COMPLETED' ? '已确认' : '未确认' }}</strong></span></div>
      <div v-if="obligationSummaryQuery.isLoading.value" class="summary-empty">正在加载关联往来…</div>
      <div v-else-if="!obligationSummaryQuery.data.value?.length" class="summary-empty">暂无关联往来</div>
      <div v-for="item in obligationSummaryQuery.data.value || []" :key="item.obligation.id" class="summary-row"><span>应{{ item.obligation.direction === 'INCOME' ? '收' : '付' }} {{ money(item.obligation.amount) }} · {{ enumStatusLabel('bid.financeObligation', item.obligation.state) }}</span><span>当前余额 {{ money(item.obligation.remainingAmount) }}</span><ActionButton @click="openObligationDetail(item.obligation.id)">查看往来详情</ActionButton></div>
      <div class="summary-actions"><ActionButton @click="taskId && openObligationDetail(linkedObligationIds[0] || '')" :disabled="!linkedObligationIds.length">查看往来</ActionButton></div>
    </section>
    <section ref="registrationFormRoot" :inert="accountBindingSaving" :aria-busy="accountBindingSaving" v-if="isRecordEditMode || (!recordId && !isListMode && canCreatePaymentRequest)" class="finance-form request-form">
<PaymentRequestForm :account-management-path="payeeManagementPath" :field-errors="registrationFieldErrors" :application-info="{ applicationDate: String(form.applicationDate || record?.details?.applicationDate || '保存时系统记录'), applicantName: record ? applicantDisplay(record) : internalIdentity?.displayName?.trim() || '姓名未记录', organizationLabel: '所属部门', organizationName: paymentDepartmentName }" :fields="form" :save-label="isRecordEditMode ? '保存修改' : '保存草稿'"
  :show-submit="!record || hasRowAction(record, 'SUBMIT')" :submit-disabled="!!persistedPaymentTaskContextIssue"
  :save-disabled="!!taskId && taskQuery.isFetching.value" :add-label="isRecordEditMode ? '＋ 新增款项' : '＋ 新增款项明细'"
  :fee-options="{ tableClass: 'prototype-expense-table', indexWidth: 58, remarkMinWidth: 180, amountLabel: (paymentMappedAmountEntry?.label || '款项金额') + '（元）', amountWidth: paymentAmountLocked || paymentMappedAmountEntry?.references?.length ? 360 : 200, removable: !singleTaskPaymentRegistration, removeLabel: isRecordEditMode ? '移除' : '移除明细', removeTone: 'primary' }"
  :show-add="!singleTaskPaymentRegistration" :busy="mutation.isLoading.value || createSubmitBusy" :bank-readonly="!isEditableForm"
  :create-bank-account="payeeAccountCreate" :bank-account-create-unavailable-reason="payeeAccountCreateUnavailableReason"
  :bank-account-scope="payeeAccountScope" :bank-account-classification="payeeUsesDepartmentAccount" :save-bank-account-loading="payeeCreationBusy"
  @bank-input="editManualPayeeAccount"
  @change="Object.assign(form, $event)" @update-line="(index, patch) => Object.assign(form.feeLines[index]!, patch)"
  @remove-line="removeFeeLine"
  @add-line="form.feeLines.push({ caseId: taskQuery.data.value?.caseId || '', taskId: '', taskName: '', projectName: snapshotQuery.data.value?.snapshot.projectNameSnapshot || '', remark: '', amount: 0 })"
  @cancel="cancelForm" @save="isRecordEditMode && !saveTaskDefault ? act('update') : createAndSubmit(false)" @submit="createAndSubmit(true)">

  <template #before-payment>
    <FinanceTaskParties v-for="caseId in isEditableForm ? paymentPartyCases : []" :key="caseId" :case-id="caseId" :show-case="paymentPartyCases.length > 1" :department-id="form.departmentId" :mapping="paymentPartyMapping" />
    <el-alert v-if="singleBondPaymentTask" type="info" :title="`${bondPrincipalTask ? '投标保证金' : '投标保函费'}任务：${taskQuery.data.value?.taskName||taskId}`" :closable="false" />
    <p v-if="singleBondPaymentTask && taskRelationshipsQuery.data.value?.bondAmountCny != null">
      任务参考金额 ¥{{ money(taskRelationshipsQuery.data.value.bondAmountCny) }}，申请金额按本次实际需要填写。
    </p>
    <el-alert v-if="bondPaymentTypeNeedsUpdate && isEditableForm" type="warning" title="任务办理类型已更正，请核对本单的财务科目、票据和委托信息后保存" :closable="false" />
  </template>
  <template #payment-fields>
            <el-form-item v-if="paymentEntrustmentControl.visible && !form.departmentExpense" label="是否委托" :error="registrationFieldErrors.entrusted" data-validation-field="entrusted" required class="full-row">
            <div class="payment-entrustment-options">
              <el-radio-group :model-value="paymentEntrustedChoice" :disabled="!paymentEntrustmentCanSelect" @update:model-value="paymentEntrustedChoice = $event">
                <el-radio :value="true">是</el-radio>
                <el-radio :value="false">否</el-radio>
              </el-radio-group>
              <el-text v-if="paymentEntrustmentControl.fixedValue === false && paymentEntrustedChoice === false" size="small" role="status">{{ paymentEntrustmentControl.note }}</el-text>
            </div>
          </el-form-item>
          <template v-if="paymentDelegationParties">
            <el-form-item label="委托方">
              <el-input :model-value="paymentDelegationParties.trustorName" placeholder="委托方待确认" readonly disabled />
            </el-form-item>
            <el-form-item label="受托方">
              <el-input :model-value="paymentDelegationParties.trusteeName" :placeholder="paymentDelegationParties.trusteePlaceholder" readonly disabled />
            </el-form-item>
          </template>
<FinanceRegistrationRelationshipEditor :field-errors="registrationFieldErrors" v-if="registrationRelationshipTask"
            :entrusted="form.registrationEntrusted" :participants="taskRelationshipsQuery.data.value?.participants || []"
            :department-subject-id="form.subjectId" :department-subject-name="activeSubject?.subjectName || (record?.subjectId === form.subjectId ? record.subjectName : '') || ''"
            :trustor-choice="form.registrationTrustorChoice" :trustee-choice="form.registrationTrusteeChoice"
            :trustee-brand="bondTrusteeBrand?.party" :trustee-brand-options="bondTrusteeOptions"
            :trustee-brands-loading="bondBrandsQuery.isFetching.value" :trustee-brands-error="Boolean(bondBrandsQuery.error.value)"
            :relationship-error="registrationRelationshipPrerequisiteError" :editable="isEditableForm"
            @update:trustor-choice="form.registrationTrustorChoice = $event"
            @update:trustee-subject="chooseBondTrustee">
            <PaymentAccountPanel v-bind="paymentAccountPanel" />
          </FinanceRegistrationRelationshipEditor>
          <PaymentAccountPanel v-else v-bind="paymentAccountPanel" />
          <div v-if="accountBindingNotice" class="full-row" role="status">
            <el-text>{{ accountBindingNotice }}</el-text>
            <ActionButton v-if="canRetryAccountBinding" type="primary" @click="retryAccountBinding">重试绑定</ActionButton>
          </div>
<el-form-item label="一级财务科目" :error="registrationFieldErrors.financeCategory" data-validation-field="financeCategory" required><el-select v-model="form.financeCategory" filterable :disabled="!form.departmentExpense && taskClassificationPolicy?.primaryCategory.control==='FIXED_BY_TASK'" :loading="form.departmentExpense ? dictionaries.departmentPaymentCategories.isLoading.value : dictionaries.paymentCategories.isLoading.value" no-data-text="当前没有适用的一级财务科目，请联系管理员核对财务科目配置" placeholder="请选择一级财务科目"><el-option v-for="item in financeCategories" :key="item.value" :label="item.label" :value="item.value" :disabled="item.disabled" /></el-select></el-form-item>
<el-form-item label="二级财务科目" :error="registrationFieldErrors.financeSubcategory" data-validation-field="financeSubcategory" :required="financeSubcategories.length > 0"><el-select v-model="form.financeSubcategory" filterable :disabled="(!form.departmentExpense && (taskClassificationPolicy?.secondaryCategory.control==='FIXED_BY_TASK'||taskClassificationPolicy?.secondaryCategory.control==='FIXED_BY_PRIMARY_CATEGORY'))||!form.financeCategory || !financeSubcategories.length" :placeholder="financeSubcategories.length ? '请选择二级财务科目' : '—'"><el-option v-for="item in financeSubcategories" :key="item.value" :label="item.label" :value="item.value" :disabled="item.disabled" /></el-select></el-form-item>
<el-form-item label="票据办理方式" required :error="registrationFieldErrors.invoiceMode" data-validation-field="invoiceMode"><el-select v-model="form.invoiceMode" placeholder="请选择"><el-option v-for="item in form.departmentExpense ? dictionaries.departmentOptions('FIN_PAYMENT_INVOICE_MODE') : dictionaries.options('FIN_PAYMENT_INVOICE_MODE')" :key="item.code" :label="item.name" :value="item.code" :disabled="paymentRequiresInvoice && item.code === 'NO_INVOICE'" /></el-select></el-form-item></template>
  <template #fee-controls>
    <el-form v-if="departmentExpenseSelectable || form.departmentExpense" label-position="top">
      <el-form-item label="是否关联项目">
        <el-switch
          :model-value="!form.departmentExpense"
          inline-prompt
          active-text="是"
          inactive-text="否"
          :disabled="!departmentExpenseSelectable"
          @update:model-value="setDepartmentExpense(!$event)"
          @keydown.space.prevent="!$event.repeat && setDepartmentExpense(!form.departmentExpense)"
        />
      </el-form-item>
    </el-form>
  </template>
  <template #fee-before-remark>
          <el-table-column v-if="!form.departmentExpense" label="一级任务" min-width="250"><template #default="{ row, $index }"><el-form-item :error="registrationFieldErrors[`feeLines.${$index}.caseId`]" :data-validation-field="`feeLines.${$index}.caseId`"><div class="finance-task-picker"><div class="finance-task-picker-main"><span :class="{ 'is-placeholder': !row.caseId }" :title="row.caseId ? primaryCaseName(row) : undefined">{{ primaryCaseName(row) }}</span></div><div class="finance-task-picker-actions"><ActionButton v-if="canEditPaymentTaskSelection"   @click="openTaskChooser(row, 'PRIMARY')">{{ row.caseId ? '更换' : '选择' }}</ActionButton><ActionButton v-if="row.caseId && canEditPaymentTaskSelection" class="finance-task-picker-clear"   @click="clearFeeTask(row, 'PRIMARY')">清除</ActionButton></div></div></el-form-item></template></el-table-column>
          <el-table-column v-if="!form.departmentExpense" label="二级任务" min-width="250"><template #default="{ row, $index }"><el-form-item :error="registrationFieldErrors[`feeLines.${$index}.taskId`]" :data-validation-field="`feeLines.${$index}.taskId`"><div class="finance-task-picker"><div class="finance-task-picker-main"><span :class="{ 'is-placeholder': !row.taskId }" :title="row.taskName || undefined">{{ row.taskName || '请选择财务二级任务' }}</span></div><div class="finance-task-picker-actions"><ActionButton v-if="canEditPaymentTaskSelection" @click="openTaskChooser(row, 'SECONDARY')">{{ row.taskId ? '更换' : '选择' }}</ActionButton><ActionButton v-if="row.taskId && canEditPaymentTaskSelection" class="finance-task-picker-clear"   @click="clearFeeTask(row, 'SECONDARY')">清除</ActionButton></div></div></el-form-item></template></el-table-column>
          </template>
<template #fee-before-amount>
          <el-table-column v-if="!form.departmentExpense" label="项目名称" min-width="190"><template #default="{ row }"><el-input v-model="row.projectName" :title="row.projectName" readonly disabled /></template></el-table-column>
          </template>
<template #fee-amount="{ row }"><div class="mapped-amount-cell"><el-input v-if="paymentAmountLocked" :model-value="money(row.amount)" disabled class="mapped-amount-cell__input" /><el-input-number v-else v-model="row.amount" :min="0" :precision="2" :controls="false" placeholder="请输入金额" class="mapped-amount-cell__input" /><div v-if="paymentMappedAmountEntry?.references?.length" class="mapped-amount-cell__hints"><small v-for="reference in paymentMappedAmountEntry?.references || []" :key="reference.amountSource" class="mapped-amount-cell__hint">{{ reference.label }}：{{ reference.amount === null ? '读取中' : `¥ ${money(reference.amount)}` }}<span v-if="reference.mismatch === true" class="mapped-amount-warning"> · {{ reference.mismatchBehavior==='BLOCK'?'不一致，不能提交':reference.mismatchBehavior==='WARNING'?'请核对':'金额不同' }}</span><span v-else-if="reference.mismatch === false"> · 一致</span></small></div></div></template>
  <template #after-fees><el-form><el-form-item :error="registrationFieldErrors.invoiceAttachments" data-validation-field="invoiceAttachments"><div v-if="form.invoiceMode === 'INVOICE_FIRST'" class="prototype-attachments">
          <div class="prototype-detail-title">附件</div>
          <BusinessFileInput :disabled="mutation.isLoading.value || createSubmitBusy" :accept="financeDocumentAccept" @select="onInvoicePicked" />
          <p class="attachment-hint">选择后自动保存草稿、上传并绑定票据。</p>
          <div v-if="file" class="prototype-file-row"><span>{{ file.name }}</span><el-tag :type="createSubmitBusy ? 'info' : 'warning'">{{ createSubmitBusy ? '正在上传绑定' : '尚未绑定' }}</el-tag><ActionButton :disabled="mutation.isLoading.value || createSubmitBusy" @click="createAndSubmit(false)">重试</ActionButton><ActionButton type="danger" :disabled="mutation.isLoading.value || createSubmitBusy" @click="file = null">删除</ActionButton></div>
          <FinanceInvoiceAttachments :business-department-id="selectedBusinessDepartment()" v-if="recordId" :attachments="paymentAttachments.data.value || []" :loading="paymentAttachments.isLoading.value" :error="paymentAttachments.error.value?.message" @open="openInvoiceAttachment" @retry="unref(paymentAttachments.refetch)()"
            @remove="attachmentCorrection.open('REMOVE', $event)" @replace="attachmentCorrection.open('REPLACE', $event)" />
        </div>
<el-alert v-else-if="form.invoiceMode === 'NO_INVOICE'" class="prototype-attachments" type="info"
  :title="delegatedReimbursement || (projectCostPayment && paymentEntrustedChoice) ? '无需票据。品牌代付后，由发起人确认委托完成。' : '无需票据：此请款不进入票据审核；实际付款时仍须提供银行支付凭证。'"
  :closable="false" /></el-form-item></el-form><el-form><el-form-item :error="registrationFieldErrors.feeLines" data-validation-field="feeLines" tabindex="0" /><el-form-item :error="registrationFieldErrors.feeLineTotal" data-validation-field="feeLineTotal" tabindex="0" /></el-form></template>
  <template #payee-fields>
          <template v-if="singleBondPaymentTask">
            <el-form-item label="所在城市"><el-input v-model="form.payeeBankCity" :readonly="!isEditableForm" maxlength="120" /></el-form-item>
            <el-form-item label="回单备注"><el-input v-model="form.receiptRemark" :readonly="!isEditableForm" maxlength="2000" /></el-form-item>
          </template>
          <el-alert v-if="creating && taskQuery.data.value?.taskType === 'TENDER_SETTLEMENT'" type="info"
            :title="originalCommissionAccount && form.payeeAccountReferenceId === originalCommissionAccount.id ? '已带入原委托金付款账号，请核对退款信息。' : '请按原委托金回单核对退款收款账号。'"
            :closable="false" class="full-row" />
          <el-alert v-if="bondPayeeDefaultIssue" type="warning" :title="bondPayeeDefaultIssue" :closable="false" show-icon class="full-row" />
          <el-alert v-else-if="creating && bondUsesOwnerFallback" type="info" :title="`默认收款对象：${caseOwnerParty()?.name || '任务业主待核对'}。可按实际情况调整，付款方和委托关系独立。`" :closable="false" show-icon class="full-row" />
          <el-alert v-if="projectCostPayment || delegatedReimbursement" type="info"
            :title="paymentEntrustedChoice ? '确认委托履行并完成适用票据办理后，建立应收客户和应付品牌公司的往来。' : '确认本方付款并完成适用票据办理后，建立应收客户往来。'"
            :closable="false" class="full-row" />
          <el-alert v-else-if="taskClassificationPolicy?.taskFinanceTypeCode === 'DIRECT_EXPENSE' && form.payeeType === 'UNIT'" type="info"
            title="选择目录中的收款单位后，适用科目的往来会在实际付款时关联并结清。" :closable="false" class="full-row" />
          <FinancePayeeSelector account-creation-in-panel :field-errors="registrationFieldErrors" :validation-scope-key="validationScopeKey"
            :can-maintain-payees="canMaintainPayees" :can-maintain-bank-accounts="canMaintainBankAccounts"
            :fields="form"
            :applicant-name="originalApplicantName"
            :applicant-person-id="originalApplicantPersonId"
            :personal-payees="payeePersonsQuery.data.value || []"
            :applicant-payees="applicantPayees"
            :personal-accounts="payeeAccountsQuery.data.value || []"
            :unit-options="unitPayeeOptionsQuery.data.value || []"
            :unit-accounts="unitPayeeAccountsQuery.data.value || []"
            :personal-payees-loading="payeePersonsQuery.isLoading.value"
            :personal-accounts-loading="payeeAccountsQuery.isLoading.value"
            :unit-options-loading="unitPayeeOptionsQuery.isLoading.value"
            :unit-accounts-loading="unitPayeeAccountsQuery.isLoading.value"
            :personal-payees-error="payeePersonsQuery.error.value?.message || ''"
            :personal-accounts-error="payeeAccountsQuery.error.value?.message || ''"
            :unit-options-error="unitPayeeOptionsQuery.error.value?.message || ''"
            :unit-accounts-error="unitPayeeAccountsQuery.error.value?.message || ''"
            :create-payee-loading="payeeCreationBusy"
            :create-account-loading="payeeCreationBusy"
            :create-error="payeeCreationError"
            :disabled="!isEditableForm"
            :type-disabled="Boolean(selectedExpenseClaim)"
            :unit-selection-disabled="taskQuery.data.value?.taskType === 'TENDER_SETTLEMENT'"
            @change-type="changePayeeType"
            @select-payee="selectPersonalPayee"
            @select-account="selectPayeeAccount"
            @clear-account="clearPayeeAccount"
            @clear-payee="clearPayeeObject"
            @select-unit-object="selectPayeeUnitObject"
            @create-payee="createPersonalPayee"
          />
          <el-form-item v-if="bondActualPayee" label="本笔实际收款方" class="full-row">
            <span>{{ bondActualPayee }}</span>
          </el-form-item>
          <el-checkbox v-if="canSaveTaskDefault" v-model="saveTaskDefault" class="full-row"
            :disabled="createSubmitBusy || (!taskDefaultCandidate && !saveTaskDefault)">同时补为本任务后续默认值</el-checkbox>
          <el-form-item v-if="taskQuery.data.value?.taskType === 'TENDER_SETTLEMENT'" label="结算客户" class="full-row"><el-input :model-value="settlementCustomerName" readonly disabled /></el-form-item>
        </template>
  <template #attachments><el-form label-position="top" class="finance-fields finance-section">


          <el-form-item label="本次请款金额（元）"><el-input :model-value="String(form.amount)" readonly disabled /></el-form-item>
        <el-form-item label="打款凭证" ><el-input :model-value="uploadedIds.length ? `已上传 ${uploadedIds.length} 份凭证` : '确认打款时单独上传，不使用申请票据代替'" readonly disabled /></el-form-item>
      </el-form></template>
  <template #before-actions><div class="form-divider">审批记录</div><div class="real-finance-audit-line">当前状态：{{ record ? statusLabel(record.status, record.executionRole) : '草稿' }}</div>
    <div v-if="registrationError" data-payment-registration-error tabindex="0">
      <el-alert type="error" :title="registrationError" :closable="false" show-icon />
    </div>
  </template>
</PaymentRequestForm>

</section>
    <el-empty v-else-if="record && !modeAllowed" :description="modePermissionMessage" />
    <el-skeleton v-else-if="recordId && recordQuery.isLoading.value" :rows="8" animated />
    <el-empty v-else-if="recordId && !error" description="记录不存在或无权查看" />
    <el-skeleton v-else-if="!recordId && !isListMode && paymentContextQuery.isLoading.value" :rows="8" animated />
    <el-empty v-else-if="!recordId && !isListMode && !error" description="当前部门没有新增请款权限" />
    </template>
    </FinanceWorkflowDialog>
    <ApplicantOwnershipRepairDialog
      v-model="applicantRepairVisible"
      :record-number="applicantRepairTarget ? recordNumberDisplay(applicantRepairTarget) : ''"
      :candidates="applicantRepairCandidatesQuery.data.value || []"
      :loading="applicantRepairCandidatesQuery.isLoading.value"
      :saving="applicantRepairMutation.isLoading.value"
      :error="applicantRepairError || applicantRepairCandidatesQuery.error.value?.message || ''"
      @submit="submitApplicantRepair"
    />
    <!-- @vue-generic {InternalTenderCaseOverview, InternalTenderWorkTaskRow} -->
    <FinanceTaskPicker
      v-model="chooser" v-model:keyword="taskFilter" :secondary="!!selectedCase" project-layout append-to-body
      :cases="selectableCases" :tasks="filteredSelectableChildTasks" :active-case="selectedCase"
      :project-tasks="childTasks.filter(task => task.caseId === selectedCase?.caseId && task.departmentId === selectedCase?.departmentId)"
      :cases-loading="selectableTasksQuery.isLoading.value" :tasks-loading="childTasksLoading"
      :refreshing="selectedCase ? childTasksLoading : selectableTasksQuery.isFetching.value"
      :error="selectableTasksQuery.error.value?.message"
      empty-task-text="当前登记类型没有适用的财务二级任务"
      @select-case="chooseCase" @select-task="chooseChildTask" @back="selectedCase = null" @refresh="refreshTaskChooser"
    >
      <template #secondary-hint><el-alert v-if="unresolvedChildTaskContextCount" type="warning" :closable="false" title="部分任务财务场景未能识别，已从可选列表隐藏。" /></template>
    </FinanceTaskPicker>
    <ObligationDetailDrawer v-model="obligationDetailVisible" :obligation-id="selectedObligationId" />
  </div>
</template>
