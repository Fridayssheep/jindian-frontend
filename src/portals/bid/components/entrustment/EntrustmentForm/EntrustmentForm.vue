<script setup lang="ts">
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { useEditorDrafts } from '../../../services/useEditorDrafts'
import { storeToRefs } from 'pinia'
import { useSessionInteractionStore } from '../../../stores/sessionInteraction'
import { computed, onMounted, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowDown, Close, Delete, Plus } from '@element-plus/icons-vue'
import { useCascaderAreaData } from '@vant/area-data'
import { emptyEntrustment } from '../../../services/entrustmentDefaults'
import type { Entrustment, Project } from '../../../types'
import { bondAccountFields, customerFields, projectFields, tenderAgentFields, agencyFields } from '../../../config/entrustment'
import EntrustmentBondAccount from './EntrustmentBondAccount/EntrustmentBondAccount.vue'
import EntrustmentFields from '../../EntrustmentFields/EntrustmentFields.vue'
import ProjectPicker from '../../ProjectPicker/ProjectPicker.vue'
import EntrustmentPartyPicker from './EntrustmentPartyPicker/EntrustmentPartyPicker.vue'
import type { PartyKind, PartySelection } from './EntrustmentPartyPicker/useEntrustmentPartyPicker'
import { internalAuthorizationKey } from '../../../services/internalTenderQueries'
import { useBidBusinessContext } from '../../../composable/identityaccess/useBidBusinessContext'
import type { InternalCustomerContact } from '../../../services/foundation/directories'
import { hasInternalSession, internalIdentity } from '../../../services/identityaccess/sessionScope'
import { getInternalEntrustmentDefaults, type InternalEntrustmentDefaults } from '../../../services/identityaccess/session'
import { getInternalTenderDictionaries, getInternalTenderEntrustmentDetail, getInternalTenderEntrustmentDraft, internalTenderEntrustmentDraftQueryKey, getInternalTenderEntrustment, createInternalTenderEntrustment, saveInternalTenderEntrustmentDetails, submitInternalTenderEntrustment, type InternalTenderEntrustmentDetail, type InternalTenderEntrustmentDetails, type InternalTenderEntrustmentDraft, type InternalTenderEntrustmentRow } from '../../../services/tender/entrustments'
import { renameInternalTenderEntrustment } from '../../../services/tender/entrustments'
import { listInternalCustomerContacts, listInternalDepartmentCustomers } from '../../../services/foundation/directories'
import { listInternalSubjects } from '../../../services/finance/directory'
import type { ExternalEntrustmentSubmission } from '../../../services/tender/externalEntrustments'
import { listInternalProjectLibrary } from '../../../services/foundation/projects'
import { apiDictionaryTypes, backendOptions, BOND_EXEMPTION, fromInternalTenderDraft, hasCostEstimateInput, HISTORICAL_BOND_TYPE_NAMES, savedManualEntrustmentName, toInternalTenderDetails, type TenderDictionarySet } from '../../../services/internalEntrustmentMapping'
import { listOrganizationPersons, type OrganizationPerson } from '../../../services/organizationApi'
import type { Field } from '../../../config/entrustment'
import { statusLabel as enumStatusLabel } from '../../../../../shared/labels/statusCatalog'
import { createFormRowKey, submitFormOnEnter, useFormSubmitValidation } from '../../../../../shared/composable/useFormSubmitValidation'
import { beijingEntrustmentInstant, prefillExternalReview } from './externalReviewPrefill'

const props = defineProps<{ review?: { row: InternalTenderEntrustmentRow; submission: ExternalEntrustmentSubmission }; reviewBusy?: boolean }>()
const emit = defineEmits<{
  accept: [input: { id: string; version: number; mode: string; projectId: string | null; projectName: string; declaredProjectName: string; openingDeadline: string | null; externalDetails: InternalTenderEntrustmentDetails }]
}>()

const { sessionError: internalSessionError } = storeToRefs(useSessionInteractionStore())
const route = useRoute(), router = useRouter()
interface AreaNode { text: string; value: string; children?: AreaNode[] }
interface RegionOption { label: string; value: string; children?: RegionOption[] }
const regionNameByCode = new Map<string, string>()
function mapRegionOption(node: AreaNode): RegionOption {
  regionNameByCode.set(node.value, node.text)
  return { label: node.text, value: node.value, ...(node.children?.length ? { children: node.children.map(mapRegionOption) } : {}) }
}
const regionOptions: RegionOption[] = (useCascaderAreaData() as AreaNode[]).map(mapRegionOption)
const locationRegion = ref<string[]>([])
function blank(): Entrustment {
  return { ...emptyEntrustment(), qualifications: [{ name: '', level: '' }], costs: [{ scope: '', definition: '', amount: null }] }
}
const form = ref<Entrustment>(blank()), picker = ref(false)
const formRowKey = createFormRowKey()
const loading = ref(false), busy = ref(false), message = ref(''), loadError = ref(''), actionError = ref(''), initialized = ref(false)
const requiredFieldMessages = computed<Partial<Record<keyof Entrustment, string>>>(() => ({
  clientCustomerId: '请选择报备客户。',
  projectName: '请填写项目名称或关联已有项目。',
  businessType: '请选择业务大类。',
  location: form.value.projectId ? '关联项目缺少所在地，请完善项目资料或解除关联后填写。' : '请选择项目所在地。',
  engineeringType: '请选择主要工程类型。',
  targetAmount: '请填写项目标的额。',
  bondType: '请选择保证金类型。',
  ...(form.value.bondType && form.value.bondType !== BOND_EXEMPTION.code ? { bondAmount: '请填写保证金／保函费金额。' } : {}),
  registrationFeeRequired: '请选择是否需要报名费。',
  ...(form.value.registrationFeeRequired === true ? { registrationFee: '请填写报名费金额。' } : {}),
  directorFree: '请选择是否要求总监无在建工程。',
  paymentMethod: '请选择支付形式。',
  agencyFinanceSubjectId: '请选择承揽方。',
}))
const requiredFields = computed(() => new Set(Object.keys(requiredFieldMessages.value) as (keyof Entrustment)[]))
const hasQualificationInput = computed(() => form.value.qualifications.some(item => item.name || item.level))
const hasCostInput = computed(() => form.value.costs.some(hasCostEstimateInput))
function qualificationRequired(index: number) {
  const item = form.value.qualifications[index]
  return Boolean(item?.name || item?.level) || (!hasQualificationInput.value && index === 0)
}
function costRequired(index: number) {
  const item = form.value.costs[index]
  return Boolean(item && hasCostEstimateInput(item)) || (!hasCostInput.value && index === 0)
}
const row = ref<Awaited<ReturnType<typeof getInternalTenderEntrustment>> | null>(null)
const { formRoot, fieldErrors, validate: validateSubmission, reset: resetValidation } = useFormSubmitValidation(() => {
  const errors: Record<string, string> = {}
  for (const key of requiredFields.value) {
    const value = form.value[key]
    if (value == null || (typeof value === 'string' && !value.trim())) errors[key] = requiredFieldMessages.value[key]!
  }
  const selectedDepartment = form.value.department
  if (!selectedDepartment || (!row.value && !availableDepartments.value.some(department => department.departmentId === selectedDepartment))) {
    errors.department = '请选择有效的投标部门。'
  }
  if (!form.value.qualifications.length) errors.qualifications = '请至少填写一条承揽资质。'
  for (const [index, item] of form.value.qualifications.entries()) {
    if (!qualificationRequired(index)) continue
    if (!item.name) errors[`qualifications.${index}.name`] = '请选择资质名称。'
    if (!item.level) errors[`qualifications.${index}.level`] = '请选择资质等级。'
  }
  if (!form.value.costs.length) errors.costs = '请至少填写一条工程造价。'
  for (const [index, item] of form.value.costs.entries()) {
    if (!costRequired(index)) continue
    if (!item.scope) errors[`costs.${index}.scope`] = '请选择工程范围。'
    if (!item.definition) errors[`costs.${index}.definition`] = '请选择造价定义。'
    if (item.amount == null) errors[`costs.${index}.amount`] = '请填写造价金额。'
  }
  return errors
})
const editableStatusLabel = computed(() => enumStatusLabel('bid.entrustment', row.value?.status))
const latestReviewReason = ref<string | null>(null)
const dictionaries = ref<TenderDictionarySet>({}), baseline = ref(JSON.stringify(form.value))
const defaults = ref<InternalEntrustmentDefaults | null>(null)
const businessContext = useBidBusinessContext()
const reviewInDepartment = computed(() => Boolean(props.review?.row.departmentId
  && businessContext.selectedDepartmentId.value === props.review.row.departmentId))
