import { normalizeConditions } from './conditions'
import { isRange, type SearchField, type SearchState } from './types'

export interface SearchPagination {
  defaultPageSize: number
  pageSizes: readonly number[]
}

export function defaultSearchState(fields: readonly SearchField[], pagination: SearchPagination): SearchState {
  const defaults = Object.fromEntries(fields.map(field => [field.key, field.defaultValue]))
  return { conditions: normalizeConditions(fields, defaults, true).conditions, page: 1, pageSize: pagination.defaultPageSize }
}

export function serializeSearchState(state: SearchState): string {
  return JSON.stringify({ v: 1, ...state })
}

export function restoreSearchState(fields: readonly SearchField[], pagination: SearchPagination, token: string): SearchState {
  const defaults = defaultSearchState(fields, pagination)
  try {
    const input = JSON.parse(token)
    if (!input || input.v !== 1 || !isRange(input.conditions)) return defaults
    const { conditions, errors } = normalizeConditions(fields, input.conditions, true)
    const pageSize = pagination.pageSizes.includes(input.pageSize) ? input.pageSize : defaults.pageSize
    const discarded = Object.keys(errors).length > 0 || Object.keys(input.conditions).some(key =>
      JSON.stringify(input.conditions[key]) !== JSON.stringify(conditions[key]))
    const page = Number.isInteger(input.page) && input.page > 0 && input.page <= 2147483647 && !discarded && pageSize === input.pageSize
      ? input.page
      : 1
    return { conditions, page, pageSize }
  } catch {
    return defaults
  }
}
