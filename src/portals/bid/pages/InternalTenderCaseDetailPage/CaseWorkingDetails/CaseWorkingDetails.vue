<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { ElMessage } from 'element-plus'
import { Close, Plus, Delete } from '@element-plus/icons-vue'
import ActionButton from '../../../../../shared/components/ActionButton/ActionButton.vue'
import { createFormRowKey, submitFormOnEnter, useFormSubmitValidation } from '../../../../../shared/composable/useFormSubmitValidation'
import EntrustmentPartyPicker from '../../../components/entrustment/EntrustmentForm/EntrustmentPartyPicker/EntrustmentPartyPicker.vue'
import type { PartyKind, PartySelection } from '../../../components/entrustment/EntrustmentForm/EntrustmentPartyPicker/useEntrustmentPartyPicker'
import { emptyEntrustment } from '../../../services/entrustmentDefaults'
import { internalAuthorizationKey, useInternalTenderDictionaryQuery } from '../../../services/internalTenderQueries'
import { BOND_EXEMPTION } from '../../../services/internalEntrustmentMapping'
import type { InternalTenderDictionaryItem } from '../../../services/tender/entrustments'
import { isInternalTenderVersionConflict } from '../../../services/http/errors'
import {
  getCaseWorkingDetails, saveCaseWorkingDetails, type CaseWorkingChanges, type CaseWorkingDetails,
  type CaseWorkingUpdate, type CaseWorkingValues, type CaseWorkingQualification,
} from '../../../services/task/caseWorkingDetails'
import CaseWorkingBankAccount from './CaseWorkingBankAccount/CaseWorkingBankAccount.vue'

const props = defineProps<{
  caseId: string
  departmentId: string
  participantLocks?: Partial<Record<'customer' | 'contractor', string>>
  refreshParticipantLocks?: () => Promise<unknown>
}>()
const emit = defineEmits<{ saved: [caseId: string] }>()
const queryClient = useQueryClient()
const queryKey = computed(() => ['internal', 'tender', 'case-working-details', props.caseId, internalAuthorizationKey()])
const details = useQuery({
  queryKey, queryFn: () => getCaseWorkingDetails(props.caseId),
  enabled: computed(() => Boolean(props.caseId)), retry: false,
})
const dictionaryTypes = ['BUSINESS_CATEGORY', 'ENGINEERING_TYPE', 'BOND_TYPE', 'PAYMENT_METHOD', 'QUALIFICATION', 'QUALIFICATION_LEVEL'] as const
type DictionaryType = typeof dictionaryTypes[number]
const dictionaries = new Map(dictionaryTypes.map(type => [type, useInternalTenderDictionaryQuery(type)]))

const scalarFields = [
  { key: 'projectName', label: '项目名称', kind: 'text' },
  { key: 'businessCategoryCode', label: '业务大类', kind: 'dictionary', dictionary: 'BUSINESS_CATEGORY' },
  { key: 'projectLocation', label: '项目所在地', kind: 'text' },
  { key: 'engineeringTypeCode', label: '主要工程类型', kind: 'dictionary', dictionary: 'ENGINEERING_TYPE' },
  { key: 'projectAmount', label: '项目标的额（万元）', kind: 'amount', precision: 4 },
  { key: 'bondTypeCode', label: '保证金类型', kind: 'dictionary', dictionary: 'BOND_TYPE' },
  { key: 'bondAmount', label: '保证金／保函费（元）', kind: 'amount', precision: 2 },
  { key: 'registrationFeeRequired', label: '是否需要报名费', kind: 'boolean' },
  { key: 'registrationFee', label: '报名费（元）', kind: 'amount', precision: 2 },
  { key: 'supervisorNoActiveProjectRequired', label: '是否要求总监无在建工程', kind: 'boolean' },
  { key: 'paymentMethodCode', label: '支付形式', kind: 'dictionary', dictionary: 'PAYMENT_METHOD' },
] as const
const parties = [
  { key: 'customer', label: '报备客户', kind: 'CUSTOMER', required: true },
  { key: 'contractor', label: '承揽方', kind: 'AGENT', required: true },
  { key: 'owner', label: '业主单位', kind: 'OWNER', required: false },
  { key: 'tenderAgent', label: '代理机构', kind: 'TENDER_AGENT', required: false },
] as const
type ScalarField = typeof scalarFields[number]
const labels = new Map<string, string>([...scalarFields.map(field => [field.key, field.label] as const),
  ...parties.map(field => [field.key, field.label] as const), ['qualifications', '承揽资质'], ['bondAccount', '保证金／保函费账户']])
