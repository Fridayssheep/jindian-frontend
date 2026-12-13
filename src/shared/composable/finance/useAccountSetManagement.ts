import { useLoginStore } from '../../stores/login'
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { ElMessageBox } from 'element-plus'
import { statusLabel as enumStatusLabel } from '../../labels/statusCatalog'
import { useFormSubmitValidation } from '../useFormSubmitValidation'
import { financeDirectoryBankErrors, financeDirectoryNameErrors } from '../../mappings/financeDirectoryValidation'
import type {
  AccountSetBankAccount,
  AccountSetBankAccountInput,
  AccountSetBankAccountPartyKind,
  AccountSetBrandCustomer,
  AccountSetContact,
  AccountSetDirectoryEntry,
  AccountSetDirectoryKind,
  AccountSetFinanceSubject,
  AccountSetDirectoryScopeOption,
  AccountSetManagementAdapter,
  AccountSetManagementFeature,
  AccountSetManagementScope,
  AccountSetSection,
} from '../../types/finance/AccountSetManagementTypes'

export interface AccountSetManagementOptions {
  adapter: AccountSetManagementAdapter
  features: AccountSetManagementFeature[]
  directoryMode?: 'people' | 'accounts'
  initialSelection?: { section: AccountSetSection; entryId?: string }
}