const formBusy = computed(() => busy.value || props.reviewBusy === true)
const canLinkProject = computed(() => !props.review || props.review.row.allowedActions?.includes('REVIEW_ACCEPT_EXISTING_PROJECT') === true)
const reviewProjectId = computed(() => form.value.projectId || null)
const reviewAcceptMode = computed(() => reviewProjectId.value ? 'EXISTING_PROJECT' : 'NEW_PROJECT_DECLARATION')
const canAcceptReview = computed(() => props.review?.row.allowedActions?.includes(reviewProjectId.value
  ? 'REVIEW_ACCEPT_EXISTING_PROJECT'
  : 'REVIEW_ACCEPT_FILING') === true)
const bondPanel = ref<InstanceType<typeof EntrustmentBondAccount>>()
const partyPicker = ref<InstanceType<typeof EntrustmentPartyPicker>>()
const customerContactLabel = ref({ id: '', name: '' })
const departmentPersons = ref<OrganizationPerson[]>([])
const directoryLoadErrors = ref<string[]>([])
const localDraftRestored = ref(false)
const editorDrafts = useEditorDrafts()
const localDraftKey = computed(() => editorDrafts.key('entrustment', typeof route.params.id === 'string' ? route.params.id : 'new'))
/** 新建模式以服务端 entrustment-defaults 为权威创建部门候选；外部审核场景沿用审核对象所属部门。 */
const availableDepartments = computed(() => {
  if (props.review) {
    const reviewDepartmentId = props.review.row.departmentId
    const matched = businessContext.contexts.value.find(context => context.departmentId === reviewDepartmentId)
    return matched ? [{ departmentId: matched.departmentId, departmentName: matched.departmentName }] : []
  }
  return defaults.value?.departments || []
})
const departmentDisplayName = computed(() => availableDepartments.value.find(item => item.departmentId === form.value.department)?.departmentName
  || defaults.value?.departments.find(item => item.departmentId === form.value.department)?.departmentName
  || businessContext.contexts.value.find(context => context.departmentId === form.value.department)?.departmentName
  || (row.value && form.value.department ? '原归属部门' : ''))