const qualificationRowKey = createFormRowKey()
const model = computed<CaseWorkingDetails | undefined>(() => details.error.value ? undefined : details.data.value)
const values = computed(() => model.value?.values)
const canEdit = computed(() => model.value?.allowedActions.includes('EDIT_WORKING_DETAILS') === true)
const relatedParties = computed(() => parties.map(({ key, kind }) => {
  const party = values.value?.[key]
  return { role: kind, partyName: party?.name || '未记录', contactName: party?.contactName, contactDetail: party?.contactDetail }
}))
const qualifications = computed(() => (values.value?.qualifications ?? []).map((row, index) => ({
  sequenceNo: index + 1,
  code: row.qualificationCode,
  name: row.qualificationName || dictionaryName('QUALIFICATION', row.qualificationCode),
  levelCode: row.qualificationLevelCode,
})))
const open = ref(false)
const base = ref<CaseWorkingDetails | null>(null)
const draft = ref<CaseWorkingValues | null>(null)
const bondAccountChange = ref<CaseWorkingChanges['bondAccount']>()
const saveError = ref('')
const conflicted = ref(false)
const conflictFields = ref<{ label: string; value: string }[]>([])
const readingLatest = ref(false)
const partyPicker = ref<InstanceType<typeof EntrustmentPartyPicker>>()

const pickerForm = computed(() => ({ ...emptyEntrustment(), department: props.departmentId,
  client: draft.value?.customer?.name ?? '', clientCustomerId: draft.value?.customer?.id, clientContactId: draft.value?.customer?.contactId,
  clientContactName: draft.value?.customer?.contactName ?? '', phone: draft.value?.customer?.contactDetail ?? '',
  agencyName: draft.value?.contractor?.name ?? '', agencyFinanceSubjectId: draft.value?.contractor?.id, agencyContactId: draft.value?.contractor?.contactId,
  agencyContact: draft.value?.contractor?.contactName ?? '', agencyPhone: draft.value?.contractor?.contactDetail ?? '',
  ownerName: draft.value?.owner?.name ?? '', ownerCustomerId: draft.value?.owner?.id, ownerContactId: draft.value?.owner?.contactId,
  ownerContact: draft.value?.owner?.contactName ?? '', ownerPhone: draft.value?.owner?.contactDetail ?? '',
  tenderAgentName: draft.value?.tenderAgent?.name ?? '', tenderAgentOwnerId: draft.value?.tenderAgent?.id, tenderAgentContactId: draft.value?.tenderAgent?.contactId,
  tenderAgentContact: draft.value?.tenderAgent?.contactName ?? '', tenderAgentPhone: draft.value?.tenderAgent?.contactDetail ?? '',
}))

function dictionaryName(type: DictionaryType, code: string | null) {
  if (!code) return '未记录'
  if (type === 'BOND_TYPE' && code === BOND_EXEMPTION.code) return BOND_EXEMPTION.label
  return dictionaryItems(type).find(option => option.itemCode === code)?.itemName ?? '历史选项'
}

function dictionaryItems(type: DictionaryType): InternalTenderDictionaryItem[] {
  return dictionaries.get(type)?.data.value ?? []
}

function options(type: DictionaryType, current: string | null) {
  const rows = dictionaryItems(type).filter(option => option.itemCode !== BOND_EXEMPTION.code)
    .filter(option => option.status === 'ACTIVE' || option.itemCode === current)
    .map(option => ({ value: option.itemCode, label: option.itemName, disabled: option.status !== 'ACTIVE' }))
  if (type === 'BOND_TYPE') rows.push({ value: BOND_EXEMPTION.code, label: BOND_EXEMPTION.label, disabled: false })
  if (current && !rows.some(row => row.value === current)) rows.unshift({ value: current, label: '历史选项', disabled: true })
  return rows
}

function scalarLabel(data: CaseWorkingValues, field: ScalarField) {
  if (field.kind === 'dictionary') return dictionaryName(field.dictionary, data[field.key])
  const value = data[field.key]
  return typeof value === 'boolean' ? (value ? '是' : '否') : (value ?? '未记录')
}

