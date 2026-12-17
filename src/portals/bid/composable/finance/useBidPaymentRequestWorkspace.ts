import { useBondPaymentTaskDefault } from './useBondPaymentTaskDefault';
import { isBusinessUploadCancelled } from '../../../../shared/services/documents/businessDocumentUploadCoordinator'
import type { BusinessAttachmentFile } from '../../../../shared/services/documents/businessFileSelection'
import { usePersonalPayeeMaintenance } from '../../../../shared/composable/finance/usePersonalPayeeMaintenance'
import { filterPaymentRows, exportPaymentRows } from './paymentList'
import { buildPaymentConfirmationInput, type ExtraBankLine } from './paymentConfirmation'
import { localDateTimeInput, serverNow } from '../../../../shared/services/serverClock'
import { focusFirstFormError, useFormSubmitValidation, type FormFieldErrors } from '../../../../shared/composable/useFormSubmitValidation'
import { registeredBankCounterparty, financeCashConfirmationIssue, financeCashConfirmationFieldErrors, financeCashConfirmationResourceIssue } from '../../../../shared/mappings/financeCashConfirmation'
import { financeAttachmentType, financeInvoiceAttachmentIssue, financeInvoiceReviewIssue } from '../../../../shared/mappings/financeAttachmentPolicy'
import { useBidFinanceRelationNames } from './useBidFinanceRelationNames'
import { useBidFinanceApplicantRepair } from './useBidFinanceApplicantRepair'
import { useBidRegistrationContext } from './useBidRegistrationContext'
import { useBidPaymentRules, type BidPaymentRuleForm, type TaskFinanceParticipant } from './useBidPaymentRules';
import { useBidPaymentTaskSelection } from './useBidPaymentTaskSelection';
import { useBidPaymentRecordPresentation } from './useBidPaymentRecordPresentation';
import { bidFinanceHistory } from './bidFinanceHistory';
import { getPaymentWorkflowHistory } from '../../services/finance/audit';
import { useBidPaymentClassification } from './useBidPaymentClassification';
import { readPaymentRequestFields, usePaymentRequestFields, paymentRequestAccountComplete, paymentRequestTotal } from '../../../../shared/composable/finance/usePaymentRequestForm';
import { normalizeBankAccountNumber } from '../../../../shared/mappings/financeBankAccount'
import { applicantFinancePayee, applyApplicantIdentity, applyFinancePayeeDetails, changeFinancePayeeType, clearFinancePayeeAccount, clearFinancePayeeObject, financePayeeDisplayName, financePayeeMissingItems, financePayeeFieldErrors, financePayeeType, financeUnitDirectoryAccountCategory, FINANCE_UNIT_CATEGORIES, manualFinancePayeeAccount, maskFinanceAccountNumber, selectFinancePayeeAccount, selectFinancePersonalPayee, clearFinanceUnitSelection, selectFinanceUnitObject } from '../../../../shared/mappings/financePayee';
import { useBidWorkspace } from '../../services/useBidWorkspace';
import { useEditorDrafts } from '../../services/useEditorDrafts';
import { savePaymentRequestDraft } from './savePaymentRequestDraft';
import { useBidPaymentAttachments } from './useBidPaymentAttachments';
import { financeTaskClassificationSubmissionBlock } from '../../../../shared/mappings/FinanceRelationshipMapping';
import type { BoundFeeLine } from '../../types/finance/PaymentRequestCreationTypes';
import { saveFinanceRegistration } from '../../../../shared/services/finance/saveFinanceRegistration';
import { computed, reactive, ref, watch, toRefs, unref, onBeforeUnmount } from 'vue';
import { useMutation, useQuery, useQueryClient } from 'vue-query';
import { withCallableQueryActions } from '../../../../shared/query/withCallableQueryActions';
import { onBeforeRouteLeave, useRoute, useRouter, type LocationQueryRaw } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';

import { getInternalFinanceObligation } from '../../services/finance/obligations'
import { getInternalTenderCaseSnapshot, getInternalTenderTask, getTenderTaskDetail } from '../../services/task/tenderTasks'
import type { TaskQuota } from '../../services/tenderSettlementApi'
import { hasInternalSession, internalIdentity } from '../../services/identityaccess/sessionScope'
import { getInternalDepartmentMaintenanceContext, listInternalFinanceAccounts, listPartyBankAccounts, saveDepartmentBankAccount, listInternalFinanceSubjects, listFinanceCounterpartyOptions, savePartyBankAccount, type InternalPartyBankAccountDirectory } from '../../services/finance/directory';
import { getInternalFinancePersonalPayeeContext, createInternalFinancePersonalPayee, createInternalFinancePersonalPayeeAccount, listInternalFinancePersonalPayeeAccounts, listInternalFinancePersonalPayees, getInternalFinanceUnitPayeeContext } from '../../services/finance/payeeDirectory';
import type { FinancePayeeBankAccount, FinancePayeeType, FinancePersonalPayee, FinanceUnitAccountContext, FinanceUnitCategory, FinanceUnitPayeeOption } from '../../../../shared/types/finance/FinancePayee';
import { type FinanceRegistrationRelationshipInput } from '../../services/finance/registrations'
import { type InternalFinanceSubject, type InternalFinanceWorkflow } from '../../services/finance/types'
import { listInternalConfirmationAccounts } from '../../services/finance/directory'
import { useFinanceDictionaries } from '../../services/useFinanceDictionaries';
import { getInternalFinanceRecord, listInternalFinanceDocumentEvidence, listPaymentReceiptAttachments, type PaymentReceiptAttachment } from '../../services/finance/registrations'
import { uploadFinanceDocumentAttachment } from '../../../../shared/services/documents/financeDocumentAttachment'
import { mergeFinanceConfirmationEvidence } from '../../../../shared/mappings/financeDocumentEvidence'
import type { FinanceDocumentEvidence } from '../../../../shared/types/finance/FinanceDocumentEvidence'
import { getInternalTaskFinanceRelationships } from '../../services/finance/taskContext'
import { type InternalTaskFinanceRelationshipContext } from '../../services/finance/types'
import { getInternalCurrentSettlementSnapshot } from '../../services/finance/settlement'
import type { InternalSettlementEventCandidate, InternalSettlementWorkflowSnapshot } from '../../services/finance/types'
import { getGeneralTenderTaskDefinition, type GeneralTenderTaskDefinition } from '../../services/generalTenderTaskApi';

import type { IncomeBankAccountCreateInput, IncomeRegistrationBankFields } from '../../../../shared/types/finance/IncomeRegistrationFormTypes';
import { financeWorkflowStatusLabel, financeWorkflowStatusOptions, financeWorkflowStatusTone } from '../../services/financeWorkflowStatus';
import { statusLabel as enumStatusLabel } from '../../../../shared/labels/statusCatalog';

import { financeMappingAmountEntrySubmissionBlock } from '../../../../shared/mappings/FinanceRelationshipMapping';

