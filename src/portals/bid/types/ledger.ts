export interface LedgerAllocation {
  taskId: string; task: string; project: string; secondaryTask: string; cents: number
}
export interface LedgerFlow {
  id: string; entityId: string; kind: '请款' | '收款'; applicantId: string; applicant: string;
  date: string; cents: number; confirmedCents: number | null; confirmedAt: string;
  payer: string; receiver: string; category: string; status: string;
  allocations: LedgerAllocation[]; history: { time: string; actor: string; action: string; note: string }[];
  evidence: string[]; note: string; sourcePath: string
}
export interface LedgerEntry {
  id: string; flowId: string; entityId: string; direction: '应收款' | '应付款';
  counterparty: string; origin: string; payer: string; receiver: string;
  cents: number; writtenOffCents: number | null; date: string; category: string;
  allocations: LedgerAllocation[]; settlements: { id: string; date: string; cents: number; note: string }[]
}
export interface LedgerData { flows: LedgerFlow[]; entries: LedgerEntry[] }
export interface LedgerFilters {
  keyword: string; kind: string; applicant: string; dates: string[]; payer: string; receiver: string;
  project: string; task: string; status: string; category: string; counterparty: string; direction: string; writeoff: string
}
export const emptyLedgerFilters = (): LedgerFilters => ({
  keyword: '', kind: '', applicant: '', dates: [], payer: '', receiver: '', project: '', task: '',
  status: '', category: '', counterparty: '', direction: '', writeoff: ''
})
