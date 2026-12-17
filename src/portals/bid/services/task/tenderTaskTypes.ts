import type { CaseEvaluation } from '../caseEvaluationApi'
import type { CaseFlow } from '../expenseClaimApi'
import type { GeneralTenderTaskDefinition } from '../generalTenderTaskApi'
import type { TaskFlow } from '../tenderSettlementApi'
import type { InternalCaseFinanceParticipant } from '../finance/directory'
import type { InternalTaskBondContext, InternalTaskFinanceRelationshipContext, InternalTaskFinanceState } from '../finance/types'

import type { CaseWorkingDetails } from './caseWorkingDetails'

export type TenderCaseSection = 'snapshot' | 'results' | 'evaluation' | 'flow' | 'financeParticipants' | 'creationOptions' | 'bondRefundCreation' | 'generation' | 'workingDetails'

export type TenderTaskSection = 'definition' | 'submissions' | 'approvals' | 'attachments' | 'flow' | 'financeConstraints' | 'finance' | 'financeRelationships' | 'legacyWorkPointParticipants' | 'bond'

export type TenderCaseAwardStatus = 'UNRECORDED' | 'AWARDED' | 'UNWON' | 'STOPPED'

export interface TenderCaseDetail {
  workingDetails?: CaseWorkingDetails | null
  projectId?: string | null
  primaryTaskId?: string | null
  caseInfo: InternalTenderCaseRow
  snapshot?: InternalTenderCaseSnapshotResponse
  results?: { facts: InternalTenderCaseResult[]; submissions: InternalTenderCaseResultRevision[] }
  evaluation?: CaseEvaluation
  flow?: CaseFlow
  financeParticipants?: InternalCaseFinanceParticipant[]
  creationOptions?: InternalCaseTaskCreationOptions
  bondRefundCreation?: InternalBondRefundCreation
  generation?: string[]
  allowedActions: string[]
}

export interface InternalBondRefundCreation {
  blockedReason?: string | null
  candidates: Array<{ paymentEventId: string; paidAt: string; outstandingPrincipal: number }>
}

export interface NoCollectionSubmission {
  submissionId: string
  taskVersion: number
  reason: string
  actorAccountId: string
  occurredAt: string
  decision: 'NO_COLLECTION_APPROVED' | 'NO_COLLECTION_RETURNED' | null
}

export interface TenderTaskDetail {
  task: InternalTenderWorkTaskRow
  definition?: { general: GeneralTenderTaskDefinition | null; bond: { taskId: string; financeRequirement: string; allowedPaymentMethod: string } | null }
  submissions?: { documents: InternalTenderTaskDeliverable[]; openingResults: InternalTenderCaseResultRevision[]; noCollection?: NoCollectionSubmission[] }
  approvals?: InternalTenderTaskApproval[]
  attachments?: InternalTenderTaskAttachment[]
  flow?: TaskFlow
  financeConstraints?: import('../tenderSettlementApi').TaskQuota | null
  finance?: InternalTaskFinanceState
  financeRelationships?: InternalTaskFinanceRelationshipContext
  bond?: InternalTaskBondContext
  legacyWorkPointParticipants?: Array<{ personId: string; displayName: string; approvedDeliverableId: string }>
  allowedActions: string[]
}

export interface TenderActivity {
  activityId: string; eventType: string; occurredAt: string; actorAccountId: string
  requestId: string; detail: string | null; sequence: number | null
}

export interface InternalTenderCaseCreationInput {
  /** 单次创建意图的稳定请求键；网络重试复用，成功后新意图重新生成。 */
  requestKey: string
  entrustmentId: string
  templateId: string
  responsibleAccountId: string
  tenderTypeCode: string
  tenderFormCode: string
  registrationCompanyName: string
  registrationCompanySubjectId: string
  plannedWorkPoints: number
  bidPersonAccountIds: string[]
  bondPaymentRouteCode?: 'DEPARTMENT_PAYS' | 'AGENT_PAYS' | null
  commissionCollectionRouteCode?: 'CUSTOMER_DIRECT' | 'AGENT_COLLECTS' | null
  bondEntrustmentStatus?: 'ENTRUSTED' | 'NOT_ENTRUSTED' | 'UNRECORDED' | 'CONFLICT' | null
}

