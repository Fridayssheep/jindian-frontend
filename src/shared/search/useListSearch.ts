import { computed, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { normalizeConditions, searchParams } from './conditions'
import { defaultSearchState, restoreSearchState, serializeSearchState, type SearchPagination } from './searchState'
import type { SearchField, SearchState, SearchValue, SearchValues } from './types'

export interface SearchPersistence {
  read: () => string | null
  write: (token: string | null) => void
  active?: () => boolean
}

export function useListSearch(options: {
  fields: MaybeRefOrGetter<readonly SearchField[]>
  pagination: SearchPagination
  state?: Ref<SearchState | null>
  persistence?: SearchPersistence
}) {
  const { pagination, persistence } = options
  const fields = computed(() => toValue(options.fields))
  const defaults = computed(() => defaultSearchState(fields.value, pagination))
  const saved = options.state ?? ref<SearchState | null>(null)
  const state = computed(() => saved.value ?? defaults.value)
  const draft = ref<SearchValues>({})
  const errors = ref<Record<string, string>>({})

  function restore(token: string | null) {
    saved.value = token === null ? defaults.value : restoreSearchState(fields.value, pagination, token)
  }

  const initial = persistence?.read() ?? null
  if (initial !== null) restore(initial)

  watch(() => state.value.conditions, conditions => {
    draft.value = { ...conditions }
    errors.value = {}
  }, { immediate: true, flush: 'sync' })

  const stateToken = () => {
    const token = serializeSearchState(state.value)
    return token === serializeSearchState(defaults.value) ? null : token
  }
  const persist = () => {
    if (persistence && persistence.active?.() !== false) persistence.write(stateToken())
  }

  if (persistence) {
    if (initial !== stateToken()) persist()
    watch(persistence.read, token => {
      if (persistence.active?.() !== false && token !== stateToken()) {
        restore(token)
        if (token !== stateToken()) persist()
      }
    })
    watch(saved, value => { if (value === null) persist() }, { flush: 'sync' })
  }

  watch(fields, current => {
    const normalized = normalizeConditions(current, state.value.conditions, true).conditions
    if (JSON.stringify(normalized) !== JSON.stringify(state.value.conditions)) {
      const edited = { ...draft.value }
      saved.value = { ...state.value, conditions: normalized, page: 1 }
      draft.value = normalizeConditions(current, edited, true).conditions
      persist()
    }
  })

  function edit(key: string, value: SearchValue | undefined) {
    const field = fields.value.find(item => item.key === key)
    if (field?.applyOnChange) {
      const { conditions, errors: fieldErrors } = normalizeConditions([field], { [key]: value })
      const error = fieldErrors[key]
      if (!error) {
        commitField(key, conditions[key])
        return
      }
      draft.value = { ...draft.value, [key]: value }
      errors.value = { ...errors.value, [key]: error }
      return
    }
    draft.value = { ...draft.value, [key]: value }
    delete errors.value[key]
  }

  function apply(): 'invalid' | 'changed' | 'unchanged' {
    const result = normalizeConditions(fields.value, draft.value)
    errors.value = result.errors
    if (Object.keys(result.errors).length) return 'invalid'
    const next = { ...state.value, conditions: result.conditions, page: 1 }
    const changed = serializeSearchState(next) !== serializeSearchState(state.value)
    saved.value = next
    persist()
    return changed ? 'changed' : 'unchanged'
  }

  function commitField(key: string, value: SearchValue | undefined) {
    const conditions = Object.fromEntries(fields.value.flatMap(field => {
      const entry = field.key === key ? value : state.value.conditions[field.key]
      return entry === undefined ? [] : [[field.key, entry] as const]
    }))
    const edited = { ...draft.value }
    const previousErrors = { ...errors.value }
    if (value === undefined) delete edited[key]
    else edited[key] = value
    delete previousErrors[key]
    saved.value = { ...state.value, conditions, page: 1 }
    draft.value = edited
    errors.value = previousErrors
    persist()
  }

  function clear(key: string) {
    commitField(key, undefined)
  }

  function reset() {
    saved.value = defaultSearchState(fields.value, pagination)
    persist()
  }

  const page = computed({
    get: () => state.value.page,
    set: page => {
      if (!Number.isInteger(page) || page < 1 || page === state.value.page) return
      saved.value = { ...state.value, page }
      persist()
    },
  })
  const pageSize = computed({
    get: () => state.value.pageSize,
    set: pageSize => {
      if (!pagination.pageSizes.includes(pageSize) || pageSize === state.value.pageSize) return
      saved.value = { ...state.value, pageSize, page: 1 }
      persist()
    },
  })

  return {
    page, pageSize, draft, errors, applied: computed(() => state.value.conditions),
    params: computed(() => searchParams(fields.value, state.value.conditions)),
    edit, apply, clear, reset,
  }
}
