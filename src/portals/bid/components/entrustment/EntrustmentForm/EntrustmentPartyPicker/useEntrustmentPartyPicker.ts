import { listInternalBrandCompanyContacts, saveInternalBrandCompanyContact } from '../../../../services/finance/brandDirectory'
import * as owners from '../../../../services/foundation/owners'
import type { AccountSetContact } from '../../../../../../shared/types/finance/AccountSetManagementTypes'
import type { OwnerDirectoryPage } from '../../../../../../shared/types/OwnerDirectoryTypes'
import { computed, onMounted, onUnmounted, reactive, ref, unref, watch, type Ref } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { useRouter } from 'vue-router'
import type { Entrustment } from '../../../../types'
import { entrustmentPartyLabel } from '../../../../config/entrustment'
import { internalAuthorizationKey } from '../../../../services/internalTenderQueries'
import { hasWorkspaceAction } from '../../../../services/identityaccess/sessionScope'
import { hasInternalSession, internalIdentity } from '../../../../services/identityaccess/sessionScope'
import { listInternalDepartmentCustomers, listInternalCustomerContacts, saveDepartmentDirectoryEntry, saveDepartmentDirectoryContact, type InternalCustomerContact } from '../../../../services/foundation/directories'
import { listInternalSubjects } from '../../../../services/finance/directory'
import { CONTACT_DETAIL_MAX_LENGTH } from '../../../../../../shared/contactDetail'
import { useFormSubmitValidation } from '../../../../../../shared/composable/useFormSubmitValidation'

export type PartyKind = 'CUSTOMER' | 'OWNER' | 'TENDER_AGENT' | 'AGENT'
const directoryPageSize = 20

function usesOwnerDirectory(type: PartyKind): boolean {
  return type === 'OWNER' || type === 'TENDER_AGENT'
}
interface Entry { id: string; name: string; code: string; status: string; version?: number }
interface Draft { name: string; contact: string; phone: string }
export interface PartySelection {
  kind: PartyKind
  entryId: string | null
  contactId: string | null
  name: string
  contact: string
  phone: string
}
function blankState() {
  return {
    initialized: false, source: '', keyword: '', selectedId: '', contactId: '',
    mode: 'select' as 'select' | 'create', contactMode: false, saveToDirectory: false,
    createDraft: { name: '', contact: '', phone: '' }, ownerDraft: { name: '', contact: '', phone: '' },
    contactDraft: { name: '', phone: '' }, error: '', notice: '', requiresReselect: false,
    recovery: { name: '', entry: null as Entry | null },
  }
}