const customerFieldDisplayValues = computed(() => {
  const contact = form.value.clientContactName || (customerContactLabel.value.id === form.value.clientContactId ? customerContactLabel.value.name : '')
  return {
    department: departmentDisplayName.value,
    clientCustomerId: form.value.client || '',
    clientContactId: contact,
  }
})
const agencyFieldDisplayValues = computed(() => ({
  agencyFinanceSubjectId: form.value.agencyName || '',
  agencyContact: form.value.agencyContact,
}))
const tenderAgentFieldDisplayValues = computed(() => ({
  tenderAgentName: form.value.tenderAgentName,
  tenderAgentContact: form.value.tenderAgentContact,
}))
const projectChanged = computed(() =>
  (row.value?.projectId || null) !== (form.value.projectId || null)
  || (row.value?.projectNameSnapshot ?? '') !== form.value.projectName.trim(),
)
const dirty = computed(() => JSON.stringify(form.value) !== baseline.value)
const canSelectDepartment = computed(() => !props.review && !row.value && availableDepartments.value.length > 1)
const canCreate = computed(() => hasInternalSession.value && availableDepartments.value.length > 0)
const canEdit = computed(() => {
  if (props.review) return initialized.value && reviewInDepartment.value
  if (row.value) return row.value.allowedActions?.includes('SAVE_DRAFT') === true
  return canCreate.value
})
const canSubmit = computed(() => {
  if (props.review) return false
  if (row.value) return row.value.allowedActions?.includes('SUBMIT') === true
  return canCreate.value
})
const isConnected = computed(() => hasInternalSession.value)
const dynamicCustomerFields = computed(() => customerFields.filter(field => field.key !== 'department').map(field => {
  if (field.key === 'client') return { ...field, key: 'clientCustomerId' as const, type: 'picker' as const, pickerPlaceholder: '点击选择或新增客户' }
  if (field.key === 'businessContact') return { ...field, type: 'select' as const, options: departmentPersons.value.map(person => person.displayName) }
  return field
}).flatMap(field => field.key === 'clientCustomerId' ? [field, { key: 'clientContactId' as const, label: '客户联系人', type: 'picker' as const, pickerPlaceholder: '点击选择联系人' }] : [field]))
const dynamicProjectFields = computed(() => projectFields.map(field => {
  const dictType = ({ businessType: 'BUSINESS_CATEGORY', engineeringType: 'ENGINEERING_TYPE', bondType: 'BOND_TYPE', paymentMethod: 'PAYMENT_METHOD' } as Record<string, string>)[field.key]
  if (field.key === 'location') return { ...field, readonly: Boolean(form.value.projectId) }
  if (field.key === 'bondAmount' || field.key === 'bondDeadline') {
    return { ...field, readonly: form.value.bondType === BOND_EXEMPTION.code }
  }
  if (!dictType) return field
  const options: NonNullable<Field['options']> = backendOptions(dictionaries.value, dictType === 'BUSINESS_CATEGORY' ? 'businessType' : dictType === 'ENGINEERING_TYPE' ? 'engineeringType' : dictType === 'BOND_TYPE' ? 'bondType' : 'paymentMethod')
  if (field.key === 'bondType') {
    options.push({ label: BOND_EXEMPTION.label, value: BOND_EXEMPTION.code })
    const code = form.value.bondType
    const historicalName = HISTORICAL_BOND_TYPE_NAMES[code]
    if (historicalName) options.push({ label: historicalName + '（历史记录）', value: code, disabled: true })
  }
  return { ...field, options }
}))
watch(() => form.value.bondType, code => {
  if (code === BOND_EXEMPTION.code) {
    form.value.bondAmount = null
    form.value.bondDeadline = ''
    clearBondBinding()
    form.value.bondAccountName = ''
    form.value.bondAccountCity = ''
    form.value.bondBankName = ''
    form.value.bondBankNumber = ''
    form.value.bondReceiptRemark = ''
  }
})
const qualificationOptions = computed(() => backendOptions(dictionaries.value, 'qualification'))
const levelOptions = computed(() => backendOptions(dictionaries.value, 'level'))
const scopeOptions = computed(() => backendOptions(dictionaries.value, 'scope'))
const definitionOptions = computed(() => backendOptions(dictionaries.value, 'definition'))
const queryClient = useQueryClient()
const dictionaryQueryKey = ['internal', 'tender', 'dictionaries', apiDictionaryTypes()]
const createMutation = useMutation(createInternalTenderEntrustment, { retry: false })
const renameMutation = useMutation(
  (input: { id: string; version: number; changes: Parameters<typeof renameInternalTenderEntrustment>[2] }) => renameInternalTenderEntrustment(input.id, input.version, input.changes),
  { retry: false },
)
const saveDetailsMutation = useMutation(
  (input: { id: string; version: number; details: InternalTenderEntrustmentDetails }) => saveInternalTenderEntrustmentDetails(input.id, input.version, input.details),
  { retry: false },
)
const submitMutation = useMutation((input: { id: string; version: number }) => submitInternalTenderEntrustment(input.id, input.version), { retry: false })
function openQuickParty(kind: PartyKind): void {
  if (!form.value.department || (!row.value && !departmentDisplayName.value)) { ElMessage.warning('请先选择投标部门。'); return }
  partyPicker.value?.open(kind)
}
function openOwnerPicker(): void { openQuickParty('OWNER') }
function activateOwnerPicker(event: MouseEvent): void {
  if (!(event.target instanceof Element && event.target.closest('button'))) openOwnerPicker()
}
function clearPartyPicker(key: keyof Entrustment): void {
  if (key === 'clientCustomerId') {
    Object.assign(form.value, { clientCustomerId: null, clientContactId: null, client: '', clientContactName: '', phone: '' })
    customerContactLabel.value = { id: '', name: '' }
  } else if (key === 'clientContactId') {
    Object.assign(form.value, { clientContactId: null, clientContactName: '', phone: '' })
    customerContactLabel.value = { id: '', name: '' }
  } else if (key === 'agencyContact') {
    Object.assign(form.value, { agencyContactId: null, agencyContact: '', agencyPhone: '' })
  } else if (key === 'tenderAgentContact') {
    Object.assign(form.value, { tenderAgentContactId: null, tenderAgentContact: '', tenderAgentPhone: '' })
  } else if (key === 'agencyFinanceSubjectId') {
    Object.assign(form.value, { agencyFinanceSubjectId: null, agencyCustomerId: null, agencyContactId: null, agencyName: '', agencyContact: '', agencyPhone: '' })
  } else if (key === 'tenderAgentName') {
    Object.assign(form.value, { tenderAgentName: '', tenderAgentContact: '', tenderAgentPhone: '', tenderAgentOwnerId: null, tenderAgentContactId: null })
  }
}
function clearOwnerContact(): void {
  Object.assign(form.value, { ownerContact: '', ownerPhone: '', ownerContactId: null })
}
function clearOwnerFormUnit(): void {
  Object.assign(form.value, { ownerName: '', ownerContact: '', ownerPhone: '', ownerCustomerId: null, ownerContactId: null })
}
function applyParty(selection: PartySelection): void {
  if (selection.kind === 'CUSTOMER') {
    customerContactLabel.value = { id: selection.contactId || '', name: selection.contact }
    Object.assign(form.value, { clientCustomerId: selection.entryId, clientContactId: selection.contactId, client: selection.name, clientContactName: selection.contact, phone: selection.phone })
  } else if (selection.kind === 'AGENT') {
    Object.assign(form.value, { agencyFinanceSubjectId: selection.entryId, agencyCustomerId: null, agencyContactId: selection.contactId,
      agencyName: selection.name, agencyContact: selection.contact, agencyPhone: selection.phone })
  } else if (selection.kind === 'TENDER_AGENT') {
    Object.assign(form.value, { tenderAgentName: selection.name, tenderAgentContact: selection.contact, tenderAgentPhone: selection.phone,
      tenderAgentOwnerId: selection.entryId, tenderAgentContactId: selection.contactId })
  } else {
    Object.assign(form.value, { ownerName: selection.name, ownerContact: selection.contact, ownerPhone: selection.phone, ownerCustomerId: selection.entryId, ownerContactId: selection.contactId })
  }
}
// 恢复草稿时只补齐联系人展示名称，不以目录的新值覆盖委托快照。
watch([() => form.value.clientCustomerId, () => form.value.clientContactId, internalAuthorizationKey], async ([entryId, contactId, scope]) => {
  if (!hasInternalSession.value || !entryId || !contactId || customerContactLabel.value.id === contactId) return
  const departmentId = form.value.department
  try {
    const contacts = await queryClient.fetchQuery<InternalCustomerContact[], Error>(
      ['internal', 'entrustment-party-picker', scope, departmentId, 'CUSTOMER', 'contacts', entryId],
      () => listInternalCustomerContacts(entryId, departmentId),
    )
    if (hasInternalSession.value && internalAuthorizationKey() === scope && form.value.clientCustomerId === entryId && form.value.clientContactId === contactId) {
      customerContactLabel.value = { id: contactId, name: contacts.find(item => item.id === contactId)?.name || '' }
    }
  } catch { /* 名称仍可从选择入口重新读取，不覆盖已有联系方式。 */ }
})

function cacheFormLocally(): void {
  if (props.review || !initialized.value || !dirty.value) return
  try {
    editorDrafts.write(localDraftKey.value, JSON.stringify({ savedAt: new Date().toISOString(), manualNameInput: true, form: form.value }), 'local')
  } catch {
    // 本机存储不可用时仍保留后端草稿流程，不阻断表单操作。
  }
}

