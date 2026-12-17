export type PortalKey = 'bid' | 'admin' | 'brand'
export type Role = 'supervisor' | 'employee' | 'finance' | 'archivist' | 'administrator' | 'brandFinance'
export type Scenario = 'normal' | 'empty' | 'loading' | 'error' | 'forbidden'
export type EntrustmentStatus = '草稿' | '待审核' | '退回补充' | '已接受' | '已驳回' | '历史报备'
export interface Attachment { id: string; name: string; size: number; uploadedBy: string; uploadedAt: string }
export interface Qualification { name: string; level: string }
export interface CostItem { scope: string; definition: string; amount: number | null }
export interface AuditItem { label: string; actor: string; at: string; note: string }
export interface Project { id: string; code?: string; name: string; location: string; type: string; businessCategoryCode?: string | null; engineeringTypeCode?: string | null; status?: string; archived?: boolean; active: boolean }
export interface Entrustment {
  historical?: boolean; legacyValues?: Record<string,string>;
  id: string; code: string; status: EntrustmentStatus; version: number;
  client: string; phone: string; businessContact: string; department: string;
  clientCustomerId?: string | null; clientContactId?: string | null; clientContactName?: string;
  entrustmentName: string; projectId: string; projectName: string;
  businessType: string; location: string; registrationUrl: string;
  registrationDeadline: string; questionDeadline: string; bondDeadline: string; openingDeadline: string;
  bondAccountPartyKind?: 'OWNER' | 'CUSTOMER' | 'AGENT'; bondAccountPartyId?: string; bondAccountReferenceId?: string; bondAccountPartyName?: string
  bondAccountName?: string; bondAccountCity?: string; bondBankName?: string; bondBankNumber?: string; bondReceiptRemark?: string
  engineeringType: string; targetAmount: number | null; bondType: string; bondAmount: number | null;
  registrationFeeRequired: boolean | null; registrationFee: number | null; directorFree: boolean | null;
  ownerName: string; ownerContact: string; ownerPhone: string; agencyName: string; agencyContact: string; agencyPhone: string;
  ownerCustomerId?: string | null; ownerContactId?: string | null; agencyCustomerId?: string | null; agencyContactId?: string | null; agencyFinanceSubjectId?: string | null;
  tenderAgentName: string; tenderAgentContact: string; tenderAgentPhone: string;
  tenderAgentOwnerId?: string | null; tenderAgentContactId?: string | null;
  paymentMethod: string;
  qualifications: Qualification[]; costs: CostItem[]; attachments: Attachment[];
  submitter: string; source: '内部代填' | '客户提交'; createdAt: string; updatedAt: string; history: AuditItem[];
  filingStatus: '无需建档' | '待建档' | '未判定'; tenderId: string;
}
export interface Subtask {
  id: string; name: string; kind: string; assignee: string; start: string; end: string;
  status: '已完成' | '进行中' | '待确认' | '未开始' | '前置阻塞' | '规则待确认';
  required: boolean; dependency: string; note: string; attachments: Attachment[];
}
export interface FinanceRecord { id: string; type: string; amount: number; actualCompany: string; applicant: string; status: string; date: string; taskId: string }
export interface Tender {
  id: string; code: string; name: string; entrustmentId: string; projectId: string;
  client: string; manager: string; company: string; openingDeadline: string; location: string;
  tasks: Subtask[]; finance: FinanceRecord[]; history: AuditItem[];
}
export interface Workspace { schemaVersion: 1; entrustments: Entrustment[]; projects: Project[]; tenders: Tender[]; paymentRequests?: import('./types/payment').Payment[]; incomeRegistrations?: import('./types/income').Income[] }