export function useEntrustmentPartyPicker(form: Ref<Entrustment>, apply: (selection: PartySelection) => void, taskDetailsOnly: () => boolean) {
  const router = useRouter(), queryClient = useQueryClient()
  const visible = ref(false), kind = ref<PartyKind>('CUSTOMER'), saving = ref(false), refreshing = ref(false)
  const refreshError = ref('')
  const ownerView = ref<'COMMON' | 'PUBLIC'>('COMMON'), directoryPage = ref(1), appliedKeyword = ref('')
  const states = reactive({ CUSTOMER: blankState(), OWNER: blankState(), TENDER_AGENT: blankState(), AGENT: blankState() })
  const state = computed(() => states[kind.value])
  const scope = computed(() => JSON.stringify([internalAuthorizationKey(), form.value.department, form.value.id]))
  const authorization = computed(internalAuthorizationKey)
  let epoch = 0, selectionRevision = 0, focusTimer: ReturnType<typeof setTimeout> | undefined
  const label = computed(() => kind.value === 'CUSTOMER' ? '客户' : entrustmentPartyLabel(kind.value))
  const isOwnerDirectory = computed(() => usesOwnerDirectory(kind.value))
  const canWriteDirectory = () => !taskDetailsOnly()
  const contactSelectionEnabled = computed(() => !taskDetailsOnly() || isOwnerDirectory.value)
  const title = computed(() => kind.value === 'AGENT' ? '选择承揽方'
    : taskDetailsOnly() && kind.value === 'CUSTOMER' ? '选择客户' : `选择或新增${label.value}`)
  const ownerViewLabel = computed(() => kind.value === 'OWNER' ? '业主' : label.value)
  const directoryKey = computed(() => ['internal', 'entrustment-party-picker', authorization.value, form.value.department, kind.value])
  const contactKey = computed(() => [...directoryKey.value, 'contacts', state.value.selectedId])
  async function readEntries(type: PartyKind, departmentId: string): Promise<Entry[]> {
    if (type === 'CUSTOMER') return listInternalDepartmentCustomers(departmentId)
    if (usesOwnerDirectory(type)) return []
    return (await listInternalSubjects('AGENT')).map(item => ({ id: item.subjectId, name: item.subjectName, code: item.subjectCode, status: item.status }))
  }
  async function readContacts(type: PartyKind, departmentId: string, entryId: string) {
    const contacts = await (type === 'CUSTOMER' ? listInternalCustomerContacts(entryId, departmentId)
      : usesOwnerDirectory(type) ? owners.listOwnerContacts(entryId, 'ACTIVE')
        : listInternalBrandCompanyContacts(entryId, departmentId, 'ACTIVE'))
    return contacts.filter(contact => contact.status === 'ACTIVE').map(contact => ({ ...contact, status: contact.status || 'ACTIVE', version: contact.version || 0 }))
  }
  const entriesQuery = useQuery<Entry[], Error>({
    queryKey: directoryKey,
    queryFn: () => readEntries(kind.value, form.value.department),
    enabled: computed(() => visible.value && !isOwnerDirectory.value && hasInternalSession.value && !!form.value.department), retry: false,
  })
  const contactsQuery = useQuery<InternalCustomerContact[], Error>({
    queryKey: contactKey,
    queryFn: () => readContacts(kind.value, form.value.department, state.value.selectedId),
    enabled: computed(() => visible.value && contactSelectionEnabled.value && hasInternalSession.value && !!form.value.department && !!state.value.selectedId), retry: false,
  })
  const ownerCondition = computed(() => JSON.stringify([authorization.value, form.value.department, kind.value, ownerView.value, appliedKeyword.value]))
  const previousOwnerCondition = ref('')
  const ownerQuery = useQuery<OwnerDirectoryPage & { condition: string }, Error>({
    queryKey: computed(() => [...directoryKey.value, 'page', ownerView.value, appliedKeyword.value, directoryPage.value]),
    queryFn: () => {
      const condition = ownerCondition.value
      return owners.listOwnerUnits({ view: ownerView.value, keyword: appliedKeyword.value, status: 'ACTIVE', page: directoryPage.value, pageSize: directoryPageSize }, { departmentId: form.value.department }).then(page => ({ ...page, condition }))
    },
    enabled: computed(() => visible.value && isOwnerDirectory.value && hasInternalSession.value && !!form.value.department && (ownerView.value === 'COMMON' || !!appliedKeyword.value)), retry: false, keepPreviousData: computed(() => previousOwnerCondition.value === ownerCondition.value),
  })
  watch(ownerQuery.data, page => { if (page?.condition === ownerCondition.value) previousOwnerCondition.value = page.condition })
  const selectedOwnerQuery = useQuery({
    queryKey: computed(() => [...directoryKey.value, 'owner', state.value.selectedId]),
    queryFn: () => owners.getOwnerUnit(state.value.selectedId),
    enabled: computed(() => visible.value && isOwnerDirectory.value && !!state.value.selectedId && hasInternalSession.value), retry: false,
  })
  const ownerResults = computed<OwnerDirectoryPage | undefined>(() => {
    const page = ownerQuery.data.value
    return page?.condition === ownerCondition.value ? page : undefined
  })
  const entries = computed(() => {
    const candidates: Entry[] = isOwnerDirectory.value ? ownerResults.value?.items ?? [] : entriesQuery.data.value ?? []
    return candidates.filter(entry => entry.status === 'ACTIVE')
  })
  const contacts = computed<InternalCustomerContact[]>(() => contactsQuery.data.value || [])
  const selected = computed(() => entries.value.find(entry => entry.id === state.value.selectedId) || (isOwnerDirectory.value && !selectedOwnerQuery.error.value && selectedOwnerQuery.data.value?.id === state.value.selectedId && selectedOwnerQuery.data.value?.status === 'ACTIVE' ? selectedOwnerQuery.data.value : undefined))
  const matches = computed(() => {
    const term = state.value.keyword.trim().toLocaleLowerCase()
    return entries.value.filter(entry => !term || `${entry.name} ${entry.code}`.toLocaleLowerCase().includes(term))
  })
  const directoryTotal = computed(() => isOwnerDirectory.value ? ownerResults.value?.total ?? 0 : matches.value.length)
  watch([directoryTotal, () => state.value.keyword], ([total, keyword], [, previousKeyword]) => {
    if (kind.value !== 'AGENT') return
    const lastPage = Math.max(1, Math.ceil(total / directoryPageSize))
    directoryPage.value = keyword === previousKeyword ? Math.min(directoryPage.value, lastPage) : 1
  })
  const items = computed(() => {
    const offset = (directoryPage.value - 1) * directoryPageSize
    const page = kind.value === 'AGENT' ? matches.value.slice(offset, offset + directoryPageSize) : matches.value
    return page.map(entry => ({ id: entry.id, label: entry.name, description: entry.code }))
  })
  const loading = computed(() => refreshing.value || (isOwnerDirectory.value ? ownerQuery.isFetching.value || (!!state.value.selectedId && selectedOwnerQuery.isFetching.value) : entriesQuery.isFetching.value) || (contactSelectionEnabled.value && !!state.value.selectedId && contactsQuery.isFetching.value))
  const searchDisabled = computed(() => saving.value || loading.value || (isOwnerDirectory.value && ownerView.value === 'PUBLIC' && !state.value.keyword.trim()))
  const queryError = computed(() => refreshError.value || (isOwnerDirectory.value ? ownerQuery.error.value?.message || selectedOwnerQuery.error.value?.message : entriesQuery.error.value?.message) || (contactSelectionEnabled.value && state.value.selectedId ? contactsQuery.error.value?.message : '') || '')
  const duplicateName = computed(() => state.value.mode === 'create' && entries.value.some(entry => entry.name === state.value.createDraft.name.trim()))
  const managementHref = computed(() => hasWorkspaceAction('OPEN_PARTY_DIRECTORY')
    ? router.resolve({ path: '/account-sets', query: { section: isOwnerDirectory.value ? 'OWNER' : kind.value, ...(state.value.selectedId ? { entryId: state.value.selectedId } : {}) } }).href : '')
  const ownerDraft = computed(() => state.value.mode === 'create' ? state.value.createDraft : state.value.ownerDraft)
  const confirmText = computed(() => {
    if (taskDetailsOnly()) return '确认选择'
    const current = state.value
    if (isOwnerDirectory.value) {
      return current.saveToDirectory ? '保存并用于本次' : '仅用于本次'
    }
    if (current.mode === 'create') return '创建并选用'
    if (current.contactMode) return '保存联系人并选用'
    return kind.value === 'AGENT' ? '仅用于本次' : '用于本次'
  })
  const confirmDisabled = computed(() => saving.value || state.value.requiresReselect && state.value.mode !== 'create')
  const { formRoot, fieldErrors, validate, reset: resetValidation } = useFormSubmitValidation((): Record<string, string> => {
    const current = state.value
    const errors: Record<string, string> = {}
    const draft = ownerDraft.value
    if (!isOwnerDirectory.value && current.mode === 'select' && !selected.value) {
      return { selectionId: `请选择${label.value}` }
    }
    if ((current.saveToDirectory || kind.value === 'CUSTOMER' && current.mode === 'create') && !draft.name.trim()) {
      errors.name = `请填写${label.value}名称后再建档`
    }
    if (current.mode === 'select' && !current.contactMode && current.contactId && !contacts.value.some(item => item.id === current.contactId)) {
      errors.contactId = '所选联系人已不可用，可以清空或重新选择'
    }
    if (current.mode === 'select' && current.contactMode && !current.contactDraft.name.trim()) {
      errors.contact = '请填写新增目录联系人的姓名'
    }
    const phone = current.mode === 'select' && current.contactMode ? current.contactDraft.phone : draft.phone
    if (phone.length > CONTACT_DETAIL_MAX_LENGTH) errors.phone = `联系方式不能超过${CONTACT_DETAIL_MAX_LENGTH}个字符`
    return errors
  })

  function currentParty(type: PartyKind) {
    const value = form.value
    switch (type) {
      case 'CUSTOMER': return { entryId: value.clientCustomerId, contactId: value.clientContactId, name: value.client, contact: value.clientContactName || '', phone: value.phone }
      case 'AGENT': return { entryId: value.agencyFinanceSubjectId, contactId: value.agencyContactId, name: value.agencyName, contact: value.agencyContact, phone: value.agencyPhone }
      case 'TENDER_AGENT': return { entryId: value.tenderAgentOwnerId, contactId: value.tenderAgentContactId, name: value.tenderAgentName, contact: value.tenderAgentContact, phone: value.tenderAgentPhone }
      case 'OWNER': return { entryId: value.ownerCustomerId, contactId: value.ownerContactId, name: value.ownerName, contact: value.ownerContact, phone: value.ownerPhone }
    }
  }
  function open(type: PartyKind) {
    resetValidation()
    epoch++; selectionRevision++; kind.value = type
    refreshError.value = ''
    const current = states[type], value = currentParty(type), source = JSON.stringify(value)
    if (!current.initialized || current.source !== source) {
      Object.assign(current, blankState(), { initialized: true, source,
        keyword: value.name,
        selectedId: value.entryId || '',
        contactId: contactSelectionEnabled.value ? value.contactId || '' : '',
        ownerDraft: { name: value.name, contact: contactSelectionEnabled.value ? value.contact : '', phone: contactSelectionEnabled.value ? value.phone : '' },
      })
    }
    ownerView.value = 'COMMON'
    resetDirectorySearch()
    visible.value = true
  }
  function select(id: string) {
    const entry = entries.value.find(item => item.id === id)
    if (!entry || saving.value || loading.value) return
    selectionRevision++
    Object.assign(state.value, { selectedId: id, contactId: '', contactMode: false, requiresReselect: false, error: '', notice: '', saveToDirectory: false })
    Object.assign(state.value.ownerDraft, { name: entry.name, contact: '', phone: '' })
  }
  function selectContact(id: string) {
    const contact = contacts.value.find(item => item.id === id)
    state.value.contactId = contact?.id || ''
    Object.assign(state.value.ownerDraft, { contact: contact?.name || '', phone: contact?.phone || contact?.email || '' })
    state.value.requiresReselect = false
  }
  function create() {
    if (kind.value === 'AGENT' || saving.value || (!canWriteDirectory() && !usesOwnerDirectory(kind.value))) return
    const currentValue = currentParty(kind.value)
    if (!state.value.createDraft.name) state.value.createDraft.name = state.value.keyword.trim()
    if (!state.value.createDraft.contact && currentValue.contact) state.value.createDraft.contact = currentValue.contact
    if (!state.value.createDraft.phone && currentValue.phone) state.value.createDraft.phone = currentValue.phone
    resetValidation(); state.value.mode = 'create'; state.value.error = ''; state.value.notice = ''
  }
  function back() {
    if (saving.value) return
    resetValidation()
    if (state.value.mode === 'create' || state.value.contactMode) {
      state.value.mode = 'select'; state.value.contactMode = false; state.value.error = ''
    } else visible.value = false
  }
  function startContact() {
    const currentValue = currentParty(kind.value)
    resetValidation()
    if (!state.value.contactDraft.name && currentValue.contact) state.value.contactDraft.name = currentValue.contact
    if (!state.value.contactDraft.phone && currentValue.phone) state.value.contactDraft.phone = currentValue.phone
    state.value.contactMode = true; state.value.error = ''; state.value.notice = ''
    state.value.requiresReselect = false; state.value.saveToDirectory = false
  }
  function editOwnerSnapshot() {
    state.value.contactId = ''
    state.value.requiresReselect = false
  }
  function editOwnerName() {
    if (state.value.selectedId && state.value.ownerDraft.name !== selected.value?.name) {
      Object.assign(state.value, { selectedId: '', contactMode: false })
      Object.assign(state.value.ownerDraft, { contact: '', phone: '' })
      editOwnerSnapshot()
    }
  }
  function invalidateEntry() {
    Object.assign(state.value, { selectedId: '', contactId: '', requiresReselect: true,
      notice: '原选择的单位已不可用，请重新选择；本次填写内容已保留。' })
  }
  function reconcile() {
    if (!visible.value || refreshing.value || loading.value || queryError.value) return
    const current = state.value
    if (current.selectedId && !selected.value) {
      invalidateEntry()
    } else if (!contactsQuery.isFetching.value && !contactsQuery.error.value && current.contactId && !contacts.value.some(contact => contact.id === current.contactId)) {
      current.contactId = ''; current.requiresReselect = true
      current.notice = '原选择的联系人已不可用，请重新选择或新增联系人。'
    }
  }
  watch([entries, contacts, loading], reconcile)
  async function refresh() {
    if (!visible.value || refreshing.value || saving.value) return
    const token = epoch, revision = selectionRevision
    refreshing.value = true; refreshError.value = ''
    try {
      if (isOwnerDirectory.value) {
        if (ownerView.value === 'COMMON' || appliedKeyword.value) await ownerQuery.refetch.value()
        if (state.value.selectedId) await selectedOwnerQuery.refetch.value()
      } else await unref(entriesQuery.refetch)()
      if (token === epoch && revision === selectionRevision && !entriesQuery.error.value && state.value.selectedId && !selected.value) invalidateEntry()
      if (token === epoch && revision === selectionRevision && contactSelectionEnabled.value && state.value.selectedId) await unref(contactsQuery.refetch)()
    } catch (error) {
      if (token === epoch) refreshError.value = error instanceof Error ? error.message : '目录刷新失败，请重试。'
    } finally {
      refreshing.value = false
      if (token === epoch && revision === selectionRevision) reconcile()
    }
  }
  function onFocus() {
    if (!visible.value || document.visibilityState === 'hidden') return
    if (focusTimer) clearTimeout(focusTimer)
    focusTimer = setTimeout(() => { focusTimer = undefined; void refresh() }, 80)
  }
  onMounted(() => { window.addEventListener('focus', onFocus); document.addEventListener('visibilitychange', onFocus) })
  onUnmounted(() => {
    epoch++
    if (focusTimer) clearTimeout(focusTimer)
    window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onFocus)
  })
  watch(visible, value => { if (!value) { epoch++; resetValidation() } }, { flush: 'sync' })
  watch(scope, () => {
    resetValidation()
    visible.value = false; epoch++
    for (const current of Object.values(states)) Object.assign(current, blankState())
  }, { flush: 'sync' })

  const createEntry = useMutation<Entry, Error, { kind: 'CUSTOMER' | 'OWNER'; departmentId: string; name: string }>((input) =>
    input.kind === 'OWNER' ? owners.saveOwnerUnit({ departmentId: input.departmentId }, input.name, null) : saveDepartmentDirectoryEntry(input.kind, input.departmentId, input.name, null), { retry: false })
  const createContact = useMutation<AccountSetContact | InternalCustomerContact, Error, { kind: PartyKind; departmentId: string; entryId: string; name: string; phone: string }>((input) =>
    input.kind === 'AGENT' ? saveInternalBrandCompanyContact(input.entryId, input.departmentId, null, { name: input.name, position: '', phone: input.phone, email: '' })
      : input.kind === 'CUSTOMER' ? saveDepartmentDirectoryContact(input.kind, input.departmentId, input.entryId, null, { name: input.name, position: '', phone: input.phone, email: '' })
        : owners.saveOwnerContact(input.entryId, null, { name: input.name, position: '', phone: input.phone, email: '' }), { retry: false })

  const rememberOwnerMutation = useMutation((id: string) => owners.rememberOwner(id, { departmentId: form.value.department }), { retry: false })
  function resetDirectorySearch() {
    appliedKeyword.value = ''
    directoryPage.value = 1
    refreshError.value = ''
  }
  function searchDirectory() {
    if (!visible.value || searchDisabled.value) return
    if (kind.value === 'AGENT') {
      directoryPage.value = 1
      void refresh()
      return
    }
    const keyword = state.value.keyword.trim()
    if (appliedKeyword.value === keyword && directoryPage.value === 1) {
      void refresh()
      return
    }
    refreshError.value = ''
    appliedKeyword.value = keyword
    directoryPage.value = 1
  }
  async function rememberSelectedOwner() {
    if (!selected.value || saving.value) return
    try { await rememberOwnerMutation.mutateAsync(selected.value.id); state.value.notice = '已加入本部门常用'; await ownerQuery.refetch.value() }
    catch (error) { state.value.error = error instanceof Error ? error.message : '加入常用失败' }
  }
  async function confirm() {
    if (confirmDisabled.value || loading.value || queryError.value || !visible.value) return
    const current = state.value, type = kind.value, token = epoch, revision = selectionRevision, ownerScope = scope.value
    const departmentId = form.value.department, key = [...directoryKey.value], recovery = current.recovery
    const active = () => visible.value && hasInternalSession.value && epoch === token && selectionRevision === revision && scope.value === ownerScope
    const authorized = () => scope.value === ownerScope && hasInternalSession.value
    if (!await validate() || !active() || confirmDisabled.value || loading.value || queryError.value) return
    const ownerDirectory = usesOwnerDirectory(type)
    const partyLabel = ownerViewLabel.value
    const sourceDraft = ownerDraft.value
    const draft: Draft = { name: sourceDraft.name.trim(), contact: sourceDraft.contact.trim(), phone: sourceDraft.phone }
    if (current.mode === 'select' && current.contactMode) {
      draft.contact = current.contactDraft.name.trim(); draft.phone = current.contactDraft.phone
    }
    let entry = current.mode === 'create' ? undefined : selected.value
    let contact: InternalCustomerContact | AccountSetContact | undefined = current.mode === 'select' && !current.contactMode ? contacts.value.find(item => item.id === current.contactId) : undefined
    const persistEntry = canWriteDirectory() && (current.saveToDirectory || type === 'CUSTOMER' && current.mode === 'create')
    const persistContact = canWriteDirectory() && Boolean(draft.contact) && (persistEntry || current.mode === 'select' && current.contactMode)
    current.error = ''; saving.value = true
    try {
      if (entry && ownerDirectory) {
        const latest = await owners.getOwnerUnit(entry.id)
        if (!active()) return
        if (latest.status !== 'ACTIVE') { invalidateEntry(); throw new Error(`原${partyLabel}已归档，请重新选择。`) }
      }
      if (entry && current.mode === 'select' && !current.contactMode && current.contactId) {
        const latestContacts = await readContacts(type, departmentId, entry.id)
        if (!active()) return
        contact = latestContacts.find(item => item.id === current.contactId)
        if (!contact) {
          current.contactId = ''; current.requiresReselect = true
          throw new Error(`原${partyLabel}联系人已不可用，可以清空或重新选择。`)
        }
      }
      if (persistEntry) {
        if (!entry || entry.name !== draft.name) {
          if (type === 'AGENT') throw new Error('请选择已有品牌公司作为承揽方。')
          entry = recovery.name === draft.name ? recovery.entry || undefined : undefined
          if (!entry) {
            const created: Entry | undefined = await createEntry.mutateAsync({ kind: type === 'CUSTOMER' ? 'CUSTOMER' : 'OWNER', departmentId, name: draft.name })
            if (!created?.id) throw new Error('单位建档未返回有效记录，请刷新目录后核对。')
            entry = created
            // 只记录本次创建的恢复标识；关闭或身份变化后不触碰新的面板与主表单。
            recovery.name = draft.name; recovery.entry = created
            if (authorized()) queryClient.setQueryData<Entry[]>(key, previous => [...(previous || []).filter(item => item.id !== created.id), created])
          }
        }
      }
      if (persistContact) {
        if (!active()) return
        if (!entry) throw new Error('单位建档尚未完成，请重试。')
        const entryId = entry.id, contactsKey = [...key, 'contacts', entryId]
        const latest = await queryClient.fetchQuery<InternalCustomerContact[], Error>(contactsKey, () => readContacts(type, departmentId, entryId), { staleTime: 0 })
        if (!active()) return
        contact = latest.find(item => item.name.trim() === draft.contact && (item.phone || item.email || '') === draft.phone)
        if (!contact) contact = await createContact.mutateAsync({ kind: type, departmentId, entryId, name: draft.contact, phone: draft.phone })
        if (!contact?.id) throw new Error('联系人保存未返回有效记录，请刷新目录后核对。')
        if (authorized()) {
          const saved = contact
          queryClient.setQueryData(contactsKey, [...latest.filter(item => item.id !== saved.id), saved])
          const directoryKind = ownerDirectory ? 'OWNER' : type
          void queryClient.invalidateQueries(['internal', 'account-set-management-directory', directoryKind, departmentId])
          void queryClient.invalidateQueries(['internal', 'account-set-management-contacts', directoryKind, departmentId])
          void queryClient.invalidateQueries(['internal', 'finance', 'brand-companies', departmentId])
        }
      }
      if (ownerDirectory && entry && canWriteDirectory()) {
        await rememberOwnerMutation.mutateAsync(entry.id)
        if (authorized()) void queryClient.invalidateQueries(['internal', 'entrustment-party-picker'])
      }
      if (!active()) return
      apply({ kind: type, entryId: entry?.id || null, contactId: contact?.id || null, ...draft })
      current.source = JSON.stringify(currentParty(type))
      current.selectedId = entry?.id || ''
      current.contactId = contact?.id || ''
      Object.assign(current.ownerDraft, draft)
      Object.assign(current.createDraft, { name: '', contact: '', phone: '' })
      Object.assign(current.contactDraft, { name: '', phone: '' })
      current.recovery = { name: '', entry: null }
      current.saveToDirectory = false
      current.mode = 'select'; current.contactMode = false; current.notice = ''
      visible.value = false
    } catch (error) {
      if (active()) current.error = `${recovery.entry ? '单位已建档，联系人保存未完成，可重试：' : ''}${error instanceof Error ? error.message : '操作未完成，请重试。'}`
    } finally { saving.value = false }
  }
  return { visible, kind, state, label, title, items, selected, contacts, contactSelectionEnabled, loading, saving, queryError, duplicateName, formRoot, fieldErrors,
    isOwnerDirectory, ownerViewLabel, ownerView, directoryPage, directoryPageSize, directoryTotal, searchDisabled, searchDirectory, resetDirectorySearch, refresh, rememberSelectedOwner,
    managementHref, ownerDraft, confirmText, confirmDisabled, open, select, selectContact, create, back, startContact, editOwnerName, editOwnerSnapshot, confirm }
}