async function restoreLocalDraft(): Promise<void> {
  const draftKey = localDraftKey.value
  try {
    const raw = editorDrafts.read(draftKey, 'local')
    if (!raw) return
    const cached = JSON.parse(raw) as { manualNameInput?: boolean; form?: Partial<Entrustment> }
    if (!cached.form || typeof cached.form !== 'object' || typeof cached.form.projectName !== 'string') return
    const fallback = blank()
    // 早期本机草稿的 projectName 保存的是委托名称。
    const hasSeparateNames = typeof cached.form.entrustmentName === 'string'
    let projectName = cached.form.projectName
    if (!hasSeparateNames) {
      const projectId = cached.form.projectId
      projectName = projectId && projectId === form.value.projectId ? form.value.projectName : ''
      if (projectId && !projectName) {
        const projects = await queryClient.fetchQuery<Project[], Error>(
          ['internal', 'projects', 'picker', internalAuthorizationKey(), ''],
          ({ signal }) => listInternalProjectLibrary({ status: 'ACTIVE' }, signal),
          { retry: false },
        ).catch(() => [])
        projectName = projects.find(project => project.id === projectId)?.name ?? ''
      }
    }
    if (draftKey !== localDraftKey.value) return
    let manualName = cached.form.entrustmentName ?? cached.form.projectName
    if (!cached.manualNameInput && hasSeparateNames && row.value && manualName === row.value.declaredProjectName) {
      manualName = savedManualEntrustmentName(row.value)
    }
    form.value = {
      ...fallback,
      ...cached.form,
      entrustmentName: manualName,
      projectName,
      id: row.value?.id || cached.form.id || fallback.id,
      code: row.value?.code || cached.form.code || fallback.code,
      version: row.value?.version ?? cached.form.version ?? fallback.version,
      department: row.value?.departmentId || cached.form.department || fallback.department,
      qualifications: Array.isArray(cached.form.qualifications) ? cached.form.qualifications : fallback.qualifications,
      costs: Array.isArray(cached.form.costs) ? cached.form.costs : fallback.costs,
    } as Entrustment
    localDraftRestored.value = true
  } catch {
    editorDrafts.remove(draftKey, 'local')
  }
}

function parseRegionPath(address: string): string[] {
  if (!address.trim()) return []
  const province = regionOptions.find(item => address.includes(item.label))
  const city = province?.children?.find(item => address.includes(item.label))
  const district = city?.children?.find(item => address.includes(item.label))
  return province && city && district ? [province.value, city.value, district.value] : []
}

function formattedRegion(path: string[]): string {
  return path.map(code => regionNameByCode.get(code)).filter((name): name is string => Boolean(name)).join(' / ')
}

function syncLocationRegion(): void {
  locationRegion.value = parseRegionPath(form.value.location)
}

function selectLocationRegion(value: string[]): void {
  locationRegion.value = value
  form.value.location = value.length === 3 ? formattedRegion(value) : ''
}

function unlinkProject(): void {
  Object.assign(form.value, { projectId: '', location: '', engineeringType: '' })
  locationRegion.value = []
}

function updateProjectName(name: string): void {
  if (form.value.projectId && name !== form.value.projectName) unlinkProject()
  form.value.projectName = name
}

function clearLocalDraft(): void {
  editorDrafts.remove(localDraftKey.value, 'local')
  localDraftRestored.value = false
}

watch(form, cacheFormLocally, { deep: true })

async function loadDictionaries(): Promise<void> {
  dictionaries.value = await queryClient.fetchQuery<TenderDictionarySet, Error>(
    dictionaryQueryKey,
    async () => Object.fromEntries(await Promise.all(apiDictionaryTypes().map(async type => [type, await getInternalTenderDictionaries(type)] as const))),
  )
}

async function loadDefaults(): Promise<void> {
  directoryLoadErrors.value = []
  defaults.value = await queryClient.fetchQuery<InternalEntrustmentDefaults, Error>(
    ['internal', 'tender', 'entrustment-defaults', internalAuthorizationKey()], getInternalEntrustmentDefaults,
  )
  const departments = defaults.value.departments
  const selectedTarget = businessContext.selectedDepartmentId.value
  const defaultSelected = selectedTarget && departments.some(department => department.departmentId === selectedTarget) ? selectedTarget : ''
  const target = defaultSelected || (departments.length === 1 ? departments[0].departmentId : '')
  if (!target && departments.length > 1) {
    departmentPersons.value = []
    return
  }
  if (!target) throw new Error('当前账号缺少投标部门授权，请联系管理员核对。')
  await loadDepartmentPersons(target)
}

async function loadExistingDepartmentContext(departmentId: string | null): Promise<void> {
  directoryLoadErrors.value = []
  try {
    defaults.value = await queryClient.fetchQuery<InternalEntrustmentDefaults, Error>(
      ['internal', 'tender', 'entrustment-defaults', internalAuthorizationKey()], getInternalEntrustmentDefaults,
    )
  } catch {
    defaults.value = null
  }
  if (departmentId) await loadDepartmentPersons(departmentId)
}

async function loadDepartmentPersons(departmentId: string): Promise<void> {
  departmentPersons.value = []
  directoryLoadErrors.value = []
  const authorizationKey = internalAuthorizationKey()
  try {
  const persons = await queryClient.fetchQuery<OrganizationPerson[], Error>(
    ['internal', 'department-persons', authorizationKey, departmentId], async () => {
      const persons: OrganizationPerson[] = []
      let page = 1
      let total = 0
      do {
        const result = await listOrganizationPersons(departmentId, '', page++, 100)
        persons.push(...result.results.items)
        total = result.results.total
        if (!result.results.items.length) break
      } while (persons.length < total)
      return persons.filter(person => person.departmentId === departmentId && person.status === 'ACTIVE')
    },
  )
  if (authorizationKey === internalAuthorizationKey() && (!form.value.department || form.value.department === departmentId)) departmentPersons.value = persons
  } catch {
    if (authorizationKey === internalAuthorizationKey() && (!form.value.department || form.value.department === departmentId)) directoryLoadErrors.value.push('本部门人员加载失败，请刷新后重试。')
  }
}

async function selectDepartment(departmentId: string): Promise<void> {
  if (!canSelectDepartment.value) return
  if (departmentId && !availableDepartments.value.some(department => department.departmentId === departmentId)) {
    ElMessage.warning('请选择有效的投标部门。')
    return
  }
  if (departmentId && businessContext.contexts.value.some(context => context.departmentId === departmentId)) {
    businessContext.selectDepartment(departmentId)
  }
  clearDepartmentSelections()
  if (departmentId) await loadDepartmentPersons(departmentId)
}