/** 项目建档待办 DTO，与受保护的 tender filing-task GET API 对齐。 */
export interface InternalProjectFilingTask {
  id: string
  code: string
  entrustmentId: string
  candidateProjectId: string | null
  finalProjectId: string | null
  status: string
  supplementReason: string | null
  handlerId: string | null
  version: number
  createdAt: string
  updatedAt: string
  allowedActions?: string[]
}

export interface InternalTenderReadParams {
  page: number
  pageSize: number
  status?: string
  /** 精确限定一个已授权案卷；由后端再次执行权限范围校验。 */
  caseId?: string
  /** 任务管理查询可选的执行人筛选。 */
  executorAccountId?: string
  /** 任务管理查询可选的分配状态筛选：ASSIGNED/UNASSIGNED。 */
  assignmentStatus?: string
}

export interface InternalTenderCaseFilters {
  keyword?: string
  dateField?: 'CREATED_AT' | 'OPENING_DEADLINE'
  dateFrom?: string
  dateTo?: string
  openingResultSubmittedFrom?: string
  openingResultSubmittedTo?: string
  companyIds?: readonly string[]
  responsiblePersonIds?: readonly string[]
  tenderFormCodes?: readonly string[]
  tenderTypeCodes?: readonly string[]
  awardStatus?: TenderCaseAwardStatus
}

export interface InternalTenderCaseReadParams extends InternalTenderReadParams, InternalTenderCaseFilters {}
export type TenderCaseSearchOptionField = 'REGISTRATION_COMPANY' | 'RESPONSIBLE_PERSON'

/** R2 案卷列表 DTO，与 TenderCaseTaskQuery.CaseOverview 对齐。 */
export interface InternalTenderCaseOverview {
  caseId: string
  caseCode: string
  projectName: string
  caseName: string | null
  tenderTypeCode: string | null
  tenderFormCode: string | null
  registrationCompanyName: string | null
  plannedWorkPoints: number | null
  responsibleAccountId: string
  responsibleDisplayName: string | null
  departmentId: string
  status: string
  awardStatus?: TenderCaseAwardStatus | null
  version: number
  allowedActions?: string[]
  totalTasks: number
  completedTasks: number
  inProgressTasks: number
  notStartedTasks: number
  blockedTasks: number
  requiredOutstanding: number
  nearestDeadline: string | null
  nearestDeadlineTaskId: string | null
  nearestDeadlineTaskName: string | null
  overallCompletionPercent: number
}

/** R2 任务列表 DTO；显示名来自后端按授权范围生成的投影。 */
export interface InternalTenderTaskOverview {
  /** 服务端提供时按固定流程适用性展示；缺失时不自行推断。 */
  applicability?: string
  allowedActions?: string[]
  assignmentPending?: boolean
  taskId: string
  taskCode: string
  caseId: string
  /** 案卷只读投影，来源于任务所属一级案卷。 */
  caseCode?: string | null
  caseName?: string | null
  projectName?: string | null
  taskName: string
  taskType: string
  responsibleAccountId: string
  responsibleDisplayName: string | null
  executorAccountId: string | null
  executorDisplayName: string | null
  departmentId: string
  status: string
  version: number
  requiredTask: boolean
  plannedStartAt: string | null
  plannedEndAt: string | null
  actualCompletedAt: string | null
  blocked: boolean
  deleted?: boolean
}

export interface InternalTenderCaseRow {
  caseId: string
  responsibleAccountId: string
  departmentId: string
  status: string
  version: number
  caseCode: string
  projectName: string
  caseName?: string | null
  responsibleDisplayName: string | null
}

export interface InternalTenderCaseSnapshot {
  caseId: string
  entrustmentId: string
  submissionId: string
  submissionVersion: number
  projectId: string | null
  projectNameSnapshot: string
  declaredProjectName: string
  departmentId: string
  businessCategoryCode: string | null
  engineeringTypeCode: string | null
  projectLocation: string
  projectAmountSource: number | null
  projectAmountSourceUnit: string | null
  projectAmountYuan: number | null
  registrationDeadline: string | null
  bondDeadline: string | null
  openingDeadline: string | null
  bondTypeCode: string | null
  bondAmount: number | null
  bondAmountUnit: string | null
  registrationFeeRequired: boolean | null
  registrationFee: number | null
  supervisorNoActiveProjectRequired: boolean | null
  registrationCompanyName: string
  caseName: string
  createdAt: string
  bidPersonAccountId: string | null
  tenderTypeCode: string
  tenderFormCode: string
  plannedWorkPoints: number
}