function applyParty(selection: PartySelection) {
  const key = parties.find(party => party.kind === selection.kind)?.key
  if (!draft.value || !key || lockReason(key)) return
  if (key === 'customer' || key === 'contractor') {
    const original = base.value?.values[key]
    draft.value[key] = original && selection.entryId === original.id ? original
      : { id: selection.entryId, name: selection.name, contactId: null, contactName: null, contactDetail: null }
    return
  }
  draft.value[key] = { id: selection.entryId, name: selection.name,
    contactId: selection.contactId, contactName: selection.contact || null, contactDetail: selection.phone || null }
}

function editParty(kind: PartyKind) {
  const key = parties.find(party => party.kind === kind)?.key
  if (key && !lockReason(key)) partyPicker.value?.open(kind)
}

function applyBondType(code: string | null) {
  if (!draft.value || lockReason('bondTypeCode')) return
  draft.value.bondTypeCode = code
  if (code === BOND_EXEMPTION.code) {
    if (!lockReason('bondAmount')) draft.value.bondAmount = null
    if (!lockReason('bondAccount')) bondAccountChange.value = base.value?.values.bondAccount ? null : undefined
  }
}

function applyRegistrationFeeRequired(required: boolean | null) {
  if (!draft.value || lockReason('registrationFeeRequired')) return
  draft.value.registrationFeeRequired = required
  if (required === false && !lockReason('registrationFee')) draft.value.registrationFee = null
}

function selectQualification(row: CaseWorkingQualification, code: string | null) {
  row.qualificationCode = code
  row.qualificationName = code ? dictionaryName('QUALIFICATION', code) : null
}

function draftChanges(): CaseWorkingChanges {
  if (!base.value || !draft.value) return {}
  const current = draft.value
  const original = base.value.values
  const changes: CaseWorkingChanges = {}
  function include<K extends Exclude<keyof CaseWorkingValues, 'bondAccount'>>(key: K, value: CaseWorkingValues[K]) {
    if (JSON.stringify(original[key]) !== JSON.stringify(value)) changes[key] = value
  }
  for (const field of scalarFields) {
    const value = current[field.key]
    if (value === original[field.key]) continue
    include(field.key, typeof value === 'string' ? value.trim() || null : value)
  }
  for (const party of parties) include(party.key, current[party.key])
  if (JSON.stringify(current.qualifications) !== JSON.stringify(original.qualifications)) {
    include('qualifications', current.qualifications.filter(row => row.qualificationCode || row.qualificationLevelCode || row.qualificationName))
  }
  if (bondAccountChange.value !== undefined && (bondAccountChange.value !== null || original.bondAccount)) {
    changes.bondAccount = bondAccountChange.value
  }
  return changes
}

function lockReason(field: keyof CaseWorkingValues) {
  return base.value?.lockedFields?.[field]
    || (field === 'customer' || field === 'contractor' ? props.participantLocks?.[field] : undefined)
}

function changedFields(changes: CaseWorkingChanges) {
  return Object.keys(changes) as (keyof CaseWorkingValues)[]
}

const lockedEdits = computed(() => changedFields(draftChanges()).filter(field => lockReason(field)))

function changesForSave() {
  const changes = draftChanges()
  for (const field of changedFields(changes)) {
    if (lockReason(field)) delete changes[field]
  }
  return changes
}

function originalValuesFor(changes: CaseWorkingChanges, values: CaseWorkingValues) {
  const originalValues: CaseWorkingUpdate['originalValues'] = {}
  function include<K extends keyof CaseWorkingValues>(field: K) {
    originalValues[field] = values[field]
  }
  for (const field of changedFields(changes)) include(field)
  return originalValues
}

