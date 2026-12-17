import { api, writeApi } from '../http/client'

export interface InternalInvoiceLine { itemTypeCode: string; itemName: string; quantity?: number | null; unitPrice?: number | null; amount: number; taxRate?: number | null; taxAmount?: number | null }

export interface InternalInvoiceRecord {
  id: string; status: string; subjectId: string; subjectName: string; departmentId: string; tenderTaskId: string | null; subTaskId: string | null;
  applicantAccountId: string; counterpartyName: string; invoiceTypeCode: string; invoiceCategoryCode: string; invoiceModeCode: string;
  amount: number; taxAmount: number | null; totalAmount: number; issueDate: string | null; sourceType: string | null; sourceId: string | null;
  details: Record<string, unknown>; version: number; returnReason: string | null; financeEventId: string | null; lines: InternalInvoiceLine[]
}

export interface InternalInvoiceInput {
  subjectId: string; subjectName: string; departmentId: string; tenderTaskId?: string | null; subTaskId?: string | null;
  counterpartySubjectId?: string | null; counterpartyName: string; invoiceTypeCode: string; invoiceCategoryCode: string; invoiceModeCode: string;
  amount: number; taxAmount?: number | null; totalAmount: number; issueDate?: string | null; sourceType?: string | null; sourceId?: string | null;
  details?: Record<string, unknown>; lines: InternalInvoiceLine[]
}

export function listInternalFinanceInvoices(scope = 'MINE'): Promise<InternalInvoiceRecord[]> { return api(`/finance/invoices?scope=${encodeURIComponent(scope)}`) }

export function getInternalFinanceInvoice(id: string): Promise<InternalInvoiceRecord> { return api(`/finance/invoices/${encodeURIComponent(id)}`) }

export function createInternalFinanceInvoice(input: InternalInvoiceInput): Promise<InternalInvoiceRecord> { return writeApi('/finance/invoices', 'POST', input) }

export function updateInternalFinanceInvoice(id: string, version: number, input: InternalInvoiceInput): Promise<InternalInvoiceRecord> { return writeApi(`/finance/invoices/${encodeURIComponent(id)}`, 'PATCH', { version, invoice: input }) }

export function submitInternalFinanceInvoice(id: string, version: number): Promise<InternalInvoiceRecord> { return writeApi(`/finance/invoices/${encodeURIComponent(id)}/submit`, 'POST', { version }) }

export function decideInternalFinanceInvoice(id: string, version: number, stage: 'department' | 'finance', approved: boolean, reason?: string): Promise<InternalInvoiceRecord> { return writeApi(`/finance/invoices/${encodeURIComponent(id)}/${stage}-decision`, 'POST', { version, approved, reason: reason || null }) }

export function completeInternalFinanceInvoice(id: string, version: number, invoiceNumber: string, actualIssueDate: string): Promise<InternalInvoiceRecord> { return writeApi(`/finance/invoices/${encodeURIComponent(id)}/complete`, 'POST', { version, invoiceNumber, actualIssueDate }) }