function clearBondBinding(): void {
  Object.assign(form.value, { bondAccountPartyKind: undefined, bondAccountPartyId: undefined, bondAccountReferenceId: '', bondAccountPartyName: '' })
}
function clearDepartmentSelections(): void {
  resetValidation()
  clearBondBinding()
  Object.assign(form.value, {bondAccountName: '', bondBankName: '', bondBankNumber: '', bondAccountCity: '', bondReceiptRemark: ''})
  Object.assign(form.value, { businessContact: '', client: '', clientCustomerId: null, clientContactId: null, clientContactName: '', phone: '', ownerName: '', ownerContact: '', ownerPhone: '', ownerCustomerId: null, ownerContactId: null, agencyName: '', agencyContact: '', agencyPhone: '', agencyCustomerId: null, agencyFinanceSubjectId: null, agencyContactId: null })
  clearPartyPicker('tenderAgentName')
  customerContactLabel.value = { id: '', name: '' }
  departmentPersons.value = []
}

// 顶部目标变化且在服务端允许的创建候选中时，新建表单跟随；既有委托的部门固定，不能因顶部切换改写归属。
watch(() => businessContext.selectedDepartmentId.value, next => {
  if (props.review || !initialized.value || !next || row.value) return
  if (!availableDepartments.value.some(department => department.departmentId === next)) return
  if (form.value.department === next) return
  form.value.department = next
  clearDepartmentSelections()
  void loadDepartmentPersons(next)
}, { flush: 'sync' })

async function loadExisting(id: string): Promise<void> {
  loading.value = true; loadError.value = ''; message.value = ''; latestReviewReason.value = null
  try {
    const current = await queryClient.fetchQuery<InternalTenderEntrustmentRow, Error>(['internal', 'tender', 'entrustment', id], () => getInternalTenderEntrustment(id))
    if (!['RETURNED_FOR_SUPPLEMENT', 'DRAFT'].includes(current.status)) {
      row.value = current
      message.value = '当前状态不可编辑；可在详情中查看后端提交快照。'
      initialized.value = true
      return
    }
    if (current.allowedActions?.includes('VIEW_DRAFT') !== true) {
      row.value = current
      message.value = '当前账号无权编辑这份委托草稿。'
      initialized.value = true
      return
    }
    const [draft, detail] = await Promise.all([
      queryClient.fetchQuery<InternalTenderEntrustmentDraft, Error>(internalTenderEntrustmentDraftQueryKey(id), () => getInternalTenderEntrustmentDraft(id)),
      current.status === 'RETURNED_FOR_SUPPLEMENT'
        ? queryClient.fetchQuery<InternalTenderEntrustmentDetail, Error>(['internal', 'tender', 'entrustment-detail', id], () => getInternalTenderEntrustmentDetail(id))
        : Promise.resolve(null),
      loadDictionaries(),
      loadExistingDepartmentContext(current.departmentId),
    ])
    if (draft.status !== 'DRAFT' && draft.status !== 'RETURNED_FOR_SUPPLEMENT') {
      row.value = { ...current, status: draft.status, version: draft.version }
      message.value = '当前状态不可编辑；可在详情中查看后端提交快照。'
      initialized.value = true
      return
    }
    if (draft.status !== current.status || draft.version !== current.version) throw new Error('委托状态或版本已变化，请刷新后重新打开草稿。')
    if (detail && (detail.entrustment.status !== current.status || detail.entrustment.version !== current.version)) throw new Error('委托状态或版本已变化，请刷新后重新打开草稿。')
    row.value = current
    latestReviewReason.value = detail?.latestReview?.reason?.trim() || null
    form.value = fromInternalTenderDraft(current, draft, dictionaries.value)
    if (!form.value.department) throw new Error('当前委托缺少归属部门，请联系管理员核对。')
    if (businessContext.contexts.value.some(context => context.departmentId === form.value.department)) {
      businessContext.selectDepartment(form.value.department)
    }
    baseline.value = JSON.stringify(form.value)
    await restoreLocalDraft()
    syncLocationRegion()
    initialized.value = true
  } catch (error) { loadError.value = (error as Error).message }
  finally { loading.value = false }
}

async function initialize(): Promise<void> {
  resetValidation()
  // App 已完成会话核验；此处再次核验会令根视图卸载并重复挂载表单。
  if (!hasInternalSession.value) { initialized.value = true; return }
  if (props.review) await loadReview(props.review)
  else if (typeof route.params.id === 'string') await loadExisting(route.params.id)
  else {
    loading.value = true
    try {
      await Promise.all([loadDictionaries(), loadDefaults()])
      if (!canCreate.value) { message.value = '当前账号没有可创建委托的部门授权。'; return }
      const selectedTarget = businessContext.selectedDepartmentId.value
      const validSelected = selectedTarget && availableDepartments.value.some(department => department.departmentId === selectedTarget) ? selectedTarget : ''
      form.value.department = validSelected || (availableDepartments.value.length === 1 ? availableDepartments.value[0]!.departmentId : '')
      if (form.value.department && form.value.department !== selectedTarget && businessContext.contexts.value.some(context => context.departmentId === form.value.department)) {
        businessContext.selectDepartment(form.value.department)
      }
      if (form.value.department && !departmentDisplayName.value) throw new Error('当前投标部门缺少有效名称或部门授权，请联系管理员核对。')
      form.value.phone = ''
      await restoreLocalDraft()
      if (form.value.department && !availableDepartments.value.some(department => department.departmentId === form.value.department)) {
        form.value.department = selectedTarget && availableDepartments.value.some(department => department.departmentId === selectedTarget)
          ? selectedTarget
          : canSelectDepartment.value ? '' : availableDepartments.value[0]?.departmentId || ''
        clearDepartmentSelections()
      }
      if (form.value.department) await loadDepartmentPersons(form.value.department)
      syncLocationRegion()
    }
    catch (error) { loadError.value = (error as Error).message }
    finally { loading.value = false; initialized.value = true; baseline.value = JSON.stringify(form.value) }
  }
}

