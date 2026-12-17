import { computed, unref } from 'vue'
import { statusOptions } from '../../../../shared/labels/statusCatalog'
import { isRange, type SearchField, type SearchOption, type SearchOptionSource, type SearchPagination, type SearchValue } from '../../../../shared/search'
import { historicalTenderTypeNames, internalAuthorizationKey, useInternalTenderDictionaryQuery } from '../../services/internalTenderQueries'
import { listTenderCaseSearchOptions } from '../../services/task/tenderTasks'
import type { InternalTenderCaseFilters, TenderCaseSearchOptionField } from '../../services/task/tenderTaskTypes'

export const tenderCasePagination: SearchPagination = { defaultPageSize: 20, pageSizes: [10, 20, 50] }

const awardOptions = [
  { value: 'ALL', label: '全部状态' },
  ...statusOptions('bid.caseAward', ['UNRECORDED', 'AWARDED', 'UNWON', 'STOPPED']),
]
const dateModes = [
  { value: 'CREATED_AT', label: '任务创建时间' },
  { value: 'OPENING_DEADLINE', label: '计划开标时间' },
] as const satisfies readonly { value: NonNullable<InternalTenderCaseFilters['dateField']>; label: string }[]

function caseOptions(field: TenderCaseSearchOptionField, scopeKey: string): SearchOptionSource {
  const display = (option: { value: string; label: string }): SearchOption =>
    ({ ...option, detail: `编号尾号 ${option.value.slice(-8)}` })
  return {
    scopeKey,
    load: async input => {
      const result = await listTenderCaseSearchOptions(field, input)
      return { items: result.items.map(display), total: result.total }
    },
    resolve: async (values, signal) => {
      const selectedIds = values.filter((value): value is string => typeof value === 'string')
      if (!selectedIds.length) return []
      const result = await listTenderCaseSearchOptions(field, { selectedIds, page: 1, pageSize: selectedIds.length, signal })
      return result.items.map(display)
    },
  }
}

function validIds(value: SearchValue): string | undefined {
  if (!Array.isArray(value) || value.some(id => typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,36}$/.test(id))) return '请选择有效的目录项'
}

function validCodes(value: SearchValue): string | undefined {
  if (!Array.isArray(value) || value.some(code => typeof code !== 'string' || code.length > 100)) return '请选择有效的字典项'
}

function validDates(value: SearchValue): string | undefined {
  if (isRange(value) && [value.from, value.to].some(date => {
    const year = Number(String(date).slice(0, 4))
    return date !== undefined && (year < 1000 || year > 9998)
  })) return '日期超出允许范围'
}

function dictionaryOptions(items: readonly { itemCode: string; itemName: string }[], historical: Readonly<Record<string, string>>): SearchOption[] {
  const current = items.map(item => ({ value: item.itemCode, label: item.itemName }))
  return [...current, ...Object.entries(historical).filter(([code]) => !current.some(option => option.value === code))
    .map(([value, label]) => ({ value, label }))]
}

export function useTenderCaseSearchFields() {
  const form = useInternalTenderDictionaryQuery('TENDER_FORM')
  const type = useInternalTenderDictionaryQuery('TENDER_TYPE')
  const scopeKey = computed(internalAuthorizationKey)
  const fields = computed<readonly SearchField[]>(() => [
    {
      key: 'keyword', label: '关键词', type: 'text', maxLength: 100, placeholder: '任务名称、编号或项目名称',
    },
    {
      key: 'company', label: '报名公司', type: 'entity', multiple: true, applyOnChange: true, maxSelections: 20, placeholder: '搜索公司名称',
      source: caseOptions('REGISTRATION_COMPANY', scopeKey.value), query: 'companyIds' satisfies keyof InternalTenderCaseFilters, validate: validIds,
    },
    {
      key: 'responsible', label: '负责人', type: 'entity', multiple: true, applyOnChange: true, maxSelections: 20, placeholder: '搜索人员姓名',
      source: caseOptions('RESPONSIBLE_PERSON', scopeKey.value), query: 'responsiblePersonIds' satisfies keyof InternalTenderCaseFilters, validate: validIds,
    },
    {
      key: 'awardStatus', label: '开标结果', type: 'select', applyOnChange: true, options: awardOptions, placeholder: '全部结果',
      normalize: value => value === 'ALL' ? undefined : value,
    },
    {
      key: 'openingResultSubmitted', label: '开标结果登记时间', type: 'date-range',
      query: value => isRange(value) ? { openingResultSubmittedFrom: value.from, openingResultSubmittedTo: value.to } : {},
      validate: validDates,
    },
    {
      key: 'time', label: '任务时间', type: 'date-range', advanced: true, modes: dateModes, defaultMode: 'CREATED_AT',
      query: value => {
        if (!isRange(value)) return {}
        return { dateField: value.mode, dateFrom: value.from, dateTo: value.to }
      },
      validate: validDates,
    },
    {
      key: 'form', label: '投标形式', type: 'select', multiple: true, applyOnChange: true, maxSelections: 20, advanced: true,
      options: dictionaryOptions(form.data.value ?? [], { PAPER: '纸质投标' }), optionsReady: form.data.value !== undefined,
      retryOptions: form.isError.value ? () => { void unref(form.refetch)() } : undefined,
      query: 'tenderFormCodes' satisfies keyof InternalTenderCaseFilters, validate: validCodes,
    },
    {
      key: 'type', label: '投标类型', type: 'select', multiple: true, applyOnChange: true, maxSelections: 20, advanced: true,
      options: dictionaryOptions(type.data.value ?? [], historicalTenderTypeNames), optionsReady: type.data.value !== undefined,
      retryOptions: type.isError.value ? () => { void unref(type.refetch)() } : undefined,
      query: 'tenderTypeCodes' satisfies keyof InternalTenderCaseFilters, validate: validCodes,
    },
  ])
  return { fields, form, type }
}
