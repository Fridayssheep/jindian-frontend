import { computed } from 'vue'
import type { SystemLedgerWorkspaceModel } from '../../../composable/finance/useSystemLedgerWorkspace'
import { isRange, type SearchField, type SearchOption, type SearchValue, type SearchValues } from '../../../search'
import type { ObligationCounterpartyOption, SystemLedgerDictionaryItem } from '../../../types/finance/SystemLedger'

function categoryValue(type?: string, code?: string) {
  return type && code ? JSON.stringify([type, code]) : ''
}

const categoryOptions = (items: SystemLedgerDictionaryItem[]) =>
  items.map(item => ({ value: categoryValue(item.type, item.code), label: item.name }))
const subcategoryOptions = (items: SystemLedgerDictionaryItem[]) =>
  items.map(item => ({ value: item.code, label: item.name }))

export function counterpartySelectionValue(kind: string, id: string) {
  return JSON.stringify([kind, id])
}

const text = (value: SearchValue | undefined) => typeof value === 'string' ? value : ''
const nonempty = (values: SearchValues): SearchValues =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '' && value !== undefined))

export function useLedgerSearchPanels(model: SystemLedgerWorkspaceModel) {
  const { filters, applied, obligationFilters, appliedObligationFilters } = model
  const dictionariesLoading = () => model.dictionaries.query.isFetching.value || model.dictionaries.paymentCategories.isFetching.value
  const counterparties = computed<SearchOption[]>(() => model.visibleObligationCounterparties.value.map((party: ObligationCounterpartyOption) => ({
    value: counterpartySelectionValue(party.counterpartyKind, party.counterpartyId),
    label: `${party.counterpartyName || '主体档案不可用'}（${model.counterpartyKindLabel(party.counterpartyKind, party.counterpartyType)}）`,
  })))
  const obligationFields = computed<SearchField[]>(() => [
    { key: 'obligationNo', label: '往来编号', type: 'text', placeholder: '请输入完整往来编号' },
    { key: 'counterpartySelection', label: '往来主体', type: 'select', filterable: true, placeholder: '全部往来主体',
      optionsReady: !model.obligationView.isFetching.value,
      options: counterparties.value,
      format: value => counterparties.value.find(option => option.value === value)?.label ?? '已选往来主体' },
    { key: 'direction', label: '收付方向', type: 'select', options: [
      { value: 'INCOME', label: '应收' }, { value: 'OUTFLOW', label: '应付' },
    ] },
    { key: 'state', label: '是否结清', type: 'select', options: [
      { value: 'OPEN', label: '待结清' }, { value: 'SETTLED', label: '已结清' },
      { value: 'DISPOSED', label: '已处置' }, { value: 'MERGED', label: '已并入其他往来' },
    ] },
    { key: 'projectName', label: '项目名称', type: 'text', placeholder: '请输入项目名称' },
    { key: 'createdDates', label: '往来创建时间', type: 'date-range' },
    { key: 'category', label: model.obligationCategoryTitle.value, type: 'select', advanced: true,
      options: categoryOptions(model.obligationCategoryOptions.value), optionsReady: !dictionariesLoading() },
    { key: 'subcategoryCode', label: model.obligationSubcategoryTitle.value, type: 'select', advanced: true,
      options: subcategoryOptions(model.obligationSubcategoryOptions.value),
      disabled: !obligationFilters.categoryCode || model.obligationSubcategoryOptions.value.length === 0 },
  ])
  const flowFields = computed<SearchField[]>(() => [
    { key: 'ledgerKind', label: '业务类型', type: 'select', options: [
      { value: 'PAYMENT', label: '请款' }, { value: 'INCOME', label: '收款' },
    ] },
    { key: 'projectName', label: '项目名称', type: 'text', placeholder: '请输入项目名称' },
    { key: 'applicationDates', label: '申请时间', type: 'date-range' },
    { key: 'workflowStatus', label: '状态', type: 'select',
      optionsReady: !model.ledgerView.isFetching.value && !model.ledgerOptions.isFetching.value,
      options: model.visibleLedgerOptions.value?.statuses.map(status => ({ value: status.code, label: status.label })) ?? [] },
    { key: 'accountSelection', label: '实际收付款账户', type: 'custom' },
    { key: 'taskName', label: model.taskLabel, type: 'text', placeholder: '请输入任务名称', advanced: true },
    { key: 'applicantKeyword', label: '申请人账号', type: 'text', placeholder: '请输入申请人账号', advanced: true },
    { key: 'receiptAccountSelection', label: '登记收款账户', type: 'custom', advanced: true },
    { key: 'category', label: model.flowCategoryTitle.value, type: 'select', advanced: true,
      options: categoryOptions(model.flowCategoryOptions.value), optionsReady: !dictionariesLoading() },
    { key: 'subcategoryCode', label: model.flowSubcategoryTitle.value, type: 'select', advanced: true,
      options: subcategoryOptions(model.flowSubcategoryOptions.value),
      disabled: !filters.categoryCode || model.flowSubcategoryOptions.value.length === 0 },
  ])
  const obligationDateRange = ({ createdFrom, createdTo }: typeof obligationFilters) =>
    createdFrom || createdTo ? { from: createdFrom || undefined, to: createdTo || undefined } : undefined
  const obligationDraft = computed(() => nonempty({
    ...obligationFilters,
    category: model.obligationCategorySelection.value,
    createdDates: obligationDateRange(obligationFilters),
  }))
  const obligationApplied = computed(() => {
    const snapshot = appliedObligationFilters.value
    return nonempty({ ...snapshot,
      category: categoryValue(snapshot.categoryType, snapshot.categoryCode),
      createdDates: obligationDateRange(snapshot),
    })
  })
  const flowDraft = computed(() => nonempty({
    ...filters,
    ledgerKind: filters.ledgerKind === 'ALL' ? undefined : filters.ledgerKind,
    category: model.flowCategorySelection.value,
    applicationDates: filters.applicationDates.some(Boolean)
      ? { from: filters.applicationDates[0] || undefined, to: filters.applicationDates[1] || undefined } : undefined,
  }))
  const flowApplied = computed(() => {
    const snapshot = applied.value
    const formatter = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit' })
    return nonempty({
      ...snapshot,
      ledgerKind: snapshot.ledgerKind === 'ALL' ? undefined : snapshot.ledgerKind,
      category: categoryValue(snapshot.categoryType, snapshot.categoryCode),
      applicationDates: snapshot.applicationFrom || snapshot.applicationTo ? {
        from: snapshot.applicationFrom ? formatter.format(new Date(snapshot.applicationFrom)) : undefined,
        to: snapshot.applicationTo ? formatter.format(new Date(snapshot.applicationTo)) : undefined,
      } : undefined,
    })
  })

  function editObligation(key: string, value: SearchValue | undefined) {
    if (key === 'category') model.obligationCategorySelection.value = text(value)
    else if (key === 'createdDates') {
      obligationFilters.createdFrom = isRange(value) ? text(value.from) : ''
      obligationFilters.createdTo = isRange(value) ? text(value.to) : ''
    } else if (key in obligationFilters) obligationFilters[key as keyof typeof obligationFilters] = text(value)
  }

  function editFlow(key: string, value: SearchValue | undefined) {
    switch (key) {
      case 'category': model.flowCategorySelection.value = text(value); break
      case 'ledgerKind': filters.ledgerKind = text(value) || 'ALL'; break
      case 'applicationDates':
        filters.applicationDates = isRange(value) ? [String(value.from ?? ''), String(value.to ?? '')] : []
        break
      case 'projectName': case 'applicantKeyword': case 'taskName': case 'workflowStatus':
      case 'accountSelection': case 'receiptAccountSelection': case 'subcategoryCode':
        filters[key] = text(value)
        break
    }
  }

  function clearObligation(key: string) {
    editObligation(key, undefined)
    const next = { ...appliedObligationFilters.value }
    if (key === 'category') Object.assign(next, { categoryType: '', categoryCode: '', subcategoryCode: '' })
    else if (key === 'createdDates') Object.assign(next, { createdFrom: '', createdTo: '' })
    else if (key in next) next[key as keyof typeof next] = ''
    model.applyObligationFilters(next)
  }

  function clearFlow(key: string) {
    editFlow(key, undefined)
    const next = { ...applied.value }
    switch (key) {
      case 'category': delete next.categoryType; delete next.categoryCode; delete next.subcategoryCode; break
      case 'ledgerKind': next.ledgerKind = 'ALL'; delete next.workflowStatus; break
      case 'applicationDates': delete next.applicationFrom; delete next.applicationTo; break
      case 'projectName': case 'applicantKeyword': case 'taskName': case 'workflowStatus':
      case 'accountSelection': case 'receiptAccountSelection': case 'subcategoryCode':
        delete next[key]
        break
    }
    model.page.value = 1
    applied.value = next
  }

  return { obligationFields, obligationDraft, obligationApplied, editObligation, clearObligation,
    flowFields, flowDraft, flowApplied, editFlow, clearFlow }
}