const { formRoot, fieldErrors, validate, reset } = useFormSubmitValidation(() => {
  const errors: Record<string, string> = {}
  if (!draft.value) return errors
  const pending = changesForSave()
  const current = draft.value
  for (const field of scalarFields) {
    if (lockReason(field.key)) continue
    const affected = field.key in pending || field.key === 'bondAmount' && 'bondTypeCode' in pending
      || field.key === 'registrationFee' && 'registrationFeeRequired' in pending
    if (!affected) continue
    const value = current[field.key]
    const required = field.key === 'bondAmount' ? Boolean(current.bondTypeCode && current.bondTypeCode !== BOND_EXEMPTION.code)
      : field.key === 'registrationFee' ? current.registrationFeeRequired === true : true
    if (required && (value == null || typeof value === 'string' && !value.trim())) errors[field.key] = `请${field.kind === 'dictionary' || field.kind === 'boolean' ? '选择' : '填写'}${field.label}。`
  }
  for (const party of parties) if (party.required && party.key in pending && !current[party.key]?.id) errors[party.key] = `请选择${party.label}。`
  if (pending.qualifications) {
    if (!pending.qualifications.length) errors.qualifications = '请至少填写一条承揽资质。'
    current.qualifications.forEach((row, index) => {
      if (!row.qualificationCode && !row.qualificationLevelCode && !row.qualificationName && pending.qualifications?.length) return
      if (!row.qualificationCode) errors[`qualification-${index}`] = '请选择资质名称。'
      if (!row.qualificationLevelCode) errors[`level-${index}`] = '请选择资质等级。'
    })
  }
  if (pending.bondAccount && !pending.bondAccount.accountReferenceId) {
    if (!pending.bondAccount.accountName?.trim()) errors.accountName = '请填写账户名称。'
    if (!pending.bondAccount.bankName?.trim()) errors.bankName = '请填写开户银行。'
    if (!/^\d{8,30}$/.test(pending.bondAccount.accountNumber?.trim() ?? '')) errors.maskedAccountNumber = '请输入8至30位银行账号。'
  }
  return errors
})

function copyValues(data: CaseWorkingValues): CaseWorkingValues {
  return JSON.parse(JSON.stringify(data)) as CaseWorkingValues
}

function beginEdit() {
  if (!model.value || !canEdit.value) return
  base.value = model.value
  draft.value = copyValues(model.value.values)
  bondAccountChange.value = undefined
  saveError.value = ''
  conflicted.value = false
  conflictFields.value = []
  reset()
  open.value = true
}

const mutation = useMutation(({ caseId, ...input }: { caseId: string } & CaseWorkingUpdate) =>
  saveCaseWorkingDetails(caseId, input), { retry: false })
const busy = computed(() => mutation.isLoading.value || readingLatest.value)

async function save() {
  if (!base.value || !open.value || busy.value || conflicted.value || !canEdit.value) return
  saveError.value = ''
  const changes = changesForSave()
  if (!changedFields(changes).length) {
    saveError.value = lockedEdits.value.length ? '本次修改涉及的资料已锁定。' : '请先修改需要更正的资料。'
    return
  }
  const originalValues = originalValuesFor(changes, base.value.values)
  if (!await validate() || busy.value) return
  const key = queryKey.value
  const caseId = props.caseId
  try {
    const result = await mutation.mutateAsync({ caseId, changes, originalValues })
    if (key !== queryKey.value) return
    queryClient.setQueryData(key, result)
    open.value = false
    ElMessage.success('当前投标资料已保存。')
    emit('saved', caseId)
  } catch (error) {
    if (key !== queryKey.value) return
    conflicted.value = isInternalTenderVersionConflict(error)
    saveError.value = conflicted.value ? '当前资料已变化。读取最新资料后，可核对并继续保存本次修改。'
      : error instanceof Error ? error.message : '投标资料保存失败，请稍后重试。'
  }
}

function currentValueLabel(data: CaseWorkingValues, key: keyof CaseWorkingValues) {
  const scalar = scalarFields.find(field => field.key === key)
  if (scalar) return String(scalarLabel(data, scalar))
  if (key === 'bondAccount') return [data.bondAccount?.accountName, data.bondAccount?.maskedAccountNumber].filter(Boolean).join(' · ') || '未记录'
  if (key === 'qualifications') return data.qualifications.map(row => row.qualificationName || dictionaryName('QUALIFICATION', row.qualificationCode)).join('、') || '未记录'
  return parties.some(party => party.key === key) ? data[key as typeof parties[number]['key']]?.name || '未记录' : '未记录'
}