async function loadReview(review: NonNullable<typeof props.review>): Promise<void> {
  const departmentId = review.row.departmentId
  if (!departmentId || !reviewInDepartment.value || loading.value) return
  loading.value = true
  loadError.value = ''
  form.value.department = departmentId
  const authorization = internalAuthorizationKey()
  try {
    const [customers, brands] = await Promise.all([
      queryClient.fetchQuery<Awaited<ReturnType<typeof listInternalDepartmentCustomers>>, Error>(
        ['internal', 'tender', 'review-customers', authorization, departmentId], () => listInternalDepartmentCustomers(departmentId)),
      queryClient.fetchQuery<Awaited<ReturnType<typeof listInternalSubjects>>, Error>(
        ['internal', 'tender', 'review-brands', authorization], () => listInternalSubjects('AGENT')),
      loadDictionaries(),
      loadDepartmentPersons(departmentId),
    ])
    if (!hasInternalSession.value || internalAuthorizationKey() !== authorization) return
    dictionaries.value = Object.fromEntries(Object.entries(dictionaries.value).map(([key, items]) =>
      [key, items.filter(item => item.status === 'ACTIVE')]))
    form.value = prefillExternalReview(review.row, review.submission, dictionaries.value, customers,
      brands.map(item => ({ id: item.subjectId, name: item.subjectName, status: item.status })))
    syncLocationRegion()
    baseline.value = JSON.stringify(form.value)
    initialized.value = true
  } catch (error) { loadError.value = (error as Error).message }
  finally { loading.value = false }
}

function selectProject(project: Project): void {
  Object.assign(form.value, { projectId: project.id, projectName: project.name, location: project.location })
  const projectType = project.engineeringTypeCode?.trim()
  form.value.engineeringType = projectType ? dictionaries.value.ENGINEERING_TYPE?.find(item => item.itemCode === projectType)?.itemName || '' : ''
  syncLocationRegion()
}

function addQualification(): void {
  form.value.qualifications.push({ name: '', level: '' })
}

function addCostEstimate(): void {
  form.value.costs.push({ scope: '', definition: '', amount: null })
}

async function saveBankDraft(): Promise<void> {
  if (busy.value || !isConnected.value || !canEdit.value || !form.value.department) throw new Error('请选择可办理委托的投标部门')
  await save(false)
  if (actionError.value) throw new Error(actionError.value)
}
function readFormDetails(dateToInstant?: typeof beijingEntrustmentInstant): InternalTenderEntrustmentDetails {
  const target = bondPanel.value?.selectedParty
  if (form.value.bondAccountName?.trim() && form.value.bondBankNumber?.trim() && form.value.bondBankName?.trim() && !target) {
    throw new Error('请选择实际收款主体，以便将银行卡登记到账套')
  }
  return toInternalTenderDetails(target
    ? { ...form.value, bondAccountPartyKind: target.kind, bondAccountPartyId: target.id }
    : form.value, internalIdentity.value, dictionaries.value, dateToInstant)
}

async function acceptReview(): Promise<void> {
  if (!props.review || formBusy.value || !canEdit.value || !canAcceptReview.value) return
  actionError.value = ''
  if (!await validateSubmission() || formBusy.value || !canEdit.value || !canAcceptReview.value) return
  try {
    const externalDetails = readFormDetails(beijingEntrustmentInstant)
    externalDetails.reportingCustomerContact = externalDetails.reportingCustomerContact?.trim() || null
    emit('accept', {
      id: props.review.row.id, version: props.review.row.version,
      mode: reviewAcceptMode.value, projectId: reviewProjectId.value, projectName: form.value.projectName.trim(),
      declaredProjectName: form.value.entrustmentName.trim(),
      openingDeadline: externalDetails.openingDeadline ?? null, externalDetails,
    })
  } catch (error) { actionError.value = (error as Error).message }
}

async function save(submit: boolean): Promise<void> {
  if (props.review || busy.value || !isConnected.value || !canEdit.value) return
  actionError.value = ''
  if (submit && !canSubmit.value) return
  if (submit && (!await validateSubmission() || busy.value)) return
  if (!form.value.department || (!row.value && !availableDepartments.value.some(department => department.departmentId === form.value.department))) { ElMessage.warning('请选择有效的投标部门。'); return }
  busy.value = true
  try {
    if (!dictionaries.value.BUSINESS_CATEGORY && Object.keys(dictionaries.value).length === 0) await loadDictionaries()
    const details = readFormDetails()
    const selectedProjectId = form.value.projectId || null
    const projectInputMode = selectedProjectId ? 'EXISTING_PROJECT' : 'NEW_PROJECT_DECLARATION'
    const projectName = form.value.projectName.trim()
    const manualName = form.value.entrustmentName.trim()
    const current = row.value
    let currentRow: NonNullable<typeof current>
    if (!current) {
      const created = await createMutation.mutateAsync({
        departmentId: form.value.department,
        projectInputMode, selectedProjectId,
        ...(manualName ? { declaredProjectName: manualName } : {}),
        ...(!selectedProjectId && projectName ? { projectName } : {}),
      })
      if (!created) throw new Error('后端未返回新建委托记录。')
      currentRow = created
      row.value = created
      form.value.id = created.id; form.value.code = created.code; form.value.version = created.version
    } else {
      currentRow = current
      const nameChanged = savedManualEntrustmentName(current) !== manualName
      if (projectChanged.value || nameChanged || !current.declaredProjectName?.trim()) {
        const changes = projectChanged.value
          ? { projectInputMode, selectedProjectId, ...(!selectedProjectId ? { projectName } : {}), ...(manualName ? { taskName: manualName } : {}) }
          : { taskName: manualName }
        currentRow = await renameMutation.mutateAsync({ id: currentRow.id, version: currentRow.version, changes })
        row.value = currentRow
        form.value.version = currentRow.version
      }
    }
    await saveDetailsMutation.mutateAsync({ id: currentRow.id, version: currentRow.version, details })
    await queryClient.invalidateQueries(internalTenderEntrustmentDraftQueryKey(currentRow.id))
    currentRow = await queryClient.fetchQuery<Awaited<ReturnType<typeof getInternalTenderEntrustment>>, Error>(
      ['internal', 'tender', 'entrustment', currentRow.id],
      () => getInternalTenderEntrustment(currentRow.id),
    )
    row.value = currentRow; form.value.version = currentRow.version
    if (selectedProjectId && currentRow.projectId === selectedProjectId) {
      form.value.projectName = currentRow.projectNameSnapshot ?? ''
    }
    if (submit) {
      const submitted = await submitMutation.mutateAsync({ id: currentRow.id, version: currentRow.version })
      row.value = submitted; ElMessage.success('委托已提交，后端状态现为待审核。')
      clearLocalDraft()
      baseline.value = JSON.stringify(form.value)
      await queryClient.invalidateQueries(['internal', 'tender', 'entrustment-detail', submitted.id])
      await router.push('/entrustments/' + submitted.id)
      return
    }
    if (details.bondAccount?.partyId) {
      const draft = await queryClient.fetchQuery<InternalTenderEntrustmentDraft, Error>(internalTenderEntrustmentDraftQueryKey(currentRow.id), () => getInternalTenderEntrustmentDraft(currentRow.id))
      const saved = draft.details.bondAccount
      form.value.bondAccountPartyKind = saved?.partyKind || undefined
      form.value.bondAccountPartyId = saved?.partyId || ''
      form.value.bondAccountReferenceId = saved?.accountReferenceId || ''
      await bondPanel.value?.refreshAccounts()
    }
    baseline.value = JSON.stringify(form.value)
    clearLocalDraft()
    if (route.params.id !== currentRow.id) await router.replace('/entrustments/' + currentRow.id + '/edit')
    ElMessage.success(form.value.bondAccountReferenceId
      ? '草稿已保存，账套银行卡已绑定到本份委托。'
      : '草稿已保存到后端；刷新或重新打开时将从后端恢复。')
  } catch (error) {
    actionError.value = (error as Error).message
  }
  finally { busy.value = false }
}