/** 门户页面调用；适配器负责接口和会话范围，共享视图只消费返回模型。 */
export function useAccountSetManagement(props: AccountSetManagementOptions) {
  type Section = AccountSetSection
  type InternalDirectoryKind = AccountSetDirectoryKind
  type InternalCustomerContact = AccountSetContact
  type InternalDepartmentBankAccount = AccountSetBankAccount
  type InternalDepartmentBankAccountInput = AccountSetBankAccountInput
  type InternalDepartmentBankAccountScope = AccountSetManagementScope
  type InternalDepartmentCustomer = AccountSetDirectoryEntry
  type InternalBankAccountPartyKind = AccountSetBankAccountPartyKind
  type InternalFinanceSubject = AccountSetFinanceSubject
  const {
    resolveScope,
    archiveDepartmentDirectoryEntry,
    deleteDepartmentBankAccount,
    deleteDepartmentDirectoryContact,
    deleteDepartmentDirectoryEntry,
    deletePartyBankAccount,
    deleteInternalBrandCompanyContact,
    listInternalBrandCompanies,
    listInternalBrandCompanyContacts,
    listDepartmentBankAccounts,
    listDepartmentDirectoryContacts,
    listDepartmentDirectoryEntries,
    listPartyBankAccounts,
    saveInternalBrandCompanyContact,
    saveDepartmentBankAccount,
    saveDepartmentDirectoryContact,
    saveDepartmentDirectoryEntry,
    savePartyBankAccount,
    setPartyBankAccountStatus,
    setDepartmentBankAccountStatus,
    listBrandCustomers,
    createBrandCustomer,
  } = props.adapter
  const initialSelection = props.initialSelection && props.features.some(feature => feature.key === props.initialSelection?.section)
    ? props.initialSelection : undefined
  let pendingInitialSelection = initialSelection
  const section = ref<Section>(initialSelection?.section || props.features[0]?.key || 'BANK')
  const keywordInput = ref('')
  const keyword = ref('')
  const directoryStatus = ref('ACTIVE')
  const accountStatus = ref('ACTIVE')
  const selectedEntryId = ref('')
  const entryDialog = ref(false)
  const entryDraft = ref('')
  const editingEntry = ref<InternalDepartmentCustomer | null>(null)
  const contactDialog = ref(false)
  const editingContact = ref<InternalCustomerContact | null>(null)
  const contactDraft = reactive({ name: '', position: '', phone: '', email: '' })
  const accountDialog = ref(false)
  const editingAccount = ref<InternalDepartmentBankAccount | null>(null)
  const accountDraft = reactive<InternalDepartmentBankAccountInput>({ departmentId: '', accountName: '', bankName: '', maskedAccountNumber: '' })
  const partyBankAccountDialog = ref(false)
  const partyBankAccountOwner = ref<{ kind: InternalBankAccountPartyKind; id: string; name: string } | null>(null)
  const classifiedPartyAccount = computed(() => partyBankAccountOwner.value?.kind !== 'OWNER')
  const partyBankAccountStatus = ref('ALL')
  const partyAccountEditorDialog = ref(false)
  const editingPartyAccount = ref<InternalDepartmentBankAccount | null>(null)
  const partyAccountDraft = reactive<InternalDepartmentBankAccountInput>({ departmentId: '', accountName: '', bankName: '', maskedAccountNumber: '' })
  const selectedBrandId = ref('')
  const brandCustomerDialog = ref(false)
  const brandCustomerDraft = ref('')
  const actionError = ref('')
  const actionNotice = ref('')
  const entryValidation = useFormSubmitValidation(() => financeDirectoryNameErrors(entryDraft.value, `${directoryLabel.value}名称`))
  const brandCustomerValidation = useFormSubmitValidation(() => financeDirectoryNameErrors(brandCustomerDraft.value, '客户名称'))
  const contactValidation = useFormSubmitValidation(() => financeDirectoryNameErrors(contactDraft.name, '联系人姓名'))
  const accountValidation = useFormSubmitValidation(() => financeDirectoryBankErrors({ ...accountDraft, accountNumber: accountDraft.maskedAccountNumber }, { editing: Boolean(editingAccount.value), classification: true, numberKey: 'maskedAccountNumber' }))
  const partyAccountValidation = useFormSubmitValidation(() => financeDirectoryBankErrors({ ...partyAccountDraft, accountNumber: partyAccountDraft.maskedAccountNumber }, { editing: Boolean(editingPartyAccount.value), classification: classifiedPartyAccount.value, numberKey: 'maskedAccountNumber' }))
  function resetFormValidation() {
    for (const validation of [entryValidation, brandCustomerValidation, contactValidation, accountValidation, partyAccountValidation]) validation.reset()
  }
  const queryClient = useQueryClient()
  const login = useLoginStore()
  const ownerView = ref<'COMMON' | 'PUBLIC'>('COMMON')
  const directoryPage = ref(1)
  const directoryPageSize = 20
  const queryRoot = computed(() => ['internal', 'account-set-management', props.adapter.cacheKey, login.authorizationKey, scopeKey.value])

  const scopesQuery = useQuery({
    queryKey: computed(() => ['internal', 'account-set-management', props.adapter.cacheKey, login.authorizationKey, 'scope']),
    queryFn: ({ signal }) => resolveScope(signal),
  })
  const directoryScopeOptions = computed<readonly AccountSetDirectoryScopeOption[]>(() => scopesQuery.data.value?.directoryOptions || [])
  const directoryDepartmentSelection = ref('')
  function selectDirectoryDepartment(departmentId: string) {
    if (directoryScopeOptions.value.some(option => option.departmentId === departmentId)) {
      directoryDepartmentSelection.value = departmentId
    }
  }
  watch(() => login.authorizationKey, () => { directoryDepartmentSelection.value = '' }, { flush: 'sync' })
  const directoryDepartment = computed(() =>
    directoryScopeOptions.value.some(option => option.departmentId === directoryDepartmentSelection.value) ? directoryDepartmentSelection.value : '')
  const directoryScopeQuery = useQuery({
    queryKey: computed(() => ['internal', 'account-set-management', props.adapter.cacheKey, login.authorizationKey, 'scope', directoryDepartment.value] as const),
    queryFn: ({ queryKey, signal }) => resolveScope(signal, queryKey[5]),
    enabled: computed(() => Boolean(directoryDepartment.value)),
    keepPreviousData: false,
    retry: false,
  })
  const directoryScopeLoading = computed(() => Boolean(directoryDepartment.value) && directoryScopeQuery.isFetching.value)
  const selectedScope = computed<InternalDepartmentBankAccountScope | null>(() => {
    if (!directoryDepartment.value) return scopesQuery.data.value?.scope || null
    const scope = directoryScopeQuery.data.value?.scope
    return !scopesQuery.error.value && !directoryScopeQuery.error.value
      && scope?.departmentId === directoryDepartment.value ? scope : null
  })
  const canOpenFinancialDirectories = computed(() => Boolean(selectedScope.value)
    && selectedScope.value?.financialDirectoriesAvailable !== false
    && !scopesQuery.error.value && (!directoryDepartment.value || !directoryScopeQuery.error.value))
  watch([selectedScope, section], ([scope, currentSection]) => {
    if (scope?.financialDirectoriesAvailable !== false) return
    if (currentSection === 'OWNER' || currentSection === 'AGENT') section.value = 'CUSTOMER'
    if (currentSection === 'PERSONAL_PAYEE') section.value = 'BANK'
  }, { immediate: true, flush: 'sync' })
  const departmentId = computed(() => selectedScope.value?.departmentId || '')
  // 仅用于页面与缓存隔离；主体范围不构造或发送伪部门编号。
  const scopeKey = computed(() => selectedScope.value?.departmentId || selectedScope.value?.financeSubjectId || selectedScope.value?.contextKey || '')
  const scopeReady = computed(() => Boolean(scopeKey.value) && !scopesQuery.isFetching.value && !scopesQuery.error.value
    && (!directoryDepartment.value || !directoryScopeQuery.isFetching.value))
  const canReadOwnAccounts = computed(() => scopeReady.value && Boolean(selectedScope.value?.financeSubjectId)
    && selectedScope.value?.allowedActions?.includes('READ_ACCOUNTS') === true)
  const canCreateOwnAccount = computed(() => canReadOwnAccounts.value
    && selectedScope.value?.allowedActions?.includes('CREATE_ACCOUNT') === true)
  const ownBankScopeEpoch = ref(0)
  watch([queryRoot, section], () => { ownBankScopeEpoch.value += 1 }, { flush: 'sync' })
  const isDepartmentDirectorySection = computed(() => section.value === 'CUSTOMER' || section.value === 'OWNER')
  const canReadOwnerDirectory = computed(() => section.value === 'OWNER' && canOpenFinancialDirectories.value)
  const directoryLabel = computed(() => section.value === 'OWNER' ? '业主单位' : '客户')
  const departmentScopeError = computed(() => (directoryDepartment.value
    ? directoryScopeQuery.data.value?.error
    : scopesQuery.data.value?.error) || '')
  watch([scopeKey, () => login.authorizationKey], () => {
    resetFormValidation()
    brandCustomerDialog.value = false
    selectedEntryId.value = ''
    entryDialog.value = false
    editingEntry.value = null
    contactDialog.value = false
    editingContact.value = null
    accountDialog.value = false
    editingAccount.value = null
    partyBankAccountDialog.value = false
    partyBankAccountOwner.value = null
    partyAccountEditorDialog.value = false
    editingPartyAccount.value = null
    selectedBrandId.value = ''
    actionError.value = ''
    actionNotice.value = ''
  })
  watch(section, () => {
    resetFormValidation()
    brandCustomerDialog.value = false
    pendingInitialSelection = undefined
    directoryStatus.value = 'ACTIVE'
    selectedEntryId.value = ''
    entryDialog.value = false
    editingEntry.value = null
    contactDialog.value = false
    editingContact.value = null
    accountDialog.value = false
    editingAccount.value = null
    partyBankAccountDialog.value = false
    partyBankAccountOwner.value = null
    partyAccountEditorDialog.value = false
    editingPartyAccount.value = null
    selectedBrandId.value = ''
    actionError.value = ''
    actionNotice.value = ''
  })

  watch([ownerView, directoryStatus], () => { directoryPage.value = 1; selectedEntryId.value = '' })
  const directoryCondition = computed(() => JSON.stringify([queryRoot.value, section.value, ownerView.value, directoryStatus.value, keyword.value]))
  const previousDirectoryCondition = ref('')
  const directoryQuery = useQuery<{ items: InternalDepartmentCustomer[]; total: number; page: number; pageSize: number; kind: string; condition: string }, Error>({
    queryKey: computed(() => [...queryRoot.value, 'directory', section.value, ownerView.value, directoryStatus.value, keyword.value, directoryPage.value]),
    queryFn: async () => {
      const condition = directoryCondition.value
      if (section.value === 'OWNER') return { ...await props.adapter.listOwnerUnits({ view: ownerView.value, status: directoryStatus.value, keyword: keyword.value, page: directoryPage.value, pageSize: directoryPageSize }, departmentId.value), kind: 'OWNER', condition }
      const items = await listDepartmentDirectoryEntries('CUSTOMER', departmentId.value, directoryStatus.value, keyword.value)
      return { items, total: items.length, page: 1, pageSize: items.length, kind: 'CUSTOMER', condition }
    },
    enabled: computed(() => Boolean(scopeKey.value) && (section.value === 'CUSTOMER'
      || canReadOwnerDirectory.value && (ownerView.value !== 'PUBLIC' || Boolean(keyword.value)))), retry: false, keepPreviousData: computed(() => previousDirectoryCondition.value === directoryCondition.value),
  })
  watch(directoryQuery.data, page => { if (page?.condition === directoryCondition.value) previousDirectoryCondition.value = page.condition })
  const targetOwnerQuery = useQuery({
    queryKey: computed(() => [...queryRoot.value, 'target-owner', initialSelection?.entryId]),
    queryFn: () => props.adapter.getOwnerUnit(initialSelection!.entryId!),
    enabled: computed(() => Boolean(canReadOwnerDirectory.value && initialSelection?.section === 'OWNER' && initialSelection?.entryId && /^[0-9a-f-]{36}$/i.test(initialSelection.entryId))), retry: false,
  })
  const entries = computed<InternalDepartmentCustomer[]>(() => {
    if (directoryQuery.error.value || directoryQuery.data.value?.condition !== directoryCondition.value || (section.value === 'OWNER' && ownerView.value === 'PUBLIC' && !keyword.value)) return []
    const rows: InternalDepartmentCustomer[] = directoryQuery.data.value?.items || []
    const target = targetOwnerQuery.error.value ? null : targetOwnerQuery.data.value
    return section.value === 'OWNER' && target && !rows.some(row => row.id === target.id) ? [target, ...rows] : rows
  })
  const directoryTotal = computed(() => directoryQuery.data.value?.condition === directoryCondition.value ? directoryQuery.data.value.total : 0)
  const selectedEntry = computed(() => entries.value.find(entry => entry.id === selectedEntryId.value) || null)
  watch(entries, (rows: InternalDepartmentCustomer[]) => {
    if (!rows.some(row => row.id === selectedEntryId.value)) selectedEntryId.value = ''
  })
  const contactsQuery = useQuery({
    queryKey: computed(() => [...queryRoot.value, 'contacts', section.value, selectedEntryId.value]),
    queryFn: () => listDepartmentDirectoryContacts(section.value as InternalDirectoryKind, departmentId.value, selectedEntryId.value),
    enabled: computed(() => props.directoryMode !== 'accounts' && Boolean(scopeKey.value && selectedEntryId.value) && isDepartmentDirectorySection.value),
  })
  const brandQuery = useQuery({
    queryKey: computed(() => [...queryRoot.value, 'brands', directoryStatus.value]),
    queryFn: () => listInternalBrandCompanies(departmentId.value, directoryStatus.value),
    enabled: computed(() => canOpenFinancialDirectories.value && section.value === 'AGENT'),
  })
  const brands = computed<InternalFinanceSubject[]>(() => brandQuery.data.value || [])
  const visibleBrands = computed(() => {
    const term = keyword.value.toLocaleLowerCase()
    return brands.value.filter(brand => !term || `${brand.subjectName} ${brand.subjectCode}`.toLocaleLowerCase().includes(term))
  })
  const selectedBrand = computed(() => brands.value.find(brand => brand.subjectId === selectedBrandId.value) || null)
  // 只在已解析的授权范围及对应目录成功加载后定位；定位参数不参与范围解析。
  watch([entries, brands, directoryQuery.isFetching, targetOwnerQuery.isFetching, brandQuery.isFetching, scopeKey], () => {
    const target = pendingInitialSelection
    if (!target || !scopeKey.value || section.value !== target.section) return
    if (target.section === 'AGENT') {
      if (brandQuery.isFetching.value || !brandQuery.isSuccess.value) return
      selectedBrandId.value = brands.value.find(row => row.subjectId === target.entryId)?.subjectId || ''
    } else {
      if (directoryQuery.isFetching.value || targetOwnerQuery.isFetching.value || !directoryQuery.isSuccess.value) return
      selectedEntryId.value = entries.value.find(row => row.id === target.entryId)?.id || ''
    }
    pendingInitialSelection = undefined
  })
  watch(brands, (rows: InternalFinanceSubject[]) => {
    if (!rows.some(row => row.subjectId === selectedBrandId.value)) selectedBrandId.value = ''
  })
  const brandContactsQuery = useQuery({
    queryKey: computed(() => [...queryRoot.value, 'brand-contacts', selectedBrandId.value]),
    queryFn: () => listInternalBrandCompanyContacts(selectedBrandId.value, departmentId.value, 'ALL'),
    enabled: computed(() => props.directoryMode !== 'accounts' && canOpenFinancialDirectories.value
      && Boolean(selectedBrandId.value) && section.value === 'AGENT'),
  })
  const bankAccountsQuery = useQuery({
    queryKey: computed(() => [...queryRoot.value, 'bank-accounts']),
    queryFn: () => listDepartmentBankAccounts(selectedScope.value?.departmentId || '', 'ALL'),
    enabled: computed(() => props.directoryMode !== 'people' && section.value === 'BANK' && canReadOwnAccounts.value),
  })
  const bankAccounts = computed(() => (canReadOwnAccounts.value ? bankAccountsQuery.data.value || [] : []).filter((account: InternalDepartmentBankAccount) =>
    accountStatus.value === 'ALL' || account.status === accountStatus.value))
  function canChangeOwnAccount(account: InternalDepartmentBankAccount, action: string) {
    if (!canReadOwnAccounts.value || section.value !== 'BANK' || bankAccountsQuery.error.value) return false
    const current = bankAccountsQuery.data.value?.find((row: InternalDepartmentBankAccount) => row.accountReferenceId === account.accountReferenceId)
    return current?.version === account.version && current?.allowedActions?.includes(action) === true
  }
  const partyBankAccountsKey = computed(() => ['internal', 'account-set-management', props.adapter.cacheKey,
    login.authorizationKey, scopeKey.value, 'party-bank-accounts', partyBankAccountOwner.value?.kind,
    partyBankAccountOwner.value?.id, departmentId.value] as const)
  const partyDirectoryQuery = useQuery({
    queryKey: partyBankAccountsKey,
    queryFn: async ({ queryKey, signal }) => {
      const [, , , , scope, , kind, id, department] = queryKey
      if (!kind || !id || !scope) throw new Error('请先选择单位和部门')
      const directory = await listPartyBankAccounts(kind, id, department, 'ALL', signal)
      return { key: JSON.stringify(queryKey), directory }
    },
    enabled: computed(() => partyBankAccountDialog.value && Boolean(partyBankAccountOwner.value && scopeKey.value)),
    keepPreviousData: false,
  })
  const partyBankAccountsQuery = { ...partyDirectoryQuery, data: computed(() => {
    const result = partyDirectoryQuery.data.value
    return result?.key === JSON.stringify(partyBankAccountsKey.value) ? result.directory : undefined
  }) }
  const canCreatePartyAccount = computed(() => scopeReady.value && partyBankAccountDialog.value
    && !partyBankAccountsQuery.isFetching.value && !partyBankAccountsQuery.error.value
    && partyBankAccountsQuery.data.value?.allowedActions?.includes('CREATE_ACCOUNT') === true)
  const partyBankAccounts = computed(() => (partyBankAccountsQuery.data.value?.accounts || []).filter((account: InternalDepartmentBankAccount) =>
    partyBankAccountStatus.value === 'ALL' || account.status === partyBankAccountStatus.value))
  const existingPartyBasicAccount = computed(() => partyBankAccountsQuery.data.value?.accounts.find((account: InternalDepartmentBankAccount) => account.accountAttribute === 'BASIC') || null)
  const brandCustomersQuery = useQuery({
    queryKey: computed(() => [...queryRoot.value, 'brand-customers']),
    queryFn: () => listBrandCustomers(departmentId.value),
    enabled: computed(() => Boolean(scopeKey.value) && section.value === 'BRAND_CUSTOMER'),
  })
  const brandCustomers = computed<AccountSetBrandCustomer[]>(() => brandCustomersQuery.data.value || [])
  const visibleBrandCustomers = computed(() => {
    const term = keyword.value.toLocaleLowerCase()
    return brandCustomers.value.filter(customer => !term || customer.name.toLocaleLowerCase().includes(term))
  })
  const queryError = computed(() => scopesQuery.error.value?.message
    || (directoryDepartment.value ? directoryScopeQuery.error.value?.message : '')
    || (section.value === 'BANK' ? bankAccountsQuery.error.value?.message : section.value === 'AGENT' ? brandQuery.error.value?.message : section.value === 'BRAND_CUSTOMER' ? brandCustomersQuery.error.value?.message : directoryQuery.error.value?.message)
    || brandContactsQuery.error.value?.message
    || contactsQuery.error.value?.message || '')

  function invalidateAll() {
    void queryClient.invalidateQueries(['internal', 'account-set-management', props.adapter.cacheKey])
    void queryClient.invalidateQueries(['internal', 'entrustment-party-picker'])
    void queryClient.invalidateQueries(['internal', 'finance', 'payee-accounts'])
  }
  function invalidateDirectory(_kind: InternalDirectoryKind, _department: string) { invalidateAll() }
  let focusTimer: ReturnType<typeof setTimeout> | undefined
  function refreshOnReturn() {
    if (document.visibilityState === 'hidden') return
    if (focusTimer) clearTimeout(focusTimer)
    focusTimer = setTimeout(invalidateAll, 80)
  }
  onMounted(() => { window.addEventListener('focus', refreshOnReturn); document.addEventListener('visibilitychange', refreshOnReturn) })
  onUnmounted(() => { if (focusTimer) clearTimeout(focusTimer); window.removeEventListener('focus', refreshOnReturn); document.removeEventListener('visibilitychange', refreshOnReturn) })
  const rememberOwnerMutation = useMutation((input: { id: string; departmentId: string }) => props.adapter.rememberOwner(input.id, input.departmentId), { onSuccess: () => { invalidateAll(); actionNotice.value = '已加入当前范围常用'; actionError.value = '' }, onError: fail })
  const restoreOwnerMutation = useMutation((entry: AccountSetDirectoryEntry) => props.adapter.restoreOwner(entry), { onSuccess: () => { invalidateAll(); actionNotice.value = '业主单位已恢复'; actionError.value = '' }, onError: fail })
  const contactStatusMutation = useMutation((input: { contact: AccountSetContact; active: boolean }) => section.value === 'OWNER'
    ? props.adapter.setOwnerContactStatus(input.contact, input.active) : props.adapter.setInternalBrandCompanyContactStatus(input.contact, input.active),
    { onSuccess: () => { invalidateAll(); actionNotice.value = '联系人状态已更新'; actionError.value = '' }, onError: fail })
  function fail(error: unknown) {
    actionError.value = error instanceof Error ? error.message : '操作未完成，请重试'
    actionNotice.value = ''
    invalidateAll()
  }
  function openBrandCustomer() {
    brandCustomerValidation.reset()
    brandCustomerDraft.value = ''
    brandCustomerDialog.value = true
    actionError.value = ''
  }
  const createBrandCustomerMutation = useMutation(
    (input: { scopeId: string; name: string }) => createBrandCustomer(input.scopeId, input.name),
    { onMutate: () => ({ scopeKey: scopeKey.value }), onSuccess: async (_, _input, context) => {
      if (!context?.scopeKey) return
      invalidateAll()
      if (scopeKey.value !== context.scopeKey) return
      brandCustomerDialog.value = false
      actionNotice.value = '客户已新增'
      actionError.value = ''
    }, onError: fail },
  )
  function activeDirectoryKind(): InternalDirectoryKind {
    return section.value === 'OWNER' ? 'OWNER' : 'CUSTOMER'
  }
  function validReason(value: string) {
    return Boolean(value?.trim()) && value.trim().length <= 800 || '请填写不超过800字的原因'
  }
  function selectEntry(entry: InternalDepartmentCustomer) {
    selectedEntryId.value = entry.id
    actionError.value = ''
  }
  function openEntry(entry: InternalDepartmentCustomer | null = null) {
    entryValidation.reset()
    editingEntry.value = entry
    entryDraft.value = entry?.name || ''
    entryDialog.value = true
    actionError.value = ''
  }
  function openContact(contact: InternalCustomerContact | null = null) {
    contactValidation.reset()
    editingContact.value = contact
    Object.assign(contactDraft, { name: contact?.name || '', position: contact?.position || '', phone: contact?.phone || '', email: contact?.email || '' })
    contactDialog.value = true
    actionError.value = ''
  }

  const saveEntryMutation = useMutation(
    (input: { kind: InternalDirectoryKind; departmentId: string; name: string; entry: InternalDepartmentCustomer | null }) =>
      saveDepartmentDirectoryEntry(input.kind, input.departmentId, input.name, input.entry),
    { onSuccess: async (entry, input) => {
      invalidateDirectory(input.kind, input.departmentId)
      if (departmentId.value === input.departmentId && section.value === input.kind) {
        selectedEntryId.value = entry.id
        entryDialog.value = false
        actionError.value = ''
        actionNotice.value = input.entry
          ? `${input.kind === 'OWNER' ? '业主单位' : '客户'}资料已更新`
          : input.kind === 'OWNER' ? '业主单位已新增' : '客户已新增并建立财务身份'
      }
    }, onError: fail },
  )
  const archiveEntryMutation = useMutation(
    (input: { kind: InternalDirectoryKind; departmentId: string; entry: InternalDepartmentCustomer }) => archiveDepartmentDirectoryEntry(input.kind, input.departmentId, input.entry, '账套管理目录归档'),
    { onSuccess: (_, input) => {
      invalidateDirectory(input.kind, input.departmentId)
      if (departmentId.value === input.departmentId && section.value === input.kind && selectedEntryId.value === input.entry.id) selectedEntryId.value = ''
      actionNotice.value = '单位已归档；仍被业务引用的资料可保留在归档列表中'
      actionError.value = ''
    }, onError: fail },
  )
  const deleteEntryMutation = useMutation(
    (input: { kind: InternalDirectoryKind; departmentId: string; entry: InternalDepartmentCustomer; reason: string }) =>
      deleteDepartmentDirectoryEntry(input.kind, input.departmentId, input.entry, input.reason),
    { onSuccess: (_, input) => {
      invalidateDirectory(input.kind, input.departmentId)
      if (departmentId.value === input.departmentId && section.value === input.kind && selectedEntryId.value === input.entry.id) selectedEntryId.value = ''
      actionNotice.value = '单位已删除'
      actionError.value = ''
    }, onError: fail },
  )
  const saveContactMutation = useMutation(
    (input: { kind: InternalDirectoryKind; departmentId: string; entryId: string; contact: InternalCustomerContact | null; form: typeof contactDraft }) =>
      saveDepartmentDirectoryContact(input.kind, input.departmentId, input.entryId, input.contact, input.form),
    { onSuccess: async (_, input) => {
      invalidateAll()
      if (departmentId.value === input.departmentId && selectedEntryId.value === input.entryId && section.value === input.kind) {
        contactDialog.value = false
        actionNotice.value = input.contact ? '联系人资料已更新' : '联系人已新增'
        actionError.value = ''
      }
    }, onError: fail },
  )
  const deleteContactMutation = useMutation(
    (input: { kind: InternalDirectoryKind; departmentId: string; contact: InternalCustomerContact; reason: string }) =>
      deleteDepartmentDirectoryContact(input.kind, input.departmentId, input.contact, input.reason),
    { onSuccess: (_, input) => {
      invalidateAll()
      actionNotice.value = '联系人已删除'
      actionError.value = ''
    }, onError: fail },
  )

  async function requestDeleteEntry(entry: InternalDepartmentCustomer) {
    try {
      const result = await ElMessageBox.prompt('请输入删除原因。仅归档资料可以删除；仍被联系人、委托或财务记录引用时，系统会拒绝删除。', '删除单位资料', {
        inputType: 'textarea', inputPlaceholder: '删除原因', confirmButtonText: '确认删除', cancelButtonText: '取消',
        inputValidator: validReason,
      })
      deleteEntryMutation.mutate({ kind: activeDirectoryKind(), departmentId: departmentId.value, entry, reason: String(result.value).trim() })
    } catch { /* 用户取消 */ }
  }
  async function requestDeleteContact(contact: InternalCustomerContact) {
    try {
      const result = await ElMessageBox.prompt('删除原因将写入目录审计；仍被委托引用的联系人不能删除。', '删除联系人', {
        inputType: 'textarea', inputPlaceholder: '删除原因', confirmButtonText: '确认删除', cancelButtonText: '取消',
        inputValidator: validReason,
      })
      if (!scopeKey.value || !selectedEntry.value) return
      deleteContactMutation.mutate({ kind: section.value as InternalDirectoryKind, departmentId: departmentId.value, contact, reason: String(result.value).trim() })
    } catch { /* 用户取消 */ }
  }

  function openAccount(account: InternalDepartmentBankAccount | null = null) {
    if (account ? !canChangeOwnAccount(account, 'UPDATE_ACCOUNT') : !canCreateOwnAccount.value) return
    accountValidation.reset()
    editingAccount.value = account
    Object.assign(accountDraft, {
      departmentId: departmentId.value,
      accountName: account?.accountName || '',
      bankName: account?.bankName || '',
      maskedAccountNumber: '',
      accountAttribute: account?.accountAttribute || '', accountHolder: account?.accountHolder || '',
    })
    accountDialog.value = true
    actionError.value = ''
  }
  function openPartyBankAccounts(kind: InternalBankAccountPartyKind, id: string, name: string) {
    partyBankAccountOwner.value = { kind, id, name }
    partyBankAccountStatus.value = 'ALL'
    editingPartyAccount.value = null
    partyBankAccountDialog.value = true
    actionError.value = ''
  }
  function openPartyBankAccount(account: InternalDepartmentBankAccount | null = null) {
    if (!account && !canCreatePartyAccount.value) return
    partyAccountValidation.reset()
    editingPartyAccount.value = account
    Object.assign(partyAccountDraft, {
      departmentId: departmentId.value,
      accountName: account?.accountName || '',
      bankName: account?.bankName || '',
      maskedAccountNumber: '',
      accountAttribute: account?.accountAttribute || '', accountHolder: account?.accountHolder || '',
    })
    partyAccountEditorDialog.value = true
    actionError.value = ''
  }
  const saveAccountMutation = useMutation(
    async (input: { form: InternalDepartmentBankAccountInput; account: InternalDepartmentBankAccount | null; epoch: number }) => {
      if (input.epoch !== ownBankScopeEpoch.value || (input.account ? !canChangeOwnAccount(input.account, 'UPDATE_ACCOUNT') : !canCreateOwnAccount.value)) return
      return saveDepartmentBankAccount(input.form, input.account)
    },
    { onSuccess: (saved, input) => {
      if (!saved) return
      invalidateAll()
      if (ownBankScopeEpoch.value === input.epoch) {
        accountDialog.value = false
        actionNotice.value = input.account ? '银行账户资料已更新' : '银行账户已新增'
        actionError.value = ''
      }
    }, onError: (error, input) => { if (ownBankScopeEpoch.value === input.epoch) fail(error) } },
  )
  const statusAccountMutation = useMutation(
    async (input: { account: InternalDepartmentBankAccount; active: boolean; epoch: number }) => {
      if (input.epoch !== ownBankScopeEpoch.value || !canChangeOwnAccount(input.account, input.active ? 'ENABLE_ACCOUNT' : 'DISABLE_ACCOUNT')) return false
      await setDepartmentBankAccountStatus(input.account, input.active)
      return true
    },
    { onSuccess: (saved, input) => {
      if (!saved) return
      invalidateAll()
      if (ownBankScopeEpoch.value === input.epoch) {
        actionNotice.value = input.active ? '银行账户已恢复' : '银行账户已停用'
        actionError.value = ''
      }
    }, onError: (error, input) => { if (ownBankScopeEpoch.value === input.epoch) fail(error) } },
  )
  const deleteAccountMutation = useMutation(
    async (input: { account: InternalDepartmentBankAccount; reason: string; epoch: number }) => {
      if (input.epoch !== ownBankScopeEpoch.value || !canChangeOwnAccount(input.account, 'DELETE_ACCOUNT')) return false
      await deleteDepartmentBankAccount(input.account, input.reason)
      return true
    },
    { onSuccess: (saved, input) => {
      if (!saved) return
      invalidateAll()
      if (ownBankScopeEpoch.value === input.epoch) {
        actionNotice.value = '银行账户已删除'
        actionError.value = ''
      }
    }, onError: (error, input) => { if (ownBankScopeEpoch.value === input.epoch) fail(error) } },
  )
  const savePartyAccountMutation = useMutation(
    (input: { kind: InternalBankAccountPartyKind; partyId: string; form: InternalDepartmentBankAccountInput; account: InternalDepartmentBankAccount | null }) =>
      savePartyBankAccount(input.kind, input.partyId, input.form, input.account),
    { onSuccess: (_, input) => {
      invalidateAll()
      if (partyBankAccountOwner.value?.id === input.partyId && partyBankAccountOwner.value.kind === input.kind) {
        partyAccountEditorDialog.value = false
        actionNotice.value = input.account ? '银行卡资料已更新' : '银行卡资料已新增'
        actionError.value = ''
      }
    }, onError: fail },
  )
  const partyAccountStatusMutation = useMutation(
    (input: { kind: InternalBankAccountPartyKind; partyId: string; account: InternalDepartmentBankAccount; active: boolean }) =>
      setPartyBankAccountStatus(input.kind, input.partyId, input.account, input.active, departmentId.value),
    { onSuccess: (_, input) => {
      invalidateAll()
      actionNotice.value = input.active ? '银行卡资料已恢复' : '银行卡资料已停用'
      actionError.value = ''
    }, onError: fail },
  )
  const deletePartyAccountMutation = useMutation(
    (input: { kind: InternalBankAccountPartyKind; partyId: string; account: InternalDepartmentBankAccount; reason: string; departmentId: string }) =>
      deletePartyBankAccount(input.kind, input.partyId, input.account, input.reason, input.departmentId),
    { onSuccess: (_, input) => {
      invalidateAll()
      actionNotice.value = '银行卡资料已删除'
      actionError.value = ''
    }, onError: fail },
  )
  const saveBrandContactMutation = useMutation(
    (input: { brand: InternalFinanceSubject; contact: InternalCustomerContact | null; form: typeof contactDraft }) => saveInternalBrandCompanyContact(input.brand.subjectId, departmentId.value, input.contact, { ...input.form }),
    { onSuccess: (_, input) => {
      invalidateAll()
      contactDialog.value = false
      actionNotice.value = input.contact ? '代理机构联系人已更新' : '代理机构联系人已新增'
      actionError.value = ''
    }, onError: fail },
  )
  const deleteBrandContactMutation = useMutation(
    (input: { brand: InternalFinanceSubject; contact: InternalCustomerContact; reason: string }) => deleteInternalBrandCompanyContact(input.contact, departmentId.value, input.reason),
    { onSuccess: (_, input) => {
      invalidateAll()
      actionNotice.value = '代理机构联系人已删除'
      actionError.value = ''
    }, onError: fail },
  )
  async function requestDeleteBrandContact(contact: InternalCustomerContact) {
    if (!selectedBrand.value) return
    try {
      const result = await ElMessageBox.prompt('删除原因将写入代理机构目录审计；已提交委托中的联系人快照不会变化。', '删除品牌联系人', {
        inputType: 'textarea', inputPlaceholder: '删除原因', confirmButtonText: '确认删除', cancelButtonText: '取消', inputValidator: validReason,
      })
      deleteBrandContactMutation.mutate({ brand: selectedBrand.value, contact, reason: String(result.value).trim() })
    } catch { /* 用户取消 */ }
  }
  async function requestDeleteAccount(account: InternalDepartmentBankAccount) {
    const epoch = ownBankScopeEpoch.value
    if (!canChangeOwnAccount(account, 'DELETE_ACCOUNT') || deleteAccountMutation.isLoading.value) return
    try {
      const result = await ElMessageBox.prompt('仅停用账户可以删除。已被财务记录或账户授权引用时不能删除，可继续保留为停用状态。', '删除银行账户', {
        inputType: 'textarea', inputPlaceholder: '删除原因', confirmButtonText: '确认删除', cancelButtonText: '取消',
        inputValidator: validReason,
      })
      if (epoch !== ownBankScopeEpoch.value || !canChangeOwnAccount(account, 'DELETE_ACCOUNT') || deleteAccountMutation.isLoading.value) return
      deleteAccountMutation.mutate({ account, reason: String(result.value).trim(), epoch })
    } catch { /* 用户取消 */ }
  }
  async function requestDeletePartyAccount(account: InternalDepartmentBankAccount) {
    const owner = partyBankAccountOwner.value
    const currentDepartmentId = departmentId.value
    if (!owner) return
    try {
      const result = await ElMessageBox.prompt('仅停用资料可以删除。仍被财务记录或账户授权引用时不能删除，可继续保留为停用状态。', '删除银行卡资料', {
        inputType: 'textarea', inputPlaceholder: '删除原因', confirmButtonText: '确认删除', cancelButtonText: '取消',
        inputValidator: validReason,
      })
      if (owner !== partyBankAccountOwner.value || currentDepartmentId !== departmentId.value) return
      deletePartyAccountMutation.mutate({ kind: owner.kind, partyId: owner.id, account, reason: String(result.value).trim(), departmentId: currentDepartmentId })
    } catch { /* 用户取消 */ }
  }

  function applySearch() {
    directoryPage.value = 1
    keyword.value = keywordInput.value.trim()
  }
  function resetSearch() {
    keywordInput.value = ''
    keyword.value = ''
    directoryStatus.value = 'ACTIVE'
    ownerView.value = 'COMMON'
    directoryPage.value = 1
  }
  function displayStatus(value: string) {
    return enumStatusLabel('finance.accountDirectory', value)
  }
  async function saveEntry() {
    const scope = scopeKey.value, kind = activeDirectoryKind()
    if (!scopeReady.value || saveEntryMutation.isLoading.value || !entryDialog.value) return
    if (!await entryValidation.validate() || scope !== scopeKey.value || kind !== activeDirectoryKind() || saveEntryMutation.isLoading.value || !entryDialog.value) return
    saveEntryMutation.mutate({ kind, departmentId: departmentId.value, name: entryDraft.value.trim(), entry: editingEntry.value })
  }
  async function saveBrandCustomer() {
    const scope = scopeKey.value
    if (!scopeReady.value || createBrandCustomerMutation.isLoading.value || !brandCustomerDialog.value) return
    if (!await brandCustomerValidation.validate() || scope !== scopeKey.value || createBrandCustomerMutation.isLoading.value || !brandCustomerDialog.value) return
    createBrandCustomerMutation.mutate({ scopeId: departmentId.value, name: brandCustomerDraft.value.trim() })
  }
  async function saveContact() {
    const scope = scopeKey.value, departmentDirectory = isDepartmentDirectorySection.value
    const owner = departmentDirectory ? selectedEntry.value : selectedBrand.value
    const pending = () => saveContactMutation.isLoading.value || saveBrandContactMutation.isLoading.value
    if (!scopeReady.value || !owner || pending() || !contactDialog.value) return
    if (!await contactValidation.validate() || scope !== scopeKey.value || pending() || !contactDialog.value) return
    if (departmentDirectory && selectedEntry.value?.id === (owner as InternalDepartmentCustomer).id)
      saveContactMutation.mutate({ kind: activeDirectoryKind(), departmentId: departmentId.value, entryId: (owner as InternalDepartmentCustomer).id, contact: editingContact.value, form: { ...contactDraft } })
    else if (!departmentDirectory && selectedBrand.value?.subjectId === (owner as InternalFinanceSubject).subjectId)
      saveBrandContactMutation.mutate({ brand: owner as InternalFinanceSubject, contact: editingContact.value, form: { ...contactDraft } })
  }
  async function saveAccount() {
    const epoch = ownBankScopeEpoch.value
    const account = editingAccount.value
    const allowed = () => account ? canChangeOwnAccount(account, 'UPDATE_ACCOUNT') : canCreateOwnAccount.value
    if (!allowed() || saveAccountMutation.isLoading.value || !accountDialog.value) return
    if (!await accountValidation.validate() || epoch !== ownBankScopeEpoch.value || account !== editingAccount.value || !allowed() || saveAccountMutation.isLoading.value || !accountDialog.value) return
    const hasOtherBasic = (bankAccountsQuery.data.value || []).some((account: InternalDepartmentBankAccount) =>
      account.accountAttribute === 'BASIC' && account.accountReferenceId !== editingAccount.value?.accountReferenceId)
    if (accountDraft.accountAttribute === 'BASIC' && hasOtherBasic) {
      actionError.value = '本部门已存在基本户（含停用账户），每个部门只能保留一个；请编辑现有基本户或选择其他账户类型。'
      return
    }
    saveAccountMutation.mutate({ form: { ...accountDraft }, account, epoch })
  }
  function changeOwnAccountStatus(account: InternalDepartmentBankAccount) {
    const active = account.status !== 'ACTIVE'
    if (statusAccountMutation.isLoading.value || !canChangeOwnAccount(account, active ? 'ENABLE_ACCOUNT' : 'DISABLE_ACCOUNT')) return
    statusAccountMutation.mutate({ account, active, epoch: ownBankScopeEpoch.value })
  }
  async function savePartyAccount() {
    const scope = scopeKey.value, owner = partyBankAccountOwner.value
    if (!scopeReady.value || !owner || savePartyAccountMutation.isLoading.value || !partyAccountEditorDialog.value) return
    if (!editingPartyAccount.value && !canCreatePartyAccount.value) return
    if (!await partyAccountValidation.validate() || scope !== scopeKey.value || owner !== partyBankAccountOwner.value || savePartyAccountMutation.isLoading.value || !partyAccountEditorDialog.value) return
    if (!editingPartyAccount.value && !canCreatePartyAccount.value) return
    const hasOtherBasic = (partyBankAccountsQuery.data.value?.accounts || []).some((account: InternalDepartmentBankAccount) =>
      account.accountAttribute === 'BASIC' && account.accountReferenceId !== editingPartyAccount.value?.accountReferenceId)
    if (classifiedPartyAccount.value && partyAccountDraft.accountAttribute === 'BASIC' && hasOtherBasic) {
      actionError.value = '该对象已存在基本户（含停用账户），每个对象只能保留一个；请编辑现有基本户或选择其他账户类型。'
      return
    }
    savePartyAccountMutation.mutate({ kind: owner.kind, partyId: owner.id, form: { ...partyAccountDraft }, account: editingPartyAccount.value })
  }
  return {
    directoryScopeOptions, directoryDepartment, directoryScopeLoading, selectDirectoryDepartment,
    scopeReady, canOpenFinancialDirectories,
    entryFormRoot: entryValidation.formRoot, entryErrors: entryValidation.fieldErrors, saveEntry,
    brandCustomerFormRoot: brandCustomerValidation.formRoot, brandCustomerErrors: brandCustomerValidation.fieldErrors, saveBrandCustomer,
    contactFormRoot: contactValidation.formRoot, contactErrors: contactValidation.fieldErrors, saveContact,
    accountFormRoot: accountValidation.formRoot, accountErrors: accountValidation.fieldErrors, saveAccount,
    partyAccountFormRoot: partyAccountValidation.formRoot, partyAccountErrors: partyAccountValidation.fieldErrors, savePartyAccount, canCreatePartyAccount,
    ownerView, directoryPage, directoryPageSize, directoryTotal, rememberOwnerMutation, restoreOwnerMutation, contactStatusMutation, invalidateAll,
    section,
    departmentId,
    scopeKey,
    keywordInput,
    keyword,
    directoryStatus,
    accountStatus,
    selectedEntryId,
    entryDialog,
    entryDraft,
    editingEntry,
    contactDialog,
    editingContact,
    contactDraft,
    accountDialog,
    editingAccount,
    accountDraft,
    partyBankAccountDialog,
    partyBankAccountOwner, classifiedPartyAccount,
    partyBankAccountStatus,
    partyAccountEditorDialog,
    editingPartyAccount,
    partyAccountDraft,
    selectedBrandId,
    brandCustomerDialog,
    brandCustomerDraft,
    actionError,
    actionNotice,
    selectedScope,
    isDepartmentDirectorySection,
    directoryLabel,
    departmentScopeError,
    directoryQuery,
    entries,
    selectedEntry,
    contactsQuery,
    brandQuery,
    visibleBrands,
    selectedBrand,
    brandContactsQuery,
    bankAccountsQuery,
    bankAccounts,
    canCreateOwnAccount,
    canChangeOwnAccount,
    changeOwnAccountStatus,
    partyBankAccountsQuery,
    partyBankAccounts,
    existingPartyBasicAccount,
    brandCustomersQuery,
    visibleBrandCustomers,
    queryError,
    openBrandCustomer,
    createBrandCustomerMutation,
    activeDirectoryKind,
    selectEntry,
    openEntry,
    openContact,
    saveEntryMutation,
    archiveEntryMutation,
    saveContactMutation,
    requestDeleteEntry,
    requestDeleteContact,
    openAccount,
    openPartyBankAccounts,
    openPartyBankAccount,
    saveAccountMutation,
    statusAccountMutation,
    savePartyAccountMutation,
    partyAccountStatusMutation,
    saveBrandContactMutation,
    requestDeleteBrandContact,
    requestDeleteAccount,
    requestDeletePartyAccount,
    applySearch,
    resetSearch,
    displayStatus,
  }
}

export type AccountSetManagementModel = ReturnType<typeof useAccountSetManagement>