async function readLatest() {
  if (!base.value || busy.value) return
  const previous = base.value.values
  const { bondAccount, ...edits } = draftChanges()
  const key = queryKey.value
  readingLatest.value = true
  try {
    const [latest] = await Promise.all([getCaseWorkingDetails(props.caseId), props.refreshParticipantLocks?.()])
    if (key !== queryKey.value || !open.value) return
    const modified = changedFields(edits)
    if (bondAccount !== undefined) modified.push('bondAccount')
    conflictFields.value = modified.filter(field => JSON.stringify(previous[field]) !== JSON.stringify(latest.values[field]))
      .map(field => ({ label: labels.get(field) ?? '投标资料', value: currentValueLabel(latest.values, field) }))
    queryClient.setQueryData(key, latest)
    base.value = latest
    draft.value = Object.assign(copyValues(latest.values), edits)
    bondAccountChange.value = bondAccount
    conflicted.value = false
    saveError.value = latest.allowedActions.includes('EDIT_WORKING_DETAILS') ? '' : '当前任务已不可修改，已保留本次输入供核对。'
  } catch (error) {
    if (key === queryKey.value) saveError.value = error instanceof Error ? error.message : '最新资料读取失败，请重试。'
  } finally { if (key === queryKey.value) readingLatest.value = false }
}

watch([() => props.caseId, internalAuthorizationKey], () => {
  open.value = false
  readingLatest.value = false
  draft.value = null
  bondAccountChange.value = undefined
})
</script>

