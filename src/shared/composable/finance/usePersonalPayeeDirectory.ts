import { computed, reactive, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { useLoginStore } from '../../stores/login'
import { useFormSubmitValidation } from '../useFormSubmitValidation'
import { financeDirectoryBankErrors, financeDirectoryNameErrors } from '../../mappings/financeDirectoryValidation'
import { usePersonalPayeeMaintenance } from './usePersonalPayeeMaintenance'
import type {
  FinancePayeeBankAccount,
  FinancePersonalPayee,
  FinancePersonalPayeeBankAccountInput,
  FinancePersonalPayeeDirectoryAdapter,
} from '../../types/finance/FinancePayee'

export interface PersonalPayeeDirectoryOptions {
  adapter: FinancePersonalPayeeDirectoryAdapter
  cacheKey: string
  active: MaybeRefOrGetter<boolean>
  scopeId: MaybeRefOrGetter<string>
  peopleOnly?: boolean
}

export function usePersonalPayeeDirectory(options: PersonalPayeeDirectoryOptions) {
  const queryClient = useQueryClient()
  const login = useLoginStore()
  const scopeId = computed(() => toValue(options.scopeId))
  const active = computed(() => toValue(options.active))
  const maintenance = usePersonalPayeeMaintenance({ ...options, readContext: options.adapter.readContext })
  const keywordInput = ref('')
  const keyword = ref('')
  const payeeStatus = ref('ACTIVE')
  const accountStatus = ref('ACTIVE')
  const selectedPayeeId = ref('')
  const payeeDialog = ref(false)
  const editingPayee = ref<FinancePersonalPayee | null>(null)
  const payeeDraft = ref('')
  const accountDialog = ref(false)
  const editingAccount = ref<FinancePayeeBankAccount | null>(null)
  const accountDraft = reactive<FinancePersonalPayeeBankAccountInput>({ accountName: '', bankName: '', accountNumber: '' })
  const actionError = ref('')
  const actionNotice = ref('')
  const payeeValidation = useFormSubmitValidation(() => financeDirectoryNameErrors(payeeDraft.value, '收款人姓名'))
  const accountValidation = useFormSubmitValidation(() => financeDirectoryBankErrors(accountDraft, { editing: Boolean(editingAccount.value) }))
  const queryRoot = computed(() => ['finance-personal-payees', options.cacheKey, login.authorizationKey, scopeId.value])

  function clearEditors(resetMessages = true) {
    payeeDialog.value = false; accountDialog.value = false
    editingPayee.value = null; editingAccount.value = null; payeeDraft.value = ''
    Object.assign(accountDraft, { accountName: '', bankName: '', accountNumber: '' })
    payeeValidation.reset()
    accountValidation.reset()
    if (resetMessages) { actionError.value = ''; actionNotice.value = '' }
  }
  watch([scopeId, () => login.authorizationKey, active], () => { selectedPayeeId.value = ''; clearEditors() })
  watch([maintenance.canMaintainPayees, maintenance.canMaintainBankAccounts], ([payees, accounts]) => {
    if (!payees || !accounts) clearEditors(false)
  })
  watch(selectedPayeeId, () => { accountDialog.value = false; accountValidation.reset() })
  const payeesQuery = useQuery<FinancePersonalPayee[], Error>({
    queryKey: computed(() => [...queryRoot.value, 'list', keyword.value, payeeStatus.value]),
    queryFn: () => options.adapter.listPayees(scopeId.value, keyword.value, payeeStatus.value),
    enabled: computed(() => active.value && Boolean(scopeId.value)),
    retry: false,
  })
  const payees = computed<FinancePersonalPayee[]>(() => payeesQuery.data.value || [])
  const selectedPayee = computed(() => payees.value.find(payee => payee.payeeId === selectedPayeeId.value) || null)
  const accountsQuery = useQuery<FinancePayeeBankAccount[], Error>({
    queryKey: computed(() => [...queryRoot.value, 'accounts', selectedPayeeId.value, accountStatus.value]),
    queryFn: () => options.adapter.listAccounts(scopeId.value, selectedPayeeId.value, accountStatus.value),
    enabled: computed(() => !options.peopleOnly && active.value && Boolean(scopeId.value && selectedPayeeId.value)),
    retry: false,
  })
  const accounts = computed<FinancePayeeBankAccount[]>(() => accountsQuery.data.value || [])
  const queryError = computed(() => maintenance.contextQuery.error.value?.message || payeesQuery.error.value?.message || accountsQuery.error.value?.message || '')

  function invalidate() {
    void queryClient.invalidateQueries(['finance-personal-payees', options.cacheKey])
  }
  const mutationContext = () => ({ token: `${login.authorizationKey}|${scopeId.value}` })
  const accountMutationContext = () => ({ ...mutationContext(), payeeId: selectedPayeeId.value })
  function isCurrent(context: { token: string; payeeId?: string } | undefined) {
    return context !== undefined && context.token === mutationContext().token
      && (context.payeeId === undefined || context.payeeId === selectedPayeeId.value)
  }
  function fail(error: unknown, _input: unknown, context: { token: string; payeeId?: string } | undefined) {
    if (context?.token !== mutationContext().token) return
    invalidate()
    if (error && typeof error === 'object' && 'status' in error && error.status === 403) {
      void maintenance.contextQuery.refetch.value()
    }
    if (!isCurrent(context)) return
    actionError.value = error instanceof Error ? error.message : '操作未完成，请刷新后重试'
    actionNotice.value = ''
  }
  function openPayee(payee: FinancePersonalPayee | null = null) {
    if (!maintenance.canMaintainPayees.value) return
    payeeValidation.reset()
    editingPayee.value = payee
    payeeDraft.value = payee?.displayName || ''
    payeeDialog.value = true
    actionError.value = ''
  }
  function openAccount(account: FinancePayeeBankAccount | null = null) {
    if (!maintenance.canMaintainBankAccounts.value) return
    accountValidation.reset()
    editingAccount.value = account
    Object.assign(accountDraft, {
      accountName: account?.accountName || '',
      bankName: account?.bankName || '',
      accountNumber: '',
    })
    accountDialog.value = true
    actionError.value = ''
  }
  async function savePayee() {
    const scope = scopeId.value, authorization = login.authorizationKey
    if (!maintenance.canMaintainPayees.value || !active.value || !scope || savePayeeMutation.isLoading.value || !payeeDialog.value) return
    if (!await payeeValidation.validate() || scope !== scopeId.value || authorization !== login.authorizationKey || !maintenance.canMaintainPayees.value || !payeeDialog.value || savePayeeMutation.isLoading.value) return
    savePayeeMutation.mutate({ displayName: payeeDraft.value.trim(), payee: editingPayee.value })
  }
  async function saveAccount() {
    const scope = scopeId.value, authorization = login.authorizationKey, payee = selectedPayee.value
    if (!maintenance.canMaintainBankAccounts.value || !active.value || !scope || !payee || !editingAccount.value && payee.status !== 'ACTIVE' || saveAccountMutation.isLoading.value || !accountDialog.value) return
    if (!await accountValidation.validate() || scope !== scopeId.value || authorization !== login.authorizationKey || payee.payeeId !== selectedPayeeId.value || !maintenance.canMaintainBankAccounts.value || !accountDialog.value || saveAccountMutation.isLoading.value) return
    saveAccountMutation.mutate({ ...accountDraft, account: editingAccount.value })
  }

  const savePayeeMutation = useMutation(
    (input: { displayName: string; payee: FinancePersonalPayee | null }) => input.payee
      ? options.adapter.updatePayee(scopeId.value, input.payee.payeeId, input.displayName, input.payee.version || 0)
      : options.adapter.createPayee(scopeId.value, input.displayName),
    { onMutate: mutationContext, onSuccess: (payee, input, context) => {
      invalidate()
      if (!isCurrent(context)) return
      payeeDialog.value = false
      if (!input.payee) selectedPayeeId.value = payee.payeeId
      actionNotice.value = input.payee ? '个人收款档案已更新' : '个人收款档案已新增'
      actionError.value = ''
    }, onError: fail },
  )
  const payeeStatusMutation = useMutation(
    (input: { payee: FinancePersonalPayee; active: boolean }) => options.adapter.setPayeeStatus(scopeId.value, input.payee.payeeId, input.active, input.payee.version || 0),
    { onMutate: mutationContext, onSuccess: (_, input, context) => { invalidate(); if (!isCurrent(context)) return; actionNotice.value = input.active ? '个人收款档案已恢复' : '个人收款档案已停用'; actionError.value = '' }, onError: fail },
  )
  const saveAccountMutation = useMutation(
    (input: { accountName: string; bankName: string; accountNumber: string; account: FinancePayeeBankAccount | null }) => {
      const payee = selectedPayee.value
      if (!payee) throw new Error('请先选择个人收款档案')
      const values = { accountName: input.accountName, bankName: input.bankName, accountNumber: input.accountNumber, accountAttribute: 'PRIVATE_RESERVE' as const }
      return input.account
        ? options.adapter.updateAccount(scopeId.value, payee.payeeId, input.account.accountReferenceId, values, input.account.version)
        : options.adapter.createAccount(scopeId.value, payee.payeeId, values)
    },
    { onMutate: accountMutationContext, onSuccess: (_, input, context) => {
      invalidate()
      if (!isCurrent(context)) return
      accountDialog.value = false; actionNotice.value = input.account ? '个人银行卡资料已更新' : '个人银行卡已新增'; actionError.value = ''
    }, onError: fail },
  )
  const accountStatusMutation = useMutation(
    (input: { account: FinancePayeeBankAccount; active: boolean }) => {
      const payee = selectedPayee.value
      if (!payee) throw new Error('请先选择个人收款档案')
      return options.adapter.setAccountStatus(scopeId.value, payee.payeeId, input.account.accountReferenceId, input.active, input.account.version)
    },
    { onMutate: accountMutationContext, onSuccess: (_, input, context) => { invalidate(); if (!isCurrent(context)) return; actionNotice.value = input.active ? '个人银行卡已恢复' : '个人银行卡已停用'; actionError.value = '' }, onError: fail },
  )

  function applySearch() { keyword.value = keywordInput.value.trim() }
  function resetSearch() { keywordInput.value = ''; keyword.value = ''; payeeStatus.value = 'ACTIVE' }

  return {
    payeeFormRoot: payeeValidation.formRoot, payeeErrors: payeeValidation.fieldErrors,
    accountFormRoot: accountValidation.formRoot, accountErrors: accountValidation.fieldErrors,
    ...maintenance,
    keywordInput, keyword, payeeStatus, accountStatus, selectedPayeeId, selectedPayee, payees, accounts,
    payeesQuery, accountsQuery, queryError, actionError, actionNotice,
    payeeDialog, editingPayee, payeeDraft, accountDialog, editingAccount, accountDraft,
    savePayeeMutation, payeeStatusMutation, saveAccountMutation, accountStatusMutation,
    openPayee, openAccount, savePayee, saveAccount, applySearch, resetSearch,
  }
}

export type PersonalPayeeDirectoryModel = ReturnType<typeof usePersonalPayeeDirectory>