export interface InternalTenderCaseSnapshotResponse {
  snapshot: InternalTenderCaseSnapshot
  bidPeople: string[]
  counterparties: Array<{ role: string; partyName: string; contactName: string | null; contactDetail: string | null; customerId?: string | null; contactId?: string | null; financeSubjectId?: string | null }>
  qualifications: Array<{ sequenceNo: number; code: string; name: string; levelCode: string }>
  costEstimates: Array<{ sequenceNo: number; engineeringScopeCode: string | null; costDefinitionCode: string | null; amountSource: number | null; amountSourceUnit: string; amountYuan: number | null }>
}

/** R2 案卷任务和任务详情 DTO，与 TenderCaseTaskQuery.WorkTaskRow 对齐。 */
export interface InternalTenderWorkTaskRow {
  allowedActions?: string[]
  assignmentPending?: boolean
  taskId: string
  taskCode: string
  caseId: string
  caseCode: string | null
  caseName: string | null
  projectName: string | null
  taskName: string
  taskType: string
  primaryResponsibleAccountId: string
  responsibleDisplayName: string | null
  executorAccountId: string | null
  executorDisplayName: string | null
  reviewerAccountId: string | null
  departmentId: string
  status: string
  version: number
  requiredTask: boolean
  plannedStartAt: string | null
  plannedEndAt: string | null
  actualCompletedAt: string | null
  blocked: boolean
  caseStatus?: string
  deleted?: boolean
  /** 固定流程适用性：APPLICABLE / NOT_APPLICABLE（已跳过）/ UNDETERMINED。 */
  applicability?: string
}

export interface InternalTaskCreationOption {
  taskType: string
  taskName: string
  defaultInstanceCount: number
  existingDefaultInstanceCount: number
  additionalInstanceCount: number
  creationSource: 'MANUAL' | 'EVENT'
  requiredTaskPolicy: string
  applicabilityRule: string
}

export interface InternalCaseTaskCreationOptions {
  templateVersionId: string
  options: InternalTaskCreationOption[]
}

export interface InternalTenderCaseResult {
  resultId: string
  resultType: string
  resultVersion: number
  resultSummary: string
  occurredAt: string
  actorAccountId: string
  requestId: string
}

export interface InternalTenderCaseResultRevision {
  resultId: string
  resultVersion: number
  taskId: string
  awarded: boolean
  winningCompanyName: string | null
  awardAmount: number | null
  awardAmountText: string | null
  resultNote: string | null
  implementationDepartmentId: string | null
  supervisionDirector: string | null
  proposedSupervisors: string | null
  handoverInfo: string | null
  performanceBondPaid: boolean | null
  awardNoticeAttachmentId: string | null
  /** 文件柜固定版本；有值时按该版本下载，不再走旧附件 content 端点。 */
  awardNoticeDocumentVersionId?: string | null
  submittedByAccountId: string
  submittedAt: string
  reviewDecision: string | null
  reviewOpinion: string | null
  reviewerAccountId: string | null
  reviewedAt: string | null
}

export interface InternalTenderCaseHistoryRow {
  auditEventId: string
  eventType: string
  occurredAt: string
  actorAccountId: string
  requestId: string
  detail: string | null
}

export interface InternalTenderTaskHistoryRow {
  historyId: string
  taskId: string
  eventType: string
  occurredAt: string
  actorAccountId: string
  requestId: string
  detail: string | null
}

export interface InternalTenderTaskDeliverable {
  deliverableId: string
  taskId: string
  deliverableName: string
  submittedByAccountId: string
  submittedAt: string
  status: string
  version: number
}

export interface InternalTenderTaskApproval {
  approvalId: string
  businessType: string
  businessId: string
  status: string
  version: number
  createdAt: string
  updatedAt: string
}

export interface InternalTenderTaskAttachment {
  attachmentId: string
  businessType: string
  businessId: string
  originalFilename: string
  sha256: string
  version: number
  uploadedAt: string
  byteLength?: number
  mediaType?: string
  /** 缺少固定版本的历史记录不提供下载。 */
  documentId?: string | null
  documentVersionId?: string | null
  contentUrl?: string | null
}