<template>
  <slot :values="values" :can-edit="canEdit" :edit="beginEdit" :loading="details.isLoading.value"
    :error="details.error.value" :retry="details.refetch.value" :related-parties="relatedParties"
    :qualifications="qualifications" :dictionary-name="dictionaryName" />
  <el-dialog v-model="open" title="修改投标资料" width="min(880px, 96vw)" destroy-on-close
    :close-on-press-escape="!busy" :close-on-click-modal="!busy" @closed="draft = null; bondAccountChange = undefined">
    <div v-if="draft && base" ref="formRoot" class="working-edit-body">
      <p class="working-context">历史缺项可逐项补齐，保存时校验本次修改相关的字段。</p>
      <el-alert v-if="conflictFields.length" type="warning" :closable="false" title="以下字段也已被他人修改，请核对后保存。">
        <ul><li v-for="field in conflictFields" :key="field.label">{{ field.label }}的最新值为 {{ field.value }}</li></ul>
      </el-alert>
      <el-alert v-if="lockedEdits.length" type="warning" :closable="false" title="部分已修改的资料现已锁定。保存只应用其他可修改的资料。">
        <ul><li v-for="field in lockedEdits" :key="field">{{ labels.get(field) }}：{{ lockReason(field) }}</li></ul>
      </el-alert>
      <el-form :model="draft" label-position="top" :disabled="busy" @submit.prevent @keydown="submitFormOnEnter($event, save, busy)">
        <div class="working-edit-grid">
          <el-form-item v-for="field in scalarFields" :key="field.key" :label="field.label" :error="fieldErrors[field.key]"
            :required="!lockReason(field.key) && (field.key === 'bondAmount' ? Boolean(draft.bondTypeCode && draft.bondTypeCode !== BOND_EXEMPTION.code) : field.key === 'registrationFee' ? draft.registrationFeeRequired === true : true)">
            <el-input v-if="field.kind === 'text'" v-model="draft[field.key]" maxlength="300" :aria-label="field.label" :readonly="Boolean(lockReason(field.key))" />
            <el-select v-else-if="field.kind === 'dictionary'" :model-value="draft[field.key] || undefined" :aria-label="field.label" filterable
              :disabled="Boolean(lockReason(field.key))"
              @update:model-value="field.key === 'bondTypeCode' ? applyBondType($event) : draft[field.key] = $event">
              <el-option v-for="option in options(field.dictionary, draft[field.key])" :key="option.value" v-bind="option" />
            </el-select>
            <el-select v-else-if="field.kind === 'boolean'" :model-value="draft[field.key]" :aria-label="field.label" :disabled="Boolean(lockReason(field.key))"
              @update:model-value="field.key === 'registrationFeeRequired' ? applyRegistrationFeeRequired($event) : draft[field.key] = $event">
              <el-option :value="true" label="是" /><el-option :value="false" label="否" />
            </el-select>
            <el-input-number v-else :model-value="draft[field.key]" :min="0" :precision="field.precision" :controls="false"
              :disabled="Boolean(lockReason(field.key)) || field.key === 'bondAmount' && draft.bondTypeCode === BOND_EXEMPTION.code
                || field.key === 'registrationFee' && draft.registrationFeeRequired === false" :aria-label="field.label"
              @update:model-value="draft[field.key] = $event ?? null" />
            <small v-if="lockReason(field.key)" class="working-contact">{{ lockReason(field.key) }}</small>
          </el-form-item>

          <el-form-item v-for="party in parties" :key="party.key" :label="party.label" :required="party.required && !lockReason(party.key)" :error="fieldErrors[party.key]">
            <el-input :model-value="draft[party.key]?.name || ''" :aria-label="party.label" aria-haspopup="dialog" readonly
              :disabled="Boolean(lockReason(party.key))"
              :placeholder="`点击选择${party.label}`" @click="editParty(party.kind)" @keydown.enter.stop.prevent="editParty(party.kind)" @keydown.space.stop.prevent="editParty(party.kind)">
              <template v-if="!party.required && draft[party.key] && !lockReason(party.key)" #suffix>
                <ActionButton :icon="Close" icon-only :aria-label="`清空${party.label}`" @click.stop="draft[party.key] = null" />
              </template>
            </el-input>
            <span v-if="draft[party.key]?.contactName || draft[party.key]?.contactDetail" class="working-contact">
              {{ [draft[party.key]?.contactName, draft[party.key]?.contactDetail].filter(Boolean).join(' · ') }}
            </span>
            <small v-if="lockReason(party.key)" class="working-contact">{{ lockReason(party.key) }}</small>
          </el-form-item>
        </div>

        <fieldset class="working-qualifications">
          <legend>承揽资质</legend>
          <p v-if="lockReason('qualifications')" class="working-contact">{{ lockReason('qualifications') }}</p>
          <div v-for="(row, index) in draft.qualifications" :key="qualificationRowKey(row)" class="working-qualification-row">
            <el-form-item label="资质名称" :required="!lockReason('qualifications')" :error="fieldErrors[`qualification-${index}`]">
              <el-select :model-value="row.qualificationCode || undefined" :aria-label="`资质名称${index + 1}`" :disabled="Boolean(lockReason('qualifications'))" filterable @update:model-value="selectQualification(row, $event)">
                <el-option v-for="option in options('QUALIFICATION', row.qualificationCode)" :key="option.value" v-bind="option" />
              </el-select>
            </el-form-item>
            <el-form-item label="资质等级" :required="!lockReason('qualifications')" :error="fieldErrors[`level-${index}`]">
              <el-select v-model="row.qualificationLevelCode" :aria-label="`资质等级${index + 1}`" :disabled="Boolean(lockReason('qualifications'))" filterable>
                <el-option v-for="option in options('QUALIFICATION_LEVEL', row.qualificationLevelCode)" :key="option.value" v-bind="option" />
              </el-select>
            </el-form-item>
            <ActionButton v-if="!lockReason('qualifications')" :icon="Delete" icon-only :aria-label="`删除资质${index + 1}`" @click="draft.qualifications.splice(index, 1)" />
          </div>
          <div v-if="!lockReason('qualifications')" :data-validation-error="fieldErrors.qualifications ? 'true' : undefined" class="working-detail-error">
            <ActionButton :icon="Plus" @click="draft.qualifications.push({ qualificationCode: null, qualificationName: null, qualificationLevelCode: null })">添加资质</ActionButton>
            <span v-if="fieldErrors.qualifications" class="working-inline-error" role="alert">{{ fieldErrors.qualifications }}</span>
          </div>
        </fieldset>

        <CaseWorkingBankAccount v-if="draft.bondTypeCode !== BOND_EXEMPTION.code" v-model="bondAccountChange"
          :current="base.values.bondAccount" :department-id="departmentId" :busy="busy" :errors="fieldErrors" :locked-reason="lockReason('bondAccount')" />
      </el-form>
      <div v-if="saveError" class="working-detail-error">
        <el-alert type="error" :closable="false" :title="saveError" />
        <ActionButton v-if="conflicted" :loading="readingLatest" @click="readLatest">读取最新资料</ActionButton>
      </div>
      <EntrustmentPartyPicker ref="partyPicker" :form="pickerForm" task-details-only @apply="applyParty" />
    </div>
    <template #footer>
      <el-button :disabled="busy" @click="open = false">取消</el-button>
      <el-button type="primary" :loading="busy" :disabled="conflicted || !canEdit" @click="save">保存资料</el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss" src="./CaseWorkingDetails.scss"></style>
