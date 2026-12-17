<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from 'vue-query'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FinanceRelationshipMapping } from '../../../../shared/mappings/FinanceRelationshipMapping'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import EntrustmentPartyPicker from '../entrustment/EntrustmentForm/EntrustmentPartyPicker/EntrustmentPartyPicker.vue'
import type { PartySelection } from '../entrustment/EntrustmentForm/EntrustmentPartyPicker/useEntrustmentPartyPicker'
import { emptyEntrustment } from '../../services/entrustmentDefaults'
import { internalAuthorizationKey } from '../../services/internalTenderQueries'
import { getCaseWorkingDetails, saveCaseWorkingDetails, type CaseWorkingParty, type CaseWorkingUpdate } from '../../services/task/caseWorkingDetails'
import './FinanceTaskParties.scss'

const props = defineProps<{ caseId: string; departmentId: string; showCase?: boolean; mapping?: FinanceRelationshipMapping }>()
const roles = [
  { key: 'customer', kind: 'CUSTOMER', label: '报备客户', field: 'primaryTask.customer' },
  { key: 'contractor', kind: 'AGENT', label: '承揽方／品牌公司', field: 'primaryTask.agent' },
] as const
type Role = typeof roles[number]
const needed = computed(() => {
  const rule = props.mapping
  if (!rule || ['BOND_REFUND', 'TENDER_SETTLEMENT'].includes(rule.selector.secondaryTaskType ?? '')) return []
  return roles.filter(role => {
    const carriesResponsibility = rule.relationshipPlan.legs.some(leg =>
      leg.creditorRole === role.kind || leg.debtorRole === role.kind)
    return carriesResponsibility || rule.formPolicy.sourceFields.some(field =>
      field.field === role.field && (field.required || field.requiredWhen === 'ENTRUSTED' && rule.selector.entrusted === true))
  })
})
const client = useQueryClient()
const scope = computed(() => [props.caseId, internalAuthorizationKey()] as const)
const key = computed(() => ['internal', 'tender', 'case-working-details', ...scope.value])
const details = useQuery({
  queryKey: key,
  queryFn: () => getCaseWorkingDetails(props.caseId),
  enabled: computed(() => Boolean(props.caseId && needed.value.length)),
  retry: false,
})
const data = computed(() => details.data.value)
const caseLabel = computed(() => props.showCase ? [data.value?.values.projectName, props.caseId].filter(Boolean).join(' · ') : '')
const picker = ref<InstanceType<typeof EntrustmentPartyPicker>>()
const form = computed(() => ({
  ...emptyEntrustment(),
  department: props.departmentId,
  clientCustomerId: data.value?.values.customer?.id,
  client: data.value?.values.customer?.name || '',
  agencyFinanceSubjectId: data.value?.values.contractor?.id,
  agencyName: data.value?.values.contractor?.name || '',
}))
const update = useMutation(({ id, input }: { id: string; input: CaseWorkingUpdate }) => saveCaseWorkingDetails(id, input), { retry: false })
const message = ref('')
const editing = ref<{ role: Role; scope: readonly [string, string]; original: CaseWorkingParty | null }>()
onBeforeUnmount(() => { editing.value = undefined })
watch(scope, () => {
  editing.value = undefined
  message.value = ''
})

function canEdit(role: Role) {
  return data.value?.allowedActions.includes('EDIT_WORKING_DETAILS') && !data.value.lockedFields?.[role.key]
}

function choose(role: Role) {
  if (!canEdit(role)) return
  editing.value = { role, scope: scope.value, original: data.value?.values[role.key] ?? null }
  message.value = ''
  picker.value?.open(role.kind)
}

async function apply(selection: PartySelection) {
  const pending = editing.value
  if (!pending || selection.kind !== pending.role.kind || !selection.entryId || selection.entryId === pending.original?.id) return
  const { role, original } = pending
  const stillHere = () => pending === editing.value && pending.scope[0] === props.caseId && pending.scope[1] === internalAuthorizationKey()
    && needed.value.some(item => item.key === role.key)
  if (!stillHere() || !canEdit(role)) return
  const selected: CaseWorkingParty = {
    id: selection.entryId,
    name: selection.name,
    contactId: null,
    contactName: null,
    contactDetail: null,
  }
  try {
    await ElMessageBox.confirm(
      '原值：' + (original?.name || '未填写') + '。新值：' + selected.name + '。保存后用于' + (caseLabel.value || '当前一级任务') + '的后续办理。',
      '确认修改本任务' + role.label,
      { confirmButtonText: '保存到本任务', cancelButtonText: '返回核对', closeOnClickModal: false },
    )
  } catch { return }
  if (!stillHere() || !canEdit(role) || update.isLoading.value) return
  const queryKey = key.value
  try {
    const result = await update.mutateAsync({
      id: pending.scope[0],
      input: {
        changes: { [role.key]: selected },
        originalValues: { [role.key]: original },
      },
    })
    if (pending.scope[1] !== internalAuthorizationKey()) return
    client.setQueryData(queryKey, result)
    await Promise.all([
      client.invalidateQueries(['internal', 'tender', 'task-finance-relationships']),
      client.invalidateQueries(['internal', 'finance', 'task-classification-contexts']),
    ])
    if (stillHere()) ElMessage.success('已保存到本任务。')
  } catch (err) {
    if (stillHere()) message.value = err instanceof Error ? err.message : '任务资料保存失败，请重新核对。'
    await client.invalidateQueries(queryKey)
  }
}
</script>
<template>
  <div v-if="needed.length && details.isError.value" class="finance-task-parties" role="alert">
    无法读取本任务的主体资料。<ActionButton @click="details.refetch()">重新读取</ActionButton>
  </div>
  <div v-else-if="needed.length && data" class="finance-task-parties">
    <strong v-if="caseLabel">一级任务 {{ caseLabel }}</strong>
    <template v-for="role in needed" :key="role.key">
      <span>{{ role.label }}：{{ data.values[role.key]?.name || '未填写' }}</span>
      <ActionButton v-if="canEdit(role)"
        :disabled="update.isLoading.value" @click="choose(role)">{{ data.values[role.key]?.id ? '修改' : '补选' }}本任务{{ role.label }}</ActionButton>
      <small v-else-if="data.lockedFields?.[role.key]">{{ data.lockedFields[role.key] }}</small>
    </template>
    <span v-if="message" role="alert">{{ message }}</span>
    <EntrustmentPartyPicker ref="picker" :form="form" task-details-only @apply="apply" />
  </div>
</template>
