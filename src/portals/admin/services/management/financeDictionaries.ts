import { readFinanceManagementAudit } from './financeAudit'
import { request } from './configuration'
const base = '/api/internal/admin/finance/dictionaries'
export interface FinanceDictionaryType { code: string; name: string; group: string; extensible: boolean; parentType: string | null }
export interface FinanceDictionaryItem { type: string; code: string; name: string; status: string; sortOrder: number; parentCode: string | null; legacyValue: string | null; historical: boolean; version: number }
export interface FinanceDictionaryChange { type: string; code: string; name: string; parentCode: string | null; status: string; sortOrder: number; expectedVersion: number | null; reason: string }
export interface FinanceDictionaryExport { filename: string; sql: string; changes: FinanceDictionaryChange[] }
export interface FinanceDictionaryAudit { version: string; type: string; code: string; reason: string; before: string | null; after: string; occurredAt: string }
export const financeDictionaryApi = {
  list: () => request<{ types: FinanceDictionaryType[]; items: FinanceDictionaryItem[] }>(base),
  references: (type: string, code: string) => request<{ table: string; field: string; rows: number }[]>(`/api/internal/admin/finance/dictionary-references?type=${encodeURIComponent(type)}&code=${encodeURIComponent(code)}`),
  audit: () => readFinanceManagementAudit<FinanceDictionaryAudit>('FINANCE_DICTIONARY', 'dictionary'),
}