import { entrustmentStatusLabel } from '../../../../shared/mappings/FinanceEntrustmentStatus/index';
import { bindBidFinanceCommands, type BidFinanceFlows } from '../../services/financeWorkflowAdapter';
import { internalIdentityFingerprint } from '../../../../shared/stores/login';
import { isFinanceAccountShareRevokedError } from '../../../../shared/services/finance/accountShareError';
import { useBidBusinessContextStore } from '../../stores/businessContext';
import { bidBusinessContextsQueryKey } from '../../services/identityaccess/businessContexts';
import type { BusinessContext } from '../../../../shared/types/identityaccess/businessContext';
import type { AccountSetManagementScope } from '../../../../shared/types/finance/AccountSetManagementTypes';
/** 投标门户的表单、来源与办理编排；共享生命周期通过 flows 注入。 */
export function useBidPaymentRequestWorkspace(props: {
    flows: BidFinanceFlows;
}) {
    const { completeInternalDelegatedPayment, reviewInternalFinanceIncome, returnInternalFinanceIncome, returnInternalFinancePayment, approveInternalFinancePayment, confirmInternalFinanceIncome, confirmInternalFinancePayment, createInternalFinanceIncome, createInternalFinancePayment, deleteInternalFinancePayment, getInternalFinanceRecord, reviewInternalFinancePaymentInvoice, submitInternalFinanceIncome, submitInternalFinancePayment, submitInternalFinanceRelationships, updateInternalFinanceRecord } = bindBidFinanceCommands(props.flows);
    const departmentExpenseScopeEnabled = ref(false);
    const dictionaries = useFinanceDictionaries(departmentExpenseScopeEnabled);
    const businessTypeNames: Record<string, string> = { BID_BOND: '保证金请款', BID_BOND_RETURN: '保证金退回收款', INCOME_REGISTRATION: '收款登记', PAYMENT_REQUEST: '请款申请' };
    const route = useRoute();
    const router = useRouter();
    const client = useQueryClient();
    const businessContext = useBidBusinessContextStore();
    const kind = computed<'PAYMENT' | 'INCOME'>(() => 'PAYMENT');
    const base = computed(() => '/finance/payment-requests');
    const recordId = computed(() => typeof route.query.record === 'string' ? route.query.record : typeof route.params.id === 'string' ? route.params.id : '');
    type FinanceActionMode = 'view' | 'edit' | 'submit' | 'approve' | 'invoice-upload' | 'invoice-review' | 'return' | 'payment-confirm' | 'income-confirm' | 'external-complete';
    const financeActionModes = new Set<FinanceActionMode>(['view', 'edit', 'submit', 'approve', 'invoice-upload', 'invoice-review', 'return', 'payment-confirm', 'income-confirm', 'external-complete']);
    const actionMode = computed<FinanceActionMode>(() => {
        const requested = typeof route.query.action === 'string' ? route.query.action : 'view';
        return financeActionModes.has(requested as FinanceActionMode) ? requested as FinanceActionMode : 'view';
    });
    const returnFrom = computed(() => typeof route.query.returnFrom === 'string' ? route.query.returnFrom : '');
    const viewMode = computed<'FORM' | 'DATA'>(() => {
        if (route.query.edit === '1' && !recordId.value)
            return 'FORM';
        if (route.path === `${base.value}/new` && !recordId.value)
            return 'FORM';
        if (route.path === base.value || route.path === `${base.value}/data` || Boolean(recordId.value))
            return 'DATA';
        return 'FORM';
    });
    const isListMode = computed(() => viewMode.value === 'DATA');
    const isActionDialog = computed(() => isListMode.value && Boolean(recordId.value) && actionMode.value !== 'edit');
    const isStandaloneAction = computed(() => isListMode.value && Boolean(recordId.value) && actionMode.value === 'edit');
    const recordDialogOpen = computed({
        get: () => isActionDialog.value,
        set: (open: boolean) => {
            if (!open)
                closeRecordDialog();
        },
    });
    const delegatedApplicantConfirmed = ref(false);
    watch(recordId, () => { delegatedApplicantConfirmed.value = false; });
    const form = reactive<BidPaymentRuleForm>({ applicationDate: new Date().toLocaleDateString('sv-SE'), subjectId: '', departmentId: '', typeCode: '', invoiceMode: 'NO_INVOICE', amount: 0, originalBondEventId: '', principalAmount: 0, interestAmount: 0, financeCategory: '', financeSubcategory: '', departmentExpense: false, entrusted: null as boolean | null, registrationEntrusted: null as boolean | null, registrationTrustorChoice: null as 'CURRENT_SUBJECT' | 'BOUND_AGENT' | null, registrationTrusteeChoice: null as 'CURRENT_SUBJECT' | 'BOUND_AGENT' | null, registrationTrusteeBrandId: '', registrationFirstDirection: '' as '' | 'INCOME' | 'OUTFLOW', registrationRelationships: [] as FinanceRegistrationRelationshipInput[], paymentAccountReferenceId: '', paymentAccountName: '', paymentBankCard: '', paymentBankName: '', ...readPaymentRequestFields<BoundFeeLine>(), payeeType: 'APPLICANT', payeeBankCity: '', receiptRemark: '' });

    const textValue = (value: unknown) => String(value ?? '').trim();
    const paymentEditor = usePaymentRequestFields(form);
    const flow = props.flows['PAYMENT'];
    const recordQuery = flow.recordQuery;
    const { query: paymentContextQuery, context: paymentContext } = useBidRegistrationContext(flow.authorizationKey, computed(() => !recordId.value));
    const canCreatePaymentRequest = computed(() => paymentContext.value?.allowedActions?.includes('CREATE_PAYMENT_REQUEST') === true);
    const { applicantRepairTarget, applicantRepairVisible, applicantRepairError, applicantRepairCandidatesQuery, applicantRepairMutation, openApplicantRepair, submitApplicantRepair } = useBidFinanceApplicantRepair('PAYMENT', props.flows.PAYMENT)
    const isEditableForm = computed(() => !recordId.value && !isListMode.value && canCreatePaymentRequest.value
        || isListMode.value && Boolean(recordId.value) && actionMode.value === 'edit' && recordQuery.data.value?.allowedActions?.includes('EDIT') === true);
    const modeAllowed = computed(() => {
        const row = recordQuery.data.value;
        if (!row)
            return false;
        const allowed = new Set(row.allowedActions || []);
        if (actionMode.value === 'view')
            return allowed.has('READ');
        if (!allowed.has('READ'))
            return false;
        if (actionMode.value === 'edit')
            return allowed.has('EDIT');
        if (actionMode.value === 'submit')
            return allowed.has('SUBMIT');
        if (actionMode.value === 'approve')
            return allowed.has('APPROVE') && (row.invoiceMode !== 'INVOICE_FIRST' || !financeInvoiceAttachmentIssue({ attachments: paymentAttachments.data.value, loading: paymentAttachments.isFetching.value, error: paymentAttachments.error.value?.message }));
        if (actionMode.value === 'invoice-upload')
            return row.status === 'TICKET_PENDING' && row.invoiceMode === 'PAID_BEFORE_INVOICE' && allowed.has('ATTACH');
        if (actionMode.value === 'invoice-review')
            return !financeInvoiceReviewIssue({ record: row, attachments: paymentAttachments.data.value, loading: paymentAttachments.isFetching.value, error: paymentAttachments.error.value?.message });
        if (actionMode.value === 'external-complete')
            return allowed.has('EXTERNAL_PAYMENT_COMPLETE');
        if (actionMode.value === 'payment-confirm')
            return allowed.has('PAYMENT_CONFIRM');
        if (actionMode.value === 'income-confirm')
            return false;
        if (actionMode.value === 'return') {
            if (returnFrom.value === 'department-review')
                return allowed.has('APPROVE');
            if (returnFrom.value === 'invoice-review')
                return !financeInvoiceReviewIssue({ record: row, attachments: paymentAttachments.data.value, loading: paymentAttachments.isFetching.value, error: paymentAttachments.error.value?.message });
            if (returnFrom.value === 'income-confirm')
                return false;
            if (returnFrom.value === 'payment-return')
                return allowed.has('PAYMENT_RETURN');
        }
        return false;
    });
    const isRecordEditMode = computed(() => actionMode.value === 'edit' && modeAllowed.value);
    const canEditPaymentTaskSelection = computed(() => isEditableForm.value
        && (creating.value));
    const modePermissionMessage = computed(() => {
        if (actionMode.value === 'view')
            return '当前账号没有此记录的查看权限。';
        const invoiceReviewMode = actionMode.value === 'invoice-review' || actionMode.value === 'return' && returnFrom.value === 'invoice-review';
        if (actionMode.value === 'approve' && record.value?.invoiceMode === 'INVOICE_FIRST')
            return financeInvoiceAttachmentIssue({ attachments: paymentAttachments.data.value, loading: paymentAttachments.isFetching.value, error: paymentAttachments.error.value?.message });
        if (invoiceReviewMode)
            return financeInvoiceReviewIssue({ record: record.value, attachments: paymentAttachments.data.value, loading: paymentAttachments.isFetching.value, error: paymentAttachments.error.value?.message });
        return '当前账号无权办理此功能，或记录状态已变化；请刷新工作台后重试。';
    });
    const canUploadCurrentAttachment = computed(() => {
        if (!modeAllowed.value || !recordQuery.data.value?.allowedActions?.includes('ATTACH'))
            return false;
        if (actionMode.value === 'edit')
            return form.invoiceMode === 'INVOICE_FIRST';
        if (actionMode.value === 'invoice-upload')
            return true;
        return actionMode.value === 'payment-confirm' && financeAttachmentType(recordQuery.data.value) === 'PAYMENT_PROOF';
    });
    const attachmentTypeForMode = computed<'INVOICE' | 'PAYMENT_PROOF'>(() => actionMode.value === 'payment-confirm' ? 'PAYMENT_PROOF' : 'INVOICE');
    const relatedTaskIds = computed(() => {
        const row = recordQuery.data.value;
        const ids = new Set<string>();
        if (row?.taskId)
            ids.add(row.taskId);
        const source = row?.details?.sourceTaskId;
        if (typeof source === 'string' && source.trim())
            ids.add(source.trim());
        for (const line of (row?.details?.feeLines || []) as BoundFeeLine[])
            if (line.taskId)
                ids.add(line.taskId);
        if (!row) {
            const routeId = typeof route.query.taskId === 'string' ? route.query.taskId : '';
            if (routeId)
                ids.add(routeId);
            for (const line of form.feeLines)
                if (line.taskId)
                    ids.add(line.taskId);
        }
        return [...ids];
    });
    const creating = computed(() => route.path === `${base.value}/new` && !recordId.value);
    const paymentTaskSelectionTouched = ref(false);
    const taskId = computed(() => {
        const row = recordQuery.data.value;
        if (row) {
            if (row.taskId)
                return row.taskId;
            const source = row.details?.sourceTaskId;
            if (typeof source === 'string' && source.trim())
                return source.trim();
            return relatedTaskIds.value.length === 1 ? relatedTaskIds.value[0]! : '';
        }
        if (creating.value && paymentTaskSelectionTouched.value) {
            const selectedTaskIds = [...new Set(form.feeLines.map(line => line.taskId).filter(Boolean))];
            return selectedTaskIds.length === 1 ? selectedTaskIds[0]! : '';
        }
        if (typeof route.query.taskId === 'string' && route.query.taskId)
            return route.query.taskId;
        return relatedTaskIds.value.length === 1 ? relatedTaskIds.value[0]! : '';
    });
    const requestKey = computed(() => [...flow.prefix.value, 'records']);
    const recordsQuery = flow.recordsQuery;
    const { financeListBindings, relationNamesQuery } = useBidFinanceRelationNames(recordsQuery.data)
    const taskQuery = useQuery({ queryKey: computed(() => ['internal', 'tender', 'finance-task', taskId.value]), queryFn: () => getInternalTenderTask(taskId.value), enabled: computed(() => hasInternalSession.value && Boolean(taskId.value)), retry: false });
    const taskRelationshipsQuery = withCallableQueryActions(useQuery<InternalTaskFinanceRelationshipContext, Error>({
        queryKey: computed(() => ['internal', 'tender', 'task-finance-relationships', taskId.value, props.flows.PAYMENT.authorizationKey.value]),
        queryFn: () => getInternalTaskFinanceRelationships(taskId.value),
        enabled: computed(() => hasInternalSession.value && Boolean(taskId.value)), retry: false,
    }));
    const settlementSnapshotQuery = useQuery<InternalSettlementWorkflowSnapshot | null, Error>({
        queryKey: computed(() => ['internal', 'finance', 'settlement-current', taskId.value, props.flows.PAYMENT.authorizationKey.value]),
        queryFn: () => getInternalCurrentSettlementSnapshot(taskId.value),
        enabled: computed(() => hasInternalSession.value && Boolean(taskId.value)
            && taskQuery.data.value?.taskType === 'TENDER_SETTLEMENT'),
        retry: false,
    });
    const generalDefinitionQuery = useQuery<GeneralTenderTaskDefinition, Error>({
        queryKey: computed(() => ['internal', 'tender', 'general-finance-definition', taskId.value]),
        queryFn: () => getGeneralTenderTaskDefinition(taskId.value),
        enabled: computed(() => hasInternalSession.value && taskQuery.data.value?.taskType === 'GENERAL'), retry: false,
    });
    const feeLineClassificationTasks = computed(() => {
        if (taskId.value || taskQuery.data.value)
            return [];
        const selectedLines = form.feeLines.filter(line => line.taskId);
        if (selectedLines.some(line => !line.taskType))
            return [];
        const unique = new Map<string, {
            taskId: string;
            taskType: string;
        }>();
        for (const line of selectedLines)
            if (line.taskId && line.taskType)
                unique.set(line.taskId, { taskId: line.taskId, taskType: line.taskType });
        return [...unique.values()];
    });
    const feeLineClassificationContextQuery = useQuery<Array<{
        caseId: string;
        taskId: string;
        taskType: string;
        taskContextCode?: string;
        participants: TaskFinanceParticipant[];
    }>>({
        queryKey: computed(() => ['internal', 'finance', 'task-classification-contexts', feeLineClassificationTasks.value.map(task => `${task.taskId}:${task.taskType}`)]),
        queryFn: async () => Promise.all(feeLineClassificationTasks.value.map(async (task) => {
            const financeRelationships = await getInternalTaskFinanceRelationships(task.taskId);
            const taskContextCode = task.taskType === 'BOND_PAYMENT'
                ? financeRelationships.bondTypeCode || undefined
                : task.taskType === 'GENERAL'
                    ? (await getGeneralTenderTaskDefinition(task.taskId)).financeScenarioCode || undefined
                    : undefined;
            return { ...task, caseId: financeRelationships.caseId, taskContextCode, participants: financeRelationships.participants };
        })),
        enabled: computed(() => hasInternalSession.value && feeLineClassificationTasks.value.length > 0), retry: false,
    });
    const draftId = ref('');
    const { delegatedReimbursement, paymentAccountSubjectRole, bondPrincipalTask, bondGuaranteeFeeTask, singleBondPaymentTask, bondPaymentTypeNeedsUpdate, taskOwnerParticipant, mappingTaskParticipants, caseFinanceParticipant, caseFinanceParty, caseOwnerParty, registrationRelationshipPrerequisiteError, participantForMappingRole, participantRoleForMappingChoice, buildBondRegistrationRelationships, buildMappedPaymentRelationships, chooseBondRegistrationEntrusted, chooseBondTrustee, bondTrusteeBrand, bondTrusteeOptions, persistedPaymentTaskContextCode, canUsePersistedPaymentTaskContext, persistedPaymentTaskContextIssue, paymentMappingTaskContext, taskClassificationMapping, taskClassificationPolicy, paymentMappingTaskIds, paymentMappingTaskId, paymentMappingTaskType, paymentMappingCaseId, expenseClaimsQuery, selectedExpenseClaim, paymentMappingSelector, paymentMappingCandidates, defaultPaymentEntrustmentControl, paymentEntrustmentControl, paymentEntrustmentSourceValue, paymentEntrustmentSourceLocked, paymentEntrustmentCanSelect, paymentEntrustedChoice, paymentMapping, signedSettlementAmount, settlementParticipant, settlementCounterparty, paymentAmountSources, paymentAmountEntryMapping, paymentMappedAmountEntry, paymentAmountLocked, singleTaskPaymentRegistration, paymentRelationshipResolutionContext, paymentMappedCashPlan, paymentMappedRelationshipPlan, paymentMappingSubmissionBlock, paymentInvoiceRequirement, paymentRequiresInvoice, paymentPayeeAccountSubjectId, registrationRelationshipTask, hasRegistrationRelationshipInputVersion, } = useBidPaymentRules({
        kind, recordId, draftId, taskId, creating, isListMode, isEditableForm, form, feeLineClassificationTasks,
        sources: {
            task: () => taskQuery, relationships: () => taskRelationshipsQuery, classificationContexts: () => feeLineClassificationContextQuery,
            snapshot: () => snapshotQuery, context: () => ({ ...paymentContextQuery, data: paymentContext }), general: () => generalDefinitionQuery,
            settlement: () => settlementSnapshotQuery, subjects: () => subjectsQuery,
            bondBrands: () => bondBrandsQuery,
            record: () => recordQuery.data.value, activeSubject: () => activeSubject.value,
            classificationCodes: paymentClassificationCodes,
        },
    });
    function paymentClassificationCodes() {
        const primary = dictionaries.code('FIN_PAYMENT_CATEGORY', form.financeCategory);
        return { primary, secondary: dictionaries.code('FIN_PAYMENT_SUBCATEGORY', form.financeSubcategory, primary) };
    }
    const bondPaymentQuota = useQuery<TaskQuota | null, Error>({
        queryKey: computed(() => ['internal', 'tender', 'bond-payment-quota', taskId.value, props.flows.PAYMENT.authorizationKey.value]),
        queryFn: async () => (await getTenderTaskDetail(taskId.value, ['financeConstraints'])).financeConstraints ?? null,
        enabled: computed(() => hasInternalSession.value && Boolean(taskId.value) && creating.value && bondPrincipalTask.value),
        cacheTime: 0,
        retry: false,
    });
    const snapshotQuery = useQuery({ queryKey: computed(() => ['internal', 'tender', 'finance-case-snapshot', taskQuery.data.value?.caseId]), queryFn: () => getInternalTenderCaseSnapshot(taskQuery.data.value!.caseId), enabled: computed(() => hasInternalSession.value && Boolean(taskQuery.data.value?.caseId)), retry: false });
    watch([paymentContext, isListMode], ([context, listMode]) => {
        if (!listMode && !recordId.value) {
            form.subjectId = context?.subjectId || '';
            form.departmentId = context?.departmentId || '';
        }
    }, { immediate: true });
    // 既有单据使用服务端单据部门，新建使用已验证的部门上下文。
    const authorizedDepartmentId = computed(() => recordId.value
        ? recordQuery.data.value?.id === recordId.value ? recordQuery.data.value.departmentId || '' : ''
        : paymentContext.value?.departmentId || '');
    const paymentDepartmentName = computed(() => {
        if (!recordId.value) return paymentContext.value?.departmentName || '—';
        const row = recordQuery.data.value;
        if (!row || row.id !== recordId.value) return '—';
        const contextKey = bidBusinessContextsQueryKey(internalIdentityFingerprint(internalIdentity.value));
        const department = client.getQueryData<BusinessContext[]>(contextKey)?.find(item => item.departmentId === row.departmentId);
        return textValue(row.details?.departmentName) || department?.departmentName || row.departmentId || '—';
    });
    const bondBrandsQuery = useQuery<{ id: string; name: string }[], Error>({
        queryKey: computed(() => ['internal', 'finance', 'bond-trustee-brands', props.flows.PAYMENT.authorizationKey.value, authorizedDepartmentId.value]),
        queryFn: async () => (await listFinanceCounterpartyOptions('AGENT', authorizedDepartmentId.value))
            .filter(option => option.category === 'AGENT' && option.mapped && option.objectId && option.objectId === option.subjectId)
            .map(option => ({ id: option.subjectId, name: option.name })),
        enabled: computed(() => hasInternalSession.value && isEditableForm.value && registrationRelationshipTask.value
            && form.registrationEntrusted === true && Boolean(authorizedDepartmentId.value)),
        retry: false,
    });
    watch(taskId, (_next, previous) => {
        if (previous && creating.value && !recordId.value) form.registrationTrusteeBrandId = '';
    });
    const { chooser, selectedCase, childTasks, taskFilter, selectableTasksQuery, childTasksLoading, selectableCases, filteredSelectableChildTasks, unresolvedChildTaskContextCount, openTaskChooser, clearFeeTask, chooseCase, refreshTaskChooser, chooseChildTask } = useBidPaymentTaskSelection({
        kind, departmentId: authorizedDepartmentId, editable: isEditableForm, canSelect: canEditPaymentTaskSelection, creating,
        touched: paymentTaskSelectionTouched, record: recordQuery.data, subjects: () => subjectsQuery.data.value, form,
        clearClaimBinding(line) {
            if (!line.expenseClaimId) return;
            delete line.expenseClaimId;
            delete line.recipientPersonId;
            delete line.recipientNameSnapshot;
            line.amount = 0;
            form.entrusted = null;
            selectPaymentAccount('');
            changePayeeType('', false);
            payeeTypeManuallySelected.value = false;
            payeeSelectionTouched.value = false;
            payeeAccountTouched.value = false;
        },
    });
    const subjectsQuery = useQuery<InternalFinanceSubject[], Error>({ queryKey: ['internal', 'finance', 'subjects'], queryFn: listInternalFinanceSubjects, enabled: isEditableForm, retry: false });
    const paymentAccountSubjectName = computed(() => {
        const id = paymentAccountSubjectId.value;
        if (!id)
            return '待确认';
        if (id === form.subjectId) return activeSubject.value?.subjectName || record.value?.subjectName || '当前投标部';
        const trustee = bondTrusteeBrand.value;
        if (trustee && trustee.financeSubjectId === id) return trustee.nameSnapshot;
        return mappingTaskParticipants.value.find((item: InternalTaskFinanceRelationshipContext['participants'][number]) => item.financeSubjectId === id)?.nameSnapshot
            || subjectsQuery.data.value?.find((item: InternalFinanceSubject) => item.subjectId === id)?.subjectName
            || paymentMappedCashPlan.value?.paymentAccountSubject?.name || '付款主体待确认';
    });
    const record = computed(() => recordQuery.data.value);
    const storedPaymentBankCard = computed(() => {
        const row = record.value;
        const details = row?.details;
        return normalizeBankAccountNumber(String(details?.paymentMaskedAccountNumber ?? details?.paymentBankCard ?? details?.maskedAccountNumber ?? row?.maskedAccountNumber ?? ''));
    });
    const paymentHistory = useQuery({
        queryKey: computed(() => ['internal', 'finance', 'payment-history', props.flows.PAYMENT.authorizationKey.value, recordId.value, record.value?.version]),
        queryFn: () => getPaymentWorkflowHistory(recordId.value),
        enabled: computed(() => hasInternalSession.value && isActionDialog.value && actionMode.value === 'view'
            && record.value?.id === recordId.value && modeAllowed.value),
        retry: false,
    });
    const paymentDetailEvents = computed(() => bidFinanceHistory('PAYMENT', paymentHistory.data.value));
    const originalApplicantPersonId = computed(() => {
        const claimPerson = selectedExpenseClaim.value?.recipientPersonId?.trim();
        if (claimPerson)
            return claimPerson;
        const details = record.value?.details || {};
        if (details.payeeType === 'APPLICANT') {
            const personalRef = textValue(details.payeePersonId);
            if (personalRef)
                return personalRef;
        }
        if (recordId.value && !record.value)
            return '';
        if (record.value
            && record.value.applicantAccountId !== internalIdentity.value?.accountId)
            return '';
        return internalIdentity.value?.personId?.trim() || '';
    });
    const originalApplicantName = computed(() => selectedExpenseClaim.value?.recipientNameSnapshot?.trim()
        || (record.value?.details?.payeeType === 'APPLICANT' ? textValue(record.value?.details?.payeeName) : '')
        || record.value?.applicantName?.trim()
        || (!record.value || record.value.applicantAccountId === internalIdentity.value?.accountId ? internalIdentity.value?.displayName?.trim() : '')
        || '');
    const payeeManagementPath = computed(() => {
        const unit = form.payeeType === 'UNIT';
        const section = unit ? form.payeeCounterpartyCategory === 'DEPARTMENT' ? 'BANK' : form.payeeCounterpartyCategory : 'PERSONAL_PAYEE';
        if (!section) return '/account-sets';
        const entry = unit ? form.payeeCounterpartyObjectId : form.personalPayeeId;
        return router.resolve({ path: '/account-sets', query: { section, ...(entry ? { entryId: entry } : {}) } }).fullPath;
    });
    const submitRequiresSourceReview = computed(() => record.value?.details?.paymentPlanPrepared !== true
        && !!record.value?.allowedActions?.includes('EDIT') && ['EXPENSE_REIMBURSEMENT', 'TENDER_SETTLEMENT'].includes(paymentMappingTaskType.value));
    const settlementCustomerName = computed(() => settlementCounterparty.value?.name || (settlementSnapshotQuery.isFetching.value ? '客户信息加载中' : '结算客户名称待核对'));
    const { canMaintainPayees, canMaintainBankAccounts, readOnlyReason: personalAccountReadOnlyReason } = usePersonalPayeeMaintenance({
        cacheKey: 'bid', scopeId: authorizedDepartmentId, active: computed(() => hasInternalSession.value && isEditableForm.value),
        readContext: getInternalFinancePersonalPayeeContext,
    });
    const payeePersonsQuery = useQuery<FinancePersonalPayee[], Error>({
        queryKey: computed(() => ['internal', 'finance', 'personal-payees', authorizedDepartmentId.value, 'ACTIVE']),
        queryFn: () => listInternalFinancePersonalPayees(authorizedDepartmentId.value, '', 'ACTIVE'),
        enabled: computed(() => hasInternalSession.value && isEditableForm.value
            && Boolean(authorizedDepartmentId.value) && ['APPLICANT', 'PERSON'].includes(form.payeeType)),
        retry: false,
    });
    const applicantPayees = computed(() => {
        const personId = originalApplicantPersonId.value;
        if (!personId)
            return [];
        return (payeePersonsQuery.data.value || []).filter((row: FinancePersonalPayee) => row.personId === personId && (!row.status || row.status === 'ACTIVE'));
    });
    const payeeAccountsKey = computed(() => ['internal', 'finance', 'personal-payee-accounts', form.personalPayeeId, authorizedDepartmentId.value]);
    const payeeAccountsQuery = useQuery<FinancePayeeBankAccount[], Error>({
        queryKey: payeeAccountsKey,
        queryFn: () => listInternalFinancePersonalPayeeAccounts(authorizedDepartmentId.value, form.personalPayeeId, 'ACTIVE'),
        enabled: computed(() => hasInternalSession.value && isEditableForm.value
            && ['APPLICANT', 'PERSON'].includes(form.payeeType) && Boolean(form.personalPayeeId) && Boolean(authorizedDepartmentId.value)),
        retry: false,
    });
    const unitPayeeOptionsQuery = useQuery<FinanceUnitPayeeOption[], Error>({
        queryKey: computed(() => ['internal', 'finance', 'unit-payee-options', 'ALL', authorizedDepartmentId.value, props.flows.PAYMENT.authorizationKey.value] as const),
        queryFn: async ({ queryKey: [, , , , department], signal }) => {
            const groups = await Promise.all(FINANCE_UNIT_CATEGORIES.map(async category =>
                (await listFinanceCounterpartyOptions(category.value, department, signal))
                    .map(option => ({ ...option, category: category.value }))));
            return groups.flat();
        },
        enabled: computed(() => hasInternalSession.value && isEditableForm.value && form.payeeType === 'UNIT'
            && Boolean(authorizedDepartmentId.value)),
        retry: false,
    });
    const unitPayeeAccountsKey = computed(() => ['internal', 'finance', 'unit-payee-accounts', form.payeeCounterpartyCategory, form.payeeCounterpartyObjectId, authorizedDepartmentId.value, flow.authorizationKey.value] as const);
    const unitPayeeDirectoryQuery = useQuery<FinanceUnitAccountContext, Error>({
        queryKey: unitPayeeAccountsKey,
        queryFn: ({ queryKey: [, , , category, objectId, department], signal }) => {
            if (!category || !objectId || !department) throw new Error('请选择收款单位和办理部门。');
            return getInternalFinanceUnitPayeeContext(department, category, objectId, signal);
        },
        enabled: computed(() => hasInternalSession.value && isEditableForm.value && form.payeeType === 'UNIT'
            && Boolean(form.payeeCounterpartyCategory && form.payeeCounterpartyObjectId) && Boolean(authorizedDepartmentId.value)),
        keepPreviousData: false,
        retry: false,
    });
    const unitPayeeDirectory = computed(() => {
        const directory = unitPayeeDirectoryQuery.data.value;
        return directory && directory.departmentId === authorizedDepartmentId.value
            && directory.counterpartyCategory === form.payeeCounterpartyCategory
            && directory.counterpartyObjectId === form.payeeCounterpartyObjectId ? directory : undefined;
    });
    const unitPayeeAccountsQuery = { ...unitPayeeDirectoryQuery, data: computed(() => unitPayeeDirectory.value?.accounts) };
    const payeeCreationBusy = ref(false);
    const payeeCreationError = ref('');
    let payeeCreationSequence = 0;
    watch(payeePersonsQuery.data, (rows: FinancePersonalPayee[] | undefined) => {
        if (!rows || form.payeeType !== 'APPLICANT' || form.personalPayeeId)
            return;
        const matched = applicantFinancePayee(rows, originalApplicantPersonId.value);
        if (matched)
            selectFinancePersonalPayee(form, matched);
        else
            applyApplicantIdentity(form, originalApplicantPersonId.value, originalApplicantName.value);
    }, { immediate: true });
    watch(payeeAccountsQuery.data, (rows: FinancePayeeBankAccount[] | undefined) => {
        if (rows && ['APPLICANT', 'PERSON'].includes(form.payeeType) && form.payeeAccountReferenceId
            && !rows.some((row: FinancePayeeBankAccount) => row.accountReferenceId === form.payeeAccountReferenceId))
            clearFinancePayeeAccount(form);
    });
    watch(unitPayeeAccountsQuery.data, (rows: FinancePayeeBankAccount[] | undefined) => {
        if (rows && form.payeeType === 'UNIT' && form.payeeAccountReferenceId
            && !rows.some((row: FinancePayeeBankAccount) => row.accountReferenceId === form.payeeAccountReferenceId))
            clearFinancePayeeAccount(form);
    });
    const payeeSelectionTouched = ref(false);
    const payeeAccountTouched = ref(false);
    let appliedManualBondAccount = false;
    function clearAutomaticManualBondAccount() {
        if (appliedManualBondAccount && !payeeAccountTouched.value) clearFinancePayeeAccount(form);
        appliedManualBondAccount = false;
    }
    function selectPayeeAccount(account: FinancePayeeBankAccount) {
        payeeAccountTouched.value = true;
        selectFinancePayeeAccount(form, account);
    }
    function clearPayeeAccount() {
        payeeAccountTouched.value = true;
        clearFinancePayeeAccount(form);
    }
    function clearPayeeObject() {
        clearAutomaticManualBondAccount();
        payeeSelectionTouched.value = true;
        clearFinancePayeeObject(form);
    }
    function normalizeUnboundUnit() {
        if (form.payeeType === 'UNIT' && !form.payeeCounterpartyObjectId && !form.payeeAccountReferenceId)
            clearFinanceUnitSelection(form);
    }
    function editManualPayeeAccount() {
        normalizeUnboundUnit();
        payeeAccountTouched.value = true;
        payeeSelectionTouched.value = true;
    }
    function selectPersonalPayee(payee: FinancePersonalPayee) {
        payeeSelectionTouched.value = true;
        selectFinancePersonalPayee(form, payee);
    }
    function selectPayeeUnitObject(option: FinanceUnitPayeeOption) {
        if (form.payeeCounterpartyCategory !== option.category || form.payeeCounterpartyObjectId !== option.objectId)
            clearAutomaticManualBondAccount();
        payeeSelectionTouched.value = true;
        selectFinanceUnitObject(form, option);
    }
    const payeeTypeManuallySelected = ref(false);
    function changePayeeType(value: FinancePayeeType | '', manual = true) {
        if (manual) {
            payeeTypeManuallySelected.value = true;
            payeeSelectionTouched.value = true;
        }
        changeFinancePayeeType(form, value);
        if (value === 'APPLICANT') {
            applyApplicantIdentity(form, originalApplicantPersonId.value, originalApplicantName.value);
            const matched = applicantFinancePayee(payeePersonsQuery.data.value || [], originalApplicantPersonId.value);
            if (matched)
                selectFinancePersonalPayee(form, matched);
        }
    }
    async function createPersonalPayee(input: { personId?: string; displayName: string }) {
        if (!canMaintainPayees.value) return;
        const scope = authorizedDepartmentId.value;
        const request = ++payeeCreationSequence;
        payeeCreationBusy.value = true;
        payeeCreationError.value = '';
        try {
            const created = await createInternalFinancePersonalPayee(scope, input);
            await client.invalidateQueries(['internal', 'finance', 'personal-payees']);
            if (scope === authorizedDepartmentId.value && request === payeeCreationSequence) selectFinancePersonalPayee(form, created);
        }
        catch (error) {
            if (scope === authorizedDepartmentId.value && request === payeeCreationSequence)
                payeeCreationError.value = error instanceof Error ? error.message : '新建个人收款档案失败，请稍后重试。';
        }
        finally {
            if (request === payeeCreationSequence) payeeCreationBusy.value = false;
        }
    }
    const payeeUsesDepartmentAccount = computed(() => form.payeeType === 'UNIT' && form.payeeCounterpartyCategory === 'DEPARTMENT');
    const savePayeeAccountMutation = useMutation(async ({ input, scope, category, objectId, personalPayeeId }: {
        input: IncomeBankAccountCreateInput; scope: string; category: FinanceUnitCategory | ''; objectId: string; personalPayeeId: string;
    }) => {
        if (objectId && financeUnitDirectoryAccountCategory(category)) {
            return savePartyBankAccount(category, objectId, { ...input, departmentId: scope, ...(category === 'OWNER' ? {} : { accountAttribute: 'GENERAL' }) }, null);
        }
        if (category === 'DEPARTMENT' && objectId === scope)
            return saveDepartmentBankAccount({ ...input, departmentId: scope }, null);
        if (personalPayeeId)
            return createInternalFinancePersonalPayeeAccount(scope, personalPayeeId, {
                accountName: input.accountName, bankName: input.bankName, accountNumber: input.maskedAccountNumber,
            });
        throw new Error('请选择要保存银行卡的收款档案或单位。');
    });
    const payeeDirectoryScope = computed(() => JSON.stringify([props.flows.PAYMENT.authorizationKey.value, authorizedDepartmentId.value,
        route.fullPath, form.payeeType, form.personalPayeeId, form.payeeCounterpartyCategory, form.payeeCounterpartyObjectId]));
    const payeeAccountScope = computed(() => JSON.stringify([payeeDirectoryScope.value, relatedTaskIds.value]));
    watch(payeeAccountScope, () => {
        payeeCreationSequence++;
        payeeCreationBusy.value = false;
        payeeCreationError.value = '';
    }, { flush: 'sync' });
    const payeeAccountCreateUnavailableReason = computed(() => {
        if (form.payeeAccountReferenceId) return '该银行卡已入档，已选作本次收款账户。';
        if (!isEditableForm.value) return '当前请款不可编辑。';
        if (form.payeeType === 'UNIT') {
            if (!form.payeeCounterpartyObjectId || !form.payeeCounterpartyCategory) return '请选择收款单位后再保存到账户档案。';
            if (payeeUsesDepartmentAccount.value) {
                if (form.payeeCounterpartyObjectId !== authorizedDepartmentId.value || form.payeeCounterpartySubjectId !== form.subjectId)
                    return '该单位账户由所属部门财务维护，请选择已有收款账号。';
                return canCreateDepartmentAccount.value ? '' : '本部门账户由部门财务维护，请选择已有收款账号，或联系部门财务新增。';
            }
            return !unitPayeeDirectoryQuery.isFetching.value && !unitPayeeDirectoryQuery.error.value
                && unitPayeeDirectory.value?.allowedActions?.includes('CREATE_ACCOUNT') === true
                && financeUnitDirectoryAccountCategory(form.payeeCounterpartyCategory)
                ? '' : '当前账号没有该收款单位的账户维护权限，请选择已有账号或联系维护人员。';
        }
        if (form.payeeType !== 'APPLICANT' && form.payeeType !== 'PERSON') return '请先选择收款对象。';
        if (!canMaintainBankAccounts.value) return personalAccountReadOnlyReason.value;
        if (!form.personalPayeeId) return '请先选择个人收款档案，再保存银行卡。';
        return '';
    });
    const payeeAccountCreate = computed(() => payeeAccountCreateUnavailableReason.value ? undefined : createPayeeBankAccount);
    async function createPayeeBankAccount(input: IncomeBankAccountCreateInput) {
        if (payeeAccountCreateUnavailableReason.value) throw new Error(payeeAccountCreateUnavailableReason.value);
        if (createSubmitBusy.value || mutation.isLoading.value || payeeCreationBusy.value) throw new Error('正在保存，请稍后重试。');
        const isUnit = form.payeeType === 'UNIT';
        const accountKey = isUnit ? unitPayeeAccountsKey.value : payeeAccountsKey.value;
        const request = ++payeeCreationSequence;
        payeeCreationBusy.value = true;
        try {
            const created = await savePayeeAccountMutation.mutateAsync({
                input, scope: authorizedDepartmentId.value, category: form.payeeCounterpartyCategory,
                objectId: form.payeeType === 'UNIT' ? form.payeeCounterpartyObjectId : '', personalPayeeId: form.personalPayeeId,
            });
            if (pageDisposed || request !== payeeCreationSequence) {
                void client.invalidateQueries(accountKey);
                return '银行卡已存入原收款账户档案。';
            }
            const withCreatedAccount = (rows: FinancePayeeBankAccount[]) => [...rows.filter(row => row.accountReferenceId !== created.accountReferenceId), created];
            if (isUnit) {
                const directory = unitPayeeDirectory.value;
                if (directory) client.setQueryData<FinanceUnitAccountContext>(accountKey, { ...directory, accounts: withCreatedAccount(directory.accounts) });
            } else {
                client.setQueryData<FinancePayeeBankAccount[]>(accountKey, rows => withCreatedAccount(rows || []));
            }
            if (form.payeeType === 'UNIT' && created.subjectId) form.payeeCounterpartySubjectId = created.subjectId;
            selectPayeeAccount(created);
            void client.invalidateQueries(accountKey);
            return queueAccountBinding('payee', created.accountReferenceId);
        } finally {
            if (request === payeeCreationSequence) payeeCreationBusy.value = false;
        }
    }
    const payerAccountManuallyChanged = ref(false);
    function selectPaymentAccount(value: string | number | undefined, manual = true) {
        if (manual) payerAccountManuallyChanged.value = true;
        const selected = paymentAccountOptions.value.find(item => item.accountReferenceId === String(value || ''));
        form.paymentAccountReferenceId = selected?.accountReferenceId || '';
        form.paymentAccountName = selected?.accountName || '';
        form.paymentBankCard = selected?.maskedAccountNumber || '';
        form.paymentBankName = selected?.bankName || '';
    }
    function updateManualPaymentAccount(patch: Partial<IncomeRegistrationBankFields>) {
        payerAccountManuallyChanged.value = true;
        if (form.paymentAccountReferenceId && patch.maskedAccountNumber === undefined && form.paymentBankCard.includes('*'))
            form.paymentBankCard = '';
        form.paymentAccountReferenceId = '';
        if (patch.accountName !== undefined) form.paymentAccountName = patch.accountName;
        if (patch.maskedAccountNumber !== undefined) form.paymentBankCard = patch.maskedAccountNumber;
        if (patch.bankName !== undefined) form.paymentBankName = patch.bankName;
    }
    function validatePaymentAccountForSubmission() {
        const referenceId = form.paymentAccountReferenceId.trim();
        const selected = referenceId
            ? accountsQuery.data.value?.find((item: Awaited<ReturnType<typeof listInternalFinanceAccounts>>[number]) => item.accountReferenceId === referenceId)
            : undefined;
        // 目录重取不代表用户清空引用；后端仍按真实任务、归属及状态复核所选账户。
        if (selected && selected.subjectId !== paymentAccountSubjectId.value)
            throw new Error('所选付款账户与当前付款主体不一致，请重新选择。');
        if (delegatedReimbursement.value && !paymentAccountOptions.value.some(item => item.accountReferenceId === referenceId))
            throw new Error('请选择受托品牌已维护的对公付款账户。');
        const manualAccountFields = [form.paymentAccountName, form.paymentBankCard, form.paymentBankName].map(value => value.trim());
        const enteredManualAccountFieldCount = manualAccountFields.filter(Boolean).length;
        if (!selected && enteredManualAccountFieldCount > 0 && enteredManualAccountFieldCount < manualAccountFields.length)
            throw new Error('手动填写付款账户时，请补齐户名、银行卡号和开户银行。');
    }
    function selectConfirmationAccount(value: string | number | undefined) {
        const referenceId = String(value || '');
        confirmation.accountReferenceId = referenceId;
        const selected = accountsQuery.data.value?.find((item: Awaited<ReturnType<typeof listInternalFinanceAccounts>>[number]) => item.accountReferenceId === referenceId);
        if (!selected)
            return;
        confirmation.accountName = selected.accountName;
        confirmation.maskedAccountNumber = selected.maskedAccountNumber;
        confirmation.bankName = selected.bankName;
        confirmation.accountSource = 'OWN';
    }
    function updateManualConfirmationAccount() {
        confirmation.accountReferenceId = '';
        confirmation.accountSource = 'OTHER';
    }
    const onBehalfOfAccountIdRequired = computed(() => record.value?.onBehalfOfAccountIdRequired === true);
    const linkedObligationIds = computed(() => [...new Set(((record.value?.details?.feeLines || []) as BoundFeeLine[]).map(line => line.obligationId).filter((id): id is string => !!id))]);
    const obligationSummaryQuery = useQuery({ queryKey: computed(() => ['internal', 'finance', 'obligation-summaries', linkedObligationIds.value]), queryFn: async () => Promise.all(linkedObligationIds.value.map(id => getInternalFinanceObligation(id))), enabled: computed(() => hasInternalSession.value && !!recordId.value && linkedObligationIds.value.length > 0), retry: false });
    const obligationDetailVisible = ref(false);
    const selectedObligationId = ref('');
    function openObligationDetail(id: string) { selectedObligationId.value = id; obligationDetailVisible.value = true; }
    const linkedBusinessTasks = computed(() => { const rows = (record.value?.details.feeLines || []) as BoundFeeLine[]; return [...new Map(rows.filter(l => l.taskId).map(l => [l.taskId, l])).values()]; });
    const recordTaskLinks = computed(() => {
        const links = new Map<string, string>();
        linkedBusinessTasks.value.forEach(line => {
            if (line.taskId)
                links.set(line.taskId, line.taskName?.trim() || '关联二级任务');
        });
        const currentTaskId = record.value?.taskId;
        if (currentTaskId)
            links.set(currentTaskId, links.get(currentTaskId) || (taskQuery.data.value?.taskId === currentTaskId ? taskQuery.data.value.taskName : '') || '关联二级任务');
        return [...links].map(([taskId, taskName]) => ({ taskId, taskName }));
    });
    const actions = computed(() => new Set(record.value?.allowedActions ?? []));
    function primaryCaseName(line: Pick<BoundFeeLine, 'caseId' | 'taskId' | 'caseName'>) {
        const savedName = line.caseName?.trim();
        if (savedName)
            return savedName;
        const task = taskQuery.data.value;
        const caseId = line.caseId || (task && line.taskId === task.taskId ? task.caseId : '');
        const relatedName = relationNamesQuery.data.value?.byTaskCaseName[line.taskId]
            || (caseId ? relationNamesQuery.data.value?.byCaseName[caseId] : '');
        if (relatedName)
            return relatedName;
        if (task && line.taskId === task.taskId && task.caseName)
            return task.caseName;
        return caseId ? '一级任务名称暂不可用' : '请选择关联一级任务';
    }
    const { financeCategories, financeSubcategories } = useBidPaymentClassification({ dictionaries, editable: isEditableForm, departmentExpense: computed(() => form.departmentExpense), form, record, taskClassificationPolicy });
    const departmentExpenseSelectable = computed(() => creating.value && !route.query.taskId && !registrationRelationshipTask.value);
    function setDepartmentExpense(enabled: boolean) {
        if (!departmentExpenseSelectable.value)
            return;
        form.departmentExpense = enabled;
        departmentExpenseScopeEnabled.value = enabled;
        form.financeCategory = enabled ? 'ADMIN_EXPENSE' : '';
        form.financeSubcategory = '';
        if (enabled) {
            if (!form.feeLines.length)
                form.feeLines = [{ remark: '', amount: 0, taskId: '', taskName: '', caseId: '', caseName: '', projectName: '' }];
            form.registrationEntrusted = null;
            form.registrationRelationships = [];
            form.entrusted = null;
            form.feeLines = form.feeLines.map(line => ({
                remark: line.remark,
                amount: line.amount,
                taskId: '',
                taskName: '',
                caseId: '',
                caseName: '',
                projectName: '',
            }));
        }
    }
    const decision = reactive({ approved: true, reason: '' });
    const confirmation = reactive({ accountSource: 'OWN' as 'OWN' | 'OTHER', accountReferenceId: '', accountName: '', bankName: '', maskedAccountNumber: '', otherReason: '', occurredAt: '', amount: 0, bankTransactionReference: '', counterpartyName: '', counterpartyMaskedAccountNumber: '' });
    const firstBankEvidenceIds = ref<string[]>([]);
    const firstEvidenceSelectionRecordId = ref('');
    const extraBankLines = ref<ExtraBankLine[]>([]);
    const transferTotal = computed(() => Number(confirmation.amount || 0) + extraBankLines.value.reduce((sum, line) => sum + Number(line.amount || 0), 0));
    function localDateTimeNow() { return localDateTimeInput(serverNow(), 'second'); }
    watch([recordId, actionMode, () => record.value?.id], ([id, mode, loadedId]) => {
        if (id && id === loadedId && mode === 'payment-confirm') confirmation.occurredAt = localDateTimeNow();
    }, { immediate: true });
    function money(value: number | string) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function addBankLine() { extraBankLines.value.push({ amount: 0, accountSource: 'OWN', accountReferenceId: '', accountName: '', bankName: '', maskedAccountNumber: '', otherReason: '', occurredAt: localDateTimeNow(), bankTransactionReference: '', counterpartyName: '', counterpartyMaskedAccountNumber: '', evidenceAttachmentIds: [] }); }
    function selectExtraBankAccount(line: ExtraBankLine, id: string) {
        const selected = (accountsQuery.data.value || []).find((a: any) => a.accountReferenceId === id);
        if (selected)
            Object.assign(line, { accountSource: 'OWN', accountName: selected.accountName, bankName: selected.bankName, maskedAccountNumber: selected.maskedAccountNumber, otherReason: '' });
    }
    function updateManualExtraBankAccount(line: ExtraBankLine) { line.accountReferenceId = ''; line.accountSource = 'OTHER'; line.otherReason = '手动录入银行账户'; }
    const file = ref<BusinessAttachmentFile | null>(null);
    watch(() => form.invoiceMode, mode => {
        if (mode !== 'INVOICE_FIRST')
            file.value = null;
    });
    const paymentAttachmentType = ref<'INVOICE' | 'PAYMENT_PROOF'>('INVOICE');
    const uploadedIds = ref<string[]>([]);
    const busyError = ref('');
    const createSubmitBusy = ref(false);
    const { keyword, statusFilter, entrustedFilter, appliedKeyword, appliedStatusFilter, appliedEntrustedFilter, page, pageSize } = toRefs(useBidWorkspace().payment);
    function cancelForm() {
        cancelNavigation.value = true;
        editorDrafts.remove(localDraftKey.value, 'session');
        if (isListMode.value && recordId.value) {
            closeRecordDialog();
            return;
        }
        void router.push(base.value);
    }
    function removeFeeLine(index: number) {
        if (form.feeLines.length <= 1) {
            ElMessage.warning('至少保留一条费用明细');
            return;
        }
        const line = form.feeLines[index];
        if (line?.obligationId && !window.confirm('该明细已建立应付往来。退回补充后保存将作废这笔尚未发生支付的责任，是否继续？'))
            return;
        paymentEditor.removeLine(index);
    }
    const activeSubject = computed(() => {
        const listed = subjectsQuery.data.value?.find((row: InternalFinanceSubject) => row.subjectId === form.subjectId);
        if (listed)
            return listed;
        // Department accounting context is authoritative for a task-based request.
        // Staff may be allowed to initiate the assigned task without a separate
        // subject-directory visibility grant.
        const context = paymentContext.value;
        const departmentId = form.departmentId || taskQuery.data.value?.departmentId || '';
        if (!context?.subjectId || !context.subjectName || context.departmentId !== departmentId
            || (form.subjectId && context.subjectId !== form.subjectId))
            return undefined;
        return {
            subjectId: context.subjectId,
            subjectCode: context.subjectId,
            subjectName: context.subjectName,
            subjectType: 'INTERNAL_DEPARTMENT',
            status: 'ACTIVE',
        } satisfies InternalFinanceSubject;
    });
    const isNewForm = computed(() => !recordId.value && (creating.value || !isListMode.value));
    const recordCashSubjectId = computed(() => {
        const saved = record.value?.relationshipResponsibilities?.find((row: NonNullable<InternalFinanceWorkflow['relationshipResponsibilities']>[number]) => row.cashBearing === true)?.cashSubjectId;
        if (saved)
            return saved;
        const raw = record.value?.details?.registrationRelationships;
        if (Array.isArray(raw)) {
            const input = raw.find((row: unknown) => typeof row === 'object' && row !== null
                && (row as {
                    cashBearing?: unknown;
                }).cashBearing === true) as {
                cashSubjectId?: unknown;
            } | undefined;
            if (typeof input?.cashSubjectId === 'string')
                return input.cashSubjectId;
        }
        const legacySubjectId = record.value?.details?.paymentSubjectId || record.value?.details?.receiptSubjectId;
        return typeof legacySubjectId === 'string' ? legacySubjectId : '';
    });
    const taskBrand = computed(() => caseFinanceParticipant('AGENT'));
    const paymentDelegationParties = computed(() => {
        if (form.departmentExpense || paymentEntrustedChoice.value !== true || registrationRelationshipTask.value)
            return null;
        const row = record.value;
        const currentName = activeSubject.value?.subjectName || row?.subjectName || '';
        if (bondGuaranteeFeeTask.value || paymentAccountSubjectRole.value === 'AGENT') {
            const savedBrandName = isEditableForm.value ? '' : String(row?.details?.agentSubjectName || '');
            return {
                trustorName: currentName,
                trusteeName: savedBrandName || taskBrand.value?.nameSnapshot || '',
                trusteePlaceholder: '任务未绑定有效品牌公司',
            };
        }
        const saved = row?.details?.entrusted === true ? row : undefined;
        const delegation = saved?.relationshipResponsibilities?.find(
            (item: NonNullable<InternalFinanceWorkflow['relationshipResponsibilities']>[number]) => item.trustorName || item.trusteeName);
        return {
            trustorName: saved ? delegation?.trustorName || String(saved.details.entrustingSubjectName || saved.details.principalSubjectName || '') : currentName,
            trusteeName: delegation?.trusteeName || String(saved?.details.agentSubjectName || ''),
            trusteePlaceholder: canEditPaymentTaskSelection.value && !taskId.value ? '请先选择财务二级任务' : '受托方待确认',
        };
    });
    const paymentAccountSubjectId = computed(() => {
        if (registrationRelationshipTask.value && (form.registrationEntrusted === null
            || form.registrationEntrusted && !form.registrationTrusteeChoice)) return '';
        if (paymentMappedCashPlan.value?.accountSubject?.id)
            return paymentMappedCashPlan.value.accountSubject.id;
        const role = paymentAccountSubjectRole.value;
        if (role === 'AGENT' && isEditableForm.value)
            return taskBrand.value?.financeSubjectId || '';
        if (role === 'CURRENT_SUBJECT')
            return form.subjectId;
        if (role === 'TRUSTEE') {
            if (registrationRelationshipTask.value)
                return participantForMappingRole('TRUSTEE')?.financeSubjectId || '';
            if (recordId.value)
                return recordCashSubjectId.value || record.value?.subjectId || '';
            return participantForMappingRole('TRUSTEE')?.financeSubjectId || caseFinanceParticipant('AGENT')?.financeSubjectId || form.subjectId;
        }
        if (isEditableForm.value && !form.departmentExpense && paymentEntrustedChoice.value === true)
            return record.value?.details?.entrusted === true ? recordCashSubjectId.value : '';
        if (recordId.value)
            return recordCashSubjectId.value || record.value?.subjectId || '';
        return form.subjectId;
    });
    watch(paymentAccountSubjectId, (subjectId, previousSubjectId) => {
        if (!recordId.value && previousSubjectId && subjectId !== previousSubjectId) {
            payerAccountManuallyChanged.value = false;
            form.paymentAccountReferenceId = '';
            form.paymentAccountName = '';
            form.paymentBankCard = '';
            form.paymentBankName = '';
        }
    });
    const paymentAgentAccountSubjectId = computed(() => {
        const accountSubjectRole = paymentAccountSubjectRole.value;
        if ((accountSubjectRole !== 'TRUSTEE' && accountSubjectRole !== 'AGENT'))
            return '';
        if (registrationRelationshipTask.value && accountSubjectRole === 'TRUSTEE')
            return form.registrationTrusteeChoice === 'BOUND_AGENT' ? bondTrusteeBrand.value?.financeSubjectId || '' : '';
        const agentId = taskBrand.value?.financeSubjectId;
        return agentId && agentId === paymentAccountSubjectId.value ? agentId : '';
    });
    const paymentPayeeBindingIssue = computed(() => {
        const taskType = paymentMappingTaskType.value;
        if (!['BOND_PAYMENT', 'EXPENSE_REIMBURSEMENT', 'GENERAL'].includes(taskType)
            && !bondPrincipalTask.value && record.value?.typeCode !== 'BID_BOND') return '';
        const sameAccount = form.paymentAccountReferenceId && form.paymentAccountReferenceId === form.payeeAccountReferenceId;
        const sameSubject = form.payeeType === 'UNIT' && form.payeeCounterpartySubjectId
            && form.payeeCounterpartySubjectId === paymentAccountSubjectId.value;
        if (!sameAccount && !sameSubject) return '';
        return '付款方与收款方使用了同一主体或同一账户，请核对实际收款对象和银行卡。'
            + (record.value && !isEditableForm.value ? '已审核单据须按退回流程更正。' : '');
    });
    const usesConfirmationAccounts = computed(() => Boolean(recordId.value)
        && record.value?.allowedActions?.some((action: string) => action === 'PAYMENT_CONFIRM' || action === 'INCOME_CONFIRM') === true);
    const paymentAttachments = useQuery<PaymentReceiptAttachment[], Error>({ queryKey: computed(() => ['internal', 'finance', 'payment-attachments', props.flows.PAYMENT.authorizationKey.value, recordId.value, record.value?.version]), queryFn: () => listPaymentReceiptAttachments(recordId.value), enabled: computed(() => hasInternalSession.value && !!recordId.value), retry: false });
    const documentEvidence = useQuery<Awaited<ReturnType<typeof listInternalFinanceDocumentEvidence>>, Error>({ queryKey: computed(() => ['internal', 'finance', 'document-evidence', props.flows.PAYMENT.authorizationKey.value, 'PAYMENT', recordId.value, record.value?.version]),
        queryFn: () => listInternalFinanceDocumentEvidence('PAYMENT', recordId.value), enabled: computed(() => hasInternalSession.value && !!recordId.value && actionMode.value === 'payment-confirm'), retry: false });
    const bankEvidenceOptions = computed(() => mergeFinanceConfirmationEvidence(
        (paymentAttachments.data.value || []).filter((item: PaymentReceiptAttachment) => item.attachmentType === 'PAYMENT_PROOF'),
        (documentEvidence.data.value || []).filter((item: FinanceDocumentEvidence) => item.attachmentType === 'PAYMENT_PROOF'), businessContext.selectedDepartmentId));
    type PaymentAccounts = Awaited<ReturnType<typeof listInternalFinanceAccounts>>;
    const payerDepartmentContextQuery = useQuery<Awaited<ReturnType<typeof getInternalDepartmentMaintenanceContext>>, Error>({
        queryKey: computed(() => ['internal', 'finance', 'payment-bank-scopes', flow.authorizationKey.value, authorizedDepartmentId.value] as const),
        queryFn: ({ queryKey: [, , , , department], signal }) => getInternalDepartmentMaintenanceContext(department, signal),
        enabled: computed(() => isEditableForm.value && Boolean(authorizedDepartmentId.value && form.subjectId)
            && (payeeUsesDepartmentAccount.value || !paymentAgentAccountSubjectId.value && paymentAccountSubjectId.value === form.subjectId)),
        keepPreviousData: false,
        retry: false,
    });
    const canCreateDepartmentAccount = computed(() => !payerDepartmentContextQuery.isFetching.value
        && !payerDepartmentContextQuery.error.value
        && payerDepartmentContextQuery.data.value?.bankAccountScopes.find((scope: AccountSetManagementScope) =>
            scope.departmentId === authorizedDepartmentId.value && scope.financeSubjectId === form.subjectId)
            ?.allowedActions?.includes('CREATE_ACCOUNT') === true);
    const paymentAccountsKey = computed(() => ['internal', 'finance', 'payment-accounts', flow.authorizationKey.value, usesConfirmationAccounts.value,
        recordId.value, record.value?.version, paymentAccountSubjectId.value, paymentAgentAccountSubjectId.value, authorizedDepartmentId.value] as const);
    const paymentAccountsQuery = useQuery<{ key: string; accounts: PaymentAccounts; directory?: InternalPartyBankAccountDirectory }, Error>({
        queryKey: paymentAccountsKey,
        // 外部受托方从案卷绑定的往来账号目录取数；本方账号仍走主体部门账号目录。
        queryFn: async ({ queryKey, signal }) => {
            const [, , , , confirmation, id, , subject, agent, department] = queryKey;
            const key = JSON.stringify(queryKey);
            if (confirmation) return { key, accounts: await listInternalConfirmationAccounts('PAYMENT', id) };
            if (agent) {
                const directory = await listPartyBankAccounts('AGENT', agent, department, 'ACTIVE', signal);
                const accounts = directory.accounts.map(account => ({
                    ...account,
                    accountShortName: null,
                    accountAttribute: account.accountAttribute ?? null,
                    paymentTypes: [],
                    paymentAuditorAccountId: null,
                    accountAdminAccountId: null,
                }));
                return { key, accounts, directory };
            }
            return { key, accounts: await listInternalFinanceAccounts(subject, department, signal) };
        },
        enabled: computed(() => hasInternalSession.value
            && (usesConfirmationAccounts.value || isEditableForm.value && Boolean(paymentAccountSubjectId.value && authorizedDepartmentId.value))),
        keepPreviousData: false,
        retry: false
    });
    const scopedPaymentDirectory = computed(() => {
        const result = paymentAccountsQuery.data.value;
        return result?.key === JSON.stringify(paymentAccountsKey.value) ? result : undefined;
    });
    const accountsQuery = { ...paymentAccountsQuery, data: computed(() => scopedPaymentDirectory.value?.accounts) };
    const canCreateAgentAccount = computed(() => {
        const directory = scopedPaymentDirectory.value?.directory;
        return !paymentAccountsQuery.isFetching.value && !paymentAccountsQuery.error.value && directory?.partyKind === 'AGENT'
            && directory.partyId === paymentAgentAccountSubjectId.value && directory.departmentId === authorizedDepartmentId.value
            && directory.allowedActions?.includes('CREATE_ACCOUNT') === true;
    });
    const paymentAccountOptions = computed<Awaited<ReturnType<typeof listInternalFinanceAccounts>>>(() =>
        (accountsQuery.data.value || []).filter((account: Awaited<ReturnType<typeof listInternalFinanceAccounts>>[number]) =>
        account.status === 'ACTIVE' && account.subjectId === paymentAccountSubjectId.value
        && (!delegatedReimbursement.value || account.accountAttribute === 'BASIC' || account.accountAttribute === 'GENERAL')));
    watch([taskId, bondPrincipalTask, creating, paymentAccountOptions, accountsQuery.isSuccess], ([selectedTask, bond, isCreating, accounts, ready]) => {
        if (!isCreating || !selectedTask || !bond || !ready || !paymentAccountSubjectId.value
            || taskRelationshipsQuery.data.value?.taskId !== selectedTask || payerAccountManuallyChanged.value
            || form.paymentAccountReferenceId || form.paymentAccountName || form.paymentBankCard || form.paymentBankName) return;
        const candidates: Awaited<ReturnType<typeof listInternalFinanceAccounts>> = accounts;
        const eligible = candidates.filter(account => ['BASIC', 'GENERAL'].includes(account.accountAttribute || '')
            && account.accountName?.trim() && /^\*{4}\d{4}$|^\d{8,30}$/.test(account.maskedAccountNumber?.trim() || '')
            && account.bankName?.trim());
        if (eligible.length === 1) selectPaymentAccount(eligible[0]!.accountReferenceId, false);
    }, { immediate: true });
    const payerDirectoryScope = computed(() => JSON.stringify([props.flows.PAYMENT.authorizationKey.value, route.fullPath,
        authorizedDepartmentId.value, paymentAccountSubjectId.value, paymentAgentAccountSubjectId.value]));
    const payerAccountScope = computed(() => JSON.stringify([payerDirectoryScope.value, relatedTaskIds.value]));
    let payerAccountEpoch = 0;
    watch(payerAccountScope, () => { payerAccountEpoch++; }, { flush: 'sync' });
    const payerAccountSubjectIssue = computed(() => {
        if (taskId.value && (taskQuery.data.value?.taskId !== taskId.value || taskRelationshipsQuery.data.value?.taskId !== taskId.value))
            return '请先加载来源任务及其财务参与方。';
        if (registrationRelationshipTask.value && form.registrationEntrusted === null) return '请先选择本笔是否委托。';
        if (registrationRelationshipTask.value && form.registrationEntrusted && !form.registrationTrusteeChoice) return '请先选择本次请款的受托方。';
        if (registrationRelationshipTask.value && registrationRelationshipPrerequisiteError.value) return registrationRelationshipPrerequisiteError.value;
        if (!paymentAccountSubjectId.value || !authorizedDepartmentId.value)
            return paymentEntrustedChoice.value ? '请先确认受托方及其核算主体。' : '请先确认本次请款的付款主体。';
        return '';
    });
    const payerAccountCreateUnavailableReason = computed(() => {
        if (form.paymentAccountReferenceId) return '该银行卡已入档，已选作本次付款账户。';
        if (!isEditableForm.value) return '当前请款不可编辑。';
        if (payerAccountSubjectIssue.value) return payerAccountSubjectIssue.value;
        if (paymentAgentAccountSubjectId.value) return canCreateAgentAccount.value ? '' : '当前账号没有该受托品牌的账户维护权限，请选择已有付款账号或联系维护人员。';
        return paymentAccountSubjectId.value === form.subjectId && canCreateDepartmentAccount.value
            ? '' : '本部门账户由部门财务维护，请选择已有付款账号，或联系部门财务新增。';
    });
    const createPayerAccountMutation = useMutation(({ input, dept, agentId }: { input: IncomeBankAccountCreateInput; dept: string; agentId: string }) => {
        const account = { ...input, departmentId: dept };
        return agentId
            ? savePartyBankAccount('AGENT', agentId, { ...account, accountAttribute: 'GENERAL' }, null)
            : saveDepartmentBankAccount(account, null);
    });
    async function createPayerBankAccount(input: IncomeBankAccountCreateInput) {
        if (payerAccountCreateUnavailableReason.value) throw new Error(payerAccountCreateUnavailableReason.value);
        if (createSubmitBusy.value || mutation.isLoading.value || createPayerAccountMutation.isLoading.value) throw new Error('正在保存，请稍后重试。');
        const epoch = payerAccountEpoch;
        const key = paymentAccountsKey.value;
        const saved = await createPayerAccountMutation.mutateAsync({ input, dept: authorizedDepartmentId.value, agentId: paymentAgentAccountSubjectId.value });
        if (pageDisposed || epoch !== payerAccountEpoch) {
            void client.invalidateQueries(key);
            return '银行卡已存入原付款账户档案。';
        }
        const option = { ...saved, accountShortName: null, accountAttribute: saved.accountAttribute ?? null, paymentTypes: [],
            paymentAuditorAccountId: null, accountAdminAccountId: null, maskedAccountNumber: maskFinanceAccountNumber(saved.maskedAccountNumber) };
        const current = scopedPaymentDirectory.value;
        client.setQueryData(key, { ...current, key: JSON.stringify(key),
            accounts: [...(current?.accounts || []).filter((row: PaymentAccounts[number]) => row.accountReferenceId !== option.accountReferenceId), option] });
        selectPaymentAccount(option.accountReferenceId);
        void client.invalidateQueries(key);
        return queueAccountBinding('payer', option.accountReferenceId);
    }
    const requiresPayerReference = computed(() => delegatedReimbursement.value || Boolean(paymentAccountSubjectId.value
        && paymentAccountSubjectId.value === form.subjectId && (paymentEntrustedChoice.value !== true
            || registrationRelationshipTask.value && form.registrationTrusteeChoice === 'CURRENT_SUBJECT')));
    const paymentAccountPanel = computed(() => ({
        scope: payerAccountScope.value, referenceId: form.paymentAccountReferenceId, subjectName: paymentAccountSubjectName.value,
        fields: { accountName: form.paymentAccountName, maskedAccountNumber: form.paymentBankCard, bankName: form.paymentBankName },
        fieldErrors: { accountName: registrationFieldErrors.value.paymentAccountName || '', maskedAccountNumber: registrationFieldErrors.value.paymentBankCard || '', bankName: registrationFieldErrors.value.paymentBankName || '' },
        managementPath: router.resolve({ path: '/account-sets', query: paymentAgentAccountSubjectId.value
            ? { section: 'AGENT', entryId: paymentAgentAccountSubjectId.value } : { section: 'BANK' } }).fullPath,
        required: bondPrincipalTask.value && form.registrationEntrusted === true && !requiresPayerReference.value,
        referenceRequired: requiresPayerReference.value, referenceError: registrationFieldErrors.value.paymentAccountReferenceId || '',
        disabled: !isEditableForm.value || Boolean(payerAccountSubjectIssue.value) || createPayerAccountMutation.isLoading.value,
        external: Boolean(paymentAgentAccountSubjectId.value), corporateOnly: delegatedReimbursement.value,
        create: payerAccountCreateUnavailableReason.value ? undefined : createPayerBankAccount,
        createUnavailableReason: payerAccountCreateUnavailableReason.value,
        options: paymentAccountOptions.value, loading: accountsQuery.isFetching.value, error: accountsQuery.error.value?.message,
        select: selectPaymentAccount, change: updateManualPaymentAccount,
    }));
    const confirmationInput = computed(() => ({ confirmation, lines: extraBankLines.value, firstEvidenceIds: firstBankEvidenceIds.value,
        accounts: accountsQuery.data.value || [], evidence: bankEvidenceOptions.value, accountsLoading: accountsQuery.isFetching.value,
        accountsError: accountsQuery.error.value?.message, expectedAmount: record.value ? Number(record.value.requestedAmount) : undefined,
        now: serverNow }));
    const account = computed(() => accountsQuery.data.value?.find((row: Awaited<ReturnType<typeof listInternalFinanceAccounts>>[number]) => row.accountReferenceId === confirmation.accountReferenceId));
    const { projectDisplay, caseDisplay, paymentTypeDisplay, paymentCounterpartyDisplay, recordNumberDisplay, hasDraftRelationship, applicantDisplay, financeDetailSections, financeDetailAttachments, taskDisplay } = useBidPaymentRecordPresentation({
        kind, record: recordQuery.data, attachments: paymentAttachments.data, relationNames: relationNamesQuery.data,
        dictionaries, businessTypeNames, bindings: financeListBindings, money, entrustedStatusDisplay,
    });
    const paymentStatusOptions = financeWorkflowStatusOptions('PAYMENT');
    const filteredRows = computed(() => filterPaymentRows(recordsQuery.data.value ?? [], { keyword: appliedKeyword.value, status: appliedStatusFilter.value, entrusted: appliedEntrustedFilter.value }, { recordNumberDisplay, paymentCounterpartyDisplay, paymentTypeDisplay, caseDisplay, projectDisplay, taskDisplay, applicantDisplay }));
    const rows = computed(() => filteredRows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
    watch([appliedKeyword, appliedStatusFilter, appliedEntrustedFilter, pageSize], () => { page.value = 1; });
    watch(() => filteredRows.value.length, total => {
        const lastPage = Math.max(1, Math.ceil(total / pageSize.value));
        if (page.value > lastPage)
            page.value = lastPage;
    });
    function statusLabel(status: string, executionRole?: string): string { return financeWorkflowStatusLabel('PAYMENT', status, executionRole); }
    function entrustedStatusDisplay(value: unknown): string {
        return entrustmentStatusLabel(value);
    }
    function hasRowAction(row: InternalFinanceWorkflow, action: string): boolean { return row.allowedActions?.includes(action) === true; }
    function openRecord(row: InternalFinanceWorkflow, mode: FinanceActionMode = 'view', source = ''): void {
        const query: LocationQueryRaw = { ...route.query, record: row.id, action: mode };
        delete query.new;
        delete query.taskId;
        delete query.edit;
        delete query.returnFrom;
        if (mode === 'return' && source)
            query.returnFrom = source;
        void router.push({ path: typeof route.params.id === 'string' || route.path === `${base.value}/new` ? base.value : route.path, query });
    }
    async function closeRecordDialog(): Promise<void> {
        const query: LocationQueryRaw = { ...route.query };
        delete query.record;
        delete query.edit;
        delete query.action;
        delete query.returnFrom;
        delete query.new;
        delete query.taskId;
        if (typeof route.params.id === 'string' || route.path === `${base.value}/new`) {
            await router.replace({ path: base.value });
            return;
        }
        await router.replace({ path: route.path, query });
    }
    const pageTitle = computed(() => '请款登记');
    const actionModeTitle = computed(() => ({ view: '查看', edit: '修改', submit: '提交', approve: '部门审核', 'invoice-upload': '补充票据', 'invoice-review': '票据审核', return: '退回补充', 'payment-confirm': '付款确认', 'income-confirm': '到账确认', 'external-complete': '确认委托完成' })[actionMode.value]);
    const recordDialogTitle = computed(() => record.value ? `${actionModeTitle.value} · ${recordNumberDisplay(record.value)}` : `${pageTitle.value}${actionMode.value === 'view' ? '详情' : actionModeTitle.value}`);
    const error = computed(() => busyError.value || (isListMode.value && recordsQuery.error.value?.message) || (dictionaries.query.error.value ? '财务字典读取失败，请刷新后重试' : '') || [isListMode.value ? null : paymentContextQuery.error.value, recordQuery.error.value, recordsQuery.error.value, taskQuery.error.value, taskRelationshipsQuery.error.value, feeLineClassificationContextQuery.error.value, snapshotQuery.error.value, subjectsQuery.error.value, accountsQuery.error.value].find(Boolean)?.message || '');
    watch(record, (row, previous) => {
        if (!row)
            return;
        paymentAttachmentType.value = row.status === 'AWAITING_PAYMENT' ? 'PAYMENT_PROOF' : 'INVOICE';
        // Attachment/version refreshes must not discard unsaved edits on the same form.
        if (previous?.id === row.id && previous.status === row.status
            && JSON.stringify({ ...previous, version: 0, attachmentIds: [], returnReason: null, allowedActions: [] })
                === JSON.stringify({ ...row, version: 0, attachmentIds: [], returnReason: null, allowedActions: [] }))
            return;
        Object.assign(form, { subjectId: row.subjectId, departmentId: row.departmentId, typeCode: row.typeCode, invoiceMode: row.invoiceMode || 'NO_INVOICE', amount: row.requestedAmount });
        form.principalAmount = Number(row.details?.principalAmount || 0);
        form.interestAmount = Number(row.details?.interestAmount || 0);
        if (!previous || previous.id !== row.id || previous.status !== row.status) {
            confirmation.amount = row.actualAmount ?? row.requestedAmount;
            const registeredPaymentAccountReferenceId = String(row.details?.paymentAccountReferenceId || row.details?.accountReferenceId || '');
            confirmation.accountReferenceId = row.accountReferenceId || (registeredPaymentAccountReferenceId);
            confirmation.accountSource = confirmation.accountReferenceId ? 'OWN' : 'OTHER';
            confirmation.accountName = String(row.accountName || row.details?.accountName || (row.details?.paymentAccountName) || '');
            confirmation.bankName = String(row.bankName || row.details?.bankName || (row.details?.paymentBankName) || '');
            confirmation.maskedAccountNumber = String(row.maskedAccountNumber || row.details?.maskedAccountNumber || (row.details?.paymentMaskedAccountNumber || row.details?.paymentBankCard) || '');
            confirmation.otherReason = confirmation.accountReferenceId ? '' : '手动录入银行账户';
            confirmation.bankTransactionReference = '';
            Object.assign(confirmation, registeredBankCounterparty('PAYMENT', row.details));
            extraBankLines.value = [];
            firstBankEvidenceIds.value = [];
            firstEvidenceSelectionRecordId.value = '';
        }
        const details = row.details || {};
        form.departmentExpense = details.financeRegistrationScope === 'DEPARTMENT'
            || Number(details.paymentSchemaVersion) === 3 && details.linkedTask === false;
        departmentExpenseScopeEnabled.value = form.departmentExpense;
        form.financeCategory = form.departmentExpense
            ? dictionaries.departmentCode('FIN_PAYMENT_CATEGORY', String(details.financeCategoryCode || details.financeCategory || ''))
            : dictionaries.code('FIN_PAYMENT_CATEGORY', String(details.financeCategoryCode || details.financeCategory || ''));
        form.financeSubcategory = form.departmentExpense
            ? dictionaries.departmentCode('FIN_PAYMENT_SUBCATEGORY', String(details.financeSubcategoryCode || details.financeSubcategory || ''), form.financeCategory)
            : dictionaries.code('FIN_PAYMENT_SUBCATEGORY', String(details.financeSubcategoryCode || details.financeSubcategory || ''), form.financeCategory);
        form.entrusted = typeof details.entrusted === 'boolean' ? details.entrusted : null;
        form.registrationEntrusted = hasRegistrationRelationshipInputVersion(details.relationshipInputVersion) && typeof details.entrusted === 'boolean' ? details.entrusted : null;
        form.registrationRelationships = Array.isArray(details.registrationRelationships) ? details.registrationRelationships as FinanceRegistrationRelationshipInput[] : [];
        form.registrationFirstDirection = form.registrationRelationships.find(row => row.responsibilityCode === 'CUSTOMER_TO_DEPARTMENT_AGENT')?.direction || '';
        const entrustmentRelationship = form.registrationRelationships.find(row => row.responsibilityCode === 'BOND_TRUSTOR_TO_TRUSTEE');
        const registrationPartyChoice = (role: string | null) => role === 'DEPARTMENT' ? 'CURRENT_SUBJECT' as const : role === 'AGENT' ? 'BOUND_AGENT' as const : null;
        form.registrationTrustorChoice = registrationPartyChoice(entrustmentRelationship?.trustorRole || null);
        form.registrationTrusteeChoice = registrationPartyChoice(entrustmentRelationship?.trusteeRole || null);
        form.registrationTrusteeBrandId = entrustmentRelationship?.trusteeRole === 'AGENT'
            ? entrustmentRelationship.trusteeSubjectId || '' : '';
        form.paymentAccountReferenceId = String(details.paymentAccountReferenceId ?? details.accountReferenceId ?? row.accountReferenceId ?? '');
        form.paymentAccountName = String(details.paymentAccountName ?? details.accountName ?? row.accountName ?? '');
        form.paymentBankCard = storedPaymentBankCard.value;
        form.paymentBankName = String(details.paymentBankName ?? details.bankName ?? row.bankName ?? '');
        form.payeeBankCity = String(details.payeeBankCity || '');
        form.receiptRemark = String(details.receiptRemark || '');
        Object.assign(form, readPaymentRequestFields<BoundFeeLine>(details, { savedRecord: true, adaptLine: (line, common) => ({ ...line, ...common, obligationAmount: line.obligationAmount == null ? null : Number(line.obligationAmount), caseId: String(line.caseId || ''), taskId: String(line.taskId || ''), taskName: String(line.taskName || ''), caseName: String(line.caseName || ''), projectName: String(line.projectName || '') }) }));
        form.payeeType = financePayeeType(form.payeeType) || 'UNIT';
        normalizeUnboundUnit();
        if (!form.payeeName && row.counterpartyName)
            form.payeeName = String(row.counterpartyName);
        if (form.payeeType === 'APPLICANT' && !form.payeePersonId)
            applyApplicantIdentity(form, originalApplicantPersonId.value, row.applicantName || originalApplicantName.value);
    }, { immediate: true });
    let knownPaymentEvidenceIds = new Set<string>();
    watch([bankEvidenceOptions, recordId, props.flows.PAYMENT.authorizationKey], () => {
        const scope = JSON.stringify([recordId.value, props.flows.PAYMENT.authorizationKey.value]);
        const sameScope = firstEvidenceSelectionRecordId.value === scope;
        if (!sameScope) { firstBankEvidenceIds.value = []; knownPaymentEvidenceIds = new Set(); }
        const rows = bankEvidenceOptions.value;
        const validIds = new Set(rows.map(item => item.attachmentId));
        extraBankLines.value.forEach(line => { line.evidenceAttachmentIds = sameScope ? line.evidenceAttachmentIds.filter(id => validIds.has(id)) : []; });
        const retained = sameScope ? firstBankEvidenceIds.value.filter(id => validIds.has(id)) : [];
        firstBankEvidenceIds.value = [...new Set([...retained, ...rows.filter(item => !knownPaymentEvidenceIds.has(item.attachmentId)).map(item => item.attachmentId)])];
        knownPaymentEvidenceIds = validIds;
        firstEvidenceSelectionRecordId.value = scope;
    }, { immediate: true });
    watch(recordId, () => { draftId.value = recordId.value; uploadedIds.value = []; file.value = null; decision.reason = ''; decision.approved = true; });
    watch(actionMode, (next, previous) => {
        if (next !== previous) {
            uploadedIds.value = [];
            file.value = null;
            decision.reason = '';
            decision.approved = true;
        }
    });
    const cancelNavigation = ref(false);
    const initialDraftTaskId = typeof route.query.taskId === 'string' ? route.query.taskId : '';
    const editorDrafts = useEditorDrafts();
    const localDraftKey = computed(() => editorDrafts.key('finance', JSON.stringify(['PAYMENT', initialDraftTaskId, paymentContext.value?.subjectId || form.subjectId, authorizedDepartmentId.value])));
    function restoreLocalDraft() {
        if (recordId.value || !isNewForm.value)
            return;
        try {
            const raw = editorDrafts.read(localDraftKey.value, 'session');
            if (raw) {
                Object.assign(form, JSON.parse(raw));
                form.paymentBankCard = normalizeBankAccountNumber(form.paymentBankCard || '');
                form.payeeBankCard = normalizeBankAccountNumber(form.payeeBankCard || '');
                normalizeUnboundUnit();
                if (financePayeeType(form.payeeType)) {
                    payeeTypeManuallySelected.value = true;
                    payeeSelectionTouched.value = Boolean(form.payeeCounterpartyObjectId || form.personalPayeeId);
                    payeeAccountTouched.value = Boolean(form.payeeAccountReferenceId || form.payeeBankCard || form.payeeBankName || form.payeeAccountName);
                }
                paymentTaskSelectionTouched.value = true;
            }
        }
        catch { /* ignore malformed browser draft */ }
    }
    watch([localDraftKey, recordId, creating], restoreLocalDraft, { immediate: true });
    onBeforeRouteLeave(async () => {
        if (cancelNavigation.value || !isNewForm.value)
            return;
        try {
            editorDrafts.write(localDraftKey.value, JSON.stringify(form), 'session');
        }
        catch { /* browser storage may be unavailable */ }
    });
    watch(() => form.feeLines.map(line => Number(line.amount || 0)), amounts => {
        if ((!record.value || actions.value.has('EDIT')))
            form.amount = paymentEditor.total.value;
    }, { deep: true });
    watch([selectedExpenseClaim, isEditableForm, record, kind], ([claim, editable, row, registrationKind]) => {
        if (!claim || !editable || row?.details?.paymentPlanPrepared === true || registrationKind !== 'PAYMENT')
            return;
        let line = form.feeLines.find(item => item.taskId === claim.taskId);
        if (!line && paymentMappingTaskId.value === claim.taskId && !form.feeLines.some(item => item.taskId)) {
            line = { caseId: paymentMappingCaseId.value, taskId: paymentMappingTaskId.value, taskName: taskQuery.data.value?.taskName || '业务成本报销', projectName: '', remark: claim.reason || '项目成本报销', amount: claim.amount };
            form.feeLines = [line];
        }
        if (!line) return;
        Object.assign(line, {
            expenseClaimId: claim.id,
            recipientPersonId: claim.recipientPersonId || '',
            recipientNameSnapshot: claim.recipientNameSnapshot || '',
            amount: claim.amount,
            remark: line.remark || claim.reason || '项目成本报销',
        });
        if (form.payeeType !== 'APPLICANT' || form.payeePersonId !== claim.recipientPersonId)
            changePayeeType('APPLICANT', false);
        applyApplicantIdentity(form, claim.recipientPersonId || '', claim.recipientNameSnapshot || '');
    }, { immediate: true });
    watch(() => [
        creating.value, taskId.value, taskQuery.data.value, snapshotQuery.data.value, subjectsQuery.data.value,
        taskRelationshipsQuery.data.value, generalDefinitionQuery.data.value,
        bondPaymentQuota.isFetched.value, bondPaymentQuota.isFetching.value,
    ] as const, () => {
        if (!taskId.value || !creating.value)
            return;
        const task = taskQuery.data.value;
        const snapshot = snapshotQuery.data.value?.snapshot;
        if (!task || !snapshot)
            return;
        form.departmentId = task.departmentId;
        form.typeCode = 'PAYMENT_REQUEST';
        if (!form.subjectId && !form.entrusted) {
            const defaultPayer = (subjectsQuery.data.value || []).find((row: InternalFinanceSubject) => row.subjectType === 'TENDER_COMPANY') || subjectsQuery.data.value?.[0];
            if (defaultPayer)
                form.subjectId = defaultPayer.subjectId;
        }
        if (task.taskType === 'BOND_PAYMENT' && !taskRelationshipsQuery.data.value)
            return;
        if (bondPrincipalTask.value && (!bondPaymentQuota.isFetched.value || bondPaymentQuota.isFetching.value))
            return;
        const remainingBondAmount = bondPrincipalTask.value
            ? (bondPaymentQuota.isError.value ? 0 : bondPaymentQuota.data.value?.availableAmount)
            : null;
        const defaultAmount = singleBondPaymentTask.value
            ? Number(remainingBondAmount ?? taskRelationshipsQuery.data.value?.bondAmountCny ?? 0)
            : signedSettlementAmount.value === null ? 0 : Math.abs(signedSettlementAmount.value);
        const classification = taskClassificationPolicy.value;
        if (classification?.primaryCategory.control === 'FIXED_BY_TASK' && classification.primaryCategory.code)
            form.financeCategory = classification.primaryCategory.code;
        if (classification?.secondaryCategory.control === 'FIXED_BY_TASK' && classification.secondaryCategory.code)
            form.financeSubcategory = classification.secondaryCategory.code;
        if (classification?.secondaryCategory.control === 'FIXED_BY_PRIMARY_CATEGORY')
            form.financeSubcategory = classification.secondaryCategory.codeByPrimaryCategory?.[form.financeCategory] || '';
        if (!form.feeLines.length || (bondPrincipalTask.value || bondGuaranteeFeeTask.value) && form.feeLines[0]?.taskId !== task.taskId)
            form.feeLines = [{ caseId: task.caseId, caseName: task.caseName || snapshot.caseName || '', taskId: task.taskId, taskType: task.taskType, taskName: task.taskName || task.taskCode || '', projectName: snapshot.projectNameSnapshot || '', remark: '', amount: defaultAmount }];
    }, { immediate: true });
    const tenderBondContext = computed(() => {
        const context = taskRelationshipsQuery.data.value;
        return context?.taskId === taskId.value && singleBondPaymentTask.value ? context : null;
    });
    const defaultCaseId = computed(() => {
        const context = tenderBondContext.value;
        return isEditableForm.value && !form.departmentExpense && paymentMappingTaskIds.value.length === 1
            && context?.taskId === paymentMappingTaskId.value ? context?.caseId || '' : '';
    });
    const taskDefault = useBondPaymentTaskDefault(defaultCaseId, form);
    const tenderBondAccount = computed(() => tenderBondContext.value?.bondAccount);
    const explicitBondPayee = computed(() => Boolean(tenderBondAccount.value?.partyKind
        || tenderBondAccount.value?.partyId || tenderBondAccount.value?.accountReferenceId));
    const manualBondAccount = computed(() => {
        const account = tenderBondAccount.value;
        return account && !account.accountReferenceId && account.accountName?.trim()
            && /^\d{8,30}$/.test(account.accountNumber?.trim() || '') && account.bankName?.trim() ? account : null;
    });
    const bondUsesOwnerFallback = computed(() => Boolean(tenderBondContext.value && bondPrincipalTask.value
        && caseOwnerParty() && !explicitBondPayee.value && !manualBondAccount.value));
    const bondPayeeOption = computed(() => {
        const source = tenderBondAccount.value;
        const category = bondUsesOwnerFallback.value ? 'OWNER' : source?.partyKind;
        const objectId = bondUsesOwnerFallback.value ? taskOwnerParticipant.value?.counterpartyId : source?.partyId;
        if (!category || !objectId || unitPayeeOptionsQuery.isError.value) return undefined;
        return unitPayeeOptionsQuery.data.value?.find((option: FinanceUnitPayeeOption) => option.category === category
            && option.objectId === objectId && option.mapped !== false && Boolean(option.subjectId));
    });
    const bondPayeeUnitSelected = computed(() => Boolean(bondPayeeOption.value && form.payeeType === 'UNIT'
        && form.payeeCounterpartyCategory === bondPayeeOption.value.category
        && form.payeeCounterpartyObjectId === bondPayeeOption.value.objectId
        && form.payeeCounterpartySubjectId === bondPayeeOption.value.subjectId));
    const bondPayeeAccountCandidate = computed(() => {
        if (!bondPayeeUnitSelected.value || manualBondAccount.value || unitPayeeAccountsQuery.isError.value) return undefined;
        const accounts: FinancePayeeBankAccount[] = unitPayeeAccountsQuery.data.value || [];
        const candidates = accounts.filter(account =>
            account.status === 'ACTIVE' && account.subjectId === form.payeeCounterpartySubjectId
            && (form.payeeCounterpartyCategory === 'OWNER' || ['BASIC', 'GENERAL'].includes(account.accountAttribute || ''))
            && Number.isInteger(account.version) && account.version >= 0
            && account.accountName?.trim() && account.maskedAccountNumber?.trim() && account.bankName?.trim());
        const source = tenderBondAccount.value;
        if (source?.accountReferenceId) {
            const verified = tenderBondContext.value?.verifiedBondPayeeAccount;
            if (verified?.accountReferenceId !== source.accountReferenceId) return undefined;
            return candidates.find(account => account.accountReferenceId === verified.accountReferenceId
                && account.version === verified.accountVersion);
        }
        return candidates.length === 1 ? candidates[0] : undefined;
    });
    const bondPayeeDefaultIssue = computed(() => {
        if (!creating.value || !explicitBondPayee.value || payeeSelectionTouched.value || payeeAccountTouched.value) return '';
        if (!bondPayeeOption.value && (unitPayeeOptionsQuery.isSuccess.value || unitPayeeOptionsQuery.isError.value))
            return '委托记录中的收款单位当前不可用，请核对后选择。';
        if (tenderBondAccount.value?.accountReferenceId && bondPayeeUnitSelected.value && !bondPayeeAccountCandidate.value
            && (unitPayeeAccountsQuery.isSuccess.value || unitPayeeAccountsQuery.isError.value))
            return '委托记录中的收款账户不可用或资料已变化，请核对后重新选择。';
        return '';
    });
    let appliedBondTask = '';
    let automaticBondCity = '';
    let automaticBondRemark = '';
    let automaticBondAccountId = '';
    watch([taskId, creating], ([selectedTask, isCreating]) => {
        if (!appliedBondTask || appliedBondTask === selectedTask && isCreating) return;
        if (isCreating) {
            clearAutomaticManualBondAccount();
            if (automaticBondAccountId && !payeeAccountTouched.value) clearFinancePayeeAccount(form);
            if (!payeeSelectionTouched.value && !payeeAccountTouched.value) changePayeeType('', false);
            if (form.payeeBankCity === automaticBondCity) form.payeeBankCity = '';
            if (form.receiptRemark === automaticBondRemark) form.receiptRemark = '';
        }
        appliedBondTask = automaticBondCity = automaticBondRemark = automaticBondAccountId = '';
        appliedManualBondAccount = false;
    }, { immediate: true });
    watch([tenderBondContext, creating, bondPayeeOption, bondPayeeAccountCandidate], ([context, isCreating, option, candidate]) => {
        if (!context || !isCreating || recordId.value) return;
        if (payeeSelectionTouched.value || payeeAccountTouched.value) return;
        if (appliedBondTask !== context.taskId) {
            appliedBondTask = context.taskId;
            if (!form.payeeBankCity) form.payeeBankCity = automaticBondCity = context.bondAccount?.city || '';
            if (!form.receiptRemark) form.receiptRemark = automaticBondRemark = context.bondAccount?.receiptRemark || '';
        }
        if (!bondPrincipalTask.value && !explicitBondPayee.value && !manualBondAccount.value) return;
        if (form.payeeType !== 'UNIT') changePayeeType('UNIT', false);
        if (option && !bondPayeeUnitSelected.value) selectFinanceUnitObject(form, option);
        if (!option && form.payeeCounterpartyObjectId && (unitPayeeOptionsQuery.isSuccess.value || unitPayeeOptionsQuery.isError.value)) {
            clearAutomaticManualBondAccount();
            clearFinancePayeeObject(form);
        }
        const manual = manualBondAccount.value;
        if (manual && (!explicitBondPayee.value || bondPayeeUnitSelected.value) && !appliedManualBondAccount) {
            form.payeeAccountName = manual.accountName || '';
            form.payeeBankCard = manual.accountNumber || '';
            form.payeeBankName = manual.bankName || '';
            appliedManualBondAccount = true;
        }
        if (candidate) {
            selectFinancePayeeAccount(form, candidate);
            automaticBondAccountId = candidate.accountReferenceId;
        } else if (automaticBondAccountId && form.payeeAccountReferenceId === automaticBondAccountId
            && (unitPayeeAccountsQuery.isSuccess.value || unitPayeeAccountsQuery.isError.value)) {
            clearFinancePayeeAccount(form);
            automaticBondAccountId = '';
        }
    }, { immediate: true });
    const settlementCommissionIncomeIds = computed<string[]>(() => {
        const snapshot = settlementSnapshotQuery.data.value;
        if (!snapshot || signedSettlementAmount.value === null || signedSettlementAmount.value <= 0) return [];
        const lines: InternalSettlementEventCandidate[] = snapshot.preview.sourceLines;
        return [...new Set(lines
            .filter(line => line.component === 'COMMISSION' && line.sourceType === 'INCOME_REGISTRATION' && !line.exclusionReason)
            .map(line => line.sourceId).filter((id): id is string => Boolean(id)))];
    });
    const settlementCommissionIncomes = useQuery<InternalFinanceWorkflow[], Error>({
        queryKey: computed(() => ['internal', 'finance', 'settlement-commission-income', props.flows.PAYMENT.authorizationKey.value, settlementCommissionIncomeIds.value]),
        queryFn: () => Promise.all(settlementCommissionIncomeIds.value.map(id => getInternalFinanceRecord('INCOME', id))),
        enabled: computed(() => hasInternalSession.value && creating.value && settlementCommissionIncomeIds.value.length > 0),
        retry: false,
    });
    const settlementCustomerOption = computed(() => {
        const party = settlementParticipant.value;
        if (!party) return;
        const matches = (unitPayeeOptionsQuery.data.value || []).filter((option: FinanceUnitPayeeOption) => option.category === 'CUSTOMER'
            && option.subjectId === party.financeSubjectId
            && (party.counterpartyKind === 'SUBJECT' || option.objectId === party.counterpartyId));
        return matches.length === 1 ? matches[0] : undefined;
    });
    const originalCommissionAccount = computed(() => {
        const customerId = settlementCustomerOption.value?.objectId;
        if (!customerId) return;
        const incomes: InternalFinanceWorkflow[] = settlementCommissionIncomes.data.value || [];
        if (!incomes.length || incomes.length !== settlementCommissionIncomeIds.value.length) return;
        const { remitterAccountReferenceId: id, remitterAccountVersion: version } = incomes[0]!.details;
        if (typeof id !== 'string' || !id || typeof version !== 'number') return;
        if (incomes.every(row => row.status === 'COMPLETED' && row.typeCode === 'BID_COMMISSION_INCOME'
            && row.details.remitterCustomerId === customerId && row.details.remitterAccountReferenceId === id
            && row.details.remitterAccountVersion === version)) return { customerId, id, version };
    });
    watch([originalCommissionAccount, creating, unitPayeeAccountsQuery.data, () => form.payeeCounterpartyObjectId], ([original, isCreating, accounts]) => {
        if (!original || !isCreating || record.value || payeeSelectionTouched.value || payeeAccountTouched.value
            || form.payeeAccountReferenceId || form.payeeType !== 'UNIT'
            || form.payeeCounterpartyCategory !== 'CUSTOMER' || form.payeeCounterpartyObjectId !== original.customerId) return;
        const account = accounts?.find((item: FinancePayeeBankAccount) => item.accountReferenceId === original.id && item.version === original.version && item.status === 'ACTIVE');
        if (account) selectFinancePayeeAccount(form, account);
    }, { immediate: true });
    watch([paymentMappedAmountEntry, isEditableForm, kind], ([entry, editable, registrationKind]) => {
        if (!editable || registrationKind !== 'PAYMENT' || entry?.inputMode !== 'READ_ONLY' || entry.amount === null
            || record.value && entry.valueSource !== 'APPROVED_SETTLEMENT_NET_AMOUNT')
            return;
        if (form.feeLines.length === 1)
            form.feeLines[0]!.amount = entry.amount;
    }, { immediate: true });
    watch([taskClassificationPolicy, taskQuery.data], ([classification]) => {
        if (!creating.value || !classification)
            return;
        if (classification.primaryCategory.control === 'FIXED_BY_TASK' && classification.primaryCategory.code)
            form.financeCategory = classification.primaryCategory.code;
        if (classification.secondaryCategory.control === 'FIXED_BY_TASK' && classification.secondaryCategory.code)
            form.financeSubcategory = classification.secondaryCategory.code;
        if (classification.secondaryCategory.control === 'FIXED_BY_PRIMARY_CATEGORY')
            form.financeSubcategory = classification.secondaryCategory.codeByPrimaryCategory?.[form.financeCategory] || '';
    }, { immediate: true });
    watch([paymentEntrustedChoice, registrationRelationshipTask, creating], ([entrusted, bondPayment, isCreating]) => {
        if (!isCreating || !bondPayment || entrusted === null || form.registrationEntrusted !== null)
            return;
        chooseBondRegistrationEntrusted(entrusted);
    }, { immediate: true });
    watch([paymentEntrustmentControl, isEditableForm], ([control, editable]) => {
        if (!editable || control.fixedValue === undefined || form.entrusted === control.fixedValue)
            return;
        if (form.entrusted === true) {
            form.paymentAccountReferenceId = '';
            form.paymentAccountName = '';
            form.paymentBankCard = '';
            form.paymentBankName = '';
        }
        form.entrusted = control.fixedValue;
    }, { immediate: true });
    watch([() => taskQuery.data.value?.taskType, isEditableForm, settlementCustomerOption, () => form.payeeType, settlementParticipant, record], ([taskType, editable, customerOption]) => {
        if (taskType !== 'TENDER_SETTLEMENT' || !editable)
            return;
        form.entrusted = false;
        if (form.payeeType !== 'UNIT') {
            if (record.value || payeeTypeManuallySelected.value) return;
            changePayeeType('UNIT', false);
        }
        const party = settlementParticipant.value;
        if (party && form.payeeCounterpartyObjectId && (form.payeeCounterpartyCategory !== 'CUSTOMER'
            || form.payeeCounterpartySubjectId !== party.financeSubjectId
            || party.counterpartyKind === 'CUSTOMER' && form.payeeCounterpartyObjectId !== party.counterpartyId)) {
            clearFinancePayeeAccount(form);
            clearFinancePayeeObject(form);
        }
        if (customerOption && (form.payeeCounterpartyObjectId !== customerOption.objectId || form.payeeName !== customerOption.name))
            selectFinanceUnitObject(form, customerOption);
    }, { immediate: true });
    watch([paymentRequiresInvoice, creating, bondPaymentTypeNeedsUpdate, isEditableForm, record], ([required, isCreating, typeChanged, editable]) => {
        if (required && (isCreating || typeChanged && editable) && form.invoiceMode === 'NO_INVOICE')
            form.invoiceMode = 'INVOICE_FIRST';
    }, { flush: 'post' });
    function paymentDetailsForUpdate(original: Record<string, unknown>, taskDeterminesCostCounterparty: boolean) {
        const details: Record<string, unknown> = {
            ...original,
            financeCategory: form.financeCategory,
            financeSubcategory: form.financeSubcategory,
            financeCategoryCode: form.financeCategory,
            financeSubcategoryCode: form.financeSubcategory,
            // “待确定”显式清空本笔委托值，避免沿用原单据的是/否。
            ...(typeof paymentEntrustedChoice.value === 'boolean' ? { entrusted: paymentEntrustedChoice.value } : { entrusted: null }),
            linkedTask: !form.departmentExpense,
            businessRemark: form.businessRemark,
            payeeBankCity: form.payeeBankCity,
            receiptRemark: form.receiptRemark,
            feeLines: form.feeLines.map(line => ({ ...line })),
        };
        if (taskDeterminesCostCounterparty) {
            // 旧草稿的往来快照不能作为新输入提交。实际收款账户由下方的 payee 字段保留。
            for (const key of ['counterpartySubjectId', 'counterpartyCategory', 'counterpartyObjectId',
                'counterpartyObjectName', 'counterpartyDepartmentId', 'principalSubjectId',
                'principalSubjectName', 'agentSubjectId', 'agentSubjectName'])
                delete details[key];
        }
        const costPlanChanged = (paymentMappingTaskContext.value?.taskContextCode === 'DIRECT_EXPENSE'
            || paymentMappingTaskType.value === 'EXPENSE_REIMBURSEMENT')
            && typeof original.relationshipMappingCode === 'string'
            && (original.relationshipMappingCode !== paymentMapping.value?.mappingCode
                || Number(record.value?.requestedAmount) !== Number(form.amount));
        if (bondPaymentTypeNeedsUpdate.value || costPlanChanged || singleBondPaymentTask.value
            && ((original.entrusted ?? null) !== paymentEntrustedChoice.value
                || Number(record.value?.requestedAmount) !== Number(form.amount))) {
            for (const key of ['relationshipInputVersion', 'relationshipMappingCode', 'relationshipMaterializeAt',
                'relationshipCashEventCreation', 'relationshipTaskCompletionGate', 'relationshipPlanRequestKey',
                'relationshipSelector', 'registrationRelationships', 'taskRelationshipRuleCode',
                'taskRelationshipRouteCode', 'taskResponsibilityPlan', 'financeRelationshipMappingCode'])
                delete details[key];
        }
        if (bondPaymentTypeNeedsUpdate.value) {
            details.paymentSchemaVersion = 4;
            details.feeLines = form.feeLines.map(line => ({
                ...line,
                caseId: line.caseId || record.value?.caseId,
                taskId: line.taskId || record.value?.taskId,
            }));
        }
        if (form.departmentExpense) {
            details.paymentSchemaVersion = 3;
            for (const key of ['sourceTaskId', 'projectId', 'caseId', 'taskId', 'relationshipInputVersion', 'relationshipMappingCode', 'registrationRelationships', 'taskResponsibilityPlan', 'paymentPlan', 'paymentPlanPrepared', 'allocations'])
                delete details[key];
            details.feeLines = form.feeLines.map(line => ({ remark: line.remark, amount: line.amount }));
        }
        applyFinancePayeeDetails(details, form);
        if (registrationRelationshipTask.value && typeof form.registrationEntrusted === 'boolean'
            && paymentMapping.value?.status === 'CONFIRMED') {
            details.relationshipInputVersion = 3;
            details.relationshipMappingCode = paymentMapping.value.mappingCode;
            details.entrusted = form.registrationEntrusted;
            details.registrationRelationships = buildBondRegistrationRelationships();
            details.paymentSubjectId = paymentAccountSubjectId.value;
        }
        const referenceId = form.paymentAccountReferenceId.trim();
        const selectedAccount = accountsQuery.data.value?.find((row: Awaited<ReturnType<typeof listInternalFinanceAccounts>>[number]) => row.accountReferenceId === referenceId);
        if (referenceId) {
            details.accountReferenceId = referenceId;
            details.paymentSubjectId = selectedAccount?.subjectId || paymentAccountSubjectId.value;
        }
        else {
            delete details.accountReferenceId;
            details.paymentSubjectId = paymentAccountSubjectId.value;
        }
        details.paymentAccountReferenceId = referenceId;
        details.paymentAccountName = form.paymentAccountName;
        details.paymentMaskedAccountNumber = form.paymentBankCard;
        details.paymentBankName = form.paymentBankName;
        return details;
    }
    const handledAccountShareErrors = new WeakSet<object>()
    let accountShareRecoveryToken = 0
    function accountShareGuidance(message: string, target: 'form' | 'confirmation') {
        return target === 'confirmation'
            ? `${message} 当前记录已进入收付确认，原账户快照不会被自动改写；如需变更账户，请按原退回修改流程办理。`
            : message
    }
    /** 仅账户共享撤销这一明确 403 才刷新当前 scope 的本方候选，并清掉不在新候选中的引用与快照。 */
    async function handleAccountShareRevoked(cause: unknown, target: 'form' | 'confirmation') {
        if (!isFinanceAccountShareRevokedError(cause)) return false
        const message = cause instanceof Error ? cause.message : '账户共享已撤销或范围已变化，请刷新账户列表并重新选择银行卡'
        busyError.value = message
        if (typeof cause === 'object' && cause) {
            if (handledAccountShareErrors.has(cause)) return true
            handledAccountShareErrors.add(cause)
        }
        const token = ++accountShareRecoveryToken
        const scope = internalIdentityFingerprint(internalIdentity.value)
        const subjectId = paymentAccountSubjectId.value
        const departmentId = authorizedDepartmentId.value
        const currentRecordId = recordId.value
        const currentActionMode = actionMode.value
        const currentRoute = route.fullPath
        try {
            await unref(accountsQuery.refetch)()
        }
        catch {
            // 保留原错误提示；候选刷新失败时不能清空现有输入。
        }
        if (token !== accountShareRecoveryToken
            || scope !== internalIdentityFingerprint(internalIdentity.value)
            || subjectId !== paymentAccountSubjectId.value
            || departmentId !== authorizedDepartmentId.value
            || currentRecordId !== recordId.value
            || currentActionMode !== actionMode.value
            || currentRoute !== route.fullPath
            || pageDisposed
            || accountsQuery.error.value)
            return true
        const activeIds = new Set((accountsQuery.data.value || [])
            .filter((row: Awaited<ReturnType<typeof listInternalFinanceAccounts>>[number]) => row.status === 'ACTIVE')
            .map((row: Awaited<ReturnType<typeof listInternalFinanceAccounts>>[number]) => row.accountReferenceId))
        if (target === 'form') {
            if (form.paymentAccountReferenceId && !activeIds.has(form.paymentAccountReferenceId)) {
                form.paymentAccountReferenceId = ''
                form.paymentAccountName = ''
                form.paymentBankCard = ''
                form.paymentBankName = ''
            }
        }
        else {
            if (confirmation.accountReferenceId && !activeIds.has(confirmation.accountReferenceId)) {
                confirmation.accountReferenceId = ''
                confirmation.accountName = ''
                confirmation.bankName = ''
                confirmation.maskedAccountNumber = ''
            }
            for (const line of extraBankLines.value) {
                if (line.accountSource !== 'OWN' || !line.accountReferenceId || activeIds.has(line.accountReferenceId))
                    continue
                line.accountReferenceId = ''
                line.accountName = ''
                line.bankName = ''
                line.maskedAccountNumber = ''
            }
        }
        busyError.value = accountShareGuidance(message, target)
        return true
    }
    let mutationPageEpoch = 0
    let pageDisposed = false
    const mutationPageIdentity = () => JSON.stringify([internalIdentityFingerprint(internalIdentity.value), authorizedDepartmentId.value, paymentAccountSubjectId.value, recordId.value, actionMode.value, route.fullPath])
    // 目录或记录回填的临时空字段不代表用户切换；会话、办理目标和路由才推进代次。
    watch(() => JSON.stringify([internalIdentityFingerprint(internalIdentity.value), businessContext.selectedDepartmentId, route.fullPath]), () => { mutationPageEpoch += 1 }, { flush: 'sync' })
    onBeforeUnmount(() => { pageDisposed = true })
    const mutationRequestScope = () => `${mutationPageEpoch}:${mutationPageIdentity()}`
    const mutation = useMutation(async (action: string) => {
        if (['create', 'update', 'submit'].includes(action))
            dictionaries.requireReady();
        if (['create', 'update', 'submit'].includes(action) && form.departmentExpense)
            dictionaries.requireDepartmentReady();
        else if (['create', 'update', 'submit'].includes(action))
            dictionaries.requirePaymentCategoriesReady();
        if (['create', 'update', 'submit'].includes(action) && !form.departmentExpense) {
            const codes = paymentClassificationCodes();
            const classificationIssue = financeTaskClassificationSubmissionBlock(taskClassificationPolicy.value, codes.primary, codes.secondary);
            if (classificationIssue)
                throw new Error(classificationIssue);
        }
        if (action === 'create') {
            if (!canCreatePaymentRequest.value) throw new Error('当前部门没有新增请款权限。');
            const departmentId = form.departmentId || (taskQuery.data.value?.departmentId) || '';
            const context = paymentContext.value;
            if (!form.subjectId && context?.subjectId && context.departmentId === departmentId)
                form.subjectId = context.subjectId;
            const subject = activeSubject.value;
            if (!subject || !departmentId)
                throw new Error('当前任务的核算主体或部门上下文尚未加载，请刷新后重试。');
            return savePaymentRequestDraft({
                form, task: taskQuery.data.value, taskId: taskId.value, departmentId, subject,
                hasFinanceSubcategories: financeSubcategories.value.length > 0,
                departmentExpense: form.departmentExpense,
                registrationRelationshipTask: registrationRelationshipTask.value,
                mappingConfirmed: paymentMapping.value?.status === 'CONFIRMED',
                relationshipMappingCode: paymentMapping.value?.mappingCode,
                accounts: accountsQuery.data.value,
                paymentAccountSubjectId: paymentAccountSubjectId.value, entrusted: paymentEntrustedChoice.value,
                draftId: draftId.value, buildRegistrationRelationships: buildBondRegistrationRelationships,
            }, { createInternalFinancePayment, getInternalFinanceRecord, updateInternalFinanceRecord });
        }
        const row = record.value || (draftId.value ? await getInternalFinanceRecord('PAYMENT', draftId.value) : undefined);
        if (!row)
            throw new Error('单据尚未加载。');
        if (recordId.value && action !== 'upload' && !modeAllowed.value)
            throw new Error(modePermissionMessage.value);
        if (recordId.value && action === 'upload' && !canUploadCurrentAttachment.value)
            throw new Error('当前模式不允许上传此类材料，或材料上传授权已变化。');
        if (recordId.value && action === 'update' && actionMode.value !== 'edit')
            throw new Error('请从“修改”入口保存申请内容。');
        if (action === 'update' && taskId.value && taskQuery.isFetching.value)
            throw new Error('来源二级任务正在加载，请稍后保存。');
        if (recordId.value && action === 'submit' && actionMode.value !== 'submit')
            throw new Error('请从“提交”入口提交申请。');
        if (action === 'submit' && taskId.value && !taskQuery.data.value)
            throw new Error('来源二级任务尚未读取成功，请刷新后提交。');
        if (action === 'submit' && bondPaymentTypeNeedsUpdate.value)
            throw new Error('任务办理类型已更正，请先打开“修改”更新本单后再提交。');
        if (action === 'submit' && persistedPaymentTaskContextIssue.value)
            throw new Error(persistedPaymentTaskContextIssue.value);
        if (recordId.value && action === 'approve' && actionMode.value !== 'approve')
            throw new Error('请从“部门审核”入口办理审核。');
        if (recordId.value && action === 'invoice-review' && actionMode.value !== 'invoice-review')
            throw new Error('请从“票据审核”入口办理票据审核。');
        if (recordId.value && action === 'return' && actionMode.value !== 'return')
            throw new Error('请从“退回补充”入口办理退回。');
        if (recordId.value && action === 'confirm' && actionMode.value !== ('payment-confirm'))
            throw new Error('请从资金确认入口登记实际收付。');
        if (action === 'update') {
            const singleTaskWithoutPreparedPlan = !form.departmentExpense && relatedTaskIds.value.length === 1
                && row.details.paymentPlanPrepared !== true && row.details.incomePlanPrepared !== true;
            if (paymentMappingTaskType.value === 'EXPENSE_REIMBURSEMENT' && (!expenseClaimsQuery.isSuccess.value || expenseClaimsQuery.isFetching.value))
                throw new Error('报销单尚未读取成功，请刷新后保存。');
            if (singleTaskWithoutPreparedPlan && form.financeCategory === 'MAIN_COST' && taskQuery.data.value?.taskType === 'GENERAL'
                && generalDefinitionQuery.data.value?.taskId !== taskId.value)
                throw new Error('来源二级任务的请款类型尚未读取，请稍后或刷新后再保存。');
            if (paymentMappingTaskType.value === 'TENDER_SETTLEMENT' && (settlementSnapshotQuery.isFetching.value || settlementSnapshotQuery.error.value || signedSettlementAmount.value === null || signedSettlementAmount.value <= 0))
                throw new Error('尚未核对到有效的结算退款金额，请刷新后保存。');
            if (taskQuery.data.value?.taskType === 'BOND_PAYMENT' && !canUsePersistedPaymentTaskContext.value
                && (taskRelationshipsQuery.isFetching.value || taskRelationshipsQuery.error.value || !singleBondPaymentTask.value))
                throw new Error('保证金/保函费办理类型尚未读取，请刷新后再保存。');
            const typeCode = bondPaymentTypeNeedsUpdate.value
                ? bondPrincipalTask.value ? 'BID_BOND' : 'PAYMENT_REQUEST'
                : row.typeCode;
            const taskDeterminesCounterparty = (typeCode === 'PAYMENT_REQUEST' || typeCode === 'BID_BOND')
                && Boolean(row.taskId || paymentMappingTaskIds.value.length);
            const taskContext = paymentMappingTaskContext.value;
            const taskDeterminesCostCounterparty = singleTaskWithoutPreparedPlan
                && (taskContext?.secondaryTaskType === 'EXPENSE_REIMBURSEMENT'
                    || taskContext?.secondaryTaskType === 'GENERAL'
                    && (taskContext.taskContextCode === 'DIRECT_EXPENSE' || taskContext.taskContextCode === 'BID_COST_PAYMENT'));
            const omitRegistrationCounterparty = taskDeterminesCounterparty || taskQuery.data.value?.taskType === 'BOND_PAYMENT'
                || taskContext?.taskContextCode === 'DIRECT_EXPENSE' || taskDeterminesCostCounterparty;
            const details = row.typeCode === 'BID_BOND_RETURN'
                ? { ...row.details, principalAmount: String(form.principalAmount), interestAmount: String(form.interestAmount) }
                : paymentDetailsForUpdate(row.details, taskDeterminesCostCounterparty);
            return updateInternalFinanceRecord('PAYMENT', row.id, row.version, {
                subjectId: row.subjectId, subjectName: row.subjectName, departmentId: row.departmentId,
                typeCode, invoiceMode: form.invoiceMode, sourceType: row.sourceType, sourceId: row.sourceId,
                projectId: row.projectId, caseId: row.caseId, taskId: row.taskId,
                counterpartyName: financePayeeDisplayName(form) || row.counterpartyName,
                counterpartySubjectId: omitRegistrationCounterparty ? undefined : form.payeeType === 'UNIT' ? form.payeeCounterpartySubjectId || null : null,
                amount: form.amount, pendingClaim: row.status === 'PENDING_CLAIM', details,
            });
        }
        if (action === 'submit')
            return submitInternalFinancePayment(row.id, row.version);
        if (action === 'approve')
            return approveInternalFinancePayment(row.id, row.version, true, decision.reason);
        if (action === 'return-income')
            return returnInternalFinanceIncome(row.id, row.version, decision.reason);
        if (action === 'invoice-review')
            return reviewInternalFinancePaymentInvoice(row.id, row.version, true, decision.reason);
        if (action === 'return') {
            if (!decision.reason.trim())
                throw new Error('请填写退回原因。');
            if (returnFrom.value === 'department-review')
                return approveInternalFinancePayment(row.id, row.version, false, decision.reason);
            if (returnFrom.value === 'invoice-review')
                return reviewInternalFinancePaymentInvoice(row.id, row.version, false, decision.reason);
            if (returnFrom.value === 'payment-return')
                return returnInternalFinancePayment(row.id, row.version, decision.reason);
            throw new Error('退回来源节点无效或授权已变化。');
        }
        if (action === 'upload') {
            if (!file.value)
                throw new Error('请选择凭证文件。');
            const uploaded = await uploadFinanceDocumentAttachment({
                kind: 'PAYMENT',
                recordId: row.id,
                recordVersion: row.version,
                file: file.value,
                purpose: attachmentTypeForMode.value === 'INVOICE' ? 'INVOICE' : 'PAYMENT_PROOF',
            });
            const version = uploaded.document.versions.find(item => item.id === uploaded.versionId);
            // 使用后端返回的真实单据版本，不再无条件 row.version + 1。
            return { attachmentId: uploaded.attachmentId, version: uploaded.businessVersion, sha256: version?.sha256 || '', filename: version?.filename || file.value.name };
        }
        if (action === 'external-complete') {
            if (actionMode.value !== 'external-complete')
                throw new Error(modePermissionMessage.value);
            if (onBehalfOfAccountIdRequired.value && (!delegatedApplicantConfirmed.value || !row.applicantAccountId))
                throw new Error('管理员代办时请确认原申请人。');
            return completeInternalDelegatedPayment(row.id, { version: row.version, completionKey: `delegated:${row.id}:${row.version}`, ...(onBehalfOfAccountIdRequired.value ? { onBehalfOfAccountId: row.applicantAccountId } : {}) });
        }
        if (action === 'confirm') {
            const issue = financeCashConfirmationIssue(confirmationInput.value);
            if (issue) throw new Error(issue);
            return confirmInternalFinancePayment(row.id, buildPaymentConfirmationInput({ row, confirmation, firstBankEvidenceIds: firstBankEvidenceIds.value, extraBankLines: extraBankLines.value, transferTotal: transferTotal.value, accounts: accountsQuery.data.value, accountsError: accountsQuery.error.value }));
        }
        throw new Error('不支持的财务操作。');
    }, {
        onMutate: mutationRequestScope,
        onSuccess: async (value, action, requestScope) => {
            if (pageDisposed || requestScope !== mutationRequestScope()) return;
            busyError.value = '';
            if (action === 'upload' && 'attachmentId' in value) {
                uploadedIds.value.push(value.attachmentId);
                if (actionMode.value === 'payment-confirm' && attachmentTypeForMode.value === 'PAYMENT_PROOF') {
                    firstBankEvidenceIds.value = [...new Set([...firstBankEvidenceIds.value, value.attachmentId])];
                }
                file.value = null;
                // 文件已上传，清掉“请选择材料”的校验状态，避免成功后仍显示缺文件。
                actionRequested.value = '';
                actionValidation.reset();
                // 文件柜命令绕过财务命令编排，重新读取单据以更新版本和凭证查询。
                await unref(recordQuery.refetch)();
                if (pageDisposed || requestScope !== mutationRequestScope()) return;
            }
            if (action === 'create' && 'id' in value) {
                // Keep the create form mounted until its upload and submit sequence finishes.
                draftId.value = value.id;
                editorDrafts.remove(localDraftKey.value, 'session');
            }
            if (recordId.value && (['submit', 'approve', 'return', 'invoice-review', 'confirm', 'external-complete'].includes(action)
                || action === 'update' && route.query.action === 'edit' && !createSubmitBusy.value))
                await closeRecordDialog();
            const successText: Record<string, string> = { update: '修改已保存', submit: '提交成功', approve: '审核通过', return: '已退回', 'invoice-review': '票据审核完成', confirm: '资金确认完成', 'external-complete': '委托完成已确认', upload: '附件上传成功' };
            if (!createSubmitBusy.value)
                ElMessage.success(successText[action] || '财务记录已保存');
        },
        onError: async (cause, action, requestScope) => {
            if (isBusinessUploadCancelled(cause)) return;
            if (createSubmitBusy.value || pageDisposed || requestScope !== mutationRequestScope()) return;
            if (action === 'update' && registrationFormRoot.value) {
                await showRegistrationError(cause, requestScope, requestedFeeLines.value);
                return;
            }
            busyError.value = cause instanceof Error ? cause.message : '操作失败，请刷新后重试。';
            void handleAccountShareRevoked(cause, actionMode.value === 'payment-confirm' ? 'confirmation' : 'form');
        },
    });
    const actionSubmitting = ref(false);
    async function act(action: string) {
        // 修改草稿也必须先保存单据，再用保存后的版本关联本次选择的附件。
        if (action === 'update' && file.value) {
            await createAndSubmit(false);
            return;
        }
        if (actionSubmitting.value || mutation.isLoading.value) return;
        actionSubmitting.value = true;
        const target = recordId.value, mode = actionMode.value, scope = validationScopeKey.value;
        const requestScope = mutationRequestScope();
        try {
            busyError.value = ''; actionRequested.value = action;
            if (action === 'update') {
                clearRegistrationError();
                requestedFeeLines.value = feeLineValues.value;
            }
            if (action === 'confirm' && confirmationResourceIssue.value || !await actionValidation.validate()) return;
            if (pageDisposed || requestScope !== mutationRequestScope() || target !== recordId.value || mode !== actionMode.value || scope !== validationScopeKey.value) return;
            await mutation.mutateAsync(action);
        } catch { /* mutation retains the original business error */ }
        finally { actionSubmitting.value = false; }
    }
    const deleteMutation = useMutation(async (row: InternalFinanceWorkflow) => {
        busyError.value = '';
        if (!hasRowAction(row, 'DELETE'))
            throw new Error('当前账号没有删除此请款登记的权限，请刷新列表后重试。');
        await deleteInternalFinancePayment(row.id, row.version);
        return row;
    }, {
        onSuccess: async (row) => {
            client.removeQueries([...props.flows.PAYMENT.prefix.value, 'record', row.id]);
            client.removeQueries(['internal', 'finance', 'payment-attachments', row.id]);
            ElMessage.success('请款登记已删除');
        },
        onError: (cause) => { busyError.value = cause instanceof Error ? cause.message : '删除失败，请刷新列表后重试。'; },
    });
    function removePaymentRecord(row: InternalFinanceWorkflow): void {
        if (deleteMutation.isLoading.value || !hasRowAction(row, 'DELETE'))
            return;
        void ElMessageBox.confirm(`确定删除请款登记“${recordNumberDisplay(row)}”吗？删除后将无法在请款列表中恢复。`, '删除请款登记', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }).then(() => deleteMutation.mutateAsync(row)).catch(() => undefined);
    }
    function applyFilters() {
        appliedKeyword.value = keyword.value.trim();
        appliedStatusFilter.value = statusFilter.value;
        appliedEntrustedFilter.value = entrustedFilter.value;
        page.value = 1;
    }
    function resetFilters() {
        keyword.value = '';
        statusFilter.value = 'ALL';
        entrustedFilter.value = 'ALL';
        applyFilters();
    }
    function exportFilteredPayments(): void { exportPaymentRows(filteredRows.value, { recordNumberDisplay, paymentCounterpartyDisplay, paymentTypeDisplay, caseDisplay, projectDisplay, taskDisplay, applicantDisplay }); }
    const { downloadPaymentAttachment, openPaymentDetailAttachment } = useBidPaymentAttachments({ recordId, attachments: paymentAttachments.data, error: busyError });
    const registrationIntent = ref<'draft' | 'submit'>('submit');
    function registrationIssues(submitting: boolean): FormFieldErrors {
        const errors: Record<string, string> = submitting || manualFinancePayeeAccount(form) || !financePayeeDisplayName(form) || !paymentRequestAccountComplete(form)
            ? financePayeeFieldErrors(form) : {};
        if (paymentPayeeBindingIssue.value)
            errors.payeeAccountReferenceId = paymentPayeeBindingIssue.value;
        if (!form.financeCategory) errors.financeCategory = '请选择一级财务科目';
        if (financeSubcategories.value.length && !form.financeSubcategory) errors.financeSubcategory = '请选择二级财务科目';
        if (!form.feeLines.length) errors.feeLines = '请添加费用明细';
        form.feeLines.forEach((line, index) => {
            if (submitting && !form.departmentExpense && !line.caseId) errors[`feeLines.${index}.caseId`] = '请选择一级任务';
            if (!form.departmentExpense && !line.taskId && (submitting || !taskId.value)) errors[`feeLines.${index}.taskId`] = '请选择财务二级任务';
            if ((!submitting || !paymentAmountLocked.value) && (!Number.isFinite(Number(line.amount)) || Number(line.amount) <= 0)) errors[`feeLines.${index}.amount`] = '款项金额须大于0';
        });
        if (!submitting) return errors;
        if (Math.abs(paymentRequestTotal(form.feeLines) - Number(form.amount || 0)) > 0.005) errors.feeLineTotal = '费用明细合计必须等于请款金额';
        if (!form.departmentExpense && paymentEntrustmentControl.value.visible && typeof paymentEntrustedChoice.value !== 'boolean') errors.entrusted = '请选择本笔是否委托';
        if (registrationRelationshipTask.value && form.registrationEntrusted === true) {
            if (!form.registrationTrustorChoice) errors.registrationTrustorChoice = '请选择委托方';
            if (!form.registrationTrusteeChoice) errors.registrationTrusteeChoice = '请选择受托方';
            else if (form.registrationTrustorChoice === form.registrationTrusteeChoice) errors.registrationTrusteeChoice = '委托方和受托方须不同';
        }
        const bankFields = ['paymentAccountName', 'paymentBankCard', 'paymentBankName'] as const;
        if (!form.paymentAccountReferenceId) {
            if (requiresPayerReference.value) {
                errors.paymentAccountReferenceId = delegatedReimbursement.value ? '请选择受托品牌已入档的对公付款账户' : '请选择本部门已入档的付款账户';
            } else if (bondPrincipalTask.value && form.registrationEntrusted === true || bankFields.some(key => form[key].trim())) {
                for (const key of bankFields) {
                    if (!form[key].trim()) errors[key] = '请选择已维护付款账号，或补齐手填付款账户资料';
                }
                const unchangedMaskedCard = /^\*{4}\d{4}$/.test(form.paymentBankCard) && form.paymentBankCard === storedPaymentBankCard.value;
                if (form.paymentBankCard && !unchangedMaskedCard && !/^\d{8,30}$/.test(form.paymentBankCard))
                    errors.paymentBankCard = '请填写 8–30 位数字的完整付款账号';
            }
        }
        if (paymentRequiresInvoice.value && form.invoiceMode === 'NO_INVOICE') errors.invoiceMode = '当前分类要求办理票据';
        if (form.invoiceMode === 'INVOICE_FIRST' && !file.value && !record.value?.attachmentIds?.length && !uploadedIds.value.length) errors.invoiceAttachments = '请上传发票或票据';
        return errors;
    }
    const registrationValidation = useFormSubmitValidation(() => registrationIssues(registrationIntent.value === 'submit'));

    const validationScopeKey = computed(() => `${props.flows.PAYMENT.authorizationKey.value}:${internalIdentityFingerprint(internalIdentity.value)}:${authorizedDepartmentId.value}`);
    const registrationFormRoot = registrationValidation.formRoot;
    const registrationError = ref('');
    const feeLineValues = computed(() => JSON.stringify(form.feeLines.map(line => [line.caseId, line.taskId, line.amount])));
    const requestedFeeLines = ref('');
    const amountError = ref<{ index: number; message: string; feeLines: string } | null>(null);
    const registrationFieldErrors = computed<FormFieldErrors>(() => {
        const issue = amountError.value;
        return issue && issue.feeLines === feeLineValues.value
            ? { ...registrationValidation.fieldErrors.value, [`feeLines.${issue.index}.amount`]: issue.message }
            : registrationValidation.fieldErrors.value;
    });
    watch(feeLineValues, () => { amountError.value = null; }, { flush: 'sync' });

    function clearRegistrationError() {
        amountError.value = null;
        registrationError.value = '';
    }

    async function showRegistrationError(cause: unknown, requestScope: string, submittedFeeLines: string) {
        if (isBusinessUploadCancelled(cause)) return;
        const message = cause instanceof Error ? cause.message : '请款办理失败，请稍后重试。';
        // 服务端额度校验针对单笔保证金任务；沿用接口原文和错误编号。
        if (form.feeLines.length === 1 && message.includes('保证金已支付及预占本金合计超过一级任务核定额度')) {
            if (submittedFeeLines !== feeLineValues.value) return;
            amountError.value = { index: 0, message, feeLines: submittedFeeLines };
            await focusFirstFormError(registrationFormRoot.value, '[data-validation-field="feeLines.0.amount"]');
            return;
        }
        if (isFinanceAccountShareRevokedError(cause)) {
            await handleAccountShareRevoked(cause, 'form');
            if (pageDisposed || requestScope !== mutationRequestScope()) return;
        }
        registrationError.value = busyError.value || message;
        busyError.value = '';
        await focusFirstFormError(registrationFormRoot.value, '[data-payment-registration-error]');
    }
    const actionRequested = ref('');
    const confirmationResourceIssue = computed(() => financeCashConfirmationResourceIssue(confirmationInput.value) || (paymentAttachments.isFetching.value || documentEvidence.isFetching.value ? '正在读取付款凭证，请稍候。' : paymentAttachments.error.value ? '付款凭证读取失败，请重新读取。' : documentEvidence.error.value ? '文件柜凭证读取失败，请重试。' : ''));
    const actionValidation = useFormSubmitValidation((): FormFieldErrors => {
        const errors: Record<string, string> = {};
        if (actionRequested.value === 'confirm') Object.assign(errors, financeCashConfirmationFieldErrors(confirmationInput.value));
        if (actionRequested.value === 'return' && !decision.reason.trim()) errors.reason = '请填写退回原因';
        if (actionRequested.value === 'external-complete') {
            if (onBehalfOfAccountIdRequired.value && !delegatedApplicantConfirmed.value) errors['completion.applicantConfirmed'] = '请确认代原申请人办理';
        }
        if (actionRequested.value === 'upload') {
            if (!file.value) errors['upload.file'] = '请选择需要上传的材料';
        }
        return errors;
    });
    const actionFormRoot = actionValidation.formRoot, actionFieldErrors = actionValidation.fieldErrors;
    watch([recordId, actionMode, validationScopeKey], () => { registrationValidation.reset(); clearRegistrationError(); actionValidation.reset(); actionRequested.value = ''; });
    async function createAndSubmit(submit = true, bindingOnly = false) {
        if (createSubmitBusy.value || mutation.isLoading.value)
            return;
        if (!recordId.value && !canCreatePaymentRequest.value)
            return;
        if (recordId.value && submit && (!isRecordEditMode.value || !record.value || !hasRowAction(record.value, 'SUBMIT'))) {
            registrationError.value = '当前账号无权从修改页面提交此记录，请刷新列表后重试。';
            await focusFirstFormError(registrationFormRoot.value, '[data-payment-registration-error]');
            return;
        }
        const selectedFile = bindingOnly ? null : file.value;
        const expectedBindings = bindingOnly ? pendingBindings.value : undefined;
        const target = recordId.value, mode = actionMode.value, scope = validationScopeKey.value;
        const requestScope = mutationRequestScope();
        const requireCurrent = () => {
            if (pageDisposed || requestScope !== mutationRequestScope() || target !== recordId.value || mode !== actionMode.value || scope !== validationScopeKey.value
                || expectedBindings && expectedBindings.some(binding => !bindingIsCurrent(binding)))
                throw new Error('办理页面或范围已变化，请在当前页面重新办理。');
        };
        createSubmitBusy.value = true;
        busyError.value = '';
        clearRegistrationError();
        const submittedFeeLines = feeLineValues.value;
        let focusMissingFields = false;
        try {
            registrationIntent.value = submit ? 'submit' : 'draft';
            if (!await registrationValidation.validate()) {
                focusMissingFields = true;
                return;
            }
            if (pageDisposed || requestScope !== mutationRequestScope() || target !== recordId.value || mode !== actionMode.value || scope !== validationScopeKey.value) return;
            if (!form.departmentExpense && paymentMappedAmountEntry.value?.inputMode === 'READ_ONLY') {
                if (taskRelationshipsQuery.isFetching.value || taskRelationshipsQuery.error.value)
                    throw new Error('来源任务财务信息尚未读取成功，请重新加载后保存。');
                if (paymentMappedAmountEntry.value.valueSource === 'APPROVED_SETTLEMENT_NET_AMOUNT'
                    && (settlementSnapshotQuery.isFetching.value || settlementSnapshotQuery.error.value))
                    throw new Error('已确认结算金额尚未读取成功，请重新加载后保存。');
                const amountBlock = financeMappingAmountEntrySubmissionBlock(paymentMappedAmountEntry.value);
                if (amountBlock)
                    throw new Error(amountBlock);
            }
            const savedDraft = record.value || (submit && draftId.value ? await getInternalFinanceRecord('PAYMENT', draftId.value) : undefined);
            if (submit) {
                if (!form.departmentExpense && persistedPaymentTaskContextIssue.value)
                    throw new Error(persistedPaymentTaskContextIssue.value);
                if (!form.departmentExpense && paymentMappingSubmissionBlock.value)
                    throw new Error(paymentMappingSubmissionBlock.value);
                validatePaymentAccountForSubmission();
            }
            if (submit && paymentRequiresInvoice.value && form.invoiceMode === 'NO_INVOICE')
                throw new Error('当前一级财务科目要求办理票据，不能选择“无需票据”。');
            if (selectedFile && form.invoiceMode !== 'INVOICE_FIRST')
                throw new Error('只有先票后款可以在提交前上传发票；先款后票请在实际付款后进入补充票据办理。');
            if (submit && form.invoiceMode === 'INVOICE_FIRST' && !selectedFile && !savedDraft?.attachmentIds?.length)
                throw new Error('先票后款请在提交前上传发票或票据。');
            if (submit) {
                if (!form.departmentExpense && paymentMappingTaskIds.value.length !== 1)
                    throw new Error('多个任务的收付款对象和方向尚未完成一致性核对，请先拆分登记。');
                if (!form.departmentExpense && taskId.value && (taskQuery.isFetching.value || taskQuery.error.value || !taskQuery.data.value))
                    throw new Error('请款二级任务尚未加载，请刷新后重试。');
                if (form.feeLines.some(line => !form.departmentExpense && !line.taskId || Number(line.amount) <= 0))
                    throw new Error('每条请款明细都必须关联财务二级任务并填写金额。');
                if (registrationRelationshipTask.value) {
                    if (typeof form.registrationEntrusted !== 'boolean')
                        throw new Error('提交保证金请款前，请明确选择本笔是否委托。');
                    form.registrationRelationships = buildBondRegistrationRelationships();
                }
                if (!form.financeCategory || !form.financeSubcategory)
                    throw new Error(!form.financeCategory ? '提交请款前请选择一级财务科目。' : '当前一级财务科目缺少可用的二级财务科目，请刷新字典或维护财务科目配置后重试。');
                const payeeMissing = financePayeeMissingItems(form);
                if (payeeMissing.length)
                    throw new Error(`提交前请补全收款账户信息：${payeeMissing.join('；')}`);
                const total = paymentRequestTotal(form.feeLines);
                if (Math.abs(total - Number(form.amount || 0)) > 0.005)
                    throw new Error('费用明细合计必须等于请款金额。');
            }
            // 保存和附件刷新可能重新回填表单；本次提交始终使用保存前已核对的方案。
            let relationshipSubmission: Omit<Parameters<typeof submitInternalFinanceRelationships>[2], 'version' | 'requestKey'> | undefined;
            if (submit && ['MATERIALIZE', 'FROM_SETTLEMENT_RESULT'].includes(paymentMapping.value?.relationshipPlan.mode || '')) {
                const mapping = paymentMapping.value;
                if (!mapping || mapping.registrationSubmissionPolicy !== 'ALLOW_CONFIRMED_PLAN' || mapping.relationshipPlan.materializeAt !== 'AFTER_RESPONSIBILITY_CONFIRMATION')
                    throw new Error('当前请款的往来建立时点待确认，暂时不能提交。');
                const relationships = registrationRelationshipTask.value
                    ? form.registrationRelationships
                    : buildMappedPaymentRelationships();
                relationshipSubmission = {
                    financeCategoryCode: String(form.financeCategory || 'BID_BOND'),
                    financeSubcategoryCode: String(form.financeSubcategory || ''),
                    taskFinanceTypeCode: mapping.selector.taskFinanceTypeCode,
                    taskFinanceSecondaryTypeCode: mapping.selector.taskFinanceSecondaryTypeCode,
                    secondaryTaskType: mapping.selector.secondaryTaskType,
                    entrusted: paymentEntrustedChoice.value === true,
                    amount: Number(form.amount),
                    mappingCode: mapping.mappingCode,
                    materializeAt: mapping.relationshipPlan.materializeAt,
                    cashEventCreation: mapping.cashPlan.eventCreation,
                    ...(mapping.formPolicy.taskFlow.completionGate === 'AFTER_RELATIONSHIP_PLAN_MATERIALIZATION'
                        ? { taskCompletionGate: 'AFTER_RELATIONSHIP_PLAN_MATERIALIZATION' as const }
                        : {}),
                    relationships: relationships.map(row => ({ ...row, amount: Number(row.amount), direction: row.direction })),
                };
            }
            const defaultWrite = bindingOnly ? undefined : await taskDefault.prepare();
            if (defaultWrite === false) return;
            requireCurrent();
            const saved = await saveFinanceRegistration<InternalFinanceWorkflow>({
                saveDraft: async () => {
                    requireCurrent();
                    const created = record.value && actions.value.has('EDIT') ? await mutation.mutateAsync('update') as InternalFinanceWorkflow
                        : await mutation.mutateAsync('create') as InternalFinanceWorkflow;
                    requireCurrent();
                    return getInternalFinanceRecord('PAYMENT', created.id);
                },
                files: selectedFile ? [selectedFile] : [],
                attachments: {
                    upload: async (row, attachment) => {
                        requireCurrent();
                        return uploadFinanceDocumentAttachment({
                            kind: 'PAYMENT',
                            recordId: row.id,
                            recordVersion: row.version,
                            file: attachment,
                            purpose: 'INVOICE',
                        });
                    },
                    reload: row => getInternalFinanceRecord('PAYMENT', row.id),
                },
                prepareSubmission: async (latest) => {
                    requireCurrent();
                    if (relationshipSubmission) {
                        const relationshipResponse = await submitInternalFinanceRelationships('PAYMENT', latest.id, {
                            ...relationshipSubmission,
                            version: latest.version,
                            requestKey: `relationship-plan:${latest.id}:${latest.version}`,
                        });
                        latest = relationshipResponse;
                    }
                    return latest;
                },
                submit: submit ? row => {
                    requireCurrent();
                    return submitInternalFinancePayment(row.id, row.version);
                } : undefined,
            });
            if (pageDisposed || requestScope !== mutationRequestScope()) return;
            if (expectedBindings) {
                requireCurrent();
                for (const binding of expectedBindings) {
                    const field = binding.role === 'payer' ? 'paymentAccountReferenceId' : 'payeeAccountReferenceId';
                    if (saved.details?.[field] !== binding.id) throw new Error('请款草稿未返回本次保存的银行卡，请重新绑定。');
                }
            }
            if (defaultWrite) {
                try {
                    await taskDefault.persist(defaultWrite);
                    ElMessage.success('已保存为本任务后续默认账户');
                } catch (cause) {
                    const reason = cause instanceof Error ? cause.message : '请重新核对任务资料。';
                    ElMessage.warning({ message: `本笔请款已${submit ? '提交' : '保存'}，任务默认账户未更新。${reason} 可在一级任务详情重新保存账户。`, duration: 0, showClose: true });
                }
                if (pageDisposed || requestScope !== mutationRequestScope()) return;
            }
            if (selectedFile)
                file.value = null;
            client.setQueryData([...flow.prefix.value, 'record', saved.id], saved);
            cancelNavigation.value = true;
            editorDrafts.remove(localDraftKey.value, 'session');
            if (submit) {
                await router.replace(base.value);
                ElMessage.success('请款提交成功');
            }
            else {
                if (recordId.value !== saved.id && !(bindingOnly && file.value)) await router.replace({ path: `${base.value}/${encodeURIComponent(saved.id)}`, query: { action: 'edit' } });
                ElMessage.success(bindingOnly ? '银行卡已绑定到本次请款' : '草稿已保存');
            }
            return saved;
        }
        catch (cause) {
            if (pageDisposed || requestScope !== mutationRequestScope()) return;
            await showRegistrationError(cause, requestScope, submittedFeeLines);
        }
        finally {
            createSubmitBusy.value = false;
            if (focusMissingFields) await focusFirstFormError(registrationFormRoot.value);
        }
    }
    type BindingTarget = { role: 'payer' | 'payee'; id: string; scope: string; tasks: string };
    const pendingBindings = ref<BindingTarget[]>([]);
    const bindingFailed = ref(false);
    const accountBindingSaving = ref(false);
    function currentBindingScope(role: BindingTarget['role']) {
        return role === 'payer' ? payerDirectoryScope.value : payeeDirectoryScope.value;
    }
    function bindingIsCurrent(target: BindingTarget) {
        return target.scope === currentBindingScope(target.role) && (!target.tasks || target.tasks === relatedTaskIds.value.join(','))
            && target.id === (target.role === 'payer' ? form.paymentAccountReferenceId : form.payeeAccountReferenceId);
    }
    function queueAccountBinding(role: BindingTarget['role'], id: string) {
        bindingFailed.value = false;
        pendingBindings.value = [...pendingBindings.value.filter(binding => binding.role !== role),
            { role, id, scope: currentBindingScope(role), tasks: relatedTaskIds.value.join(',') }];
        return '银行卡已保存并选中。';
    }
    const bindingDraftIssue = computed(() => {
        if (!pendingBindings.value.length) return '';
        if (!isEditableForm.value || !form.subjectId || !authorizedDepartmentId.value || taskQuery.isFetching.value
            || taskRelationshipsQuery.isFetching.value) return '正在读取请款资料';
        return Object.values(registrationIssues(false)).find(Boolean) || '';
    });
    const accountBindingNotice = computed(() => !pendingBindings.value.length ? ''
        : bindingFailed.value ? '银行卡已存入档案，请款绑定失败，请核对提示后重试。'
        : bindingDraftIssue.value ? `银行卡已选中，${bindingDraftIssue.value}。资料齐全后自动保存并绑定本次请款。`
        : '正在将银行卡绑定到本次请款。');
    const canRetryAccountBinding = computed(() => Boolean(pendingBindings.value.length && bindingFailed.value && !bindingDraftIssue.value && !createSubmitBusy.value));
    function retryAccountBinding() { bindingFailed.value = false; }
    watch(() => pendingBindings.value.filter(bindingIsCurrent), current => {
        if (current.length !== pendingBindings.value.length) pendingBindings.value = current;
        if (relatedTaskIds.value.length) {
            for (const binding of current) if (!binding.tasks) binding.tasks = relatedTaskIds.value.join(',');
        }
    });
    watch([pendingBindings, bindingDraftIssue, bindingFailed, createSubmitBusy, payeeCreationBusy, createPayerAccountMutation.isLoading], ([targets, issue, failed, busy, payeeBusy, payerBusy], _, onCleanup) => {
        if (!targets.length || issue || failed || busy || payeeBusy || payerBusy) return;
        const timer = setTimeout(async () => {
            if (pendingBindings.value !== targets || pageDisposed || createSubmitBusy.value || mutation.isLoading.value) return;
            accountBindingSaving.value = true;
            try {
                const saved = await createAndSubmit(false, true);
                if (pendingBindings.value !== targets) return;
                if (saved) pendingBindings.value = [];
                else bindingFailed.value = true;
            } finally {
                accountBindingSaving.value = false;
            }
        }, 450);
        onCleanup(() => clearTimeout(timer));
    });
    return {
        registrationFormRoot, registrationFieldErrors, registrationError, actionFormRoot, actionFieldErrors, confirmationResourceIssue, validationScopeKey,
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
        appliedEntrustedFilter,
        statusFilter,
        paymentStatusOptions,
        entrustedFilter,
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
        singleBondPaymentTask,
        paymentPartyMapping: paymentMapping,
        paymentPartyCases: computed(() => [...new Set([taskRelationshipsQuery.data.value, ...(feeLineClassificationContextQuery.data.value || [])]
            .filter(context => context && paymentMappingTaskIds.value.includes(context.taskId)).map(context => context?.caseId).filter((id): id is string => !!id))]),
        bondUsesOwnerFallback,
        bondPayeeDefaultIssue,
        bondActualPayee: computed(() => singleBondPaymentTask.value ? paymentMappedCashPlan.value?.payee?.name : undefined),
        saveTaskDefault: taskDefault.checked,
        canSaveTaskDefault: taskDefault.canSave,
        taskDefaultCandidate: taskDefault.candidate,
        bondPaymentTypeNeedsUpdate,
        bondPrincipalTask,
        taskQuery,
        openTaskChooser,
        clearFeeTask,
        removeFeeLine,
        paymentEntrustmentControl,
        projectCostPayment: computed(() => paymentMapping.value?.selector.taskFinanceTypeCode === 'DIRECT_EXPENSE'
            && paymentMapping.value.relationshipPlan.mode === 'MATERIALIZE'),
        paymentEntrustedChoice,
        paymentEntrustmentCanSelect,
        paymentDelegationParties,
        delegatedReimbursement,
        paymentPayeeBindingIssue,
        registrationRelationshipTask,
        caseOwnerParty,
        activeSubject,
        registrationRelationshipPrerequisiteError,
        isEditableForm,
        chooseBondRegistrationEntrusted,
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
        payeeManagementPath,
        originalApplicantPersonId,
        originalApplicantName,
        payeePersonsQuery,
        applicantPayees,
        payeeAccountsQuery,
        unitPayeeOptionsQuery,
        unitPayeeAccountsQuery,
        originalCommissionAccount,
        selectPayeeAccount,
        selectPersonalPayee,
        clearPayeeAccount,
        selectPayeeUnitObject,
        createPersonalPayee,
        payeeAccountCreate, payeeAccountCreateUnavailableReason, payeeUsesDepartmentAccount, payeeAccountScope,
        paymentAccountPanel,
        accountBindingNotice, canRetryAccountBinding, retryAccountBinding, accountBindingSaving,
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
        clearPayeeObject,
        editManualPayeeAccount,
        childTasksLoading,
        chooseCase,
        chooseChildTask,
        refreshTaskChooser,
        unresolvedChildTaskContextCount,
        obligationDetailVisible,
        selectedObligationId
    };
}