watch(() => route.params.id, async id => {
  if (props.review || !initialized.value) return
  if (typeof id === 'string' && row.value?.id !== id) { row.value = null; latestReviewReason.value = null; form.value = blank(); locationRegion.value = []; initialized.value = false; await initialize() }
}, { flush: 'post' })
watch(reviewInDepartment, matches => { if (matches && !initialized.value) void initialize() })
onMounted(() => { void initialize() })
onBeforeRouteLeave(async () => {
  if (!dirty.value) return true
  try { await ElMessageBox.confirm('当前内容尚未保存，是否离开？', '未保存的修改', { confirmButtonText: '离开', cancelButtonText: '继续填写' }); return true }
  catch { return false }
})
</script>

<template>
  <div ref="formRoot" class="entrustment-page">
    <header v-if="review" class="review-heading">
      <h1>审核投标委托</h1>
      <span>{{ review.row.code }} · {{ enumStatusLabel('bid.entrustment', review.row.status) }}</span>
    </header>
    <slot v-if="review" name="review-source" />
    <el-alert v-if="!hasInternalSession" title="联调模式需要先连接后端会话。本页面不会读取或写入 localStorage 演示委托。" type="warning" :closable="false" show-icon />
    <el-skeleton v-if="loading" :rows="8" animated />
    <el-result v-else-if="!hasInternalSession" icon="warning" title="请先连接内部后端会话" :sub-title="internalSessionError || '使用页面右上角“连接后端”登录后继续。'" />
    <el-result v-else-if="loadError" icon="error" title="后端数据加载失败" :sub-title="loadError"><template #extra><el-button @click="initialize">重试</el-button></template></el-result>
    <el-alert v-else-if="review && !reviewInDepartment" title="请在页面顶部选择该委托归属的投标部门后再审核。" type="info" :closable="false" show-icon />
    <el-result v-else-if="message" icon="info" title="当前记录暂不能编辑" :sub-title="message" />
    <el-result v-else-if="!canEdit" icon="warning" title="当前后端会话无权编辑此委托" />
    <el-form v-else label-position="top" size="small" class="entrustment-form" :disabled="formBusy"
      @submit.prevent @keydown="submitFormOnEnter($event, review ? acceptReview : () => save(true), formBusy)">
      <el-alert v-for="error in directoryLoadErrors" :key="error" :title="error" type="warning" :closable="false" show-icon />
      <el-alert v-if="row?.status === 'RETURNED_FOR_SUPPLEMENT'" class="return-review-alert" type="warning" title="最近一次审核意见" :description="latestReviewReason || '未收到最近一次审核意见，请联系主管确认需补充的内容。'" :closable="false" show-icon />
      <el-alert v-if="localDraftRestored" class="local-draft-alert" type="info" title="已恢复本机未提交填写" description="这些内容只保存在当前浏览器中，尚未写入后端；保存草稿或提交成功后会自动清除。" :closable="false" show-icon />
      <el-form-item v-if="canSelectDepartment" label="投标部门" required :error="fieldErrors.department">
        <el-select v-model="form.department" data-testid="entrustment-department" aria-label="投标部门" placeholder="请选择本次委托所属的投标部门" @change="selectDepartment">
          <el-option v-for="department in availableDepartments" :key="department.departmentId" :value="department.departmentId" :label="department.departmentName" />
        </el-select>
      </el-form-item>
      <h2 class="form-divider"><span>客户及联系人</span><span class="form-divider-context">投标部门：{{ departmentDisplayName || '待选择' }}</span></h2>
      <EntrustmentFields :fields="dynamicCustomerFields" :model="form" :display-values="customerFieldDisplayValues" :required-fields="requiredFields" :errors="fieldErrors" @picker="openQuickParty('CUSTOMER')" @picker-clear="clearPartyPicker" />
      <h2 class="form-divider"><span>投标信息报备表</span><span v-if="review" class="form-divider-context">招标时间按北京时间填写</span></h2>
      <EntrustmentFields :fields="dynamicProjectFields" :model="form"
        :region-options="regionOptions" :region-selection="locationRegion" :required-fields="requiredFields" :errors="fieldErrors" :can-link-project="canLinkProject"
        @project="picker=true" @project-name-change="updateProjectName" @region-change="selectLocationRegion" @unlink-project="unlinkProject" />
      <template v-if="form.bondType !== BOND_EXEMPTION.code">
        <h2 class="form-divider">保证金 / 保函费账户</h2>
        <EntrustmentBondAccount ref="bondPanel" :form="form" :busy="formBusy" :save-draft="review ? undefined : saveBankDraft" />
        <EntrustmentFields :fields="bondAccountFields" :model="form" />
      </template>
      <section aria-labelledby="entrustment-owner-title">
        <h2 id="entrustment-owner-title" class="form-divider">业主单位</h2>
        <div class="entrust-fields" style="--columns: 3">
          <el-form-item label="名称">
            <el-input :model-value="form.ownerName" class="directory-picker-input" readonly placeholder="点击选择或填写业主单位" aria-label="名称" aria-haspopup="dialog" @click="activateOwnerPicker" @keydown.enter.stop.prevent="openOwnerPicker" @keydown.space.stop.prevent="openOwnerPicker"><template #suffix><ActionButton v-if="form.ownerName" :icon="Close" icon-only aria-label="清空业主单位" @click.stop="clearOwnerFormUnit" @keydown.stop /><el-icon><ArrowDown /></el-icon></template></el-input>
          </el-form-item>
          <el-form-item label="联系人">
            <el-input :model-value="form.ownerContact" class="directory-picker-input" readonly placeholder="点击选择或填写联系人" aria-label="联系人" aria-haspopup="dialog" @click="activateOwnerPicker" @keydown.enter.stop.prevent="openOwnerPicker" @keydown.space.stop.prevent="openOwnerPicker"><template #suffix><ActionButton v-if="form.ownerContact" :icon="Close" icon-only aria-label="清空业主联系人" @click.stop="clearOwnerContact" @keydown.stop /><el-icon><ArrowDown /></el-icon></template></el-input>
          </el-form-item>
          <el-form-item label="联系方式">
            <el-input v-model="form.ownerPhone" clearable aria-label="联系方式" />
          </el-form-item>
        </div>
      </section>
      <section aria-labelledby="entrustment-tender-agent-title">
        <h2 id="entrustment-tender-agent-title" class="form-divider">代理机构</h2>
        <EntrustmentFields :fields="tenderAgentFields" :model="form" :display-values="tenderAgentFieldDisplayValues" :columns="3" @picker="openQuickParty('TENDER_AGENT')" @picker-clear="clearPartyPicker" />
      </section>
      <section aria-labelledby="entrustment-contractor-title">
        <h2 id="entrustment-contractor-title" class="form-divider">承揽方</h2>
        <EntrustmentFields :fields="agencyFields" :model="form" :display-values="agencyFieldDisplayValues" :required-fields="requiredFields" :errors="fieldErrors" :columns="3" @picker="openQuickParty('AGENT')" @picker-clear="clearPartyPicker" />
      </section>
      <div class="entrustment-details">
        <section><h2 class="form-divider">承揽资质 <small>提交时至少填写一条，名称和等级均需填写</small></h2>
          <el-table :data="form.qualifications" :row-key="formRowKey" border size="small"><el-table-column type="index" label="序号" width="48" />
            <el-table-column min-width="160" label="资质名称">
              <template #header><span class="required-marker" aria-hidden="true">*</span> 资质名称</template>
              <template #default="{ row, $index }">
                <el-form-item :error="fieldErrors[`qualifications.${$index}.name`]">
                  <el-select v-model="row.name" clearable filterable :aria-required="qualificationRequired($index)" :aria-label="`资质名称${$index + 1}`">
                    <el-option v-for="item in qualificationOptions" :key="item" :value="item" :label="item" />
                  </el-select>
                </el-form-item>
              </template>
            </el-table-column>
            <el-table-column min-width="100" label="资质等级">
              <template #header><span class="required-marker" aria-hidden="true">*</span> 资质等级</template>
              <template #default="{ row, $index }">
                <el-form-item :error="fieldErrors[`qualifications.${$index}.level`]">
                  <el-select v-model="row.level" clearable :aria-required="qualificationRequired($index)" :aria-label="`资质等级${$index + 1}`">
                    <el-option v-for="item in levelOptions" :key="item" :value="item" :label="item" />
                  </el-select>
                </el-form-item>
              </template>
            </el-table-column>
            <el-table-column width="42"><template #default="{$index}"><ActionButton type="danger" icon-only :icon="Delete" aria-label="删除资质" @click="form.qualifications.splice($index,1)" /></template></el-table-column>
          </el-table>
          <div class="detail-add-actions" :data-validation-error="fieldErrors.qualifications ? 'true' : undefined">
            <ActionButton type="primary" :icon="Plus" aria-label="添加承揽资质" @click="addQualification">添加</ActionButton>
            <span v-if="fieldErrors.qualifications" class="required-marker" role="alert">{{ fieldErrors.qualifications }}</span>
          </div>
        </section>
        <section><h2 class="form-divider">工程造价（万元） <small>提交时至少填写一条，范围、定义和金额均需填写</small></h2>
          <el-table :data="form.costs" :row-key="formRowKey" border size="small"><el-table-column type="index" label="序号" width="48" />
            <el-table-column min-width="135" label="工程范围">
              <template #header><span class="required-marker" aria-hidden="true">*</span> 工程范围</template>
              <template #default="{ row, $index }">
                <el-form-item :error="fieldErrors[`costs.${$index}.scope`]">
                  <el-select v-model="row.scope" clearable :aria-required="costRequired($index)" :aria-label="`工程范围${$index + 1}`">
                    <el-option v-for="item in scopeOptions" :key="item" :value="item" :label="item" />
                  </el-select>
                </el-form-item>
              </template>
            </el-table-column>
            <el-table-column min-width="110" label="造价定义">
              <template #header><span class="required-marker" aria-hidden="true">*</span> 造价定义</template>
              <template #default="{ row, $index }">
                <el-form-item :error="fieldErrors[`costs.${$index}.definition`]">
                  <el-select v-model="row.definition" clearable :aria-required="costRequired($index)" :aria-label="`造价定义${$index + 1}`">
                    <el-option v-for="item in definitionOptions" :key="item" :value="item" :label="item" />
                  </el-select>
                </el-form-item>
              </template>
            </el-table-column>
            <el-table-column min-width="135" label="造价金额（万元）">
              <template #header><span class="required-marker" aria-hidden="true">*</span> 造价金额（万元）</template>
              <template #default="{ row, $index }">
                <el-form-item :error="fieldErrors[`costs.${$index}.amount`]">
                  <el-input-number v-model="row.amount" :min="0" :precision="4" :controls="false"
                    :aria-required="costRequired($index)" :aria-label="`造价金额${$index + 1}`" />
                </el-form-item>
              </template>
            </el-table-column>
            <el-table-column width="42"><template #default="{$index}"><ActionButton type="danger" icon-only :icon="Delete" aria-label="删除造价" @click="form.costs.splice($index,1)" /></template></el-table-column>
          </el-table>
          <div class="detail-add-actions" :data-validation-error="fieldErrors.costs ? 'true' : undefined">
            <ActionButton type="primary" :icon="Plus" aria-label="添加工程造价" @click="addCostEstimate">添加</ActionButton>
            <span v-if="fieldErrors.costs" class="required-marker" role="alert">{{ fieldErrors.costs }}</span>
          </div>
        </section>
      </div>
      <p v-if="row" class="field-help">后端编号 {{ row.code }} · {{ editableStatusLabel }} · 版本 {{ row.version }}</p>
      <el-alert v-if="actionError" class="form-action-error" type="error" :title="actionError" :closable="false" show-icon />
      <template v-if="review">
        <slot name="review-opinion" />
        <p v-if="!canAcceptReview && canLinkProject" class="field-help">请先关联已有项目，再接受委托。</p>
        <div class="entrustment-actions button-group">
          <el-button type="primary" :loading="reviewBusy" :disabled="!canAcceptReview" @click="acceptReview">
            {{ reviewProjectId ? '接受委托并关联项目' : '接受并创建建档待办' }}
          </el-button>
          <slot name="review-decisions" />
        </div>
      </template>
      <div v-else class="entrustment-actions button-group"><el-button v-if="canSubmit" type="primary" :loading="busy" @click="save(true)">提交审核</el-button><el-button :loading="busy" @click="save(false)">保存草稿</el-button></div>
    </el-form>
    <ProjectPicker v-model="picker" @select="selectProject" />
    <EntrustmentPartyPicker ref="partyPicker" :form="form" @apply="applyParty" />
  </div>
</template>

<style scoped lang="scss" src="./EntrustmentForm.scss"></style>
