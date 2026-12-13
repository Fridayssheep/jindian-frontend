export type SearchScalar = string | number | boolean
export type SearchRange = { from?: string | number; to?: string | number; mode?: string }
export type SearchValue = SearchScalar | readonly SearchScalar[] | SearchRange
export type SearchValues = Record<string, SearchValue | undefined>
export type SearchParams = Record<string, SearchScalar | readonly SearchScalar[] | undefined>

export interface SearchState {
  conditions: SearchValues
  page: number
  pageSize: number
}

export interface SearchOption {
  value: SearchScalar
  label: string
  detail?: string
}

export interface SearchOptionSource {
  scopeKey?: string
  load: (input: { keyword: string; page: number; pageSize: number; signal?: AbortSignal }) =>
    Promise<{ items: SearchOption[]; total: number }>
  resolve: (values: SearchScalar[], signal?: AbortSignal) => Promise<SearchOption[]>
  pageSize?: number
}

interface FieldBase {
  key: string
  label: string
  order?: number
  advanced?: boolean
  clearable?: boolean
  disabled?: boolean
  applyOnChange?: boolean
  defaultValue?: SearchValue
  placeholder?: string
  query?: string | ((value: SearchValue) => SearchParams)
  normalize?: (value: SearchValue) => SearchValue | undefined
  validate?: (value: SearchValue) => string | undefined
  format?: (value: SearchValue) => string
}

export type SearchField =
  | (FieldBase & { type: 'text'; maxLength?: number })
  | (FieldBase & { type: 'select' | 'boolean'; multiple?: boolean; filterable?: boolean; options?: readonly SearchOption[]; optionsReady?: boolean; maxSelections?: number; retryOptions?: () => void })
  | (FieldBase & { type: 'entity'; multiple?: boolean; source: SearchOptionSource; maxSelections?: number })
  | (FieldBase & { type: 'date' | 'datetime' })
  | (FieldBase & { type: 'date-range' | 'datetime-range'; modes?: readonly SearchOption[]; defaultMode?: string })
  | (FieldBase & { type: 'number-range'; min?: number; max?: number; precision?: number })
  | (FieldBase & { type: 'custom' })

export const booleanOptions: readonly SearchOption[] = [
  { value: true, label: '是' },
  { value: false, label: '否' },
]

export function isRange(value: unknown): value is SearchRange {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isScalar(value: unknown): value is SearchScalar {
  return typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))
}

export function selectedValues(value: unknown): SearchScalar[] {
  return (Array.isArray(value) ? value : [value]).filter(isScalar).filter(item => item !== '')
}
